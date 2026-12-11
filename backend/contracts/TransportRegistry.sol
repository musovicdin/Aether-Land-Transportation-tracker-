// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * Aether — tamper-evidence registry for transport events.
 *
 * This contract stores HASHES ONLY. No transport details, no cargo, no
 * coordinates, no driver or company information ever reaches it. Both
 * identifiers arrive pre-hashed and salted with the owning company id, so two
 * tenants' records are unlinkable on chain and nothing here can be traced back
 * to a real transport without the off-chain database.
 *
 * What it proves: that a given 32-byte digest existed, publicly, at the block
 * timestamp recorded below. Combined with the off-chain record it shows that
 * record has not been altered since. It does NOT prove the real-world event
 * happened — only that nobody has quietly rewritten the account of it.
 *
 * Deliberately small. No upgradeability, no pausing, no batching, no access
 * control beyond a single authorised submitter: a contract that can be changed
 * after the fact undermines the only thing this one is for.
 */
contract TransportRegistry {
    struct Anchor {
        bytes32 transportRef;
        bytes32 eventHash;
        /** The block's own timestamp. 0 means "never anchored". */
        uint64 anchoredAt;
    }

    /**
     * The only address allowed to write, set once at deployment.
     *
     * Immutable on purpose. There is no key rotation and none is needed: if the
     * backend wallet is ever lost, every existing anchor stays verifiable —
     * verification is a read, and each database row records the contract
     * address it was written to. Recovery is to deploy a fresh registry and
     * point new anchors at it, which leaves history intact.
     */
    address public immutable submitter;

    mapping(bytes32 => Anchor) private anchors;

    event EventAnchored(
        bytes32 indexed eventRef,
        bytes32 indexed transportRef,
        bytes32 eventHash,
        uint256 anchoredAt
    );

    error NotSubmitter();
    error AlreadyAnchored();
    error EmptyHash();

    constructor() {
        submitter = msg.sender;
    }

    /**
     * Records one event digest. Reverts rather than overwriting.
     *
     * An anchor is a claim that cannot be withdrawn — allowing a second write
     * to the same reference would let the holder of the key silently replace
     * one, which is the exact attack this contract is supposed to make visible.
     */
    function anchorEvent(bytes32 eventRef, bytes32 transportRef, bytes32 eventHash) external {
        if (msg.sender != submitter) revert NotSubmitter();
        if (eventHash == bytes32(0)) revert EmptyHash();
        if (anchors[eventRef].anchoredAt != 0) revert AlreadyAnchored();

        anchors[eventRef] = Anchor(transportRef, eventHash, uint64(block.timestamp));

        emit EventAnchored(eventRef, transportRef, eventHash, block.timestamp);
    }

    /** Anyone may read. An audit trail nobody can check is not an audit trail. */
    function getAnchor(bytes32 eventRef)
        external
        view
        returns (bytes32 transportRef, bytes32 eventHash, uint64 anchoredAt)
    {
        Anchor memory anchor = anchors[eventRef];

        return (anchor.transportRef, anchor.eventHash, anchor.anchoredAt);
    }
}
