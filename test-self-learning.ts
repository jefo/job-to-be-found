import { IngestionEngine } from "./src/engine/ingestion";
import { CapabilityPipeline } from "./src/engine/pipeline";
import { PostgresGraphStore } from "./src/engine/graph-store";
import { SelfLearningEngine } from "./src/engine/learning";
import { initializeDb, clearAllData, getActiveClusters } from "./src/infra/postgres.repository";
import * as dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.LLM_API_KEY;

async function runLearningTest() {
  console.log("🚀 Запуск теста Самообучения (AI-friendly Discovery)");

  await initializeDb();
  await clearAllData();

  const graphStore = new PostgresGraphStore();
  const pipeline = new CapabilityPipeline(graphStore, apiKey!);
  const ingestion = new IngestionEngine(pipeline);
  const learning = new SelfLearningEngine(apiKey!);

  // 1. Показываем начальный список кластеров
  const startClusters = await getActiveClusters();
  console.log(`\n📊 Начальное кол-во кластеров: ${startClusters.length}`);

  // 2. Скормим системе данные из СОВЕРШЕННО НОВОЙ области (напр. BioTech)
  // Этой темы нет в наших начальных 10 кластерах
  const biotechText = `
    Мы ищем специалиста по биоинформатике. 
    Нужно: Анализировать последовательности ДНК, работать с геномными данными в пайплайнах Nextflow, 
    проводить статистическую валидацию биологических гипотез и интерпретировать результаты 
    секвенирования для разработки лекарств.
  `;

  console.log("\n📥 Ингестим BioTech данные (неизвестная область)...");
  await ingestion.ingestVacancy("vac_biotech_001", biotechText);

  // 3. Запускаем цикл обучения
  console.log("\n🧠 Запускаем цикл самообучения...");
  const discovered = await learning.runLearningCycle();

  if (discovered.length > 0) {
    console.log(`\n✅ СИСТЕМА ОБУЧИЛАСЬ! Новые кластеры: ${discovered.join(", ")}`);
  } else {
    console.log("\n❌ Система пока не нашла паттернов для новых кластеров.");
  }

  // 4. Проверяем финальный список
  const endClusters = await getActiveClusters();
  console.log(`\n📊 Финальное кол-во кластеров: ${endClusters.length}`);
  
  if (endClusters.length > startClusters.length) {
    console.log("🚀 УСПЕХ: Движок динамически расширил свои знания!");
  }

  console.log("\n✅ Тест самообучения завершен.");
}

runLearningTest().catch(console.error);
