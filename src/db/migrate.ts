import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { resolve } from 'node:path';
import { databaseUrl } from '../config';
import { connect } from './connection';

export async function migrateDatabase(url: string): Promise<void> {
  const connection = connect(url);
  try {
    const client = await connection.pool.connect();
    try {
      // Serialize migration runners on this database, including during overlapping deployments.
      await client.query('select pg_advisory_lock($1)', [690724030217]);
      await migrate(drizzle(client), {
        migrationsFolder: resolve(__dirname, '../../drizzle'),
      });
    } finally {
      client.release(true);
    }
  } finally {
    await connection.close();
  }
}

if (require.main === module) {
  void Promise.resolve()
    .then(() => migrateDatabase(databaseUrl(process.env.DATABASE_URL)))
    .then(() => console.log('Database migrations applied.'))
    .catch(() => {
      console.error('Database migration failed. Verify DATABASE_URL, connectivity and permissions.');
      process.exitCode = 1;
    });
}
