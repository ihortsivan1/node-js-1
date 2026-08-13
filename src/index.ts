import express from 'express';
import { checkDbConnection, getUsers } from './db';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.get('/health', async (_req, res) => {
  const dbOk = await checkDbConnection();
  if (!dbOk) {
    res.status(503).json({ status: 'unhealthy', db: 'disconnected' });
    return;
  }
  res.json({ status: 'ok', db: 'connected' });
});

app.get('/users', async (_req, res) => {
  try {
    const users = await getUsers();
    res.json(users);
  } catch (err) {
    console.error('Failed to fetch users:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.listen(PORT, () => {
  console.log(`API listening on port ${PORT}`);
});
