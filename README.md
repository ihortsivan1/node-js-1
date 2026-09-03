# Marketplace API

Курсовий проєкт: OpenAPI-контракт + typed configuration + ротація секретів БД.

## Configuration

### Змінні середовища

| Змінна | Обовʼязкова | Опис |
|--------|-------------|------|
| `NODE_ENV` | ні (default: `development`) | Режим роботи |
| `PORT` | ні (default: `3000`) | HTTP-порт |
| `DB_HOST` | **так** | Хост Postgres |
| `DB_PORT` | ні (default: `5432`) | Порт Postgres |
| `DB_USER` | **так** | Користувач БД |
| `DB_NAME` | **так** | Імʼя бази |
| `DB_PASSWORD_FILE` | ні (default: `secrets/db_password`) | Шлях до файла з паролем |

Пароль БД **не** передається через env — лише через файл `secrets/db_password`.

### Запуск

```bash
cp .env.example .env
echo 'secret' > secrets/db_password   # має збігатися з POSTGRES_PASSWORD у compose

npm install
npm run check:env          # .env.example синхронний зі схемою
docker compose up -d postgres
npm run start              # fail-fast validate → NestJS → /health
```

Перевірка:

```bash
curl -s http://localhost:3000/health
# {"status":"ok","uptime":...,"db":"connected"}
```

### Fail-fast

Якщо обовʼязкова змінна відсутня, процес **не стартує**:

```bash
mv .env /tmp/.env.backup
env -u DB_HOST npm run start ; echo exit:$?
mv /tmp/.env.backup .env
# очікуємо: DB_HOST: Required, exit ≠ 0
```

### Ротація пароля БД (без рестарту)

```bash
# 1. Запустити стек
docker compose up -d

# 2. Запамʼятати uptime
curl -s http://localhost:3000/health | jq .uptime

# 3. Виконати ротацію
bash rotate.sh

# 4. Переконатися, що сервіс живий і uptime зріс
curl -s http://localhost:3000/health | jq .
```

`rotate.sh` виконує:
1. `ALTER ROLE app PASSWORD '...'` у Postgres
2. Оновлює `secrets/db_password`
3. `pg_terminate_backend` — старі зʼєднання закриваються, пул відкриває нові з новим паролем

> Після `docker compose down -v` Postgres повертається до стартового пароля `secret` — поверни файл: `echo secret > secrets/db_password`

### Docker (образ без секретів)

```bash
npm run build
docker build -t myapp .

docker run --rm myapp ls -a /app          # є .env.example, немає .env і secrets/
docker run --rm myapp sh -c 'cat /app/.env' 2>&1   # No such file
```

### Перевірка git / секретів

```bash
git check-ignore .env
git ls-files .env                         # порожньо
npm run check:env
```

## Архітектура конфігурації

```
process.env → zod-схема (validateEnv, fail-fast)
           → ConfigService<Env, true>
           → код

secrets/db_password → password: () => readFile()
                   → pg.Pool → PostgreSQL
```

## OpenAPI (HW-09)

Спека: `openapi/openapi.yaml`. Contract-тести (Express): `npm test`.

## Структура HW-11

```
src/config/env.schema.ts      # zod-схема + validateEnv
src/config/env.module.ts      # ConfigModule.forRoot({ validate })
src/database/database.service.ts  # pg Pool з dynamic password
scripts/check-env-example.mjs
.env.example                  # контракт (у git)
secrets/db_password           # секрет (у .gitignore)
rotate.sh
docker-compose.yml
Dockerfile + .dockerignore
```
