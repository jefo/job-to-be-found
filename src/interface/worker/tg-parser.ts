import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";
import { NewMessage, NewMessageEvent } from "telegram/events";
import { Bot } from "grammy";
import 'dotenv/config';
import { addVacancyUseCase } from "../../app/add-profile";
import { initializeDb } from "../../infra/repository";
import { gatekeeper } from "../../infra/gatekeeper.service";

const apiId = parseInt(process.env.TG_API_ID || "0");
const apiHash = process.env.TG_API_HASH || "";
const stringSession = new StringSession(process.env.TG_STRING_SESSION || "");
const botToken = process.env.TELEGRAM_BOT_TOKEN || "";

const CHANNELS_TO_WATCH = [
  "smmlancer",
  "sova_freelance",
  "rabota_is_doma_vakansii",
  "digital_human",
  "distantsiya",
  "vdhl_good",
  "freelance_rabota",
  "ru_freelance"
];

async function runParser() {
  await initializeDb();
  const bot = new Bot(botToken);

  console.log("🛡️ Initializing Gatekeeper...");
  await gatekeeper.initialize();

  console.log("📡 Connecting to Telegram Client...");
  const client = new TelegramClient(stringSession, apiId, apiHash, {
    connectionRetries: 5
  });

  await client.connect();

  console.log("🔍 Validating channels and resolving IDs...");
  const resolvedIds: any[] = [];
  const channelMap: Map<string, string> = new Map();

  for (const username of CHANNELS_TO_WATCH) {
    try {
      const entity = await client.getEntity(username);
      resolvedIds.push(entity.id);
      // @ts-ignore
      channelMap.set(entity.id.toString(), entity.username || username);
      console.log(`  ✅ @${username} resolved to ${entity.id}`);
    } catch (e) {
      console.error(`  ⚠️ Skipped @${username}: ${(e as any).message}`);
    }
  }

  if (resolvedIds.length === 0) {
    console.error("❌ No valid channels found to watch. Exiting.");
    process.exit(1);
  }

  console.log(`\n🚀 Monitoring ${resolvedIds.length} channels...`);

  // LIVE Monitoring with Resolved IDs
  client.addEventHandler(async (event: NewMessageEvent) => {
    const message = event.message;
    
    // Skip if not a text message or too short
    if (!message.text || message.text.length < 60) return;

    // Local semantic filter
    const isRelevant = await gatekeeper.isWorthProcessing(message.text);
    if (!isRelevant) return;

    const channelId = message.peerId ? (message.peerId as any).channelId?.toString() : null;
    const channelName = channelId ? channelMap.get(channelId) || "unknown" : "unknown";

    console.log(`\n🆕 LIVE Vacancy from @${channelName}.`);
    
    try {
      await addVacancyUseCase({
        telegramId: `tg_${channelName}_${message.id}`,
        description: message.text,
        bot: bot
      });
      console.log(`✔️ Processed successfully.`);
    } catch (e) {
      console.error(`❌ Processing Error:`, (e as any).message);
    }
  }, new NewMessage({ incoming: true, chats: resolvedIds }));

  // Keep the process alive
  console.log("📡 Listening for updates...");
}

runParser().catch(console.error);
