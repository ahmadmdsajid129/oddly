/**
 * @file merkle-integrity.ts
 * @package @oddly/shared
 *
 * EF-02: Match Integrity Receipt (Merkle tree over canonical sorted pairs).
 * D14 Honest Wording: Proves published pairings were not altered after 07:00 IST;
 * does NOT prove the matching algorithm is fair.
 */

import crypto from "node:crypto";

export interface CanonicalMatchPair {
  dropDate: string;
  laneSlug: string;
  playerA: string;
  playerB: string;
  similarity: number;
}

export interface MerkleProofStep {
  position: "left" | "right";
  hash: string;
}

function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

function hashPairNodes(left: string, right: string): string {
  return sha256Hex(`node:${left}:${right}`);
}

export function hashCanonicalMatchPair(pair: CanonicalMatchPair): string {
  const [p1, p2] = [pair.playerA, pair.playerB].sort();
  const sim = Number(pair.similarity.toFixed(6));
  return sha256Hex(`pair:${pair.dropDate}:${pair.laneSlug}:${p1}:${p2}:${sim}`);
}

export function buildMatchMerkleTree(pairs: CanonicalMatchPair[]) {
  const canonicalSorted = [...pairs].sort((a, b) => {
    const ha = hashCanonicalMatchPair(a);
    const hb = hashCanonicalMatchPair(b);
    return ha.localeCompare(hb);
  });

  if (canonicalSorted.length === 0) {
    const emptyRoot = sha256Hex("empty-merkle-root");
    return {
      rootHash: emptyRoot,
      shortHash: emptyRoot.slice(0, 8),
      leaves: [] as string[],
      getProof: () => [] as MerkleProofStep[],
    };
  }

  const leaves = canonicalSorted.map(hashCanonicalMatchPair);
  const layers: string[][] = [leaves];

  let current = leaves;
  while (current.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const right = current[i + 1] ?? left;
      next.push(hashPairNodes(left, right));
    }
    layers.push(next);
    current = next;
  }

  const rootHash = current[0];

  const getProof = (leafIndex: number): MerkleProofStep[] => {
    if (leafIndex < 0 || leafIndex >= leaves.length) return [];
    const proof: MerkleProofStep[] = [];
    let idx = leafIndex;
    for (let layerIdx = 0; layerIdx < layers.length - 1; layerIdx++) {
      const layer = layers[layerIdx];
      const isRight = idx % 2 === 1;
      const siblingIdx = isRight ? idx - 1 : idx + 1;
      const siblingHash = layer[siblingIdx] ?? layer[idx];
      proof.push({
        position: isRight ? "left" : "right",
        hash: siblingHash,
      });
      idx = Math.floor(idx / 2);
    }
    return proof;
  };

  return {
    rootHash,
    shortHash: rootHash.slice(0, 8),
    leaves,
    getProof,
  };
}

export function verifyMatchMerkleProof(
  pair: CanonicalMatchPair,
  proof: MerkleProofStep[],
  expectedRootHash: string
): boolean {
  let acc = hashCanonicalMatchPair(pair);
  for (const step of proof) {
    acc =
      step.position === "left"
        ? hashPairNodes(step.hash, acc)
        : hashPairNodes(acc, step.hash);
  }
  return acc === expectedRootHash;
}

