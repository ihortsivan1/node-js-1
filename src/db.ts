import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function checkDbConnection(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function getUsers(): Promise<{ id: number; name: string; email: string }[]> {
  const result = await pool.query('SELECT id, name, email FROM users ORDER BY id');
  return result.rows;
}

export { pool };
