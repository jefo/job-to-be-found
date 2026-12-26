#!/bin/bash

# Job To Be Found — локальная установка
set -e

echo "🚀 Job To Be Found setup"

if ! command -v node >/dev/null 2>&1; then
  echo "❌ Нужен Node.js 20+"
  exit 1
fi

npm install

if [ ! -f .env ]; then
  cp .env.example .env
  echo "📝 Создан .env — заполните LLM_API_KEY"
fi

echo "🔍 TypeScript type check..."
npm run type-check

echo ""
echo "Готово. Дальше:"
echo "  docker compose up -d postgres"
echo "  npm run bot:start"
echo "  npm run import:telegram -- path/to/result.json"
