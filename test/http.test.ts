import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import { createApp } from '../src/app';
import { UsersController } from '../src/controllers/users.controller';
import { UsersService } from '../src/services/users.service';

const authHeaders = {
  Authorization: 'Bearer test-token',
};

describe('HTTP dispatcher', () => {
  let server: http.Server;
  let baseUrl: string;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    app = createApp({ controllers: [UsersController] });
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

  it('finds a route decorated with @Controller and @Get', async () => {
    const response = await fetch(`${baseUrl}/users/42`, { headers: authHeaders });
    expect(response.status).toBe(200);
  });

  it('injects @Param value into the handler argument', async () => {
    const response = await fetch(`${baseUrl}/users/42`, { headers: authHeaders });
    const body = await response.json();

    expect(body.id).toBe('42');
  });

  it('injects @Query value into the handler argument', async () => {
    const response = await fetch(`${baseUrl}/users?limit=5`, { headers: authHeaders });
    const body = await response.json();

    expect(body.limit).toBe(5);
  });

  it('injects parsed @Body into the handler argument', async () => {
    const payload = {
      name: 'Alice',
      email: 'alice@example.com',
      password: 'secret123',
    };

    const response = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: {
        ...authHeaders,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const body = await response.json();
    expect(body.user.name).toBe('Alice');
    expect(body.user.email).toBe('alice@example.com');
  });

  it('returns 400 with field details for invalid DTO', async () => {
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

  it('passes valid DTO through Zod pipe to the handler', async () => {
    const response = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: {
        ...authHeaders,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Bob',
        email: 'bob@example.com',
        password: 'password1',
      }),
    });

    expect([200, 201]).toContain(response.status);

    const body = await response.json();
    expect(body.validatedBy).toBe('zod');
  });

  it('creates controller dependencies via IoC container singleton', () => {
    const serviceFromContainer = app.container.resolve(UsersService);
    const controller = app.container.resolve(UsersController);

    expect(controller.usersService).toBe(serviceFromContainer);

    const secondResolve = app.container.resolve(UsersService);
    expect(secondResolve).toBe(serviceFromContainer);
  });
});
