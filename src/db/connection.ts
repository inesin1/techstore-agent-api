import { Logger } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

export function connect(url: string) {
  const pool = new Pool({
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 30_000,
  });
  const logger = new Logger('PostgreSQL');
  pool.on('error', () => logger.error({ event: 'database_idle_connection_error' }));
  return { db: drizzle(pool), pool, close: () => pool.end() };
}
