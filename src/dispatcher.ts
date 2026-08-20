import http from 'node:http';
import { Container } from './container';
import { getParamMetadata } from './decorators/params';
import { ValidationException } from './pipes/validation.pipe';
import { ValidationPipe } from './pipes/validation.pipe';
import { Router } from './router';

type Constructor = new (...args: never[]) => unknown;

export class Dispatcher {
  private readonly validationPipe = new ValidationPipe();

  constructor(
    private readonly container: Container,
    private readonly router: Router,
  ) {}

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
    try {
      const method = req.method ?? 'GET';
      const host = req.headers.host ?? 'localhost';
      const url = new URL(req.url ?? '/', `http://${host}`);
      const match = this.router.match(method, url.pathname);

      if (!match) {
        this.sendJson(res, 404, { message: 'Not Found' });
        return;
      }

      const controller = this.container.resolve(match.controller as Constructor);
      const handler = (controller as Record<string, Function>)[match.handlerName];
      const body = await this.readBody(req);
      const args = await this.buildArgs(
        match.controller.prototype,
        match.handlerName,
        url,
        match.pathParams,
        body,
      );

      const result = await handler.apply(controller, args);
      const statusCode = method === 'POST' ? 201 : 200;
      this.sendJson(res, statusCode, result);
    } catch (error) {
      if (error instanceof ValidationException) {
        this.sendJson(res, 400, {
          statusCode: 400,
          message: error.message,
          errors: error.errors,
        });
        return;
      }

      console.error(error);
      this.sendJson(res, 500, { message: 'Internal Server Error' });
    }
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
        case 'body': {
          const DtoClass = paramTypes[index];
          if (typeof DtoClass === 'function' && DtoClass !== Object) {
            args.push(
              await this.validationPipe.transform(
                DtoClass as new () => object,
                body,
              ),
            );
          } else {
            args.push(body);
          }
          break;
        }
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
