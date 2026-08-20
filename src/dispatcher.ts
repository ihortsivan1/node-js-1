import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { requestContext } from './context/request-context';
import { Container } from './container';
import { getParamMetadata } from './decorators/params';
import { ExceptionFilter } from './filters/exception.filter';
import { AuthGuard } from './guards/auth.guard';
import type { Guard } from './guards/guard.interface';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import type { Interceptor } from './interceptors/interceptor.interface';
import { NotFoundError } from './errors/not-found.error';
import { ZodValidationPipe } from './pipes/zod-validation.pipe';
import { Router } from './router';
import type { HttpContext } from './types/http-context';

type Constructor = new (...args: never[]) => unknown;

export interface DispatcherOptions {
  guards?: Guard[];
  interceptors?: Interceptor[];
  exceptionFilter?: ExceptionFilter;
  validationPipe?: ZodValidationPipe;
  lifecycleTrace?: string[];
  logger?: (message: string) => void;
}

export class Dispatcher {
  private readonly guards: Guard[];
  private readonly interceptors: Interceptor[];
  private readonly exceptionFilter: ExceptionFilter;
  private readonly validationPipe: ZodValidationPipe;
  private readonly lifecycleTrace?: string[];

  constructor(
    private readonly container: Container,
    private readonly router: Router,
    options: DispatcherOptions = {},
  ) {
    this.guards = options.guards ?? [new AuthGuard()];
    this.interceptors = options.interceptors ?? [
      new LoggingInterceptor(options.logger, options.lifecycleTrace),
    ];
    this.exceptionFilter = options.exceptionFilter ?? new ExceptionFilter();
    this.validationPipe = options.validationPipe ?? new ZodValidationPipe();
    this.lifecycleTrace = options.lifecycleTrace;
  }

  listen(port: number): http.Server {
    const server = http.createServer((req, res) => {
      void this.handle(req, res);
    });

    server.listen(port);
    return server;
  }

  private async handle(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    const requestId = this.resolveRequestId(req);
    res.setHeader('X-Request-Id', requestId);

    await requestContext.run({ requestId }, async () => {
      const method = req.method ?? 'GET';
      const host = req.headers.host ?? 'localhost';
      const url = new URL(req.url ?? '/', `http://${host}`);
      const pathname = url.pathname;
      const match = this.router.match(method, pathname);

      const context: HttpContext = {
        requestId,
        req,
        res,
        method,
        pathname,
        match,
      };

      try {
        this.lifecycleTrace?.push('middleware');

        if (!match) {
          throw new NotFoundError(`Route not found: ${method} ${pathname}`);
        }

        this.lifecycleTrace?.push('guard');
        for (const guard of this.guards) {
          const allowed = await guard.canActivate(context);
          if (!allowed) {
            this.sendJson(res, 403, {
              statusCode: 403,
              message: 'Forbidden',
            });
            return;
          }
        }

        const controller = this.container.resolve(match.controller as Constructor);
        const handler = (controller as Record<string, Function>)[match.handlerName];
        const body = await this.readBody(req);

        const runHandler = async () => {
          const args = await this.buildArgs(
            match.controller.prototype,
            match.handlerName,
            url,
            match.pathParams,
            body,
          );

          this.lifecycleTrace?.push('pipe');
          this.lifecycleTrace?.push('handler');

          return handler.apply(controller, args);
        };

        let result: unknown = undefined;

        const invokeInterceptors = async (
          index: number,
          finalHandler: () => Promise<unknown>,
        ): Promise<unknown> => {
          if (index >= this.interceptors.length) {
            return finalHandler();
          }

          const interceptor = this.interceptors[index]!;
          return interceptor.intercept(context, () =>
            invokeInterceptors(index + 1, finalHandler),
          );
        };

        result = await invokeInterceptors(0, runHandler);

        const statusCode = method === 'POST' ? 201 : 200;
        this.sendJson(res, statusCode, result);
      } catch (error) {
        const response = this.exceptionFilter.catch(error, context);
        this.sendJson(res, response.statusCode, response.body);
      }
    });
  }

  private resolveRequestId(req: http.IncomingMessage): string {
    const header = req.headers['x-request-id'];
    if (typeof header === 'string' && header.length > 0) {
      return header;
    }

    return randomUUID();
  }

  private async buildArgs(
    prototype: object,
    handlerName: string,
    url: URL,
    pathParams: Record<string, string>,
    body: unknown,
  ): Promise<unknown[]> {
    const paramMeta = getParamMetadata(prototype, handlerName);
    const paramTypes: unknown[] =
      Reflect.getMetadata('design:paramtypes', prototype, handlerName) ?? [];

    const maxIndex = Math.max(
      paramTypes.length - 1,
      ...Array.from(paramMeta.keys()),
      -1,
    );

    const args: unknown[] = [];

    for (let index = 0; index <= maxIndex; index += 1) {
      const meta = paramMeta.get(index);

      if (!meta) {
        args.push(undefined);
        continue;
      }

      switch (meta.type) {
        case 'param':
          args.push(pathParams[meta.name!]);
          break;
        case 'query':
          args.push(url.searchParams.get(meta.name!));
          break;
        case 'body':
          if (meta.schema) {
            args.push(this.validationPipe.transform(meta.schema, body));
          } else {
            args.push(body);
          }
          break;
      }
    }

    return args;
  }

  private readBody(req: http.IncomingMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];

      req.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      req.on('end', () => {
        if (chunks.length === 0) {
          resolve(undefined);
          return;
        }

        try {
          const raw = Buffer.concat(chunks).toString('utf8');
          resolve(raw ? JSON.parse(raw) : undefined);
        } catch {
          reject(new Error('Invalid JSON body'));
        }
      });

      req.on('error', reject);
    });
  }

  private sendJson(
    res: http.ServerResponse,
    statusCode: number,
    payload: unknown,
  ): void {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
    });
    res.end(body);
  }
}
