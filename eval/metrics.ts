/**
 * Pure ranking metrics. No I/O, no embeddings — easy to test.
 */

export type CandidateMetrics = {
  /** Fraction of the top-k positions occupied by relevant vacancies. */
  precisionAtK: number;
  /** Fraction of relevant vacancies found in the top-k. */
  recallAtK: number;
  /** Reciprocal rank of the first relevant vacancy (0 if none in the list). */
  mrr: number;
};

export function precisionAtK(
  rankedIds: string[],
  relevantIds: Set<string>,
  k: number,
): number {
  if (k <= 0) return 0;
  const top = rankedIds.slice(0, k);
  const hits = top.filter((id) => relevantIds.has(id)).length;
  return hits / k;
}

export function recallAtK(
  rankedIds: string[],
  relevantIds: Set<string>,
  k: number,
): number {
  if (relevantIds.size === 0 || k <= 0) return 0;
  const top = rankedIds.slice(0, k);
  const hits = top.filter((id) => relevantIds.has(id)).length;
  return hits / relevantIds.size;
}

export function reciprocalRank(rankedIds: string[], relevantIds: Set<string>): number {
  const index = rankedIds.findIndex((id) => relevantIds.has(id));
  return index === -1 ? 0 : 1 / (index + 1);
}

export function candidateMetrics(
  rankedIds: string[],
  relevantIds: string[],
  k: number,
): CandidateMetrics {
  const relevant = new Set(relevantIds);
  return {
    precisionAtK: precisionAtK(rankedIds, relevant, k),
    recallAtK: recallAtK(rankedIds, relevant, k),
    mrr: reciprocalRank(rankedIds, relevant),
  };
}

export function averageMetrics(list: CandidateMetrics[]): CandidateMetrics {
  if (list.length === 0) return { precisionAtK: 0, recallAtK: 0, mrr: 0 };
  const sum = list.reduce(
    (acc, item) => ({
      precisionAtK: acc.precisionAtK + item.precisionAtK,
      recallAtK: acc.recallAtK + item.recallAtK,
      mrr: acc.mrr + item.mrr,
    }),
    { precisionAtK: 0, recallAtK: 0, mrr: 0 },
  );
  return {
    precisionAtK: sum.precisionAtK / list.length,
    recallAtK: sum.recallAtK / list.length,
    mrr: sum.mrr / list.length,
  };
}
