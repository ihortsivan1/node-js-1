# HW-05: Docker — Express API + Postgres

Express API з двома ендпойнтами (`GET /health`, `GET /users`) + Postgres 17, упаковані в multi-stage Docker-образ і піднімаються однією командою.

## Швидкий старт

```bash
docker compose up -d --build
```

Перевірка:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/health   # → 200
curl -s http://localhost:3000/users                                     # → JSON-масив users
```

Зупинка:

```bash
docker compose down
```

> **CI / production без dev-override:** `docker compose -f docker-compose.yml up -d --build`

## Dev-режим (hot-reload)

`docker-compose.override.yml` автоматично підмерджується: bind mount `./src` + `nodemon` через builder-стадію Dockerfile.

## Структура

```
├── Dockerfile                  # multi-stage: builder → runner
├── Dockerfile.single           # одностадійна збірка (для порівняння розміру)
├── .dockerignore
├── docker-compose.yml          # CI/production (без bind mount)
├── docker-compose.override.yml # dev: bind mount, hot-reload
├── init.sql                    # початкова схема Postgres
├── src/
│   ├── index.ts                # Express: /health, /users
│   └── db.ts                   # pg Pool
└── README.md
```

## Ендпойнти

| Метод | Шлях | Опис |
|-------|------|------|
| GET | `/health` | 200 + `{ status: "ok", db: "connected" }` або 503 якщо БД недоступна |
| GET | `/users` | Список користувачів з Postgres |

## Перевірка acceptance criteria

```bash
# Multi-stage
grep -c '^FROM' Dockerfile                    # → 2
grep -n 'npm ci' Dockerfile                   # runner містить --omit=dev

# Кеш шарів
grep -n 'COPY' Dockerfile                     # package.json раніше за src/

# Non-root
docker build -t node-js-api:multi .
docker run --rm node-js-api:multi id -u         # → 1000 (≠ 0)

# .dockerignore
grep -E 'node_modules|\.git' .dockerignore

# Healthcheck (~30 с після старту)
docker compose -f docker-compose.yml up -d --build
docker inspect --format '{{.State.Health.Status}}' $(docker compose -f docker-compose.yml ps -q api)

# CI без override (немає bind mount на ./src)
docker compose -f docker-compose.yml config | grep -c 'source: ./src'   # → 0
```

## Persistence Postgres

Перевірка, що дані переживають `docker compose down` (без `-v`):

```bash
# 1. Підняти стек
docker compose -f docker-compose.yml up -d --build

# 2. Створити таблицю
docker compose -f docker-compose.yml exec postgres \
  psql -U app -d app -c "CREATE TABLE persistence_test (id serial, note text);"

# 3. Вставити рядок
docker compose -f docker-compose.yml exec postgres \
  psql -U app -d app -c "INSERT INTO persistence_test (note) VALUES ('survived restart');"

# 4. Зупинити без видалення volume
docker compose -f docker-compose.yml down

# 5. Підняти знову
docker compose -f docker-compose.yml up -d

# 6. Переконатися, що дані на місці
docker compose -f docker-compose.yml exec postgres \
  psql -U app -d app -c "SELECT * FROM persistence_test;"
# → survived restart
```

## Генерація self-signed сертифіката

Не потрібна для цього ДЗ — TLS був у HW-03.

## Розмір образу: multi-stage vs single-stage

Після збірки обох образів:

```bash
docker build -t node-js-api:multi .
docker build -f Dockerfile.single -t node-js-api:single .
docker images node-js-api
```

| Тег | Стадії | Розмір |
|-----|--------|--------|
| `multi` | builder + runner (`npm ci --omit=dev`) | **251 MB** |
| `single` | одна стадія (dev + prod залежності) | **289 MB** |

**Пояснення:** multi-stage образ на 38 MB менший, бо у фінальну стадію потрапляють лише production-залежності та скомпільований `dist/`, без TypeScript, devDependencies і вихідних `.ts`-файлів.

## Як це працює

### 1. Multi-stage build

```
builder (npm ci + tsc)  →  runner (npm ci --omit=dev + dist/)
         ↓                          ↓
   typescript, nodemon          express, pg
   вихідний src/                тільки dist/
```

### 2. Кеш шарів

`COPY package*.json` + `npm ci` **до** `COPY src/` — Docker кешує шар залежностей. Зміна одного рядка в `src/index.ts` не перезапускає `npm ci`.

### 3. Non-root

`USER node` у runner-стадії — процес працює від uid 1000, не root. Якщо контейнер зламано, атакуючий не отримує root у контейнері.

### 4. HEALTHCHECK

Docker періодично б'є у `/health`. Якщо API або БД недоступні — контейнер стає `unhealthy`, orchestrator може перезапустити.

### 5. depends_on + service_healthy

`api` чекає, поки Postgres пройде `pg_isready` — інакше API стартує раніше БД і `/health` повертає 503.

### 6. Named volume `pgdata`

Дані Postgres зберігаються у volume, а не в контейнері. `docker compose down` без `-v` не видаляє volume.

## Змінні середовища

| Змінна | Значення (compose) |
|--------|-------------------|
| `DATABASE_URL` | `postgres://app:secret@postgres:5432/app` |
| `PORT` | `3000` |

Секрети передаються через `docker-compose.yml` runtime env, **не** через `ENV` у Dockerfile — інакше вони залишаться в шарах образу.
