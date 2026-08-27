const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const OpenApiValidator = require('express-openapi-validator');

const PORT = Number(process.env.PORT) || 3000;
const API_SPEC = path.join(__dirname, 'openapi', 'openapi.yaml');

const app = express();
app.use(express.json());

// --- In-memory store ---
const products = [
  { id: 'p1', name: 'Keyboard', price_cents: 120000, currency: 'UAH' },
  { id: 'p2', name: 'Mouse', price_cents: 45000, currency: 'UAH' },
  { id: 'p3', name: 'Monitor', price_cents: 890000, currency: 'UAH' },
];

const orders = {
  '1': {
    id: '1',
    status: 'pending',
    total_cents: 2600,
    currency: 'UAH',
    items: [{ product_id: 'p1', quantity: 1 }],
  },
};

const idempotencyStore = new Map();

let nextProductNum = 4;
let nextOrderNum = 2;

function encodeCursor(offset) {
  return Buffer.from(String(offset), 'utf8').toString('base64url');
}

function decodeCursor(cursor) {
  const offset = Number(Buffer.from(cursor, 'base64url').toString('utf8'));
  return Number.isFinite(offset) && offset >= 0 ? offset : 0;
}

function hashBody(body) {
  return crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');
}

function toProblem(status, title, detail, instance) {
  return {
    type: `https://api.marketplace.example/problems/${title.toLowerCase().replace(/\s+/g, '-')}`,
    title,
    status,
    detail,
    instance,
  };
}

// OpenAPI validator — enforces spec on requests AND responses
app.use(
  OpenApiValidator.middleware({
    apiSpec: API_SPEC,
    validateRequests: true,
    validateResponses: true,
    ignoreUndocumented: false,
  }),
);

// --- Handlers (must match spec exactly) ---

app.get('/products', (req, res) => {
  const limit = Number(req.query.limit ?? 20);
  const offset = req.query.cursor ? decodeCursor(String(req.query.cursor)) : 0;
  const slice = products.slice(offset, offset + limit);
  const nextOffset = offset + limit;
  const next_cursor = nextOffset < products.length ? encodeCursor(nextOffset) : null;

  res.json({ items: slice, next_cursor });
});

app.post('/products', (req, res) => {
  const product = {
    id: `p${nextProductNum++}`,
    name: req.body.name,
    price_cents: req.body.price_cents,
    currency: req.body.currency,
  };
  products.push(product);
  res.status(201).json(product);
});

app.get('/products/:productId', (req, res) => {
  const product = products.find((p) => p.id === req.params.productId);
  if (!product) {
    return res
      .status(404)
      .type('application/problem+json')
      .json(
        toProblem(
          404,
          'Not Found',
          `Product ${req.params.productId} not found`,
          req.originalUrl,
        ),
      );
  }
  res.json(product);
});

app.post('/orders', (req, res) => {
  const idempotencyKey = req.headers['idempotency-key'];
  const bodyHash = hashBody(req.body);
  const stored = idempotencyStore.get(idempotencyKey);

  if (stored) {
    if (stored.bodyHash !== bodyHash) {
      return res
        .status(422)
        .type('application/problem+json')
        .json(
          toProblem(
            422,
            'Unprocessable Entity',
            'Idempotency-Key was already used with a different request body',
            req.originalUrl,
          ),
        );
    }

    res.setHeader('Idempotency-Replay', 'true');
    return res.status(201).json(stored.response);
  }

  const total_cents = req.body.items.reduce((sum, item) => {
    const product = products.find((p) => p.id === item.product_id);
    const price = product ? product.price_cents : 0;
    return sum + price * item.quantity;
  }, 0);

  const order = {
    id: String(nextOrderNum++),
    status: 'pending',
    total_cents,
    currency: 'UAH',
    items: req.body.items,
  };

  orders[order.id] = order;
  idempotencyStore.set(idempotencyKey, { bodyHash, response: order });

  res.status(201).json(order);
});

app.get('/orders/:orderId', (req, res) => {
  const order = orders[req.params.orderId];
  if (!order) {
    return res
      .status(404)
      .type('application/problem+json')
      .json(
        toProblem(
          404,
          'Not Found',
          `Order ${req.params.orderId} not found`,
          req.originalUrl,
        ),
      );
  }
  res.json(order);
});

// Error handler — translate validator errors to problem+json
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || 500;
  const detail = err.message || 'Internal Server Error';
  const title =
    status === 400
      ? 'Bad Request'
      : status === 404
        ? 'Not Found'
        : status === 422
          ? 'Unprocessable Entity'
          : 'Internal Server Error';

  if (status >= 500) {
    console.error(err);
  }

  res
    .status(status)
    .type('application/problem+json')
    .json(toProblem(status, title, detail, req.originalUrl || '/'));
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Marketplace API listening on http://localhost:${PORT}`);
  });
}

module.exports = { app, products, orders, idempotencyStore };
