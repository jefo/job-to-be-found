import { CapabilityPipeline } from "./src/engine/pipeline";
import { PostgresGraphStore } from "./src/engine/graph-store";
import { initializeDb } from "./src/infra/postgres.repository";
import * as dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.LLM_API_KEY;
if (!apiKey) {
  console.error("❌ LLM_API_KEY is missing in .env");
  process.exit(1);
}

const sampleVacancy = `
Ищем SMM-менеджера / Контент-мейкера в EdTech проект.
Задачи:
- Создавать Reels и Shorts (монтаж, сценарии, тренды).
- Писать прогревающие посты для Telegram (сторителлинг).
- Анализировать конкурентов и предлагать новые форматы.
- Настройка и ведение рекламных кампаний в Telegram Ads.

Требования:
- Опыт работы в нише онлайн-образования от 1 года.
- Владение CapCut, Canva, Notion.
- Понимание метрик охвата и вовлеченности.
`;

async function runTest() {
  console.log("🚀 Запуск теста Capability Pipeline (LlamaIndex Edition)...");

  await initializeDb();
  const graphStore = new PostgresGraphStore();
  const pipeline = new CapabilityPipeline(graphStore, apiKey!);

  try {
    const profile = await pipeline.processVacancy("vac_test_001", sampleVacancy);

    console.log("\n💎 ИЗВЛЕЧЕННЫЙ ПРОФИЛЬ (Capabilities):");
    console.log(JSON.stringify(profile, null, 2));

    console.log("\n✅ Тест успешно завершен.");
  } catch (error) {
    console.error("\n❌ Ошибка в пайплайне:", error);
  }
}

runTest();
