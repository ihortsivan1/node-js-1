import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import type { Env } from '../config/env.schema';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private pool!: Pool;

  constructor(private readonly config: ConfigService<Env, true>) {}

  onModuleInit(): void {
    const passwordFile = this.config.get('DB_PASSWORD_FILE', { infer: true });

    this.pool = new Pool({
      host: this.config.get('DB_HOST', { infer: true }),
      port: this.config.get('DB_PORT', { infer: true }),
      user: this.config.get('DB_USER', { infer: true }),
      database: this.config.get('DB_NAME', { infer: true }),
      password: async () => readFileSync(passwordFile, 'utf8').trim(),
    });

    this.pool.on('error', (error) => {
      console.error('PostgreSQL pool error:', error.message);
    });
  }

  async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  async terminateIdleConnections(): Promise<void> {
    await this.pool.query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
       WHERE usename = current_user
         AND pid <> pg_backend_pid()`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
