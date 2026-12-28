# Bozor.tj

Маркетплейс Таджикистана. Сайт на Next.js, API на Express, база PostgreSQL.

## Состояние

Готовы вход и права ролей, заявки продавцов, объявления, категории и поиск (этап 5), корзина и избранное.
Оформление заказа, чаты и оплата ещё не сделаны, часть разделов админки показывает демонстрационные данные.
Открывать сайт покупателям рано.

Чтобы товары продавца были видны, админ включает подписку вручную: `/admin`, раздел «Подписки».

Фото товаров и логотипы лежат в папке `backend/uploads` на диске. До запуска их нужно перенести в S3-совместимое
хранилище и включить её в резервные копии. Текст на странице `/rules` — черновик.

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
npm run dev:api   # API:  http://localhost:4000/api/v1/health (нужен для входа)
npm run check     # типы, ESLint, Prettier, тесты (запускается перед каждым коммитом)
```

Тесты создают и стирают отдельные базы `bozor_test*` и очищают Redis номера 12, 13 и 15.

### Проверка скорости

`npm run dev` собирает каждую страницу при первом заходе, поэтому переходы в нём медленные. Скорость смотрят на боевой
сборке, предварительно остановив `npm run dev` (иначе порт 3000 занят и `start` не запустится):

```bash
npm run build
npm start
```

## SMS и первый администратор

В `backend/.env` нужна строка `CODE_SECRET` (случайная, от 32 знаков).

Пока `OSONSMS_LOGIN`, `OSONSMS_TOKEN` и `OSONSMS_SENDER` пустые, SMS не отправляются:
код печатается в окне `npm run dev:api`. В production без этих трёх значений API не запустится.

```bash
npm run admin:create -w backend   # спросит телефон, имя и пароль
```

## Поиск и ссылки (SEO)

- Адрес сайта задаёт переменная `SITE_URL` (в `.env.local`: `SITE_URL=https://ваш-домен`). Задайте её **до сборки** (`npm run build`). Из неё строятся canonical, Open Graph и sitemap. Без неё там будет `http://localhost:3000`, поэтому на настоящем сервере она обязательна.
- `/sitemap.xml` и `/robots.txt` создаются сами. Адрес товара — название латиницей и номер: `/product/plov-prazdnichnyy-12`.
- После запуска добавьте сайт в Google Search Console и Яндекс Вебмастер и отправьте им sitemap.

## Папки

- `app/`, `features/`, `components/`, `lib/`: сайт
- `backend/src/`: API (routes, service, repository по модулям), `backend/migrations/`: схема базы
- `shared/`: типы и Zod-схемы, общие для сайта и API
