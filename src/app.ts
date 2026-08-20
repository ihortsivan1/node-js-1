import { Container } from './container';
import { Dispatcher } from './dispatcher';
import { Router } from './router';

type ControllerClass = new (...args: never[]) => unknown;

export interface App {
  container: Container;
  router: Router;
  dispatcher: Dispatcher;
  listen: (port: number) => ReturnType<Dispatcher['listen']>;
}

export function createApp(controllers: ControllerClass[]): App {
  const container = new Container();
  const router = new Router();

  for (const controller of controllers) {
    router.registerController(controller);
  }

  const dispatcher = new Dispatcher(container, router);

  return {
    container,
    router,
    dispatcher,
    listen: (port: number) => dispatcher.listen(port),
  };
}
