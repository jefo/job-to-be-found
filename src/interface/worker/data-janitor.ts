import { initializeDb, closeDbConnection, getAllVacancies } from "../../infra/repository";
import { CapabilityPipeline } from "../../engine/pipeline";
import { PostgresGraphStore } from "../../engine/graph-store";
import * as dotenv from "dotenv";

dotenv.config();

const graphStore = new PostgresGraphStore();
const pipeline = new CapabilityPipeline(graphStore, process.env.LLM_API_KEY!);

async function runJanitorV2() {
  console.log("🧹 Starting Data Janitor V2: Migrating to Capability Graph...");
  await initializeDb();

  const vacancies = await getAllVacancies();
  console.log(`🔍 Found ${vacancies.length} vacancies to migrate.`);

  for (const v of vacancies) {
    console.log(`⚙️ Re-normalizing [${v.telegramId}]...`);
    
    try {
      // Это вызовет LlamaIndex и сохранит результат обратно в Postgres через GraphStore
      await pipeline.processVacancy(v.telegramId, v.rawText);
      console.log(`  ✅ Done.`);
    } catch (e) {
      console.error(`  ❌ Failed:`, (e as any).message);
    }

    // Задержка для API (увеличиваем для стабильности)
    await new Promise(r => setTimeout(r, 2000));
  }

  console.log("\n✨ Data Janitor V2 finished work.");
  await closeDbConnection();
}

runJanitorV2().catch(console.error);
