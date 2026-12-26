import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { addVacancyUseCase } from '../../app/add-profile';
import { initializeDb } from '../../infra/repository';

/**
 * Constant Monitoring Worker (Simulation)
 * Periodically checks result.json for new messages and processes them.
 */
async function runIndexer() {
  await initializeDb();
  console.log("🛠 Indexer Worker Started...");

  const dataPath = path.join(__dirname, '../../../result.json');
  let lastProcessedId = 0;

  // Simple polling loop
  while (true) {
    try {
      const rawData = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
      const messages = rawData.messages.filter((m: any) => 
        m.type === 'message' && 
        m.id > lastProcessedId && 
        m.text && m.text !== ""
      );

      if (messages.length > 0) {
        console.log(`📡 Found ${messages.length} new messages.`);
        
        for (const msg of messages) {
          // Join text fragments if it's an array (TG export format)
          const fullText = Array.isArray(msg.text) 
            ? msg.text.map((t: any) => typeof t === 'string' ? t : t.text).join('')
            : msg.text;

          console.log(`⚙️ Processing Message ID: ${msg.id}`);
          
          await addVacancyUseCase({
            telegramId: `channel_${rawData.id}_${msg.id}`,
            description: fullText
          });

          lastProcessedId = msg.id;
          
          // Wait a bit to avoid LLM rate limits/costs spikes
          await new Promise(r => setTimeout(r, 2000));
        }
      }
    } catch (error) {
      console.error("Indexer Error:", error);
    }

    // Check for new data every 30 seconds
    await new Promise(r => setTimeout(r, 30000));
  }
}

runIndexer();
