import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { executeQuery, initializeDb } from './src/infra/postgres.repository';

/**
 * Импортер Телеграм-экспорта в промежуточную очередь.
 */
async function importTelegramJson(filePath: string) {
  console.log(`📂 Читаем файл: ${filePath}`);
  
  const rawData = fs.readFileSync(filePath, 'utf8');
  const data = JSON.parse(rawData);
  
  console.log(`📊 Всего сообщений в файле: ${data.messages.length}`);
  
  await initializeDb();
  let count = 0;

  for (const msg of data.messages) {
    if (msg.type !== 'message') continue;

    // Собираем текст из разных сущностей (ссылки, хэштеги, текст)
    let fullText = "";
    if (typeof msg.text === 'string') {
      fullText = msg.text;
    } else if (Array.isArray(msg.text)) {
      fullText = msg.text.map((t: any) => typeof t === 'string' ? t : t.text).join("");
    }

    if (!fullText || fullText.length < 50) continue; // Пропускаем короткие/пустые

    try {
      await executeQuery(
        "INSERT INTO raw_ingestion_queue (source, external_id, raw_text) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        ['telegram_export', msg.id.toString(), fullText],
        () => {}
      );
      count++;
    } catch (e) {
      console.error(`❌ Ошибка на сообщении ${msg.id}:`, e);
    }
  }

  console.log(`✅ Импортировано в очередь: ${count} вакансий.`);
}

const targetPath = process.argv[2] || path.join(process.cwd(), 'ChatExport/result.json');
importTelegramJson(targetPath).catch((error) => {
  console.error(error);
  process.exit(1);
});
