# mini-nest — Part 1 + Part 2

Власний IoC-контейнер (Part 1) + HTTP-шар поверх `node:http` з декораторами маршрутів (Part 2).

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
├── decorators/
│   ├── injectable.ts      # @Injectable({ scope? })
│   ├── inject.ts          # @Inject(token)
│   ├── controller.ts      # @Controller(prefix)
│   ├── methods.ts         # @Get / @Post
│   └── params.ts          # @Body, @Param, @Query
├── container.ts           # IoC-контейнер
├── router.ts              # збір маршрутів із метаданих
├── dispatcher.ts          # HTTP-шар поверх node:http
├── pipes/
│   └── validation.pipe.ts # class-validator + class-transformer
├── dto/
│   └── create-user.dto.ts
├── controllers/
│   └── users.controller.ts
├── services/
│   └── users.service.ts
└── app.ts                 # createApp([Controllers...])
test/
├── setup.ts
├── container.test.ts
└── http.test.ts
```

## Part 1: IoC Container

TypeScript з `emitDecoratorMetadata: true` під час компіляції записує типи параметрів конструктора у метадані класу через `Reflect.defineMetadata('design:paramtypes', [DepA, DepB], Target)`. Це працює **лише якщо на класі є хоч один декоратор** (наприклад, `@Injectable()`) — без декоратора метадані не генеруються, навіть при увімкненому `emitDecoratorMetadata`.

Контейнер читає ці типи через `Reflect.getMetadata('design:paramtypes', Target)` і рекурсивно створює кожну залежність.

## Part 2: HTTP + Decorators

### Як параметр-декоратор знає, куди підставити значення

`@Body()`, `@Param('id')`, `@Query('limit')` — це **parameter decorators**. TypeScript викликає їх під час оголошення класу і передає `(target, propertyKey, parameterIndex)`. Декоратор записує у метадані методу мапу `{ [parameterIndex]: { type: 'body' | 'param' | 'query', name? } }` через `Reflect.defineMetadata`.

Під час HTTP-запиту диспетчер:
1. Знаходить маршрут через `Router` (читає метадані `@Controller` + `@Get`/`@Post`)
2. Резолвить контролер через IoC-контейнер
3. Читає мапу параметрів методу
4. Будує масив аргументів: `pathParams['id']` для `@Param`, `url.searchParams` для `@Query`, JSON body для `@Body`
5. Для `@Body()` з типом DTO — `plainToInstance` + `validate`, інакше 400 з `{ field, constraints }`
6. Викликає метод контролера і серіалізує результат у JSON

### Приклад

```typescript
@Injectable()
@Controller('users')
class UsersController {
  constructor(private usersService: UsersService) {}

  @Get(':id')
  getById(@Param('id') id: string) {
    return { id };
  }

  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }
}
```

## Acceptance criteria

```bash
grep -RE "@nestjs|express|fastify" package.json src/
grep -rn "Reflect.getMetadata" src/
npm test                                    # 13 passed
docker compose run --rm api npm test
```
