import { OpenAI } from "@llamaindex/openai";
import { executeQuery, getActiveClusters } from "../infra/postgres.repository";

/**
 * SelfLearningEngine: The feedback loop that evolves the ontology.
 */
export class SelfLearningEngine {
  private llm: OpenAI;

  constructor(apiKey: string) {
    this.llm = new OpenAI({
      model: "deepseek-chat",
      apiKey: apiKey,
      // @ts-ignore
      baseURL: process.env.LLM_API_URL || "https://api.deepseek.com/v1",
    });
  }

  /**
   * Main learning cycle: Identify gaps and propose new clusters.
   */
  async runLearningCycle(): Promise<string[]> {
    console.log("[Learning] Starting ontology refinement cycle...");
    
    // 1. Fetch unmapped capabilities
    const unmapped = await executeQuery(
      "SELECT action, object, context, reasoning FROM atomic_capabilities WHERE cluster = 'needs_discovery'",
      [],
      (row) => row
    );

    if (unmapped.length < 1) {
      console.log("[Learning] No data for discovery.");
      return [];
    }

    // 2. Ask LLM to analyze the gaps
    const currentClusters = await getActiveClusters();
    const clusterList = currentClusters.map(c => c.name).join(", ");

    const prompt = `
      You are an Ontology Architect. Below are capabilities that our system could NOT map to existing clusters.
      
      EXISTING CLUSTERS:
      ${clusterList}
      
      UNMAPPED CAPABILITIES:
      ${JSON.stringify(unmapped, null, 2)}
      
      TASK:
      Identify if we need a NEW cluster. 
      - If several unmapped capabilities share a common theme that is NOT in the existing list, propose a new cluster.
      - Return a JSON array of NEW clusters to create. 
      - If no new cluster is needed, return an empty array [].

      RESPONSE FORMAT:
      [
        { "name": "new_cluster_name", "description": "Clear description of what this cluster covers" }
      ]
    `;

    const response = await this.llm.chat({
      messages: [{ role: "user", content: prompt }],
      // @ts-ignore
      responseFormat: { type: "json_object" }
    });

    const content = response.message.content as string;
    const result = JSON.parse(content);
    
    const proposals = Array.isArray(result) ? result : (result.proposals || []);

    // 3. Apply changes to DB (Auto-learning)
    const newClusters: string[] = [];
    for (const proposal of proposals) {
      try {
        await executeQuery(
          "INSERT INTO ontology_clusters (name, description) VALUES ($1, $2) ON CONFLICT DO NOTHING",
          [proposal.name, proposal.description],
          () => {}
        );
        newClusters.push(proposal.name);
        console.log(`[Learning] NEW CLUSTER DISCOVERED: ${proposal.name}`);
      } catch (e) {
        console.error(`[Learning] Failed to add cluster ${proposal.name}:`, e);
      }
    }

    return newClusters;
  }
}
