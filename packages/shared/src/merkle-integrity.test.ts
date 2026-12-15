import { describe, it, expect } from "vitest";
import {
  buildMatchMerkleTree,
  verifyMatchMerkleProof,
  type CanonicalMatchPair,
} from "./merkle-integrity.js";

describe("EF-02 [MATH][LAW] Match Integrity Merkle Tree", () => {
  const pairs: CanonicalMatchPair[] = [
    { dropDate: "2026-12-15", laneSlug: "everyday", playerA: "u1", playerB: "u2", similarity: 0.84 },
    { dropDate: "2026-12-15", laneSlug: "everyday", playerA: "u3", playerB: "u4", similarity: 0.72 },
    { dropDate: "2026-12-15", laneSlug: "everyday", playerA: "u5", playerB: "u6", similarity: 0.91 },
  ];

  it("recomputes the Merkle root and verifies an individual pair proof", () => {
    const tree1 = buildMatchMerkleTree(pairs);
    const tree2 = buildMatchMerkleTree([...pairs].reverse());
    expect(tree1.rootHash).toBe(tree2.rootHash);
    expect(tree1.shortHash).toHaveLength(8);

    const proof0 = tree1.getProof(0);
    // Find which canonical pair corresponds to leaf 0
    const matchingPair = pairs.find((p) =>
      verifyMatchMerkleProof(p, proof0, tree1.rootHash)
    );
    expect(matchingPair).toBeDefined();
  });

  it("fails verification when one pair is altered", () => {
    const tree = buildMatchMerkleTree(pairs);
    const proof0 = tree.getProof(0);
    const target = pairs.find((p) => verifyMatchMerkleProof(p, proof0, tree.rootHash))!;

    const tampered: CanonicalMatchPair = {
      ...target,
      similarity: target.similarity - 0.05,
    };
    expect(verifyMatchMerkleProof(tampered, proof0, tree.rootHash)).toBe(false);
  });
});

