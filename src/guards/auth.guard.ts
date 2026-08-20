import type { HttpContext } from '../types/http-context';
import type { Guard } from './guard.interface';

export class AuthGuard implements Guard {
  canActivate(context: HttpContext): boolean {
    const authorization = context.req.headers.authorization;
    return typeof authorization === 'string' && authorization.length > 0;
  }
}
