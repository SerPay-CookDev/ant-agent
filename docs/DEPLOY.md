# Деплой ANT (GitHub → Vercel)

Проект собран так, чтобы задеплоился без единого секрета: ключи хранятся в браузере юзера,
а сервер только проксирует запросы к моделям.

## Вариант A — через интерфейс (самый быстрый)

1. Создай репозиторий на GitHub (Private или Public — на твой выбор).
2. Залей содержимое папки \`anthill/\`:

   git init
   git add -A
   git commit -m "ANT: web-ядро агентной платформы"
   git branch -M main
   git remote add origin git@github.com:<твой-юзер>/<репо>.git
   git push -u origin main

3. Открой [vercel.com/new](https://vercel.com/new) → Import Project → выбери репозиторий.
4. Framework Preset: **Next.js** (определится сам). Build Command: \`next build\` (по умолчанию).
5. Deploy. Через ~2 минуты получишь \`https://<имя>.vercel.app\`.

Переменные окружения в Vercel (Settings → Environment Variables) — **необязательны**:

| Переменная | Зачем |
|---|---|
| \`NEXT_PUBLIC_SUPABASE_URL\` | облачная синхронизация агентов |
| \`NEXT_PUBLIC_SUPABASE_ANON_KEY\` | то же |
| \`POLLINATIONS_KEY\` | если хочешь снять лимит 1 ответ / 45 с на сервере |

## Вариант B — через CLI

    npm i -g vercel
    vercel login
    vercel            # preview
    vercel --prod     # прод

## Вариант C — GitHub Actions (деплой по пушу)

Файл \`.github/workflows/deploy.yml\`:

    name: deploy
    on:
      push:
        branches: [main]
    jobs:
      deploy:
        runs-on: ubuntu-latest
        steps:
          - uses: actions/checkout@v4
          - uses: actions/setup-node@v4
            with:
              node-version: 22
          - run: npm ci
          - run: npm run build
          - uses: amondnet/vercel-action@v25
            with:
              vercel-token: \${{ secrets.VERCEL_TOKEN }}
              vercel-org-id: \${{ secrets.VERCEL_ORG_ID }}
              vercel-project-id: \${{ secrets.VERCEL_PROJECT_ID }}
              vercel-args: "--prod"

Секреты (\`VERCEL_TOKEN\`, \`VERCEL_ORG_ID\`, \`VERCEL_PROJECT_ID\`) добавляются в
Settings → Secrets and variables → Actions.

## Бесплатные тарифы и их границы

- **Vercel Hobby**: 100 GB трафика/мес, сборки бесплатны. Наш серверный роут только
  стримит ответ модели — трафика мало.
- **Pollinations (anonymous)**: 1 ответ в 45 секунд на IP. Клиент сам ждёт и повторяет.
  Свой ключ (enter.pollinations.ai) снимает ограничение.
- **OpenRouter**: нужны бесплатные модели \`:free\` и свой API key. Это лучший вариант
  для режима «рой», где несколько агентов отвечают параллельно.
- **Supabase Free**: 500 MB БД, 50k MAU — для синхронизации агентов хватает с запасом.
