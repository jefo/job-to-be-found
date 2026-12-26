import { IngestionEngine } from "./src/engine/ingestion";
import { CapabilityPipeline } from "./src/engine/pipeline";
import { PostgresGraphStore } from "./src/engine/graph-store";
import { CapabilityMatcher } from "./src/engine/matcher";
import { initializeDb, clearAllData } from "./src/infra/postgres.repository";
import * as dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.LLM_API_KEY;

async function runStakeholderTest() {
  console.log("🚀 Запуск E2E теста: Стейкхолдер 'Соискатель-Универсал'");

  await initializeDb();
  // await clearAllData();

  const graphStore = new PostgresGraphStore();
  const pipeline = new CapabilityPipeline(graphStore, apiKey!);
  const ingestion = new IngestionEngine(pipeline);
  const matcher = new CapabilityMatcher();

  // 1. Создаем профиль "SMM-универсала"
  const candidateText = `
    Я Senior SMM-менеджер и контент-стратег. 
    Мастерски создаю контент: пишу сценарии для Reels, монтирую сложные ролики в CapCut, 
    использую нейросети (Midjourney, Runway) для генерации уникального визуала и видео. 
    Умею выстраивать воронки продаж через сторителлинг. 
    Есть опыт упаковки брендов с нуля: от логотипа до контент-плана.
    Свободно владею инструментами дизайна и копирайтинга.
  `;
  console.log("\n📥 Ингестим кандидата (SMM-универсал)...");
  const candidateProfile = await ingestion.ingestCandidate("cand_universal_001", candidateText);

  // 2. Создаем 3 разные вакансии
  const vacancySMM = `
    Нужен SMM-лид в EdTech проект. 
    Задачи: Reels, Shorts, прогревы в Telegram, работа с ИИ-инструментами для ускорения продакшена.
  `;

  const vacancyWB = `
    Требуется менеджер по маркетплейсам (Wildberries/Ozon) для частичной занятости.
    Нужно: Делать описания товаров (копирайтинг), создавать сочную инфографику для карточек товара, 
    работать с визуалом, чтобы повысить CTR.
  `;

  const vacancySlides = `
    Ищем дизайнера презентаций (Pitch Deck Designer). 
    Нужно упаковать смыслы стартапа в 10-15 слайдов, сделать крутую визуализацию и логическую структуру.
  `;

  const vacancies = [
    { id: "vac_smm_direct", text: vacancySMM, title: "SMM Lead (Прямая специализация)" },
    { id: "vac_wb_side", text: vacancyWB, title: "WB Manager (Подработка / Карточки товаров)" },
    { id: "vac_slides_project", text: vacancySlides, title: "Pitch Deck Designer (Проектная работа)" }
  ];

  console.log("\n📥 Ингестим вакансии...");
  const processedVacancies = [];
  for (const v of vacancies) {
    const vProfile = await ingestion.ingestVacancy(v.id, v.text);
    processedVacancies.push({ ...v, profile: vProfile });
  }

  // 3. Запускаем матчинг и анализируем результаты
  console.log("\n📊 РЕЗУЛЬТАТЫ МАТЧИНГА ДЛЯ УНИВЕРСАЛА:");
  console.log("--------------------------------------------------");

  for (const v of processedVacancies) {
    const result = await matcher.match(candidateProfile.data, v.profile.data);
    
    console.log(`\n📌 ВАКАНСИЯ: ${v.title}`);
    console.log(`📈 Итоговый скор: ${(result.totalScore * 100).toFixed(1)}%`);
    console.log(`🔹 Seniority Match: ${result.seniorityMatch ? "✅" : "❌"}`);
    console.log(`🎁 Bonus (Evidence): +${(result.evidenceBonus * 100).toFixed(0)}%`);
    
    console.log("\n🔗 Ключевые связки (Explain Chain):");
    result.explainChain.slice(0, 3).forEach(msg => console.log(`  - ${msg}`));

    if (v.id === "vac_wb_side" && result.totalScore > 0.5) {
      console.log("✅ СИСТЕМА УВИДЕЛА ПЕРЕНОСИМЫЙ НАВЫК ИЗ SMM В МАРКЕТПЛЕЙСЫ!");
    }
  }

  console.log("\n✅ E2E тест стейкхолдера завершен.");
}

runStakeholderTest().catch(console.error);
