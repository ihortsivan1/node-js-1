import type { ZodType } from 'zod';
import { PARAMS_KEY, ParamMetadata } from '../metadata-keys';

function createParamDecorator(
  type: ParamMetadata['type'],
  name?: string,
  schema?: ZodType,
): ParameterDecorator {
  return (target, propertyKey, parameterIndex) => {
    const params: Map<number, ParamMetadata> =
      Reflect.getMetadata(PARAMS_KEY, target, propertyKey!) ?? new Map();

    params.set(parameterIndex, { type, name, schema });
    Reflect.defineMetadata(PARAMS_KEY, params, target, propertyKey!);
  };
}

export const Body = (schema?: ZodType): ParameterDecorator =>
  createParamDecorator('body', undefined, schema);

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
