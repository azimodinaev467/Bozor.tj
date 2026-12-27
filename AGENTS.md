# Bozor.tj

Next.js 15 (App Router) в корне, Express API в `backend/`, общие Zod-схемы в `shared/`. Команды и структура: `README.md`.

- Дизайн утверждён: внешний вид не менять без просьбы. Сначала мобильная версия (390px), потом ПК (1440px).
- Картинки в `public/` хранятся в git без LFS.
- Стили: Tailwind CSS v4, настройки темы в `app/globals.css`.
- TypeScript strict, без `any` и `@ts-ignore`. Перед коммитом `npm run check`.
