import { executeQuery, initializeDb } from "../../infra/postgres.repository";
import { IngestionEngine } from "../../engine/ingestion";
import { CapabilityPipeline } from "../../engine/pipeline";
import { PostgresGraphStore } from "../../engine/graph-store";
import * as dotenv from "dotenv";

dotenv.config();

const BATCH_SIZE = 5; // Небольшая пачка для надежности и LLM лимитов

async function runBatchProcessor() {
  console.log("🚀 Запуск пакетного обработчика вакансий из очереди...");
  
  await initializeDb();
  
  const graphStore = new PostgresGraphStore();
  const pipeline = new CapabilityPipeline(graphStore, process.env.LLM_API_KEY!);
  const ingestion = new IngestionEngine(pipeline);

  while (true) {
    // 1. Берем пачку задач
    const tasks = await executeQuery(
      "SELECT id, raw_text FROM raw_ingestion_queue WHERE status = 'pending' LIMIT $1",
      [BATCH_SIZE],
      (row) => row
    );

    if (tasks.length === 0) {
      console.log("✅ Все вакансии в очереди обработаны.");
      break;
    }

    console.log(`📦 Обрабатываем пачку из ${tasks.length} вакансий...`);

    for (const task of tasks) {
      try {
        console.log(`🔹 Обработка сообщения #${task.id}...`);
        
        await ingestion.ingestVacancy(`tg_${task.id}`, task.raw_text);

        await executeQuery(
          "UPDATE raw_ingestion_queue SET status = 'processed' WHERE id = $1",
          [task.id],
          () => {}
        );
      } catch (e) {
        console.error(`❌ Ошибка при обработке #${task.id}:`, e);
        await executeQuery(
          "UPDATE raw_ingestion_queue SET status = 'error', error_message = $1 WHERE id = $2",
          [(e as any).message, task.id],
          () => {}
        );
      }
    }
    
    console.log(`--- Пачка завершена. Ждем немного... ---`);
    await new Promise(r => setTimeout(r, 2000)); // Пауза для стабильности
  }
}

runBatchProcessor().catch(console.error);
