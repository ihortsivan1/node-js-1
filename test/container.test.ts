import { describe, it, expect } from 'vitest';
import { Container } from '../src/container';
import { Injectable } from '../src/decorators/injectable';
import { Inject } from '../src/decorators/inject';
import { CONFIG_TOKEN, AppConfig } from '../src/tokens';

describe('Container', () => {
  it('resolves a dependency graph recursively (A -> B -> C)', () => {
    @Injectable()
    class C {
      readonly tag = 'c';
    }

    @Injectable()
    class B {
      constructor(public c: C) {}
    }

    @Injectable()
    class A {
      constructor(public b: B) {}
    }

    const container = new Container();
    const a = container.resolve(A);

    expect(a).toBeInstanceOf(A);
    expect(a.b).toBeInstanceOf(B);
    expect(a.b.c).toBeInstanceOf(C);
    expect(a.b.c.tag).toBe('c');
  });

  it('returns the same instance for singleton scope', () => {
    @Injectable()
    class Logger {}

    const container = new Container();
    const first = container.resolve(Logger);
    const second = container.resolve(Logger);

    expect(first === second).toBe(true);
  });

  it('returns different instances for transient scope', () => {
    @Injectable({ scope: 'transient' })
    class RequestContext {}

    const container = new Container();
    const first = container.resolve(RequestContext);
    const second = container.resolve(RequestContext);

    expect(first === second).toBe(false);
  });

  it('resolves dependencies via @Inject(token)', () => {
    @Injectable()
    class ConfigService {
      constructor(@Inject(CONFIG_TOKEN) public config: AppConfig) {}
    }

    const config: AppConfig = { url: 'http://localhost:3000' };
    const container = new Container().register(CONFIG_TOKEN, config);
    const service = container.resolve(ConfigService);

    expect(service.config).toBe(config);
    expect(service.config.url).toBe('http://localhost:3000');
  });

  it('throws a clear error on circular dependencies', () => {
    // Bar declared first with `any` to avoid TDZ; paramtypes set manually after both exist
    @Injectable()
    class Bar {
      constructor(_foo: any) {}
    }

    @Injectable()
    class Foo {
      constructor(_bar: Bar) {}
    }

    Reflect.defineMetadata('design:paramtypes', [Foo], Bar);

    const container = new Container();

    expect(() => container.resolve(Foo)).toThrow(
      /Circular dependency detected: Foo -> Bar -> Foo/,
    );

    try {
      container.resolve(Foo);
    } catch (error) {
      expect(error).not.toBeInstanceOf(RangeError);
      expect((error as Error).message).toMatch(/Foo -> Bar -> Foo/);
    }
  });

  it('rejects classes without @Injectable()', () => {
    class PlainClass {}

    const container = new Container();

    expect(() => container.resolve(PlainClass)).toThrow(/not injectable/i);
  });
});
