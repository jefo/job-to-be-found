import { IngestionEngine } from "./src/engine/ingestion";
import { CapabilityPipeline } from "./src/engine/pipeline";
import { PostgresGraphStore } from "./src/engine/graph-store";
import { CapabilityMatcher } from "./src/engine/matcher";
import { initializeDb, getProfileByTelegramId, getAllVacancies } from "./src/infra/postgres.repository";
import * as dotenv from "dotenv";

dotenv.config();

async function runRealStakeholderTest() {
  console.log("🚀 E2E Тест: Соискатель-Универсал vs Реальные AI-вакансии");

  await initializeDb();

  const matcher = new CapabilityMatcher();

  // 1. Получаем нашего универсала (из предыдущего теста)
  const candidate = await getProfileByTelegramId("cand_universal_001");
  if (!candidate) {
    console.error("❌ Кандидат не найден. Сначала запустите E2E тест.");
    return;
  }

  // 2. Получаем реальные вакансии (те, что мы загрузили для обучения)
  const vacancies = await getAllVacancies();
  const realVacancies = vacancies.filter(v => v.telegramId.startsWith("tg_real_"));

  console.log(`\n📊 Найдено реальных вакансий для теста: ${realVacancies.length}`);

  for (const v of realVacancies) {
    const result = await matcher.match(candidate.data as any, v.data as any);
    
    console.log(`\n📌 ВАКАНСИЯ: ${v.telegramId}`);
    console.log(`📈 Итоговый скор: ${(result.totalScore * 100).toFixed(1)}%`);
    
    console.log("🔗 Объяснение (Top 3):");
    result.explainChain.slice(0, 3).forEach(msg => console.log(`  - ${msg}`));
  }

  console.log("\n✅ E2E Тест на реальных данных завершен.");
}

runRealStakeholderTest().catch(console.error);
