import { CapabilityProfile, CapabilityUnit } from "./schema";
import { embeddingsService } from "../infra/local-embeddings.service";

export interface MatchV2Result {
	totalScore: number; // 0.0 - 1.0
	capabilityMatches: Array<{
		vacancyCap: string;
		candidateCap: string;
		score: number;
		explanation: string;
	}>;
	explainChain: string[];
	seniorityMatch: boolean;
  evidenceBonus: number;
}

/**
 * Capability Intelligence Engine V2.
 * Implements capability-level matching with semantic similarity, 
 * context awareness, and evidence-based confidence.
 */
export class CapabilityMatcher {
	/**
	 * Main matching method
	 */
	async match(
		candidate: CapabilityProfile,
		vacancy: CapabilityProfile,
	): Promise<MatchV2Result> {
		const explainChain: string[] = [];
		const capabilityMatches: any[] = [];

		let baseScore = 0;
		const vacancyCaps = vacancy.capabilities;
		const candidateCaps = candidate.capabilities;

		if (vacancyCaps.length === 0)
			return {
				totalScore: 1,
				capabilityMatches: [],
				explainChain: ["No capabilities required"],
				seniorityMatch: true,
        evidenceBonus: 0
			};

		for (const vCap of vacancyCaps) {
			let bestMatchForThisCap = {
				score: 0,
				candidateCap: null as CapabilityUnit | null,
				explanation: "",
			};

			for (const cCap of candidateCaps) {
				const score = await this.calculateCapabilitySimilarity(vCap, cCap);

				if (score > bestMatchForThisCap.score) {
					bestMatchForThisCap = {
						score,
						candidateCap: cCap,
						explanation: this.generateExplanation(vCap, cCap, score),
					};
				}
			}

			if (bestMatchForThisCap.candidateCap) {
				capabilityMatches.push({
					vacancyCap: `${vCap.action} ${vCap.object}`,
					candidateCap: `${bestMatchForThisCap.candidateCap.action} ${bestMatchForThisCap.candidateCap.object}`,
					score: bestMatchForThisCap.score,
					explanation: bestMatchForThisCap.explanation,
				});

				if (bestMatchForThisCap.score > 0.4) {
					explainChain.push(bestMatchForThisCap.explanation);
				}

				baseScore += bestMatchForThisCap.score;
			}
		}

		// 1. Normalize capability score
		let totalScore = baseScore / vacancyCaps.length;

		// 2. Seniority Multiplier (Non-binary)
		const seniorityMultiplier = this.getSeniorityMultiplier(
			candidate.analysis.seniority_level,
			vacancy.analysis.seniority_level,
		);
		totalScore *= seniorityMultiplier;
    
    if (seniorityMultiplier < 1.0) {
      explainChain.push(`⚠️ Seniority Gap: Кандидат (${candidate.analysis.seniority_level}) ниже требуемого (${vacancy.analysis.seniority_level})`);
    }

    // 3. Evidence Bonus (+5% for each relevant artifact, max 20%)
    const evidenceBonus = Math.min(candidate.evidence.length * 0.05, 0.20);
    totalScore += (totalScore * evidenceBonus);
    
    if (evidenceBonus > 0) {
      explainChain.push(`🏆 Evidence Bonus: +${(evidenceBonus * 100).toFixed(0)}% за наличие портфолио (${candidate.evidence.length} артефактов)`);
    }

		return {
			totalScore: Math.min(totalScore, 1.0),
			capabilityMatches,
			explainChain,
			seniorityMatch: seniorityMultiplier >= 0.8,
      evidenceBonus
		};
	}

	/**
	 * Calculates similarity between two capability units
	 * USES: Semantic Match + Cluster Boost + Context Weight
	 */
	private async calculateCapabilitySimilarity(
		v: CapabilityUnit,
		c: CapabilityUnit,
	): Promise<number> {
		
    // Get Embeddings (Prefer pre-calculated to avoid runtime latency)
    const vEmb = v.embedding || await embeddingsService.getEmbedding(`${v.action} ${v.object} in ${v.context}`);
    const cEmb = c.embedding || await embeddingsService.getEmbedding(`${c.action} ${c.object} in ${c.context}`);
    
    const semanticSim = this.cosineSimilarity(vEmb, cEmb);

    // Hybrid Formula V2.1:
    // We weight semantic similarity at 60% and add discrete bonuses
    
		const sameCluster = v.cluster === c.cluster;
    const sameContext = v.context.toLowerCase() === c.context.toLowerCase();

		let score = semanticSim * 0.6; 
    
    if (sameCluster) {
      score += 0.35; // Strong cluster bonus (Capability bridge)
    }
    
    if (sameContext) {
      score += 0.05; // Context bonus
    }

		// Apply confidence factor from LLM extractor
		return Math.min(score * v.confidence * c.confidence, 1.0);
	}

	private cosineSimilarity(v1: number[], v2: number[]): number {
		let dotProduct = 0, mA = 0, mB = 0;
		for (let i = 0; i < v1.length; i++) {
			dotProduct += v1[i] * v2[i];
			mA += v1[i] * v1[i];
			mB += v2[i] * v2[i];
		}
    if (mA === 0 || mB === 0) return 0;
		return dotProduct / (Math.sqrt(mA) * Math.sqrt(mB));
	}

	private generateExplanation(
		v: CapabilityUnit,
		c: CapabilityUnit,
		score: number,
	): string {
		if (score > 0.8) {
			return `✨ Высокое соответствие: "${c.action} ${c.object}" (${c.context}) → "${v.action} ${v.object}"`;
		}
		if (v.cluster === c.cluster && score > 0.5) {
			return `🔄 Переносимый навык в кластере "${v.cluster}": Опыт в "${c.context}" применим для "${v.context}"`;
		}
		if (score > 0.4) {
			return `🔗 Косвенное соответствие: "${c.action} ${c.object}" может помочь в "${v.action} ${v.object}"`;
		}
		return `Низкое соответствие`;
	}

	private getSeniorityMultiplier(cand: string, vac: string): number {
		const levels: Record<string, number> = {
			junior: 1,
			middle: 2,
			senior: 3,
			lead: 4,
		};
		const candLevel = levels[cand] || 0;
		const vacLevel = levels[vac] || 0;

    if (candLevel > vacLevel) return 1.1; // Overqualified bonus (+10%)
    if (candLevel === vacLevel) return 1.0; 
    if (candLevel === vacLevel - 1) return 0.85; 
    if (candLevel === vacLevel - 2) return 0.5; 
		return 0.3; 
	}
}
