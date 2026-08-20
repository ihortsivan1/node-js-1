import { PARAMS_KEY, ParamMetadata } from '../metadata-keys';

function createParamDecorator(
  type: ParamMetadata['type'],
  name?: string,
): ParameterDecorator {
  return (target, propertyKey, parameterIndex) => {
    const params: Map<number, ParamMetadata> =
      Reflect.getMetadata(PARAMS_KEY, target, propertyKey!) ?? new Map();

    params.set(parameterIndex, { type, name });
    Reflect.defineMetadata(PARAMS_KEY, params, target, propertyKey!);
  };
}

export const Body = (): ParameterDecorator => createParamDecorator('body');

export const Param = (name: string): ParameterDecorator =>
  createParamDecorator('param', name);

export const Query = (name: string): ParameterDecorator =>
  createParamDecorator('query', name);

export function getParamMetadata(
  target: object,
  propertyKey: string | symbol,
): Map<number, ParamMetadata> {
  return Reflect.getMetadata(PARAMS_KEY, target, propertyKey) ?? new Map();
}
