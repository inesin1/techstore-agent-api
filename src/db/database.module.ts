import { Inject, Injectable, Module, OnApplicationShutdown } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config';
import { connect } from './connection';

@Injectable()
export class Database implements OnApplicationShutdown {
  private readonly connection;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.connection = connect(config.databaseUrl);
  }

  get db() {
    return this.connection.db;
  }

  /** Close the PostgreSQL pool during shutdown. */
  async onApplicationShutdown(): Promise<void> {
    await this.connection.close();
  }
}

@Module({ providers: [Database], exports: [Database] })
export class DatabaseModule {}
