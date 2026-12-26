import assert from "node:assert/strict";
import {
  averageMetrics,
  candidateMetrics,
  precisionAtK,
  recallAtK,
  reciprocalRank,
} from "./metrics";

const relevant = new Set(["vac_a", "vac_b"]);

assert.equal(precisionAtK(["vac_a", "vac_x", "vac_b"], relevant, 2), 0.5);
assert.equal(precisionAtK(["vac_x", "vac_y"], relevant, 2), 0);
assert.equal(precisionAtK([], relevant, 3), 0);

assert.equal(recallAtK(["vac_a", "vac_x", "vac_b"], relevant, 3), 1);
assert.equal(recallAtK(["vac_a", "vac_x", "vac_b"], relevant, 2), 0.5);

assert.equal(reciprocalRank(["vac_x", "vac_b", "vac_a"], relevant), 0.5);
assert.equal(reciprocalRank(["vac_x", "vac_y"], relevant), 0);

const metrics = candidateMetrics(["vac_a", "vac_x", "vac_b"], ["vac_a", "vac_b"], 2);
assert.deepEqual(metrics, { precisionAtK: 0.5, recallAtK: 0.5, mrr: 1 });

const avg = averageMetrics([metrics, { precisionAtK: 0, recallAtK: 0, mrr: 0.5 }]);
assert.deepEqual(avg, { precisionAtK: 0.25, recallAtK: 0.25, mrr: 0.75 });
assert.deepEqual(averageMetrics([]), { precisionAtK: 0, recallAtK: 0, mrr: 0 });

console.log("✅ eval metrics selftest passed");
