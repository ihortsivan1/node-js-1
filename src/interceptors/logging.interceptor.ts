import type { HttpContext } from '../types/http-context';
import type { Interceptor } from './interceptor.interface';

export class LoggingInterceptor implements Interceptor {
  constructor(
    private readonly log: (message: string) => void = console.log,
    private readonly lifecycleTrace?: string[],
  ) {}

  async intercept(
    context: HttpContext,
    next: () => Promise<unknown>,
  ): Promise<unknown> {
    this.lifecycleTrace?.push('interceptor:before');

    const startedAt = performance.now();
    const result = await next();
    const durationMs = performance.now() - startedAt;

    this.log(`${context.method} ${context.pathname} — ${durationMs.toFixed(1)} ms`);
    this.lifecycleTrace?.push('interceptor:after');

    return result;
  }
}
