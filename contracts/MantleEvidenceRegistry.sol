// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * MantleEvidenceRegistry — on-chain anchor for audit evidence.
 *
 * The auditor seals each audit into an evidence packet and publishes the
 * packet's SHA-256 here. Anyone can recompute the hash from the published
 * packet JSON and match it against the EvidencePublished event — that is the
 * "proof-carrying" guarantee: the on-chain record proves which exact audit
 * result was produced, at which block, by whom.
 */
contract MantleEvidenceRegistry {
    struct Publication {
        address publisher;
        bytes32 evidenceHash;
        string track;
        string agentId;
        string uri;
        string gate;
        uint256 chainId;
        uint256 blockNumber;
    }

    mapping(bytes32 => Publication) public publications;

    event EvidencePublished(
        bytes32 indexed proofId,
        bytes32 indexed evidenceHash,
        string track,
        string agentId,
        string uri,
        string gate
    );

    function publishEvidence(
        bytes32 evidenceHash,
        string calldata track,
        string calldata agentId,
        string calldata uri,
        string calldata gate
    ) external returns (bytes32 proofId) {
        require(evidenceHash != bytes32(0), "empty evidence hash");
        require(bytes(track).length > 0, "empty track");
        require(bytes(agentId).length > 0, "empty agent id");

        proofId = keccak256(
            abi.encodePacked(
                evidenceHash,
                track,
                agentId,
                uri,
                gate,
                msg.sender,
                block.chainid,
                block.number
            )
        );
        publications[proofId] = Publication({
            publisher: msg.sender,
            evidenceHash: evidenceHash,
            track: track,
            agentId: agentId,
            uri: uri,
            gate: gate,
            chainId: block.chainid,
            blockNumber: block.number
        });

        emit EvidencePublished(proofId, evidenceHash, track, agentId, uri, gate);
    }
}
