import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../app.cjs';

const AUTH_HEADERS = { 'Content-Type': 'application/json' };

function request(port, method, path, { headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : undefined;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        method,
        path,
        headers: {
          ...headers,
          ...(payload
            ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
            : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json;
          try {
            json = text ? JSON.parse(text) : undefined;
          } catch {
            json = text;
          }
          resolve({ status: res.statusCode, headers: res.headers, body: json });
        });
      },
    );

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe('contract validation (variant B)', () => {
  let server;
  let port;

  before(async () => {
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    port = server.address().port;
  });

  after(async () => {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('GET /orders/1 returns order with total_cents per spec', async () => {
    const res = await request(port, 'GET', '/orders/1');
    assert.equal(res.status, 200);
    assert.equal(res.body.total_cents, 2600);
  });

  it('POST /orders without Idempotency-Key → 400 problem+json', async () => {
    const res = await request(port, 'POST', '/orders', {
      headers: AUTH_HEADERS,
      body: { items: [{ product_id: 'p1', quantity: 1 }] },
    });

    assert.equal(res.status, 400);
    assert.match(res.headers['content-type'], /application\/problem\+json/);
    assert.match(res.body.detail, /idempotency-key/i);
  });

  it('POST /orders with empty items → 400 with validator detail', async () => {
    const res = await request(port, 'POST', '/orders', {
      headers: {
        ...AUTH_HEADERS,
        'Idempotency-Key': 'test-key-empty-items',
      },
      body: { items: [] },
    });

    assert.equal(res.status, 400);
    assert.match(res.body.detail, /items must NOT have fewer than 1 items/i);
  });

  it('POST /orders with valid body → 201', async () => {
    const res = await request(port, 'POST', '/orders', {
      headers: {
        ...AUTH_HEADERS,
        'Idempotency-Key': 'test-key-valid-001',
      },
      body: { items: [{ product_id: 'p1', quantity: 2 }] },
    });

    assert.equal(res.status, 201);
    assert.ok(res.body.id);
    assert.equal(typeof res.body.total_cents, 'number');
  });

  it('GET /products supports cursor pagination with next_cursor', async () => {
    const res = await request(port, 'GET', '/products?limit=2');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.items));
    assert.equal(res.body.items.length, 2);
    assert.ok(typeof res.body.next_cursor === 'string');
  });

  it('idempotency replay: same key + same body → same 201 + Idempotency-Replay header', async () => {
    const headers = {
      ...AUTH_HEADERS,
      'Idempotency-Key': 'replay-key-001',
    };
    const body = { items: [{ product_id: 'p2', quantity: 1 }] };

    const first = await request(port, 'POST', '/orders', { headers, body });
    const second = await request(port, 'POST', '/orders', { headers, body });

    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(second.headers['idempotency-replay'], 'true');
    assert.deepEqual(second.body, first.body);
  });

  it('idempotency conflict: same key + different body → 422 problem+json', async () => {
    const key = 'conflict-key-001';

    await request(port, 'POST', '/orders', {
      headers: { ...AUTH_HEADERS, 'Idempotency-Key': key },
      body: { items: [{ product_id: 'p1', quantity: 1 }] },
    });

    const res = await request(port, 'POST', '/orders', {
      headers: { ...AUTH_HEADERS, 'Idempotency-Key': key },
      body: { items: [{ product_id: 'p2', quantity: 3 }] },
    });

    assert.equal(res.status, 422);
    assert.match(res.headers['content-type'], /application\/problem\+json/);
    assert.match(res.body.detail, /different request body/i);
  });
});
