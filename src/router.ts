import { getControllerPrefix } from './decorators/controller';
import { getRouteMetadata } from './decorators/methods';
import { HttpMethod } from './metadata-keys';

export interface RouteMatch {
  controller: new (...args: never[]) => unknown;
  handlerName: string;
  pathParams: Record<string, string>;
}

interface RegisteredRoute {
  controller: new (...args: never[]) => unknown;
  handlerName: string;
  method: HttpMethod;
  path: string;
  regex: RegExp;
  paramNames: string[];
}

function joinPaths(prefix: string, path: string): string {
  const normalizedPrefix = prefix.replace(/^\/|\/$/g, '');
  const normalizedPath = path.replace(/^\//, '');

  if (!normalizedPrefix && !normalizedPath) {
    return '/';
  }

  if (!normalizedPrefix) {
    return `/${normalizedPath}`;
  }

  if (!normalizedPath) {
    return `/${normalizedPrefix}`;
  }

  return `/${normalizedPrefix}/${normalizedPath}`;
}

function compilePath(path: string): { regex: RegExp; paramNames: string[] } {
  const paramNames: string[] = [];
  const pattern = path.replace(/:(\w+)/g, (_, name: string) => {
    paramNames.push(name);
    return '([^/]+)';
  });

  return {
    regex: new RegExp(`^${pattern}$`),
    paramNames,
  };
}

export class Router {
  private readonly routes: RegisteredRoute[] = [];

  registerController(controller: new (...args: never[]) => unknown): void {
    const prefix = getControllerPrefix(controller);
    const prototype = controller.prototype;

    for (const handlerName of Object.getOwnPropertyNames(prototype)) {
      if (handlerName === 'constructor') {
        continue;
      }

      const routeMeta = getRouteMetadata(prototype, handlerName);
      if (!routeMeta) {
        continue;
      }

      const fullPath = joinPaths(prefix, routeMeta.path);
      const compiled = compilePath(fullPath);

      this.routes.push({
        controller,
        handlerName,
        method: routeMeta.method,
        path: fullPath,
        regex: compiled.regex,
        paramNames: compiled.paramNames,
      });
    }
  }

  match(method: string, pathname: string): RouteMatch | null {
    for (const route of this.routes) {
      if (route.method !== method) {
        continue;
      }

      const match = pathname.match(route.regex);
      if (!match) {
        continue;
      }

      const pathParams: Record<string, string> = {};
      route.paramNames.forEach((name, index) => {
        pathParams[name] = decodeURIComponent(match[index + 1]);
      });

      return {
        controller: route.controller,
        handlerName: route.handlerName,
        pathParams,
      };
    }

    return null;
  }
}
