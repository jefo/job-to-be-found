import { Profile } from "./profile.entity";
import { Vacancy } from "./vacancy.entity";
import { findDuplicateVacancy } from "../infra/repository";
import { CapabilityPipeline } from "../engine/pipeline";
import { IngestionEngine } from "../engine/ingestion";
import { PostgresGraphStore } from "../engine/graph-store";
import { notifyRelevantUsersV2 } from "./notify-users-v2";
import { Bot } from "grammy";

const graphStore = new PostgresGraphStore();
const pipeline = new CapabilityPipeline(graphStore, process.env.LLM_API_KEY!);
const ingestion = new IngestionEngine(pipeline);

/**
 * Use Case: Добавление профиля пользователя
 */
export const addProfileUseCase = async (dto: { 
  telegramId: string, 
  description?: string, 
  hardcodedData?: any 
}): Promise<Profile> => {
  
  if (dto.hardcodedData) {
    // If hardcoded, we still might want to ingest it for vectorization
    // For now, assume it's pre-vectorized or we use a separate path
    // Let's implement full ingestion even for hardcoded data if possible
    // But for MVP, let's just use ingestion for text-based input
  }
  
  return await ingestion.ingestCandidate(dto.telegramId, dto.description || "");
};

/**
 * Use Case: Добавление вакансии через Capability Pipeline
 */
export const addVacancyUseCase = async (dto: { 
  telegramId: string, 
  description: string,
  bot?: Bot
}): Promise<Vacancy | null> => {
  
  const isDuplicate = await findDuplicateVacancy(dto.description);
  if (isDuplicate) return null;

  const vacancy = await ingestion.ingestVacancy(dto.telegramId, dto.description);

  // Уведомления V2 ( Capability-based)
  if (dto.bot) {
    notifyRelevantUsersV2(vacancy, dto.bot).catch(err => console.error("[Agent V2] Error:", err));
  }

  return vacancy;
};
