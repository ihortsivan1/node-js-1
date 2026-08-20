# mini-nest — Part 1 + Part 2 + Part 3

Власний IoC-контейнер, HTTP-шар поверх `node:http` і повний request lifecycle (guards, interceptors, pipes, filters, ALS).

## Запуск

```bash
npm install
npm test
```

У Docker:

```bash
docker compose run --rm api npm test
```

## Структура

```
src/
├── decorators/           # @Injectable, @Controller, @Get, @Body...
├── container.ts          # IoC-контейнер
├── router.ts             # маршрути з метаданих
├── dispatcher.ts         # HTTP + lifecycle pipeline
├── context/
│   └── request-context.ts  # AsyncLocalStorage
├── guards/
│   └── auth.guard.ts
├── interceptors/
│   └── logging.interceptor.ts
├── pipes/
│   └── zod-validation.pipe.ts
├── filters/
│   └── exception.filter.ts
├── dto/
│   └── create-user.dto.ts
└── controllers/
    └── users.controller.ts
test/
├── container.test.ts
├── http.test.ts
├── lifecycle-order.test.ts
└── lifecycle.test.ts
```

## Життєвий цикл запиту

```
  HTTP request
       │
       ▼
┌──────────────┐
│  middleware  │  X-Request-Id → AsyncLocalStorage.run()
└──────┬───────┘
       ▼
┌──────────────┐
│    guard     │  AuthGuard: Authorization? → ні = 403
└──────┬───────┘
       ▼
┌──────────────┐
│ interceptor  │  LoggingInterceptor: before
│   :before    │
└──────┬───────┘
       ▼
┌──────────────┐
│    pipe      │  ZodValidationPipe: body → DTO
└──────┬───────┘
       ▼
┌──────────────┐
│   handler    │  метод контролера
└──────┬───────┘
       ▼
┌──────────────┐
│ interceptor  │  LoggingInterceptor: after + log ms
│   :after     │
└──────┬───────┘
       ▼
  JSON response (+ X-Request-Id)

  будь-яка помилка ↑
       │
       ▼
┌──────────────┐
│   exception  │  NotFound → 404, Validation → 400, інше → 500
│    filter    │
└──────────────┘
```

## Чому AsyncLocalStorage, а не глобальна змінна

Node.js обробляє запити **конкурентно** в одному потоці: поки один запит чекає на `await` (БД, файл), event loop встигає обробити наступний. Глобальна змінна `currentRequestId` буде перезаписана другим запитом до того, як перший дійде до логера — у логах опиниться **чужий** id.

`AsyncLocalStorage.run({ requestId }, handler)` створює **ізольований контекст** для кожного запиту. Будь-який код у ланцюжку — сервіс, репозиторій — читає `requestContext.getRequestId()` і завжди отримує **свій** id, без передачі параметром через кожен метод.

## Part 1: IoC Container

`Reflect.getMetadata('design:paramtypes', Target)` + рекурсивний `resolve()`. `@Inject(token)` для Symbol-токенів. Скоупи `singleton` / `transient`. Детекція циклів A → B → A.

## Part 2: HTTP + Decorators

`@Controller`, `@Get`, `@Post`, `@Body`, `@Param`, `@Query` — metadata-driven routing поверх `node:http`.

## Part 3: Lifecycle

| Компонент | Роль |
|-----------|------|
| **AuthGuard** | `Authorization` header → false = 403 до handler/pipe |
| **LoggingInterceptor** | `GET /users/1 — 12.3 ms` |
| **ZodValidationPipe** | `plainToInstance` замінено на `schema.safeParse`, помилки через `error.issues` |
| **ExceptionFilter** | NotFoundError → 404, ValidationError → 400, Error → 500 без stack |
| **AsyncLocalStorage** | `X-Request-Id` у контексті та відповіді |

## Acceptance criteria

```bash
grep -RE "@nestjs|express|fastify" package.json src/
grep -rn "from 'zod'" src/
grep -n "requestId" src/services/*.ts
npm test                                    # 22 passed
docker compose run --rm api npm test
```

## Приклад запиту

```bash
curl -si -H "Authorization: Bearer token" -H "X-Request-Id: my-id" http://localhost:3000/users/1
```
