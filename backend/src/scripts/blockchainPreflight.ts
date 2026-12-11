import { JsonRpcProvider, Wallet, formatEther } from 'ethers';

import { env } from '../env.js';

const SEPOLIA = 11155111;

function line(label: string, value: string): void {
  console.log(`  ${label.padEnd(22)} ${value}`);
}

const { BLOCKCHAIN_ENABLED, BLOCKCHAIN_RPC_URL, BLOCKCHAIN_CHAIN_ID } = env;
const { BLOCKCHAIN_PRIVATE_KEY, BLOCKCHAIN_CONTRACT_ADDRESS } = env;

console.log('\nConfiguration');
line('enabled', String(BLOCKCHAIN_ENABLED));
line('rpc url', BLOCKCHAIN_RPC_URL ? 'set' : 'NOT SET');
line('expected chain id', String(BLOCKCHAIN_CHAIN_ID));
line('private key', BLOCKCHAIN_PRIVATE_KEY ? 'set and well-formed' : 'NOT SET');
line('contract address', BLOCKCHAIN_CONTRACT_ADDRESS ?? 'not deployed yet');

console.log('\nWallet');

if (!BLOCKCHAIN_PRIVATE_KEY) {
  line('address', 'unavailable — no key set');
} else {
  line('address', new Wallet(BLOCKCHAIN_PRIVATE_KEY).address);
}

console.log('\nNetwork');

if (!BLOCKCHAIN_RPC_URL) {
  line('rpc', 'unavailable — no url set');
} else {
  const provider = new JsonRpcProvider(BLOCKCHAIN_RPC_URL);

  try {
    const { chainId } = await provider.getNetwork();
    const actual = Number(chainId);

    line('rpc chain id', `${actual} ${describeChain(actual)}`);
    line('latest block', String(await provider.getBlockNumber()));

    if (BLOCKCHAIN_PRIVATE_KEY) {
      const address = new Wallet(BLOCKCHAIN_PRIVATE_KEY).address;
      const balance = await provider.getBalance(address);

      line(
        'balance',
        `${formatEther(balance)} ETH${balance === 0n ? '  <- fund it from a Sepolia faucet' : ''}`,
      );
    }
  } catch (error) {
    line('rpc', `UNREACHABLE (${(error as Error).name})`);
  } finally {
    provider.destroy();
  }
}

function describeChain(actual: number): string {
  if (actual === SEPOLIA) return '(Sepolia — correct)';
  if (actual === 1) return '(MAINNET — wrong, this would spend real ETH)';

  return '(not Sepolia)';
}

console.log('');
