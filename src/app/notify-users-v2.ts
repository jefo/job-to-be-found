import { Vacancy } from "./vacancy.entity";
import { getAllProfiles } from "../infra/postgres.repository";
import { CapabilityMatcher } from "../engine/matcher";
import { CapabilityProfile } from "../engine/schema";
import { Bot } from "grammy";

const matcher = new CapabilityMatcher();

/**
 * Активный Агент V2: Уведомления на основе Capability Match
 */
export const notifyRelevantUsersV2 = async (vacancy: Vacancy, bot: Bot) => {
  console.log(`[Agent V2] Checking users for vacancy: ${vacancy.telegramId}`);

  const allProfiles = await getAllProfiles();
  
  for (const profile of allProfiles) {
    try {
      const match = await matcher.match(
        profile.data as unknown as CapabilityProfile,
        vacancy.data as unknown as CapabilityProfile
      );

      // Порог для пуша - 0.4 (достаточно ликвидный мэтч)
      if (match.totalScore >= 0.4) {
        console.log(`[Agent V2] Notifying user ${profile.telegramId} (Score: ${match.totalScore.toFixed(2)})`);
        
        const score = (match.totalScore * 100).toFixed(0);
        const cleanedText = vacancy.rawText.replace(/[*_`]/g, '');

        let message = `🔔 **Агент нашел проект для тебя!**\n`;
        message += `🎯 **Match Score: ${score}%**\n\n`;
        message += `${cleanedText.substring(0, 500)}...\n\n`;
        
        if (match.explainChain.length > 0) {
          message += `🧐 **Почему это мэтч:**\n`;
          // Берем топ-2 самых сильных обоснования
          match.explainChain.slice(0, 2).forEach(insight => {
            message += `• ${insight}\n`;
          });
        }

        await bot.api.sendMessage(profile.telegramId, message, { parse_mode: "Markdown" });
      }
    } catch (err) {
      console.error(`[Agent V2] Error matching for profile ${profile.telegramId}:`, err);
    }
  }
};
