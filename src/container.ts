import { getInjectTokens } from './decorators/inject';
import { getScope, isInjectable } from './decorators/injectable';

type Constructor<T = unknown> = new (...args: never[]) => T;
type Token = symbol | string | Constructor;

export class Container {
  private readonly singletons = new Map<Constructor, unknown>();
  private readonly providers = new Map<Token, unknown>();

  register(token: Token, value: unknown): this {
    this.providers.set(token, value);
    return this;
  }

  resolve<T>(target: Constructor<T>): T {
    return this.resolveInternal(target, []);
  }

  private resolveInternal<T>(target: Constructor<T>, path: Constructor[]): T {
    if (path.includes(target)) {
      const chain = [...path, target].map((cls) => cls.name).join(' -> ');
      throw new Error(`Circular dependency detected: ${chain}`);
    }

    const scope = getScope(target);

    if (scope === 'singleton' && this.singletons.has(target)) {
      return this.singletons.get(target) as T;
    }

    const instance = this.instantiate(target, path);

    if (scope === 'singleton') {
      this.singletons.set(target, instance);
    }

    return instance;
  }

  private instantiate<T>(target: Constructor<T>, path: Constructor[]): T {
    if (!isInjectable(target)) {
      throw new Error(
        `Class "${target.name}" is not injectable. Did you forget @Injectable()?`,
      );
    }

    const paramTypes: Constructor[] =
      Reflect.getMetadata('design:paramtypes', target) ?? [];
    const injectTokens = getInjectTokens(target);

    const deps = paramTypes.map((type, index) => {
      const token = injectTokens.get(index);

      if (token !== undefined) {
        return this.resolveToken(token, [...path, target]);
      }

      if (!type || type === Object) {
        throw new Error(
          `Cannot resolve parameter ${index} of "${target.name}". ` +
            `Use @Inject(token) for interfaces and primitives.`,
        );
      }

      return this.resolveInternal(type, [...path, target]);
    });

    return new target(...(deps as never[]));
  }

  private resolveToken(token: Token, path: Constructor[]): unknown {
    if (this.providers.has(token)) {
      return this.providers.get(token);
    }

    if (typeof token === 'function') {
      return this.resolveInternal(token as Constructor, path);
    }

    throw new Error(`No provider registered for token "${String(token)}"`);
  }
}
