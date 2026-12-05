#!/usr/bin/env bash
# Публикация ANT: GitHub -> Vercel.
# Нужны переменные окружения:
#   GH_PAT       — personal access token GitHub (scope: repo)
#   VERCEL_TOKEN — токен Vercel (dashboard -> Account Settings -> Tokens)
#   REPO_NAME    — имя репозитория (по умолчанию ant-agent)
set -euo pipefail

REPO_NAME="${REPO_NAME:-ant-agent}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"

if [ -z "${GH_PAT:-}" ] || [ -z "${VERCEL_TOKEN:-}" ]; then
  echo "Нужны GH_PAT и VERCEL_TOKEN. См. README, раздел «Деплой»." >&2
  exit 1
fi

cd "$DIR"

echo "== 1. коммит =="
git add -A
if git diff --cached --quiet; then
  echo "   изменений нет"
else
  git commit -q -m "ANT: авtодеплой $(date +%Y-%m-%d)"
fi

echo "== 2. GitHub =="
if ! git remote get-url origin >/dev/null 2>&1; then
  USER=$(curl -s -H "Authorization: Bearer $GH_PAT" https://api.github.com/user | sed -n 's/.*"login": *"\([^"]*\)".*/\1/p' | head -1)
  curl -s -X POST -H "Authorization: Bearer $GH_PAT" \
    -H "Accept: application/vnd.github+json" \
    https://api.github.com/user/repos \
    -d "{\"name\":\"$REPO_NAME\",\"private\":false,\"description\":\"ANT - бесплатные ИИ-агенты с коннекторами\"}" \
    -o /tmp/repo.json || true
  git remote add origin "https://x-access-token:$GH_PAT@github.com/$USER/$REPO_NAME.git"
  git push -u origin main
else
  git push -u origin main
fi

echo "== 3. Vercel =="
command -v vercel >/dev/null 2>&1 || npm i -g vercel --silent
vercel --prod --token "$VERCEL_TOKEN" --yes

echo "== готово =="
vercel ls --token "$VERCEL_TOKEN" 2>/dev/null | head -10 || true
