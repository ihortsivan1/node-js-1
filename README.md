# mini-nest — Part 1: IoC Container

Власний IoC-контейнер з `@Injectable()`, `@Inject(token)`, скоупами та детекцією циклів.

## Запуск

```bash
npm install
npm test
```

У Docker (образ із multi-stage Dockerfile):

```bash
docker compose run --rm api npm test
```

## Структура

```
src/
├── decorators/
│   ├── injectable.ts   # @Injectable({ scope? })
│   └── inject.ts       # @Inject(token)
├── container.ts        # Container.resolve(), register()
└── tokens.ts           # Symbol-токени (CONFIG_TOKEN)
test/
├── setup.ts            # import 'reflect-metadata' — першим!
└── container.test.ts
```

## Як це працює

TypeScript з `emitDecoratorMetadata: true` під час компіляції записує типи параметрів конструктора у метадані класу через `Reflect.defineMetadata('design:paramtypes', [DepA, DepB], Target)`. Це працює **лише якщо на класі є хоч один декоратор** (наприклад, `@Injectable()`) — без декоратора метадані не генеруються, навіть при увімкненому `emitDecoratorMetadata`.

Контейнер читає ці типи через `Reflect.getMetadata('design:paramtypes', Target)` і рекурсивно створює кожну залежність: `resolve(A)` бачить, що конструктор A потребує B, викликає `resolve(B)`, і так далі, поки граф не буде зібрано.

Для інтерфейсів і примітивів тип у рантаймі стирається до `Object` — тому `@Inject(CONFIG_TOKEN)` явно вказує токен (Symbol або рядок), під яким значення зареєстровано через `container.register(token, value)`.

Скоуп `singleton` кешує екземпляр у Map контейнера; `transient` створює новий об'єкт на кожен `resolve()`. Для циклів A → B → A контейнер веде `path` поточного резолву і кидає `Circular dependency detected: A -> B -> A` замість stack overflow.

## Acceptance criteria

```bash
grep -RE "@nestjs|inversify|tsyringe|typedi" package.json src/   # no matches
grep -E 'experimentalDecorators|emitDecoratorMetadata' tsconfig.json
grep -rn "design:paramtypes" src/
npm test                                                          # 6 passed
docker compose run --rm api npm test
```
