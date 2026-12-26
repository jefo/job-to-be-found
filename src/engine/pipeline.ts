import { IngestionPipeline, Document, Settings } from "llamaindex";
import { OpenAI } from "@llamaindex/openai";
import { CapabilityGraphExtractor } from "./extractor";
import { GraphStore } from "./graph-store";
import { CapabilityProfile, CapabilityProfileSchema } from "./schema";

/**
 * CapabilityPipeline оркеструет загрузку через IngestionPipeline LlamaIndex.
 */
export class CapabilityPipeline {
	private pipeline: IngestionPipeline;

	constructor(
		private graphStore: GraphStore,
		apiKey: string,
	) {
		Settings.llm = new OpenAI({
			model: process.env.LLM_MODEL || "deepseek-chat",
			apiKey: apiKey,
			// @ts-ignore
			baseURL: process.env.LLM_API_URL || "https://api.deepseek.com/v1",
		});

		const extractor = new CapabilityGraphExtractor();

		this.pipeline = new IngestionPipeline({
			transformations: [extractor.getTransform() as any],
		});
	}

	async processCandidate(id: string, text: string) {
		console.log(`[Pipeline] Ingesting Candidate: ${id}`);
		const doc = new Document({ text, id_: id });
		const nodes = await this.pipeline.run({ documents: [doc] });
		return this.mapMetadataToProfile(nodes[0]?.metadata ?? {});
	}

	async processVacancy(id: string, text: string) {
		console.log(`[Pipeline] Ingesting Vacancy: ${id}`);
		const doc = new Document({ text, id_: id });
		const nodes = await this.pipeline.run({ documents: [doc] });

		const profile = this.mapMetadataToProfile(nodes[0].metadata);
		await this.graphStore.addVacancy(id, profile, text);
		return profile;
	}

	private mapMetadataToProfile(metadata: any): CapabilityProfile {
		try {
			return CapabilityProfileSchema.parse({
				specialty_title: metadata.specialty || "Unknown",
				capabilities: this.safeJsonParse(metadata.capabilities, []),
				evidence: this.safeJsonParse(metadata.artifacts, []),
				analysis: {
					seniority_level: metadata.seniority || "middle",
					domain_knowledge: this.safeJsonParse(metadata.domain_knowledge, []),
				},
			});
		} catch (e) {
			console.error(
				"[Pipeline] Mapping failed for metadata, returning empty profile:",
				e,
			);
			return {
				specialty_title: "Unknown",
				domain: "General",
				capabilities: [],
				evidence: [],
				analysis: { seniority_level: "middle" as const, domain_knowledge: [] },
			};
		}
	}

	private safeJsonParse(data: any, fallback: any) {
		if (!data || typeof data !== "string") return fallback;
		try {
			return JSON.parse(data);
		} catch (e) {
			return fallback;
		}
	}
}
