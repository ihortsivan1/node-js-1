export const CONTROLLER_PREFIX_KEY = 'mini-nest:controller:prefix';
export const ROUTE_KEY = 'mini-nest:route';
export const PARAMS_KEY = 'mini-nest:params';

export type HttpMethod = 'GET' | 'POST';

export interface RouteMetadata {
  method: HttpMethod;
  path: string;
}

export interface ParamMetadata {
  type: 'body' | 'param' | 'query';
  name?: string;
  schema?: import('zod').ZodType;
}
