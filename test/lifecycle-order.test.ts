import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import { createApp } from '../src/app';
import { Controller } from '../src/decorators/controller';
import { Injectable } from '../src/decorators/injectable';
import { Get } from '../src/decorators/methods';

const EXPECTED_ORDER = [
  'middleware',
  'guard',
  'interceptor:before',
  'pipe',
  'handler',
  'interceptor:after',
] as const;

describe('lifecycle order', () => {
  let server: http.Server;
  let baseUrl: string;
  const lifecycleTrace: string[] = [];
  let handlerCalls = 0;

  beforeAll(async () => {
    @Injectable()
    @Controller('lifecycle')
    class LifecycleController {
      @Get()
      ping() {
        handlerCalls += 1;
        return { ok: true };
      }
    }

    const app = createApp({
      controllers: [LifecycleController],
      lifecycleTrace,
    });

    server = app.listen(0);

    await new Promise<void>((resolve) => {
      server.once('listening', resolve);
    });

    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to bind test server');
    }

    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it('executes middleware → guard → interceptor → pipe → handler in exact order', async () => {
    lifecycleTrace.length = 0;
    handlerCalls = 0;

    const response = await fetch(`${baseUrl}/lifecycle`, {
      headers: { Authorization: 'Bearer test-token' },
    });

    expect(response.status).toBe(200);
    expect(lifecycleTrace).toEqual([...EXPECTED_ORDER]);
    expect(handlerCalls).toBe(1);
  });
});
