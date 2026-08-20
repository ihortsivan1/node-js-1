import { ROUTE_KEY, RouteMetadata, HttpMethod } from '../metadata-keys';

function createMethodDecorator(method: HttpMethod) {
  return (path: string = ''): MethodDecorator => {
    return (target, propertyKey) => {
      const route: RouteMetadata = { method, path };
      Reflect.defineMetadata(ROUTE_KEY, route, target, propertyKey);
    };
  };
}

export const Get = createMethodDecorator('GET');
export const Post = createMethodDecorator('POST');

export function getRouteMetadata(
  target: object,
  propertyKey: string | symbol,
): RouteMetadata | undefined {
  return Reflect.getMetadata(ROUTE_KEY, target, propertyKey);
}
