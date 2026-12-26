import z from "zod";
import { CapabilityProfileSchema } from "../engine/schema";

/**
 * Vacancy Entity for DB and matching.
 */
export const VacancySchema = z.object({
  telegramId: z.string(), 
  rawText: z.string(),   
  data: CapabilityProfileSchema, // Normalized Capability Profile (V2)
  createdAt: z.date().default(() => new Date()),
});

export type Vacancy = z.infer<typeof VacancySchema>;

// Service contracts
export type saveVacancyFn = (v: Vacancy) => Promise<number>;

export type SearchResult = {
  vacancy: Vacancy;
  score: number; // Final weighted score
  coverage: number;
  gaps: Record<string, number>;
  reasons: string[];
  explainChain?: string[];
};
