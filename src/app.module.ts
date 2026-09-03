import { Module } from '@nestjs/common';
import { EnvConfigModule } from './config/env.module';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [EnvConfigModule, DatabaseModule, HealthModule],
})
export class AppModule {}
