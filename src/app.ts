import { Container } from './container';
import { Dispatcher, DispatcherOptions } from './dispatcher';
import { Router } from './router';

type ControllerClass = new (...args: never[]) => unknown;

export interface AppOptions extends DispatcherOptions {
  controllers: ControllerClass[];
}

export interface App {
  container: Container;
  router: Router;
  dispatcher: Dispatcher;
  listen: (port: number) => ReturnType<Dispatcher['listen']>;
}

export function createApp(options: AppOptions | ControllerClass[]): App {
  const normalized: AppOptions = Array.isArray(options)
    ? { controllers: options }
    : options;

  const container = new Container();
  const router = new Router();

  for (const controller of normalized.controllers) {
    router.registerController(controller);
  }

  const dispatcher = new Dispatcher(container, router, normalized);

  return {
    container,
    router,
    dispatcher,
    listen: (port: number) => dispatcher.listen(port),
  };
}
