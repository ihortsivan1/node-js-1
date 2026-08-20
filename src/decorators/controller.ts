import { CONTROLLER_PREFIX_KEY } from '../metadata-keys';

export function Controller(prefix: string = ''): ClassDecorator {
  return (target) => {
    Reflect.defineMetadata(CONTROLLER_PREFIX_KEY, prefix, target);
  };
}

export function getControllerPrefix(target: Function): string {
  return Reflect.getMetadata(CONTROLLER_PREFIX_KEY, target) ?? '';
}
