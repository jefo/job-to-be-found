import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";
import qrcode from "qrcode-terminal";
import input from "input";
import 'dotenv/config';

const apiId = parseInt(process.env.TG_API_ID || "0");
const apiHash = process.env.TG_API_HASH || "";

async function generate() {
  console.log("🚀 Запуск QR-авторизации (Strict Mode)...");
  
  const client = new TelegramClient(new StringSession(""), apiId, apiHash, {
    connectionRetries: 5,
    deviceModel: "JobToBeFound Desktop",
    useWSS: true
  });

  await client.connect();

  try {
    // Согласно твоему .d.ts, пароль передается прямо в опции QR-логина
    await client.signInUserWithQrCode(
      { apiId, apiHash },
      {
        qrCode: async (code) => {
          const url = `tg://login?token=${code.token.toString("base64url")}`;
          console.log("\n📷 ОТСКАНИРУЙ ЭТОТ КОД В ТЕЛЕГРАМ:");
          console.log("(Настройки -> Устройства -> Подключить устройство)\n");
          qrcode.generate(url, { small: true });
          console.log("\nОжидание сканирования...");
        },
        password: async (hint) => {
          console.log(`\n🔐 Обнаружена двухфакторная аутентификация!`);
          if (hint) console.log(`Подсказка для пароля: ${hint}`);
          return await input.text("Введите ваш 2FA пароль: ");
        },
        onError: async (err) => {
          // Если это не техническая ошибка 2FA, выводим её
          if (!err.message.includes("2FA") && !err.message.includes("password")) {
            console.error("\n❌ Ошибка в процессе:", err.message);
          }
          return false; 
        }
      }
    );

    console.log("\n✅ УСПЕХ! Авторизация завершена.");
    console.log("🔥 Твоя сессия (TG_STRING_SESSION):\n");
    console.log(client.session.save());
    console.log("\nСкопируй её в .env и запускай парсер.");

  } catch (error: any) {
    console.error("\n❌ Критическая ошибка:", error.message);
  } finally {
    await client.disconnect();
    process.exit(0);
  }
}

generate();
