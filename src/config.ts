import { config as loadEnv } from 'dotenv';
import { Global, Module } from '@nestjs/common';

loadEnv({ quiet: true });

export const APP_CONFIG = Symbol('APP_CONFIG');
export const bearerTokenPattern = /^[A-Za-z0-9._~+/-]+=*$/;

export interface AppConfig {
  readonly databaseUrl: string;
  readonly apiKey: string;
  readonly port: number;
}

export function databaseUrl(value: string | undefined): string {
  const url = value && URL.parse(value);
  if (value && url && ['postgres:', 'postgresql:'].includes(url.protocol) &&
      url.hostname && url.pathname.length > 1) {
    return value;
  }
  throw new Error('DATABASE_URL must be a PostgreSQL connection URL with a database name.');
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const apiKey = env.API_KEY;
  if (!apiKey || apiKey.length < 32 || apiKey.length > 256 || !bearerTokenPattern.test(apiKey)) {
    throw new Error('API_KEY must be a Bearer token between 32 and 256 characters.');
  }

  const port = env.PORT ?? '3000';
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return { databaseUrl: databaseUrl(env.DATABASE_URL), apiKey, port: Number(port) };
}

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => readConfig() }],
  exports: [APP_CONFIG],
})
export class AppConfigModule {}
