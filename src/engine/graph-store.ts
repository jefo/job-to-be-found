import { CapabilityProfile } from "./schema";
import { saveVacancy, saveProfile, getProfileByTelegramId, getAllVacancies } from "../infra/postgres.repository";

/**
 * Интерфейс для взаимодействия с графом.
 */
export interface GraphStore {
  addCandidate(id: string, profile: CapabilityProfile): Promise<void>;
  addVacancy(id: string, profile: CapabilityProfile, rawText?: string): Promise<void>;
  getProfile(id: string): Promise<CapabilityProfile | null>;
  getAllVacancies(): Promise<Array<{ id: string, profile: CapabilityProfile, rawText: string }>>;
}

/**
 * Реализация GraphStore поверх PostgreSQL.
 * Это позволяет нам использовать новые Capability-модели, сохраняя данные в надежной БД.
 */
export class PostgresGraphStore implements GraphStore {
  
  async addCandidate(id: string, profile: CapabilityProfile): Promise<void> {
    await saveProfile({
      telegramId: id,
      data: profile as any, // Cast to any because of schema evolution
      createdAt: new Date()
    });
  }

  async addVacancy(id: string, profile: CapabilityProfile, rawText: string = ""): Promise<void> {
    await saveVacancy({
      telegramId: id,
      rawText: rawText,
      data: profile as any,
      createdAt: new Date()
    });
  }

  async getProfile(id: string): Promise<CapabilityProfile | null> {
    const profile = await getProfileByTelegramId(id);
    return profile ? (profile.data as unknown as CapabilityProfile) : null;
  }

  async getAllVacancies(): Promise<Array<{ id: string, profile: CapabilityProfile, rawText: string }>> {
    const vacancies = await getAllVacancies();
    return vacancies.map(v => ({
      id: v.telegramId,
      profile: v.data as unknown as CapabilityProfile,
      rawText: v.rawText
    }));
  }
}
