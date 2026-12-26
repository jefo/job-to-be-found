import { Bot, InlineKeyboard } from "grammy";
import { addProfileUseCase } from "../../app/add-profile";
import { getPersonalizedFeedUseCase } from "../../app/get-feed";
import { initializeDb, closeDbConnection, getProfileByTelegramId } from "../../infra/repository";
import {
  PREDEFINED_PROFILES,
  PredefinedProfileKey,
  getAvailableDomains,
  getProfilesByDomain,
} from "../../domain/shared/archetypes";
import * as dotenv from "dotenv";

dotenv.config();

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("❌ TELEGRAM_BOT_TOKEN is not defined in .env");
  process.exit(1);
}

const bot = new Bot(token);

/**
 * Очистка сырого текста вакансии для безопасного вывода
 */
function cleanRawText(text: string): string {
  return text.replace(/[*_`]/g, "");
}

bot.catch((err) => {
  console.error(`Error while handling update ${err.ctx.update.update_id}:`, err.error);
});

/**
 * START: Опрос пользователя
 */
bot.command("start", async (ctx) => {
  const keyboard = new InlineKeyboard()
    .text("🚀 Выбрать архетип (быстро)", "choose_archetype")
    .row()
    .text("📝 Описать себя текстом (точнее)", "write_profile")
    .row();

  await ctx.reply(
    "👋 Привет! Я — **Job To Be Found**.\n\n" +
      "Я не просто ищу вакансии по словам, я анализирую твой **граф способностей** и нахожу проекты, которые подходят тебе на уровне атомов.\n\n" +
      "Как настроим твой профиль?",
    { reply_markup: keyboard, parse_mode: "Markdown" },
  );
});

bot.callbackQuery("choose_archetype", async (ctx) => {
  const keyboard = new InlineKeyboard();
  getAvailableDomains().forEach((domain) => {
    keyboard.text(domain, `domain:${domain}`).row();
  });
  await ctx.editMessageText("Выбери свою основную сферу деятельности:", {
    reply_markup: keyboard,
  });
});

bot.callbackQuery("write_profile", async (ctx) => {
  await ctx.editMessageText(
    "Просто отправь мне текст о себе в следующем сообщении.\n\n" +
      "**Совет:** Напиши, что ты умеешь делать, какие инструменты используешь и в каких нишах работал. \n\n" +
      "_Пример: Я SMM-лид, монтирую Reels в CapCut, умею делать карточки для WB и писать воронки через сторителлинг._",
    { parse_mode: "Markdown" },
  );
});

/**
 * Обработка произвольного текста (Создание профиля V2)
 */
bot.on("message:text", async (ctx) => {
  if (ctx.message.text.startsWith("/")) return; // Пропускаем команды

  const telegramId = ctx.from.id.toString();
  const chatId = ctx.chat.id;
  const statusMsg = await ctx.reply("🧠 Анализирую твой опыт и строю граф способностей...");

  try {
    const profile = await addProfileUseCase({
      telegramId,
      description: ctx.message.text,
    });

    const capsInfo = profile.data.capabilities
      .slice(0, 5)
      .map((c) => `• ${c.action} ${c.object} (${c.cluster})`)
      .join("\n");

    await ctx.api.editMessageText(
      chatId,
      statusMsg.message_id,
      `✅ Профиль готов!\n\n` +
        `**Твои ключевые способности:**\n${capsInfo}\n\n` +
        "Теперь я в реальном времени мониторю каналы и пришлю уведомление, как только появится подходящий проект.\n\n" +
        "👉 Нажми /feed, чтобы посмотреть текущие мэтчи.",
      { parse_mode: "Markdown" },
    );
  } catch (e) {
    console.error(e);
    await ctx.api.editMessageText(
      chatId,
      statusMsg.message_id,
      "❌ Ошибка при анализе профиля. Попробуй описать чуть подробнее.",
    );
  }
});

/**
 * CALLBACK: Выбор домена -> Показ архетипов
 */
bot.callbackQuery(/^domain:(.+)$/, async (ctx) => {
  const domain = ctx.match[1];
  const profiles = getProfilesByDomain(domain);

  const keyboard = new InlineKeyboard();
  profiles.forEach((profile) => {
    keyboard.text(profile.specialty_title, `archetype:${profile.key}`).row();
  });
  keyboard.text("⬅️ Назад", "choose_archetype").row();

  await ctx.editMessageText(
    `Отлично! Теперь выбери специализацию в рамках **${domain}**:`,
    { reply_markup: keyboard },
  );
});

/**
 * CALLBACK: Выбор архетипа -> Сохранение профиля
 */
bot.callbackQuery(/^archetype:(.+)$/, async (ctx) => {
  const archetypeKey = ctx.match[1] as PredefinedProfileKey;
  const telegramId = ctx.from.id.toString();
  const archetype = PREDEFINED_PROFILES[archetypeKey];

  if (!archetype) {
    await ctx.answerCallbackQuery("Архетип не найден");
    return;
  }

  const chatId = ctx.chat?.id;
  if (!chatId) return;

  await ctx.answerCallbackQuery(`Выбран: ${archetypeKey}`);
  const statusMsg = await ctx.reply(
    `⚙️ Загружаю способности для архетипа **${archetype.specialty_title}**...`,
  );

  try {
    // В V2 мы всё равно прогоняем через пайплайн для векторизации даже архетипы
    const desc = `${archetype.specialty_title}. Умею: ${archetype.capabilities
      .map((c) => `${c.action} ${c.object} (${c.context})`)
      .join(", ")}`;

    await addProfileUseCase({
      telegramId,
      description: desc,
    });

    await ctx.api.editMessageText(
      chatId,
      statusMsg.message_id,
      `✅ Профиль настроен!\n\n` +
        "Теперь я буду искать вакансии, которые максимально покрывают твой граф способностей.\n\n" +
        "👉 Используй команду /feed для просмотра ленты.",
      { parse_mode: "Markdown" },
    );
  } catch (e) {
    console.error(e);
    await ctx.api.editMessageText(
      chatId,
      statusMsg.message_id,
      "❌ Ошибка при создании профиля.",
    );
  }
});

/**
 * FEED: Вывод с объяснением связей (V2)
 */
bot.command("feed", async (ctx) => {
  const telegramId = ctx.from?.id.toString();
  if (!telegramId) return;

  const chatId = ctx.chat?.id;
  if (!chatId) return;

  const profile = await getProfileByTelegramId(telegramId);
  if (!profile) {
    await ctx.reply("❌ Сначала создай свой профиль через /start");
    return;
  }

  const statusMsg = await ctx.reply(`🔍 Ищу лучшие проекты для тебя...`);

  try {
    const feed = await getPersonalizedFeedUseCase({
      telegramId,
      relevanceThreshold: 0.3, // Поднимаем планку для качества
    });

    if (feed.length === 0) {
      await ctx.api.editMessageText(
        chatId,
        statusMsg.message_id,
        "📭 Пока нет новых вакансий с высоким соответствием. Я пришлю уведомление, когда они появятся!",
      );
      return;
    }

    await ctx.api.deleteMessage(chatId, statusMsg.message_id);

    for (const res of feed) {
      const score = (res.score * 100).toFixed(0);
      const cleanedText = cleanRawText(res.vacancy.rawText);

      let message = `🎯 **Match Score: ${score}%**\n\n`;
      message += `${cleanedText.substring(0, 600)}${cleanedText.length > 600 ? "..." : ""}\n\n`;

      if (res.reasons && res.reasons.length > 0) {
        message += `🧐 **Почему подходит:**\n`;
        res.reasons.slice(0, 3).forEach((r) => {
          message += `• ${r}\n`;
        });
      }

      try {
        await ctx.reply(message, { parse_mode: "Markdown" });
      } catch (replyError) {
        await ctx.reply(`🎯 Match: ${score}%\n\n${cleanedText.substring(0, 400)}...`);
      }
    }
  } catch (error) {
    console.error("Feed error:", error);
    await ctx.reply("❌ Ошибка при получении ленты.");
  }
});

// Start
const start = async () => {
  await initializeDb();
  console.log("🚀 Бот запущен (V2 Capability Engine).");
  bot.start();
};

start();

process.once("SIGINT", () => closeDbConnection());
process.once("SIGTERM", () => closeDbConnection());
