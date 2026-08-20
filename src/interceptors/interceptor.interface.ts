import type { HttpContext } from '../types/http-context';

export interface Interceptor {
  intercept(
    context: HttpContext,
    next: () => Promise<unknown>,
  ): Promise<unknown>;
}
