import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import "dotenv/config";
import { CapabilityMatcher } from "../src/engine/matcher";
import { embeddingsService } from "../src/infra/local-embeddings.service";
import type { CapabilityProfile } from "../src/engine/schema";
import { validateDataset, type EvalDataset, type EvalDomain } from "./dataset";
import { averageMetrics, candidateMetrics, type CandidateMetrics } from "./metrics";

const DEFAULT_DATASET = "eval/datasets/starter.json";

type Args = {
  dataset: string;
  k: number;
  out?: string;
};

type CandidateReport = {
  id: string;
  domain: string;
  supported: boolean;
  metrics: CandidateMetrics;
  ranked: Array<{
    rank: number;
    vacancyId: string;
    title?: string;
    score: number;
    relevant: boolean;
  }>;
};

function parseArgs(argv: string[]): Args {
  let dataset = DEFAULT_DATASET;
  let k = 3;
  let out: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dataset") {
      const value = argv[++i];
      if (!value) throw new Error("--dataset needs a path");
      dataset = value;
    } else if (arg === "--k") {
      const value = Number(argv[++i]);
      if (!Number.isInteger(value) || value <= 0) {
        throw new Error("--k must be a positive integer");
      }
      k = value;
    } else if (arg === "--out") {
      const value = argv[++i];
      if (!value) throw new Error("--out needs a path");
      out = value;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { dataset, k, out };
}

function loadDataset(filePath: string): EvalDataset {
  const absolute = path.resolve(process.cwd(), filePath);
  const raw = JSON.parse(fs.readFileSync(absolute, "utf8"));
  return validateDataset(raw);
}

function getCommit(): string | null {
  try {
    return execSync("git rev-parse HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

/**
 * Pre-calculate embeddings once per unique capability, like ingestion does.
 * The matcher then works with ready vectors instead of embedding on every
 * candidate × vacancy call.
 */
async function precomputeEmbeddings(
  profiles: CapabilityProfile[],
): Promise<CapabilityProfile[]> {
  const cache = new Map<string, number[]>();

  const embed = async (text: string): Promise<number[]> => {
    const cached = cache.get(text);
    if (cached) return cached;
    const vector = await embeddingsService.getEmbedding(text);
    cache.set(text, vector);
    return vector;
  };

  const result: CapabilityProfile[] = [];
  for (const profile of profiles) {
    const capabilities = [];
    for (const cap of profile.capabilities) {
      if (cap.embedding) {
        capabilities.push(cap);
        continue;
      }
      const semanticString = `${cap.action} ${cap.object} in context of ${cap.context}`;
      capabilities.push({ ...cap, embedding: await embed(semanticString) });
    }
    result.push({ ...profile, capabilities });
  }
  return result;
}

function formatTable(rows: Array<{ label: string; metrics: CandidateMetrics }>): string {
  const header = "group".padEnd(26) + "P@k".padStart(8) + "R@k".padStart(8) + "MRR".padStart(8);
  const lines = rows.map(
    ({ label, metrics }) =>
      label.padEnd(26) +
      metrics.precisionAtK.toFixed(2).padStart(8) +
      metrics.recallAtK.toFixed(2).padStart(8) +
      metrics.mrr.toFixed(2).padStart(8),
  );
  return [header, "-".repeat(header.length), ...lines].join("\n");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dataset = loadDataset(args.dataset);

  const matcher = new CapabilityMatcher();
  const domains = new Map<string, EvalDomain>(
    dataset.domains.map((domain) => [domain.id, domain]),
  );

  const candidates = await precomputeEmbeddings(
    dataset.candidates.map((candidate) => candidate.profile),
  );
  const vacancies = await precomputeEmbeddings(
    dataset.vacancies.map((vacancy) => vacancy.profile),
  );

  const reports: CandidateReport[] = [];

  for (let ci = 0; ci < dataset.candidates.length; ci++) {
    const candidate = dataset.candidates[ci];
    const profile = candidates[ci];
    const relevant = new Set(candidate.relevant);

    const scored = [];
    for (let vi = 0; vi < dataset.vacancies.length; vi++) {
      const vacancy = dataset.vacancies[vi];
      const match = await matcher.match(profile, vacancies[vi]);
      scored.push({ vacancy, score: match.totalScore });
    }

    scored.sort(
      (a, b) => b.score - a.score || a.vacancy.id.localeCompare(b.vacancy.id),
    );

    const rankedIds = scored.map((item) => item.vacancy.id);
    const metrics = candidateMetrics(rankedIds, candidate.relevant, args.k);
    const domain = domains.get(candidate.domain)!;

    reports.push({
      id: candidate.id,
      domain: candidate.domain,
      supported: domain.supported,
      metrics,
      ranked: scored.map((item, index) => ({
        rank: index + 1,
        vacancyId: item.vacancy.id,
        title: item.vacancy.title,
        score: Number(item.score.toFixed(4)),
        relevant: relevant.has(item.vacancy.id),
      })),
    });
  }

  const supportedReports = reports.filter((report) => report.supported);
  const uncoveredReports = reports.filter((report) => !report.supported);
  const byDomain: Record<string, CandidateMetrics> = {};
  for (const domain of dataset.domains) {
    const inDomain = reports.filter((report) => report.domain === domain.id);
    if (inDomain.length > 0) {
      byDomain[domain.id] = averageMetrics(inDomain.map((report) => report.metrics));
    }
  }

  const summary = {
    overall: averageMetrics(reports.map((report) => report.metrics)),
    supported: averageMetrics(supportedReports.map((report) => report.metrics)),
    uncovered: averageMetrics(uncoveredReports.map((report) => report.metrics)),
    byDomain,
  };

  const output = {
    dataset: {
      path: args.dataset,
      version: dataset.version,
      description: dataset.description,
      candidates: dataset.candidates.length,
      vacancies: dataset.vacancies.length,
    },
    config: {
      k: args.k,
      embeddingModel: "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
      matcher: "CapabilityMatcher V2",
    },
    generatedAt: new Date().toISOString(),
    commit: getCommit(),
    candidates: reports,
    summary,
  };

  console.log("=== Job To Be Found eval ===");
  console.log(
    `dataset: ${args.dataset} (v${dataset.version}) · k=${args.k} · ` +
      `${dataset.candidates.length} candidates × ${dataset.vacancies.length} vacancies`,
  );
  console.log("");
  console.log(
    formatTable([
      ...reports.map((report) => ({
        label: `${report.id} [${report.domain}]`,
        metrics: report.metrics,
      })),
      { label: "overall", metrics: summary.overall },
      { label: "supported", metrics: summary.supported },
      { label: "uncovered", metrics: summary.uncovered },
    ]),
  );

  if (args.out) {
    const outPath = path.resolve(process.cwd(), args.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(output, null, 2)}\n`);
    console.log(`\nSaved: ${args.out}`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
