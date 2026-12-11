import { Contract, JsonRpcProvider, Wallet } from 'ethers';

import { env } from '../env.js';

export const TRANSPORT_REGISTRY_ABI = [
  'function submitter() view returns (address)',
  'function anchorEvent(bytes32 eventRef, bytes32 transportRef, bytes32 eventHash)',
  'function getAnchor(bytes32 eventRef) view returns (bytes32 transportRef, bytes32 eventHash, uint64 anchoredAt)',
  'event EventAnchored(bytes32 indexed eventRef, bytes32 indexed transportRef, bytes32 eventHash, uint256 anchoredAt)',
  'error NotSubmitter()',
  'error AlreadyAnchored()',
  'error EmptyHash()',
];

export function revertName(error: unknown): string | null {
  const revert = (error as { revert?: { name?: string } | null }).revert;

  return revert?.name ?? null;
}

export function safeChainError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);

  return raw.replace(/https?:\/\/\S+/g, '[rpc endpoint]').slice(0, 500);
}

export type ChainCredentials = {
  provider: JsonRpcProvider;
  wallet: Wallet;
};

export function chainCredentials(): ChainCredentials | null {
  const { BLOCKCHAIN_RPC_URL, BLOCKCHAIN_PRIVATE_KEY } = env;

  if (!BLOCKCHAIN_RPC_URL || !BLOCKCHAIN_PRIVATE_KEY) return null;

  const provider = new JsonRpcProvider(BLOCKCHAIN_RPC_URL);

  return { provider, wallet: new Wallet(BLOCKCHAIN_PRIVATE_KEY, provider) };
}

export function registryContract(address: string, runner: Wallet | JsonRpcProvider): Contract {
  return new Contract(address, TRANSPORT_REGISTRY_ABI, runner);
}

export type Registry = ChainCredentials & {
  contract: Contract;
  address: string;
};

export function buildRegistry(): Registry | null {
  const credentials = chainCredentials();
  const address = env.BLOCKCHAIN_CONTRACT_ADDRESS;

  if (!credentials || !address) return null;

  return {
    ...credentials,
    address,
    contract: registryContract(address, credentials.wallet),
  };
}

export async function assertExpectedChain(provider: JsonRpcProvider): Promise<number> {
  const { chainId } = await provider.getNetwork();
  const actual = Number(chainId);

  if (actual !== env.BLOCKCHAIN_CHAIN_ID) {
    throw new Error(
      `RPC endpoint is chain ${actual}, but BLOCKCHAIN_CHAIN_ID is ${env.BLOCKCHAIN_CHAIN_ID}. ` +
        'Refusing to submit — check that the endpoint is Sepolia.',
    );
  }

  return actual;
}
