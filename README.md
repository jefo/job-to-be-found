# Job To Be Found

Семантический фильтр вакансий из Telegram-каналов: превращает грязный поток сообщений в нормализованные профили способностей и находит подходящие заказы через гибридный скоринг.

Собирал для себя, чтобы читать десятки каналов одним потоком и не тонуть в дублях и нерелевантных сообщениях. Делюсь как есть: это рабочий V2-прототип, а не продакшен-сервис.

## Что внутри

Пайплайн: сырой текст → шумоподавление → LLM-нормализация → векторизация → мэтчинг с объяснением.

1. **Импорт.** `import-telegram-json.ts` загружает экспорт Telegram (`result.json`) в очередь `raw_ingestion_queue`; `tg-parser.ts` слушает выбранные каналы через MTProto.
2. **Шумоподавление.** Точные дубли отсекаются по `raw_text` (`findDuplicateVacancy`). Перед дорогим LLM-вызовом локальный **Gatekeeper** сравнивает сообщение с описаниями кластеров онтологии через эмбеддинги и выбрасывает нерелевантное (порог 0.60).
3. **Извлечение способностей.** LLM (по умолчанию DeepSeek, любой OpenAI-совместимый API) разбирает текст на **Capability Units**: `action` + `object` + `context` + `cluster` + `confidence` + `reasoning`. Активная онтология кластеров читается из PostgreSQL, а не из кода; незнакомые способности попадают в `needs_discovery`.
4. **Хранение.** Локальная модель `Xenova/paraphrase-multilingual-MiniLM-L12-v2` (384 измерения, RU/EN, офлайн) считает эмбеддинг для каждой способности на этапе ingestion. Векторы лежат в PostgreSQL + `pgvector` (`atomic_capabilities`, HNSW-индекс).
5. **Мэтчинг.** `CapabilityMatcher` сравнивает способности кандидата и вакансии:

   ```text
   score = semantic_similarity * 0.6
         + cluster_bonus(0.35)   // одинаковый кластер способностей
         + context_bonus(0.05)   // одинаковый контекст
   score *= confidence(candidate) * confidence(vacancy)
   score *= seniority_multiplier
   score += evidence_bonus (до +20% за артефакты в профиле)
   ```

   Результат — не просто число, а `explainChain`: какие способности совпали, через какой кластер и где разрыв.
6. **Самообучение онтологии.** `SelfLearningEngine` собирает способности из `needs_discovery`, просит LLM найти общий новый кластер и добавляет его в `ontology_clusters`. Следующие ingestion-прогоны используют обновлённую онтологию.

## Стек

- TypeScript, Node.js 20+
- PostgreSQL + `pgvector` (HNSW)
- LlamaIndex + OpenAI-совместимый LLM (DeepSeek по умолчанию)
- `@xenova/transformers` для локальных эмбеддингов
- `grammy` (бот), `telegram` / MTProto (парсер каналов)

## Быстрый старт

```bash
npm install
cp .env.example .env
# заполните LLM_API_KEY (и при необходимости TG_* / TELEGRAM_BOT_TOKEN)
docker compose up -d postgres
npm run type-check
```

Схема БД и стартовые кластеры онтологии создаются приложением при старте (`initializeDb`).

Подключение Telegram (для парсинга каналов):

```bash
npm run auth:telegram        # QR-вход, сохраните TG_STRING_SESSION в .env
npm run import:telegram -- path/to/result.json
npm run bot:start            # Telegram-бот: профиль -> /feed
npm run parser:start         # слушать каналы из CHANNELS_TO_WATCH
```

## Eval и build in public

В репозитории есть стенд для замеров качества матчинга по доменам:

```bash
npm run eval:selftest
npm run eval -- --dataset eval/datasets/starter.json --k 3 \
  --out eval/results/my-run.json
```

Что делает `npm run eval`:

- берёт размеченный датасет (`eval/datasets/*.json`): кандидаты, вакансии,
  `relevant`-метки и признак `supported` у домена;
- считает эмбеддинги один раз, как при ingestion, и прогоняет
  `CapabilityMatcher` по всем парам кандидат × вакансия;
- выводит `P@k`, `R@k`, `MRR` по кандидатам, доменам, группам
  `supported` / `uncovered` и общий итог;
- сохраняет воспроизводимый JSON с версией датасета, `k`, моделью
  эмбеддингов и commit hash.

`eval/datasets/starter.json` — **синтетический стартовый набор** для проверки
самого стенда, а не доказательство качества движка. `eval/datasets/real-seed.json`
— первый набор из реальных вакансий (24 шт., только извлечённые профили без
сырых текстов; разметка ассистентом, без человеческого ревью и held-out).
Базовый замер: [docs/releases/2026-12-26-real-seed-baseline.md](docs/releases/2026-12-26-real-seed-baseline.md).
Для выводов нужен размеченный и проверенный человеком датасет с held-out
(тексты вакансий в публичный репозиторий не коммитятся).

Формат релизных заметок и правила замеров — в
[docs/releases/README.md](docs/releases/README.md) и
[docs/releases/TEMPLATE.md](docs/releases/TEMPLATE.md).

## Проверки

Отдельного unit-тест-раннера и CI пока нет — это честный статус репозитория. Есть ручные сценарии-скрипты, которым нужны PostgreSQL и `LLM_API_KEY`:

- `npm run test:matching` — матчинг двух CapabilityProfile (скачает локальную модель эмбеддингов при первом запуске)
- `npm run test:capability-pipeline` — ingestion → извлечение → мэтчинг
- `npm run test:self-learning` — цикл discovery онтологии
- `npm run test:e2e` и `npm run test:e2e:real-data` — E2E-сценарии на демо-данных

`npm run type-check` и `npm run eval:selftest` проходят без ошибок.

## Ограничения

- **V2-прототип, не продакшен.** Нет публичного бенчмарка precision/recall и замеров стоимости/латентности.
- **Дедупликация только точная** (по `raw_text`); семантические дубли пока не склеиваются.
- **Поиск пока перебирает вакансии в коде** (`getPersonalizedFeedUseCase` → `CapabilityMatcher`), хотя векторы и ANN-индекс уже хранятся в БД. Векторный retrieval первым шагом — в планах.
- **Парсер зависит от Telegram-экспорта или MTProto-сессии** и от стабильности формата сообщений. Ответственность за данные и соблюдение правил Telegram — на пользователе.
- **Реальных данных в репозитории нет.** В `.env` и локальной папке могут быть только ваши секреты и выгрузки; они не коммитятся.
- **Онтология и промпты рассчитаны на русскоязычные вакансии** (эмбеддинги мультиязычные).
- Оценка качества зависит от LLM: `confidence`, `reasoning` и кластеры могут быть неточными.

## Документация

- [Концепция](docs/concept.md)
- [Модель способностей](docs/capability-model.md)
- [Архитектура](docs/architecture.md)
- [Eval и release notes](docs/releases/README.md)
- [Roadmap: вехи по бизнес-ценности](docs/roadmap.md)

## Планы

- Датасет для оценки качества и метрики precision/recall на реальных вакансиях.
- Векторный retrieval вместо полного перебора.
- Публичный слой аналитики спроса: дашборд по нормализованным вакансиям и открытый API (пока не появится причина закрыть).
- Веб-витрина и нормальный UX для ленты.

## Лицензия

MIT — см. [LICENSE](LICENSE).
