import { Settings, TextNode, Metadata, BaseNode } from "llamaindex";
import { OpenAI } from "@llamaindex/openai";
import { CapabilityProfileSchema, CapabilityProfile } from "./schema";
import { getActiveClusters } from "../infra/postgres.repository";

/**
 * CapabilityGraphExtractor — фабрика для создания трансформации LlamaIndex.
 */
export class CapabilityGraphExtractor {
	private llm: OpenAI;

	constructor() {
		this.llm = Settings.llm as OpenAI;
	}

	public getTransform() {
		const transformFn = async (
			nodes: BaseNode<Metadata>[],
		): Promise<BaseNode<Metadata>[]> => {
      // Pre-load clusters once for all nodes in batch
      const dbClusters = await getActiveClusters();
      const clusterNames = dbClusters.map(c => c.name);
      const clusterDefs = dbClusters.map(c => `${c.name}: ${c.description}`).join("\n");

			for (const node of nodes) {
				if (!(node instanceof TextNode)) continue;

				const text = node.getContent();
				if (!text || text.length < 20) {
					this.setUnknownMetadata(node);
					continue;
				}

				console.log(
					`[LlamaIndex] Extracting capabilities with dynamic ontology: ${node.id_.substring(0, 8)}...`,
				);

				try {
					const profile = await this.extractProfile(text, clusterNames, clusterDefs);

					node.metadata = {
						...node.metadata,
						specialty: profile.specialty_title,
						capabilities: JSON.stringify(profile.capabilities),
						artifacts: JSON.stringify(profile.evidence || []),
						seniority: profile.analysis.seniority_level,
						domain_knowledge: JSON.stringify(profile.analysis.domain_knowledge),
					};
				} catch (e) {
					console.error(
						`[Extractor] Error on node ${node.id_}:`,
						(e as any).message,
					);
					this.setUnknownMetadata(node);
				}
			}
			return nodes;
		};

		(transformFn as any).id = "capability_graph_extractor";
		return transformFn;
	}

	private setUnknownMetadata(node: BaseNode<Metadata>) {
		node.metadata.specialty = "Unknown";
		node.metadata.capabilities = "[]";
		node.metadata.artifacts = "[]";
		node.metadata.seniority = "middle";
		node.metadata.domain_knowledge = "[]";
	}

	private async extractProfile(text: string, clusters: string[], definitions: string): Promise<CapabilityProfile> {
		const prompt = `
      You are an expert HR Capability Analyst. Decompose text into "Capability Units".
      
      ACTIVE ONTOLOGY CLUSTERS:
      ${definitions}
      
      CRITICAL RULE: 
      - If a capability involves Generative AI (Midjourney, ChatGPT, Runway, etc.), you MUST use an "ai_..." cluster.
      - Do NOT use "visual_composition" or "technical_problem_solving" for AI-driven tasks.
      - Use "needs_discovery" ONLY if it is truly a new domain (e.g. BioTech, Quantum).

      GUIDELINES:
      1. Action + Object + Context.
      2. Reasoning: Explain why you chose this specific cluster.
      3. Confidence: 0.0 to 1.0.

      STRUCTURE:
      {
        "specialty_title": "String",
        "capabilities": [
          {
            "action": "verb",
            "object": "target",
            "context": "domain",
            "cluster": "one of the clusters or 'needs_discovery'",
            "reasoning": "Explain your choice",
            "confidence": 0.95
          }
        ],
        "analysis": { "seniority_level": "middle", "domain_knowledge": [] }
      }

      TEXT:
      "${text}"
    `;

		const response = await this.llm.chat({
			messages: [
				{
					role: "system",
					content: "You are a professional entity extractor. Output strictly valid JSON. If you find something new, use 'needs_discovery'.",
				},
				{ role: "user", content: prompt },
			],
			// @ts-ignore
			responseFormat: { type: "json_object" },
		});

		const content = response.message.content as string;

		if (!content || content === "{}" || content === "null") {
			throw new Error("LLM returned empty or null response");
		}

		try {
			const parsed = JSON.parse(content);
			return CapabilityProfileSchema.parse(parsed);
		} catch (e) {
			console.error("[Extractor] Validation error:", (e as any).message);
			throw e;
		}
	}
}
