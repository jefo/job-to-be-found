import { pipeline, type FeatureExtractionPipeline } from "@xenova/transformers";
type Vector = number[];

/**
 * Local Embeddings Service using Transformers.js
 * Model: Xenova/paraphrase-multilingual-MiniLM-L12-v2
 * Dimensions: 384
 * Benefits: Free, offline, high-quality multilingual support (RU/EN).
 */
export class LocalEmbeddingsService {
	private pipeline: FeatureExtractionPipeline | null = null;
	private readonly modelName = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";

	constructor() {
		console.log(
			`[Embeddings] Initializing local engine with ${this.modelName}...`,
		);
	}

	private async getPipeline(): Promise<FeatureExtractionPipeline> {
		if (!this.pipeline) {
			this.pipeline = await pipeline("feature-extraction", this.modelName);
		}
		return this.pipeline;
	}

	/**
	 * Generates a 384-dimensional vector from text.
	 */
	async getEmbedding(text: string): Promise<Vector> {
		try {
			const extractor = await this.getPipeline();

			// Perform feature extraction (embeddings)
			// pooling: 'mean' is standard for sentence similarity
			// normalize: true gives us unit vectors (perfect for cosine similarity)
			const output = await extractor(text, {
				pooling: "mean",
				normalize: true,
			});

			// Extract data from the tensor
			return Array.from(output.data) as Vector;
		} catch (error) {
			console.error("[Embeddings] Error generating local embedding:", error);
			// Minimal fallback to 384 zeros if everything fails
			return new Array(384).fill(0);
		}
	}
}

// Singleton instance
export const embeddingsService = new LocalEmbeddingsService();
