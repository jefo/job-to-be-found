import { embeddingsService } from "./local-embeddings.service";
import { getActiveClusters } from "./postgres.repository";

/**
 * Gatekeeper Service V2 (Dynamic Ontology Edition)
 * Задача: Бесплатно (локально) отсекать нерелевантный контент по семантической близости
 * к активным кластерам способностей из БД.
 */
export class GatekeeperService {
	private clusterVectors: Map<string, number[]> = new Map();

	/**
	 * Инициализация векторов из динамической онтологии в БД
	 */
	async initialize(): Promise<void> {
    const clusters = await getActiveClusters();
		console.log(
			`[Gatekeeper] Initializing vectors for ${clusters.length} dynamic clusters...`,
		);
		for (const cluster of clusters) {
			const desc = `${cluster.name}: ${cluster.description}`;
			const vector = await embeddingsService.getEmbedding(desc);
			this.clusterVectors.set(cluster.name, vector);
		}
		console.log(`[Gatekeeper] Initialization complete.`);
	}

	/**
	 * Косинусное сходство
	 */
	private cosineSimilarity(v1: number[], v2: number[]): number {
		let dotProduct = 0;
		let mA = 0;
		let mB = 0;
		for (let i = 0; i < v1.length; i++) {
			dotProduct += v1[i] * v2[i];
			mA += v1[i] * v1[i];
			mB += v2[i] * v2[i];
		}
    if (mA === 0 || mB === 0) return 0;
		const similarity = dotProduct / (Math.sqrt(mA) * Math.sqrt(mB));
		return isNaN(similarity) ? 0 : similarity;
	}

	/**
	 * Проверка: семантически ли это сообщение близко ХОТЯ БЫ К ОДНОМУ из кластеров?
	 */
	async isWorthProcessing(
		text: string,
		threshold: number = 0.60, // Снижаем чуть-чуть порог для более широкого охвата
	): Promise<boolean> {
		if (text.length < 60) return false;
    
    // Lazy init if empty
		if (this.clusterVectors.size === 0) {
			await this.initialize();
		}

		try {
			const currentVector = await embeddingsService.getEmbedding(text);
			let maxSimilarity = 0;
			let bestMatch = "";

			for (const [name, refVector] of this.clusterVectors.entries()) {
				const sim = this.cosineSimilarity(refVector, currentVector);
				if (sim > maxSimilarity) {
					maxSimilarity = sim;
					bestMatch = name;
				}
			}

			const isRelevant = maxSimilarity >= threshold;

			if (!isRelevant) {
				console.log(
					`[Gatekeeper] ❌ Rejected (Max sim: ${maxSimilarity.toFixed(2)} with ${bestMatch})`,
				);
			} else {
				console.log(
					`[Gatekeeper] ✅ Passed! Match with cluster [${bestMatch}]: ${maxSimilarity.toFixed(2)}`,
				);
			}

			return isRelevant;
		} catch (e) {
			console.error("[Gatekeeper] Similarity check failed:", e);
			return true;
		}
	}
}

export const gatekeeper = new GatekeeperService();
