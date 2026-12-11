import { readFileSync } from 'node:fs';
import path from 'node:path';

import { ContractFactory, formatEther } from 'ethers';
import solc from 'solc';

import {
  TRANSPORT_REGISTRY_ABI,
  assertExpectedChain,
  chainCredentials,
} from '../lib/transportRegistry.js';

const CONTRACT = 'TransportRegistry';
const SOURCE = `${CONTRACT}.sol`;

function compile(): string {
  const file = path.resolve(import.meta.dirname, '../../contracts', SOURCE);

  const input = {
    language: 'Solidity',
    sources: { [SOURCE]: { content: readFileSync(file, 'utf8') } },
    settings: {
      optimizer: { enabled: true, runs: 1_000_000 },
      outputSelection: { '*': { '*': ['evm.bytecode.object'] } },
    },
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = (output.errors ?? []).filter((e: { severity: string }) => e.severity === 'error');

  if (errors.length > 0) {
    for (const error of errors) console.error(error.formattedMessage);
    throw new Error('Solidity compilation failed');
  }

  for (const warning of output.errors ?? []) console.warn(warning.formattedMessage);

  return `0x${output.contracts[SOURCE][CONTRACT].evm.bytecode.object}`;
}

const credentials = chainCredentials();

if (!credentials) {
  console.error(
    'Set BLOCKCHAIN_RPC_URL and BLOCKCHAIN_PRIVATE_KEY in .env first.\n' +
      'Run `npm run blockchain:preflight -w backend` to see what is missing.',
  );
  process.exit(1);
}

const { provider, wallet } = credentials;
const chainId = await assertExpectedChain(provider);
const balance = await provider.getBalance(wallet.address);

console.log(`\nDeploying ${CONTRACT}`);
console.log(`  chain id     ${chainId}`);
console.log(`  submitter    ${wallet.address}`);
console.log(`  balance      ${formatEther(balance)} ETH`);

if (balance === 0n) {
  console.error('\nThat wallet has no ETH. Fund it from a faucet and try again.');
  process.exit(1);
}

const bytecode = compile();
console.log(`  bytecode     ${(bytecode.length - 2) / 2} bytes`);

const factory = new ContractFactory(TRANSPORT_REGISTRY_ABI, bytecode, wallet);
const contract = await factory.deploy();

console.log(`\n  tx           ${contract.deploymentTransaction()?.hash}`);
console.log('  waiting for the transaction to be mined...');

await contract.waitForDeployment();

const address = await contract.getAddress();
const receipt = await contract.deploymentTransaction()?.wait();

console.log(`\nDeployed.`);
console.log(`  address      ${address}`);
console.log(`  block        ${receipt?.blockNumber}`);
console.log(`  gas used     ${receipt?.gasUsed}`);
console.log(`  explorer     https://sepolia.etherscan.io/address/${address}`);

const deployedSubmitter: string = await contract.getFunction('submitter')();
const matches = deployedSubmitter === wallet.address;

console.log(`\n  submitter on chain  ${deployedSubmitter} ${matches ? '(matches)' : '(MISMATCH)'}`);

console.log('\nNext: put this in .env, then set BLOCKCHAIN_ENABLED=true\n');
console.log(`  BLOCKCHAIN_CONTRACT_ADDRESS=${address}\n`);

provider.destroy();
