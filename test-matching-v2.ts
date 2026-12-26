import { CapabilityMatcher } from "./src/engine/matcher";
import { CapabilityProfile } from "./src/engine/schema";
import * as dotenv from "dotenv";

dotenv.config();

// 1. Профиль Кандидата: "Писатель синопсисов к фильмам" (Киноиндустрия)
const candidate: CapabilityProfile = {
  specialty_title: "Media Content Writer",
  domain: "Media",
  evidence: [],
  capabilities: [
    {
      action: "write",
      object: "film synopses and movie reviews",
      context: "media / cinema",
      cluster: "storytelling",
      confidence: 1.0
    },
    {
      action: "summarize",
      object: "complex plots",
      context: "entertainment",
      cluster: "information_structuring",
      confidence: 0.9
    }
  ],
  analysis: {
    seniority_level: "middle",
    domain_knowledge: ["Cinema", "Entertainment"]
  }
};

// 2. Профиль Вакансии: "Копирайтер для карточек товаров" (E-commerce)
const vacancy: CapabilityProfile = {
  specialty_title: "E-commerce Copywriter",
  domain: "E-commerce",
  evidence: [],
  capabilities: [
    {
      action: "write",
      object: "engaging product descriptions",
      context: "marketplaces / ecommerce",
      cluster: "persuasive_communication",
      confidence: 1.0
    },
    {
      action: "structure",
      object: "product benefits",
      context: "online sales",
      cluster: "information_structuring",
      confidence: 0.9
    }
  ],
  analysis: {
    seniority_level: "middle",
    domain_knowledge: ["Retail", "Sales"]
  }
};

async function runTest() {
  console.log("🧪 ТЕСТ MATCHING ENGINE V2: Переносимость навыков (Кино -> E-com)");
  
  const matcher = new CapabilityMatcher();
  const result = await matcher.match(candidate, vacancy);

  console.log(`\n🎯 ИТОГОВЫЙ SCORE: ${(result.totalScore * 100).toFixed(0)}%`);
  
  console.log("\n🧐 ЦЕПОЧКА ОБОСНОВАНИЯ (Explain Chain):");
  result.explainChain.forEach(step => console.log(`• ${step}`));

  console.log("\n📊 ДЕТАЛЬНЫЙ МЭТЧИНГ:");
  result.capabilityMatches.forEach(m => {
    console.log(`- Вакансия: ${m.vacancyCap} <-> Кандидат: ${m.candidateCap} (Score: ${m.score.toFixed(2)})`);
  });
}

runTest();
