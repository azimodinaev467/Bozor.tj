# Bozor.tj

Маркетплейс Таджикистана. Сайт на Next.js, API на Express, база PostgreSQL.

## Состояние

Готов каркас (этап 2). Сайт пока показывает демонстрационные данные и не обращается к API:
вход, товары, заказы и оплата появятся на следующих этапах. Открывать сайт покупателям рано.

## Что нужно

- Node.js 24 или новее
- PostgreSQL 18
- Redis (на Windows: Memurai Developer, ставится от имени администратора)

## Первый запуск

```bash
npm install
cp backend/.env.example backend/.env   # впишите свой пароль PostgreSQL в DATABASE_URL
npm run db:create -w backend
npm run migrate
```

## Работа

```bash
npm run dev       # сайт: http://localhost:3000
npm run dev:api   # API:  http://localhost:4000/health
npm run check     # типы, ESLint, Prettier, тесты (запускается перед каждым коммитом)
```

Тесты базы создают и стирают отдельную базу `bozor_test` на том же сервере.

## Папки

- `app/`, `features/`, `components/`, `lib/`: сайт
- `backend/src/`: API (routes, service, repository по модулям), `backend/migrations/`: схема базы
- `shared/`: типы и Zod-схемы, общие для сайта и API
