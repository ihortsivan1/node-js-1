const INJECT_TOKENS_KEY = 'custom:inject_tokens';

export function Inject(token: symbol | string | (new (...args: never[]) => unknown)): ParameterDecorator {
  return (target, _propertyKey, parameterIndex) => {
    const tokens: Map<number, symbol | string | Function> =
      Reflect.getMetadata(INJECT_TOKENS_KEY, target) ?? new Map();

    tokens.set(parameterIndex, token);
    Reflect.defineMetadata(INJECT_TOKENS_KEY, tokens, target);
  };
}

export function getInjectTokens(
  target: Function,
): Map<number, symbol | string | Function> {
  return Reflect.getMetadata(INJECT_TOKENS_KEY, target) ?? new Map();
}
