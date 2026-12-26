import { CapabilityPipeline } from "./pipeline";
import { embeddingsService } from "../infra/local-embeddings.service";
import { saveProfile, saveVacancy, saveAtomicCapability } from "../infra/postgres.repository";
import { Profile } from "../app/profile.entity";
import { Vacancy } from "../app/vacancy.entity";
import { CapabilityProfile, CapabilityUnit } from "./schema";

/**
 * IngestionEngine V2: Handles the full pipeline from raw text to vectorized storage.
 */
export class IngestionEngine {
  constructor(private pipeline: CapabilityPipeline) {}

  /**
   * Process a candidate profile: extraction -> vectorization -> DB save
   */
  async ingestCandidate(telegramId: string, text: string): Promise<Profile> {
    const data = await this.pipeline.processCandidate(telegramId, text);
    
    const profile: Profile = {
      telegramId,
      data,
      createdAt: new Date(),
    };

    const profileId = await saveProfile(profile);
    
    // Process and save atomic capabilities
    await this.vectorizeAndSaveCapabilities(profileId, 'candidate', data.capabilities);

    return profile;
  }

  /**
   * Process a vacancy: extraction -> vectorization -> DB save
   */
  async ingestVacancy(telegramId: string, text: string): Promise<Vacancy> {
    const data = await this.pipeline.processVacancy(telegramId, text);
    
    const vacancy: Vacancy = {
      telegramId,
      rawText: text,
      data,
      createdAt: new Date(),
    };

    const vacancyId = await saveVacancy(vacancy);

    // Process and save atomic capabilities
    await this.vectorizeAndSaveCapabilities(vacancyId, 'vacancy', data.capabilities);

    return vacancy;
  }

  /**
   * Atomic vectorization and storage for each capability unit
   */
  private async vectorizeAndSaveCapabilities(
    ownerId: number,
    type: 'candidate' | 'vacancy',
    capabilities: CapabilityUnit[]
  ) {
    for (const cap of capabilities) {
      // Create a semantic search string: Action + Object + Context
      // This preserves context that was lost in V1
      const semanticString = `${cap.action} ${cap.object} in context of ${cap.context}`;
      
      const embedding = await embeddingsService.getEmbedding(semanticString);
      
      await saveAtomicCapability({
        profileId: type === 'candidate' ? ownerId : undefined,
        vacancyId: type === 'vacancy' ? ownerId : undefined,
        action: cap.action,
        object: cap.object,
        context: cap.context,
        cluster: cap.cluster,
        confidence: cap.confidence,
        reasoning: cap.reasoning,
        metadata: cap.metadata,
        embedding: embedding
      });
    }
  }
}
