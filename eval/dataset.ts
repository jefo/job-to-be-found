import { z } from "zod";
import { CapabilityProfileSchema } from "../src/engine/schema";

/**
 * Eval dataset schema.
 *
 * Everything is a CapabilityProfile that was already extracted (by LLM or
 * written by hand). This isolates matcher quality from extraction quality:
 * one variable at a time.
 */
export const EvalDomainSchema = z.object({
  id: z.string().min(1),
  supported: z.boolean(),
  description: z.string().optional(),
});

export const EvalCandidateSchema = z.object({
  id: z.string().min(1),
  domain: z.string().min(1),
  title: z.string().optional(),
  profile: CapabilityProfileSchema,
  /** Vacancy ids that a human annotator marked as relevant for this candidate. */
  relevant: z.array(z.string().min(1)).min(1),
});

export const EvalVacancySchema = z.object({
  id: z.string().min(1),
  domain: z.string().min(1),
  title: z.string().optional(),
  profile: CapabilityProfileSchema,
});

export const EvalDatasetSchema = z.object({
  version: z.string().min(1),
  description: z.string().optional(),
  domains: z.array(EvalDomainSchema).min(1),
  candidates: z.array(EvalCandidateSchema).min(1),
  vacancies: z.array(EvalVacancySchema).min(1),
});

export type EvalDomain = z.infer<typeof EvalDomainSchema>;
export type EvalCandidate = z.infer<typeof EvalCandidateSchema>;
export type EvalVacancy = z.infer<typeof EvalVacancySchema>;
export type EvalDataset = z.infer<typeof EvalDatasetSchema>;

export function validateDataset(input: unknown): EvalDataset {
  const dataset = EvalDatasetSchema.parse(input);

  const domainIds = new Set(dataset.domains.map((domain) => domain.id));
  const vacancyIds = new Set(dataset.vacancies.map((vacancy) => vacancy.id));

  if (vacancyIds.size !== dataset.vacancies.length) {
    throw new Error("Vacancy ids must be unique");
  }

  for (const candidate of dataset.candidates) {
    if (!domainIds.has(candidate.domain)) {
      throw new Error(
        `Candidate ${candidate.id} references unknown domain ${candidate.domain}`,
      );
    }
    for (const id of candidate.relevant) {
      if (!vacancyIds.has(id)) {
        throw new Error(
          `Candidate ${candidate.id} references unknown vacancy ${id}`,
        );
      }
    }
  }

  for (const vacancy of dataset.vacancies) {
    if (!domainIds.has(vacancy.domain)) {
      throw new Error(
        `Vacancy ${vacancy.id} references unknown domain ${vacancy.domain}`,
      );
    }
  }

  return dataset;
}
