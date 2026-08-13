export type Scope = 'singleton' | 'transient';

export interface InjectableOptions {
  scope?: Scope;
}

const INJECTABLE_KEY = Symbol('injectable');
const SCOPE_KEY = Symbol('scope');

export function Injectable(options: InjectableOptions = {}): ClassDecorator {
  return (target) => {
    Reflect.defineMetadata(INJECTABLE_KEY, true, target);
    Reflect.defineMetadata(SCOPE_KEY, options.scope ?? 'singleton', target);
  };
}

export function isInjectable(target: Function): boolean {
  return Reflect.getMetadata(INJECTABLE_KEY, target) === true;
}

export function getScope(target: Function): Scope {
  return Reflect.getMetadata(SCOPE_KEY, target) ?? 'singleton';
}
