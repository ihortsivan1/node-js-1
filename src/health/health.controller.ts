import { Controller, Get } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller()
export class HealthController {
  private readonly startedAt = Date.now();

  constructor(private readonly database: DatabaseService) {}

  @Get('health')
  async health() {
    await this.database.ping();

    return {
      status: 'ok',
      uptime: Math.floor((Date.now() - this.startedAt) / 1000),
      db: 'connected',
    };
  }
}
