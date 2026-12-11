import { Op, literal } from 'sequelize';

import { AppError } from '../lib/errors.js';
import {
  ANCHOR_PAYLOAD_VERSION,
  canonicalEventPayload,
  eventHash,
  eventRef,
  transportRef,
} from '../lib/canonicalEvent.js';
import {
  assertExpectedChain,
  buildRegistry,
  revertName,
  safeChainError,
  type Registry,
} from '../lib/transportRegistry.js';
import { env } from '../env.js';
import { BlockchainAnchor, type AnchorStatus } from '../models/blockchainAnchor.js';
import { Transport } from '../models/transport.js';
import { TransportEvent, type TransportEventType } from '../models/transportEvent.js';

export const ANCHORED_EVENT_TYPES: readonly TransportEventType[] = [
  'cancelled',
  'departed',
  'arrived',
  'stop_completed',
  'loading_completed',
  'unloading_completed',
  'delay_reported',
  'delay_cleared',
  'exception_reported',
  'exception_resolved',
];

const TERMINAL_STATUS_CLAUSE =
  "(event_type = 'status_changed' AND metadata->>'toStatus' IN ('completed', 'cancelled'))";

const QUEUE_LIMIT = 25;
const SUBMIT_LIMIT = 4;
const CONFIRM_LIMIT = 10;

const MAX_ATTEMPTS = 5;

const TICK_MS = 20_000;

async function queueUnanchoredEvents(): Promise<number> {
  const events = await TransportEvent.findAll({
    where: {
      [Op.or]: [
        { eventType: { [Op.in]: ANCHORED_EVENT_TYPES } },
        literal(TERMINAL_STATUS_CLAUSE),
      ],
      id: {
        [Op.notIn]: literal('(SELECT transport_event_id FROM blockchain_anchors)'),
      },
    },
    order: [['createdAt', 'ASC']],
    limit: QUEUE_LIMIT,
  });

  if (events.length === 0) return 0;

  await BlockchainAnchor.bulkCreate(
    events.map((event) => ({
      companyId: event.companyId,
      transportId: event.transportId,
      transportEventId: event.id,
      payloadVersion: ANCHOR_PAYLOAD_VERSION,
      eventHash: eventHash(event),
      transportRef: transportRef(event.companyId, event.transportId),
      eventRef: eventRef(event.companyId, event.id),
      status: 'pending' as AnchorStatus,
    })),
    { ignoreDuplicates: true },
  );

  return events.length;
}

async function reconcileAlreadyAnchored(
  registry: Registry,
  anchor: BlockchainAnchor,
): Promise<void> {
  const [, onChainHash, anchoredAt] = await readOnChain(registry, anchor.eventRef);

  if (onChainHash !== anchor.eventHash) {
    await anchor.update({
      status: 'failed',
      lastError:
        'The chain already holds a different digest for this event reference. ' +
        'This anchor was not written by this database.',
    });

    return;
  }

  await anchor.update({
    status: 'confirmed',
    chainId: env.BLOCKCHAIN_CHAIN_ID,
    contractAddress: registry.address,
    blockTimestamp: anchoredAt,
    confirmedAt: new Date(),
    lastError: 'Recovered from chain: the transaction hash was lost before it could be stored.',
  });
}

async function submitAnchor(registry: Registry, anchor: BlockchainAnchor): Promise<void> {
  await anchor.update({ attempts: anchor.attempts + 1 });

  try {
    const anchorEvent = registry.contract.getFunction('anchorEvent');
    const tx = await anchorEvent(anchor.eventRef, anchor.transportRef, anchor.eventHash);

    await anchor.update({
      status: 'submitted',
      txHash: tx.hash,
      chainId: env.BLOCKCHAIN_CHAIN_ID,
      contractAddress: registry.address,
      submittedAt: new Date(),
      lastError: null,
    });
  } catch (error) {
    if (revertName(error) === 'AlreadyAnchored') {
      await reconcileAlreadyAnchored(registry, anchor);

      return;
    }

    await recordFailure(anchor, error);
  }
}

async function confirmAnchor(registry: Registry, anchor: BlockchainAnchor): Promise<void> {
  if (!anchor.txHash) return;

  try {
    const receipt = await registry.provider.getTransactionReceipt(anchor.txHash);

    if (!receipt) return;

    if (receipt.status === 0) {
      await anchor.update({
        status: anchor.attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
        txHash: null,
        lastError: 'The transaction was mined but reverted.',
      });

      return;
    }

    const block = await registry.provider.getBlock(receipt.blockNumber);

    await anchor.update({
      status: 'confirmed',
      blockNumber: String(receipt.blockNumber),
      blockTimestamp: block ? new Date(block.timestamp * 1000) : null,
      confirmedAt: new Date(),
      lastError: null,
    });
  } catch (error) {
    await recordFailure(anchor, error);
  }
}

async function recordFailure(anchor: BlockchainAnchor, error: unknown): Promise<void> {
  const exhausted = anchor.attempts >= MAX_ATTEMPTS;

  await anchor.update({
    status: exhausted ? 'failed' : 'pending',
    lastError: safeChainError(error),
  });
}

export type AnchorCycleResult = {
  queued: number;
  submitted: number;
  confirmed: number;
};

export async function runAnchorCycle(): Promise<AnchorCycleResult> {
  const registry = buildRegistry();

  if (!registry) {
    throw new AppError(503, 'Blockchain anchoring is not configured.');
  }

  await assertExpectedChain(registry.provider);

  const queued = await queueUnanchoredEvents();

  const pending = await BlockchainAnchor.findAll({
    where: { status: 'pending', attempts: { [Op.lt]: MAX_ATTEMPTS } },
    order: [['createdAt', 'ASC']],
    limit: SUBMIT_LIMIT,
  });

  for (const anchor of pending) {
    await submitAnchor(registry, anchor);
  }

  const submitted = await BlockchainAnchor.findAll({
    where: { status: 'submitted' },
    order: [['submittedAt', 'ASC']],
    limit: CONFIRM_LIMIT,
  });

  for (const anchor of submitted) {
    await confirmAnchor(registry, anchor);
  }

  return {
    queued,
    submitted: pending.filter((anchor) => anchor.status === 'submitted').length,
    confirmed: submitted.filter((anchor) => anchor.status === 'confirmed').length,
  };
}

export function startAnchorWorker(): void {
  if (!env.BLOCKCHAIN_ENABLED) {
    console.log('[anchor] disabled (BLOCKCHAIN_ENABLED is not true)');

    return;
  }

  let running = false;

  const tick = async (): Promise<void> => {
    if (running) return;
    running = true;

    try {
      const { queued, submitted, confirmed } = await runAnchorCycle();

      if (queued || submitted || confirmed) {
        console.log(`[anchor] queued ${queued}, submitted ${submitted}, confirmed ${confirmed}`);
      }
    } catch (error) {
      console.error(`[anchor] cycle failed: ${safeChainError(error)}`);
    } finally {
      running = false;
    }
  };

  console.log(`[anchor] enabled, sweeping every ${TICK_MS / 1000}s`);
  setInterval(tick, TICK_MS).unref();
  void tick();
}

export type AnchorView = {
  id: string;
  transportEventId: string;
  eventType: TransportEventType;
  occurredAt: string;
  status: AnchorStatus;
  payloadVersion: number;
  eventHash: string;
  eventRef: string;
  transportRef: string;
  chainId: number | null;
  contractAddress: string | null;
  txHash: string | null;
  blockNumber: string | null;
  blockTimestamp: string | null;
  attempts: number;
  lastError: string | null;
  explorerUrl: string | null;
};

const EXPLORERS: Record<number, string> = {
  1: 'https://etherscan.io',
  11155111: 'https://sepolia.etherscan.io',
};

function explorerUrl(anchor: BlockchainAnchor): string | null {
  if (!anchor.txHash || anchor.chainId === null) return null;

  const base = EXPLORERS[anchor.chainId];

  return base ? `${base}/tx/${anchor.txHash}` : null;
}

function toView(anchor: BlockchainAnchor): AnchorView {
  const { event } = anchor;

  return {
    id: anchor.id,
    transportEventId: anchor.transportEventId,
    eventType: event?.eventType ?? 'status_changed',
    occurredAt: event?.occurredAt.toISOString() ?? anchor.createdAt.toISOString(),
    status: anchor.status,
    payloadVersion: anchor.payloadVersion,
    eventHash: anchor.eventHash,
    eventRef: anchor.eventRef,
    transportRef: anchor.transportRef,
    chainId: anchor.chainId ?? null,
    contractAddress: anchor.contractAddress ?? null,
    txHash: anchor.txHash ?? null,
    blockNumber: anchor.blockNumber ?? null,
    blockTimestamp: anchor.blockTimestamp?.toISOString() ?? null,
    attempts: anchor.attempts,
    lastError: anchor.lastError ?? null,
    explorerUrl: explorerUrl(anchor),
  };
}

export async function listTransportAnchors(
  companyId: string,
  transportId: string,
): Promise<AnchorView[]> {
  const transport = await Transport.findOne({
    where: { id: transportId, companyId },
    attributes: ['id'],
  });

  if (!transport) throw new AppError(404, 'Transport not found');

  const anchors = await BlockchainAnchor.findAll({
    where: { companyId, transportId },
    include: [{ model: TransportEvent, as: 'event', required: true }],
    order: [
      [{ model: TransportEvent, as: 'event' }, 'occurredAt', 'DESC'],
      ['createdAt', 'DESC'],
    ],
  });

  return anchors.map(toView);
}

export type AnchorVerification = {
  anchor: AnchorView;
  payload: string;
  recomputedHash: string;
  databaseUnchanged: boolean;
  chainChecked: boolean;
  onChainHash: string | null;
  onChainAnchoredAt: string | null;
  verified: boolean;
  verdict: string;
};

async function readOnChain(
  registry: Registry,
  reference: string,
): Promise<[string, string, Date | null]> {
  const getAnchor = registry.contract.getFunction('getAnchor');
  const [onChainTransportRef, onChainHash, anchoredAt] = await getAnchor(reference);
  const seconds = Number(anchoredAt);

  return [onChainTransportRef, onChainHash, seconds === 0 ? null : new Date(seconds * 1000)];
}

export async function verifyAnchor(
  companyId: string,
  transportId: string,
  anchorId: string,
): Promise<AnchorVerification> {
  const anchor = await BlockchainAnchor.findOne({
    where: { id: anchorId, companyId, transportId },
    include: [{ model: TransportEvent, as: 'event', required: true }],
  });

  if (!anchor || !anchor.event) throw new AppError(404, 'Anchor not found');

  if (anchor.payloadVersion !== ANCHOR_PAYLOAD_VERSION) {
    throw new AppError(
      500,
      `This anchor was written under payload format v${anchor.payloadVersion}, ` +
        `which this build cannot derive (it knows v${ANCHOR_PAYLOAD_VERSION}).`,
    );
  }

  const payload = canonicalEventPayload(anchor.event);
  const recomputedHash = eventHash(anchor.event);
  const databaseUnchanged = recomputedHash === anchor.eventHash;

  const registry = buildRegistry();
  let chainChecked = false;
  let onChainHash: string | null = null;
  let onChainAnchoredAt: Date | null = null;

  if (registry && anchor.status === 'confirmed') {
    try {
      const [, hash, anchoredAt] = await readOnChain(registry, anchor.eventRef);

      chainChecked = true;
      onChainHash = anchoredAt === null ? null : hash;
      onChainAnchoredAt = anchoredAt;
    } catch {
      chainChecked = false;
    }
  }

  const verified = databaseUnchanged && chainChecked && onChainHash === recomputedHash;

  return {
    anchor: toView(anchor),
    payload,
    recomputedHash,
    databaseUnchanged,
    chainChecked,
    onChainHash,
    onChainAnchoredAt: onChainAnchoredAt?.toISOString() ?? null,
    verified,
    verdict: verdictFor({
      verified,
      databaseUnchanged,
      chainChecked,
      onChainHash,
      status: anchor.status,
    }),
  };
}

function verdictFor({
  verified,
  databaseUnchanged,
  chainChecked,
  onChainHash,
  status,
}: {
  verified: boolean;
  databaseUnchanged: boolean;
  chainChecked: boolean;
  onChainHash: string | null;
  status: AnchorStatus;
}): string {
  if (verified) {
    return (
      'Verified. This record is byte-for-byte what was published to the blockchain, ' +
      'so it has not been altered since. That does not independently prove the ' +
      'event itself took place.'
    );
  }

  if (!databaseUnchanged) {
    return (
      'MISMATCH. The stored record no longer produces the digest that was anchored, ' +
      'which means it was changed after anchoring. Compare it against the event history.'
    );
  }

  if (status !== 'confirmed') {
    return `Not yet proven: this anchor is ${status}. Only a confirmed anchor is evidence.`;
  }

  if (!chainChecked) {
    return (
      'Could not check. This record still matches the digest we published, but the ' +
      'blockchain was not reachable, so nothing was confirmed against it. This is a ' +
      'connection problem, not a failed verification.'
    );
  }

  if (onChainHash === null) {
    return 'The blockchain holds no anchor for this reference.';
  }

  return 'MISMATCH. The blockchain holds a different digest than the one recorded here.';
}
