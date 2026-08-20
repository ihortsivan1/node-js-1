import type { HttpContext } from '../types/http-context';

export interface Guard {
  canActivate(context: HttpContext): boolean | Promise<boolean>;
}
