# HW-09: Marketplace API — OpenAPI Contract

Перше ДЗ курсового проєкту: OpenAPI-спека + **runtime-валідація на кордоні (варіант Б)**.

## Обраний варіант

**Варіант Б** — Express-сервер з `express-openapi-validator`, який валідує запити й відповіді проти `openapi/openapi.yaml`. Помилки валідатора перекладаються у `application/problem+json`.

## Швидкий старт

```bash
npm install
npm start          # http://localhost:3000
npm test           # contract-тести
npm run verify     # lint + test
```

## Структура

```
openapi/
  openapi.yaml     # контракт API (2 ресурси, 5 операцій)
app.cjs            # Express + express-openapi-validator + in-memory дані
test/
  contract.test.mjs
README.md
```

## API (5 операцій)

| Метод | Шлях | operationId | Опис |
|-------|------|-------------|------|
| GET | `/products` | listProducts | Cursor-пагінація (`limit`, `cursor` → `items`, `next_cursor`) |
| POST | `/products` | createProduct | Створити товар |
| GET | `/products/{productId}` | getProduct | Отримати товар |
| POST | `/orders` | createOrder | Створити замовлення (**Idempotency-Key** required) |
| GET | `/orders/{orderId}` | getOrder | Отримати замовлення |

## Перевірка acceptance criteria

### 1. Спека валідна (Redocly)

```bash
npx @redocly/cli lint openapi/openapi.yaml
# exit code 0
```

### 2. Обсяг спеки

```bash
npx @redocly/cli bundle openapi/openapi.yaml -o spec.json

node -e "const s=require('./spec.json'),M=['get','post','put','patch','delete'];\
const ops=Object.entries(s.paths).flatMap(([p,v])=>Object.keys(v).filter(m=>M.includes(m)).map(m=>[p,m]));\
const idem=ops.flatMap(([p,m])=>s.paths[p][m].parameters??[]).find(x=>x.in==='header'&&/idempotency-key/i.test(x.name));\
console.log('операцій:',ops.length,'· ресурсів:',new Set(Object.keys(s.paths).map(p=>p.split('/')[1])).size);\
console.log('Idempotency-Key: required =',idem?.required,'· опис, символів =',(idem?.description??'').trim().length)"
# очікуємо: операцій ≥ 5 · ресурсів ≥ 2 · required = true · опис ≥ 40 символів
```

### 3. Idempotency-Key, cursor, problem+json

```bash
grep -c 'Idempotency-Key' openapi/openapi.yaml    # ≥ 1
grep -c 'next_cursor' openapi/openapi.yaml         # ≥ 1
grep -c 'application/problem+json' openapi/openapi.yaml  # ≥ 2
```

### 4. Contract-частина (варіант Б)

Після `npm start` (або `npm test`):

```bash
# Без Idempotency-Key → 400 problem+json
curl -si -X POST http://localhost:3000/orders \
  -H 'Content-Type: application/json' \
  -d '{"items":[{"product_id":"p1","quantity":1}]}'

# Порожній items → 400 з деталлю валідатора
curl -si -X POST http://localhost:3000/orders \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: demo-key-001' \
  -d '{"items":[]}'

# Валідний запит → 201
curl -si -X POST http://localhost:3000/orders \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: demo-key-002' \
  -d '{"items":[{"product_id":"p1","quantity":1}]}'
```

Очікувані `detail` від валідатора:
- `request/headers must have required property 'idempotency-key'`
- `request/body/items must NOT have fewer than 1 items`

### 5. Автоматичні тести

```bash
npm test
# 7 passed, exit 0
```

## Idempotency (додатковий виклик)

- Той самий `Idempotency-Key` + те саме тіло → **201** + заголовок `Idempotency-Replay: true`
- Той самий ключ + інше тіло → **422** `application/problem+json`

## Чому спека + валідатор

OpenAPI-файл сам по собі нічого не примушує — це **обіцянка**. `express-openapi-validator` з `validateResponses: true` — той, хто **звіряє**: якщо handler віддає `totalCents` замість `total_cents`, клієнт отримає 500 з detail від валідатора — рантайм-аналог contract drift.

## Гроші

Усі суми — **цілі копійки** (`total_cents`, `price_cents`), без float.
