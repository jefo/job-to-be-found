// job_to_be_found/src/infra/postgres.repository.ts
import { Pool, PoolClient } from "pg";
import { Profile, saveProfileFn } from "../app/profile.entity";
import { Vacancy, saveVacancyFn, SearchResult } from "../app/vacancy.entity";

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  database: process.env.DB_NAME || "job_to_be_found",
  user: process.env.DB_USER || "job_user",
  password: process.env.DB_PASSWORD || "job_password_secure",
  max: 20,
});

export async function executeQuery<T>(query: string, params: any[], transformRow: (row: any) => T): Promise<T[]> {
  let client: PoolClient | undefined;
  try {
    client = await pool.connect();
    const result = await client.query(query, params);
    return result.rows.map(transformRow);
  } finally {
    if (client) client.release();
  }
}

export async function executeSingleQuery(query: string, params: any[]): Promise<any> {
  let client: PoolClient | undefined;
  try {
    client = await pool.connect();
    const result = await client.query(query, params);
    return result.rows[0];
  } finally {
    if (client) client.release();
  }
}

export const saveProfile: saveProfileFn = async (profile: Profile): Promise<number> => {
  const query = `
    INSERT INTO profiles (telegram_id, data)
    VALUES ($1, $2)
    ON CONFLICT (telegram_id)
    DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP
    RETURNING id
  `;
  const row = await executeSingleQuery(query, [profile.telegramId, JSON.stringify(profile.data)]);
  return row.id;
};

export const getProfileByTelegramId = async (telegramId: string): Promise<Profile | null> => {
  const query = "SELECT * FROM profiles WHERE telegram_id = $1";
  const row = await executeSingleQuery(query, [telegramId]);
  if (!row) return null;
  return {
    telegramId: row.telegram_id,
    data: row.data,
    createdAt: row.created_at ? new Date(row.created_at) : new Date(),
  };
};

export const getAllProfiles = async (): Promise<Profile[]> => {
  const query = "SELECT * FROM profiles";
  return await executeQuery(query, [], (row) => ({
    telegramId: row.telegram_id,
    data: row.data,
    createdAt: row.created_at ? new Date(row.created_at) : new Date(),
  }));
};

export const getAllVacancies = async (): Promise<Vacancy[]> => {
  const query = "SELECT * FROM vacancies";
  return await executeQuery(query, [], (row) => ({
    telegramId: row.telegram_id,
    rawText: row.raw_text,
    data: row.data,
    createdAt: row.created_at ? new Date(row.created_at) : new Date(),
  }));
};

export const saveVacancy: saveVacancyFn = async (vacancy: Vacancy): Promise<number> => {
  const query = `
    INSERT INTO vacancies (telegram_id, raw_text, data)
    VALUES ($1, $2, $3)
    ON CONFLICT (telegram_id) DO UPDATE SET
      raw_text = EXCLUDED.raw_text,
      data = EXCLUDED.data,
      updated_at = CURRENT_TIMESTAMP
    RETURNING id
  `;
  const row = await executeSingleQuery(query, [vacancy.telegramId, vacancy.rawText, JSON.stringify(vacancy.data)]);
  return row.id;
};

import { CapabilityProfile } from "../engine/schema";
import { CapabilityMatcher } from "../engine/matcher";

const matcher = new CapabilityMatcher();

/**
 * Векторный поиск вакансий (Capability-level Matcher V2)
 * 1. Берем способности вакансии.
 * 2. Ищем похожие способности кандидатов в БД через pgvector.
 * 3. Агрегируем и считаем итоговый скор.
 */
export const searchVacancies = async (
  userProfile: CapabilityProfile,
  limit: number = 20,
): Promise<SearchResult[]> => {
  // В V2 мы ищем вакансии для КАНДИДАТА (Feed)
  // Для простоты MVP: достаем всех кандидатов/вакансии в радиусе и считаем детально
  // Но правильный путь - векторный поиск по atomic_capabilities
  
  const query = "SELECT * FROM vacancies";
  const candidates = await executeQuery(query, [], (row) => ({
    telegramId: row.telegram_id,
    rawText: row.raw_text,
    data: row.data as CapabilityProfile,
    createdAt: row.created_at ? new Date(row.created_at) : undefined,
  }));

  const results: SearchResult[] = [];
  
  for (const v of candidates) {
    const match = await matcher.match(userProfile, v.data);
    results.push({
      vacancy: v as any,
      score: match.totalScore,
      coverage: match.totalScore, // В V2 эти понятия слиты
      gaps: {}, // В V2 гапы считаются через explanation
      reasons: match.explainChain
    });
  }

  return results
    .filter(r => r.score > 0.1)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
};

export const initializeDb = async (): Promise<void> => {
  try {
    await executeSingleQuery("SELECT 1", []);
    const schemaQuery = `
      CREATE EXTENSION IF NOT EXISTS vector;

      CREATE TABLE IF NOT EXISTS profiles (
          id SERIAL PRIMARY KEY,
          telegram_id VARCHAR(255) UNIQUE NOT NULL,
          data JSONB NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS vacancies (
          id SERIAL PRIMARY KEY,
          telegram_id VARCHAR(255) UNIQUE NOT NULL,
          raw_text TEXT NOT NULL,
          data JSONB NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS raw_ingestion_queue (
          id SERIAL PRIMARY KEY,
          source VARCHAR(255),
          external_id VARCHAR(255),
          raw_text TEXT NOT NULL,
          status VARCHAR(50) DEFAULT 'pending', -- pending, processed, error
          error_message TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS ontology_clusters (
          id SERIAL PRIMARY KEY,
          name VARCHAR(255) UNIQUE NOT NULL,
          description TEXT,
          examples JSONB DEFAULT '[]',
          version INT DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS atomic_capabilities (
          id SERIAL PRIMARY KEY,
          profile_id INT REFERENCES profiles(id) ON DELETE CASCADE,
          vacancy_id INT REFERENCES vacancies(id) ON DELETE CASCADE,
          action TEXT NOT NULL,
          object TEXT NOT NULL,
          context TEXT NOT NULL,
          cluster TEXT NOT NULL,
          confidence FLOAT DEFAULT 1.0,
          reasoning TEXT, -- AI reasoning for this mapping
          metadata JSONB DEFAULT '{}', -- For self-learning (e.g. latent clusters)
          embedding vector(384),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_atomic_capabilities_embedding
          ON atomic_capabilities USING hnsw (embedding vector_cosine_ops);
      CREATE INDEX IF NOT EXISTS idx_atomic_capabilities_profile
          ON atomic_capabilities (profile_id);
      CREATE INDEX IF NOT EXISTS idx_atomic_capabilities_vacancy
          ON atomic_capabilities (vacancy_id);
    `;
    let client: PoolClient | undefined;
    try {
      client = await pool.connect();
      await client.query(schemaQuery);
      
      // Seed initial clusters if empty
      const checkClusters = await client.query("SELECT COUNT(*) FROM ontology_clusters");
      if (parseInt(checkClusters.rows[0].count) === 0) {
        const seedQuery = `
          INSERT INTO ontology_clusters (name, description) VALUES 
          ('storytelling', 'Creating narratives to engage audience'),
          ('persuasive_communication', 'Sales, copywriting, and influence'),
          ('visual_composition', 'Design, video editing and traditional visual arts'),
          ('ai_content_creation', 'Generating photos, videos, and complex art via AI (MJ, SD, Runway, Kling)'),
          ('ai_automation_lowcode', 'Building workflows, agents and bots (n8n, LangChain, GPT-agents)'),
          ('ai_engineering', 'Software development with AI/ML, fine-tuning, and LLM API integration'),
          ('prompt_engineering', 'Expert prompt crafting and model instruction design'),
          ('research_and_analysis', 'Data gathering and insight extraction'),
          ('audience_engagement', 'SMM, Community management and social interaction'),
          ('creative_ideation', 'Concept development and brainstorming'),
          ('technical_problem_solving', 'Engineering and technical troubleshooting'),
          ('data_analysis', 'Working with numbers and metrics'),
          ('project_coordination', 'Management and organization'),
          ('information_structuring', 'Organizing complex data into clear structures')
        `;
        await client.query(seedQuery);
      }
    } finally {
      if (client) client.release();
    }
  } catch (error) {
    console.error("❌ PostgreSQL initialization failed:", error);
    throw error;
  }
};

export const getActiveClusters = async (): Promise<any[]> => {
  return await executeQuery("SELECT name, description FROM ontology_clusters", [], (row) => row);
};

export const saveAtomicCapability = async (cap: {
  profileId?: number;
  vacancyId?: number;
  action: string;
  object: string;
  context: string;
  cluster: string;
  confidence: number;
  reasoning?: string;
  metadata?: any;
  embedding: number[];
}): Promise<void> => {
  const query = `
    INSERT INTO atomic_capabilities (profile_id, vacancy_id, action, object, context, cluster, confidence, reasoning, metadata, embedding)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
  `;
  await executeQuery(query, [
    cap.profileId || null,
    cap.vacancyId || null,
    cap.action,
    cap.object,
    cap.context,
    cap.cluster,
    cap.confidence,
    cap.reasoning || null,
    JSON.stringify(cap.metadata || {}),
    `[${cap.embedding.join(",")}]`
  ], () => {});
};

export const searchSimilarCapabilities = async (
  embedding: number[],
  limit: number = 5,
  type: 'candidate' | 'vacancy' = 'candidate'
): Promise<any[]> => {
  const tableFilter = type === 'candidate' ? 'profile_id IS NOT NULL' : 'vacancy_id IS NOT NULL';
  const query = `
    SELECT 
      ac.*, 
      1 - (ac.embedding <=> $1) as similarity,
      p.telegram_id as profile_telegram_id,
      v.telegram_id as vacancy_telegram_id
    FROM atomic_capabilities ac
    LEFT JOIN profiles p ON ac.profile_id = p.id
    LEFT JOIN vacancies v ON ac.vacancy_id = v.id
    WHERE ${tableFilter}
    ORDER BY ac.embedding <=> $1
    LIMIT $2
  `;
  return await executeQuery(query, [`[${embedding.join(",")}]`, limit], (row) => row);
};

export const clearAllData = async (): Promise<void> => {
  await executeQuery("DELETE FROM vacancies", [], () => {});
  await executeQuery("DELETE FROM profiles", [], () => {});
};

export const closeDbConnection = async (): Promise<void> => {
  await pool.end();
};

export const findDuplicateVacancy = async (text: string): Promise<boolean> => {
  const query = "SELECT 1 FROM vacancies WHERE raw_text = $1 LIMIT 1";
  const row = await executeSingleQuery(query, [text]);
  return !!row;
};
