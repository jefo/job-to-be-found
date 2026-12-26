import { SearchResult } from "./vacancy.entity";
import { getProfileByTelegramId, getAllVacancies } from "../infra/repository";
import { CapabilityMatcher } from "../engine/matcher";
import { CapabilityProfile } from "../engine/schema";

const matcher = new CapabilityMatcher();

/**
 * Use Case: Получение ленты с использованием Capability Graph Matching
 */
export const getPersonalizedFeedUseCase = async (dto: { 
  telegramId: string, 
  relevanceThreshold?: number 
}): Promise<SearchResult[]> => {
  
  const userProfile = await getProfileByTelegramId(dto.telegramId);
  if (!userProfile) return [];

  const vacancies = await getAllVacancies();
  const results: SearchResult[] = [];

  for (const vacancy of vacancies) {
    try {
      const match = await matcher.match(
        userProfile.data as unknown as CapabilityProfile,
        vacancy.data as unknown as CapabilityProfile
      );

      if (match.totalScore >= (dto.relevanceThreshold || 0.3)) {
        results.push({
          vacancy,
          score: match.totalScore,
          coverage: match.totalScore, // Покрытие в V2 совпадает со скором
          gaps: {}, // В V2 используем explainChain вместо плоских Gaps
          reasons: match.explainChain,
          explainChain: match.explainChain
        });
      }
    } catch (e) {
      console.error(`[Feed] Failed to match vacancy ${vacancy.telegramId}:`, e);
    }
  }

  return results.sort((a, b) => b.score - a.score);
};
