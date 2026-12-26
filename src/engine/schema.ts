import { z } from 'zod';
import { CAPABILITY_CLUSTERS } from './ontology';

/**
 * Capability Unit: Атомарная единица компетенции.
 */
export const CapabilityUnitSchema = z.object({
  action: z.string(),
  object: z.string(),
  context: z.string(),
  cluster: z.string(), // Dynamic cluster from DB
  confidence: z.number().min(0).max(1).default(1.0),
  reasoning: z.string().optional(), // Why this cluster?
  metadata: z.record(z.any()).optional(), // Extra AI data
  embedding: z.array(z.number()).optional() 
});

export const ArtifactEvidenceSchema = z.object({
  type: z.string(),
  description: z.string(),
  outcome: z.string().optional()
});

/**
 * Unified Capability Profile (SSOT)
 */
export const CapabilityProfileSchema = z.object({
  specialty_title: z.string(),
  domain: z.string().default("General"), // Для быстрой фильтрации
  capabilities: z.array(CapabilityUnitSchema).default([]),
  evidence: z.array(ArtifactEvidenceSchema).default([]),
  analysis: z.object({
    seniority_level: z.enum(['entry', 'junior', 'middle', 'senior', 'lead']).default('middle'),
    domain_knowledge: z.array(z.string()).default([])
  }).default({ seniority_level: 'middle', domain_knowledge: [] })
});

export type CapabilityProfile = z.infer<typeof CapabilityProfileSchema>;
export type CapabilityUnit = z.infer<typeof CapabilityUnitSchema>;
