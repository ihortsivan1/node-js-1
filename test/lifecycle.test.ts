import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import { createApp } from '../src/app';
import { Controller } from '../src/decorators/controller';
import { Injectable } from '../src/decorators/injectable';
import { Get } from '../src/decorators/methods';
import { UsersController } from '../src/controllers/users.controller';

const authHeaders = {
  Authorization: 'Bearer test-token',
};

describe('request lifecycle', () => {
  let server: http.Server;
  let baseUrl: string;
  let handlerCalls = 0;
  const logs: string[] = [];

  beforeAll(async () => {
    @Injectable()
    @Controller('protected')
    class ProtectedController {
      @Get()
      secret() {
        handlerCalls += 1;
        return { secret: true };
      }
    }

    const app = createApp({
      controllers: [ProtectedController, UsersController],
      logger: (message) => logs.push(message),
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

  it('blocks unauthenticated requests with 403 before handler runs', async () => {
    handlerCalls = 0;

    const response = await fetch(`${baseUrl}/protected`);

    expect(response.status).toBe(403);
    expect(handlerCalls).toBe(0);
  });

  it('logs request duration from LoggingInterceptor', async () => {
    logs.length = 0;

    await fetch(`${baseUrl}/users/1`, { headers: authHeaders });

    const logLine = logs.find((line) => /GET \/users\/1 — [0-9]+(\.[0-9]+)? ms/.test(line));
    expect(logLine).toBeDefined();
    expect(logLine).toMatch(/[0-9]+(\.[0-9]+)? ?ms/);
  });

  it('returns 400 with field list for invalid Zod body', async () => {
    const response = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: {
        ...authHeaders,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: 'not-an-email' }),
    });

    expect(response.status).toBe(400);

    const body = await response.json();
    expect(JSON.stringify(body)).toMatch(/email/);
    expect(body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: expect.stringMatching(/email/) }),
      ]),
    );
  });

  it('maps NotFoundError to 404 with meaningful message', async () => {
    const response = await fetch(`${baseUrl}/users/missing`, {
      headers: authHeaders,
    });

    expect(response.status).toBe(404);

    const body = await response.json();
    expect(body.message).toMatch(/User not found/i);
  });

  it('maps unexpected errors to 500 without leaking internals', async () => {
    const response = await fetch(`${baseUrl}/users/debug/boom`, {
      headers: authHeaders,
    });

    expect(response.status).toBe(500);

    const raw = await response.text();
    expect(raw).not.toMatch(/boom|at .*\.ts:/);
  });

  it('returns X-Request-Id header and preserves client-provided value', async () => {
    const customId = 'client-request-id-123';

    const response = await fetch(`${baseUrl}/users/1`, {
      headers: {
        ...authHeaders,
        'X-Request-Id': customId,
      },
    });

    expect(response.headers.get('x-request-id')).toBe(customId);
  });

  it('exposes the same requestId deep in the service via AsyncLocalStorage', async () => {
    const customId = 'als-request-id-456';

    const response = await fetch(`${baseUrl}/users/7`, {
      headers: {
        ...authHeaders,
        'X-Request-Id': customId,
      },
    });

    const body = await response.json();
    expect(body.requestId).toBe(customId);
  });

  it('does not mix AsyncLocalStorage contexts across parallel requests', async () => {
    const requests = Array.from({ length: 10 }, (_, index) => {
      const requestId = `parallel-${index}`;

      return fetch(`${baseUrl}/users/${index}`, {
        headers: {
          ...authHeaders,
          'X-Request-Id': requestId,
        },
      }).then(async (response) => ({
        requestId,
        responseId: response.headers.get('x-request-id'),
        body: await response.json(),
      }));
    });

    const results = await Promise.all(requests);

    for (const result of results) {
      expect(result.responseId).toBe(result.requestId);
      expect(result.body.requestId).toBe(result.requestId);
      expect(result.body.id).toBe(String(result.requestId.replace('parallel-', '')));
    }
  });
});
