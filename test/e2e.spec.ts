import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { createApp } from '../src/app';
import { migrateDatabase } from '../src/db/migrate';
import { seedDatabase } from '../src/db/seed';

const apiKey = 'test-api-key-for-e2e-only-000000000000000000';
const demoOrderCode = 'demo-order-1003';

function scopedUrl(baseUrl: string, schema: string): string {
  const url = new URL(baseUrl);
  url.searchParams.set('options', `-c search_path=${schema}`);
  return url.toString();
}

function expectStructuredError(response: request.Response, code: string): void {
  expect(response.body).toEqual({
    code,
    message: expect.any(String),
    requestId: expect.any(String),
  });
  expect(response.headers['x-request-id']).toBe(response.body.requestId);
  expect(response.headers['cache-control']).toContain('no-store');
}

describe('TechStore HTTP API (PostgreSQL integration)', () => {
  const baseUrl = process.env.TEST_DATABASE_URL;
  const temporaryDatabase = `techstore_test_${randomUUID().replaceAll('-', '')}`;
  let testUrl: string | undefined;
  let app: NestExpressApplication;
  let createdDatabase = false;
  let originalDatabaseUrl: string | undefined;
  let originalApiKey: string | undefined;

  beforeAll(async () => {
    if (!baseUrl) {
      throw new Error('TEST_DATABASE_URL must point to a dedicated PostgreSQL test database.');
    }
    const databaseName = decodeURIComponent(new URL(baseUrl).pathname.slice(1));
    if (!/(^|[_-])test([_-]|$)/i.test(databaseName)) {
      throw new Error('TEST_DATABASE_URL database name must include a separate "test" segment.');
    }

    originalDatabaseUrl = process.env.DATABASE_URL;
    originalApiKey = process.env.API_KEY;

    const admin = new Client({ connectionString: baseUrl });
    await admin.connect();
    try {
      await admin.query(`CREATE DATABASE "${temporaryDatabase}"`);
      createdDatabase = true;
    } finally {
      await admin.end();
    }

    const databaseUrl = new URL(baseUrl);
    databaseUrl.pathname = `/${temporaryDatabase}`;
    testUrl = databaseUrl.toString();
    await migrateDatabase(testUrl);
    await seedDatabase(testUrl);

    process.env.DATABASE_URL = testUrl;
    process.env.API_KEY = apiKey;
    app = await createApp();
    await app.listen(0, '127.0.0.1');
  });

  afterAll(async () => {
    await app?.close();
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
    if (originalApiKey === undefined) delete process.env.API_KEY;
    else process.env.API_KEY = originalApiKey;

    if (baseUrl && createdDatabase) {
      const admin = new Client({ connectionString: baseUrl });
      await admin.connect();
      try {
        await admin.query(`DROP DATABASE IF EXISTS "${temporaryDatabase}" WITH (FORCE)`);
      } finally {
        await admin.end();
      }
    }
  });

  const api = () => request(app.getHttpServer());
  const bearer = (call: request.Test) => call.set('Authorization', `Bearer ${apiKey}`);

  it('checks health without authentication', async () => {
    const response = await api().get('/health').expect(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('returns stock for an in-stock product', async () => {
    const response = await bearer(api().get('/api/v1/products/1/stock')).expect(200);
    expect(response.body).toEqual({ productId: 1, name: 'Aster Wireless Headphones', available: true, quantity: 12 });
  });

  it('returns zero stock for an out-of-stock product', async () => {
    const response = await bearer(api().get('/api/v1/products/2/stock')).expect(200);
    expect(response.body).toEqual({ productId: 2, name: 'Cove USB-C Dock', available: false, quantity: 0 });
  });

  it('keeps exactly ten products and orders when the seed runs again', async () => {
    await seedDatabase(testUrl!);
    const db = new Client({ connectionString: testUrl! });
    await db.connect();
    try {
      const counts = await db.query<{ products: string; orders: string }>(
        'SELECT (SELECT count(*) FROM products) AS products, (SELECT count(*) FROM orders) AS orders',
      );
      const statuses = await db.query<{ status: string }>(
        'SELECT DISTINCT status::text AS status FROM orders ORDER BY status',
      );
      expect(counts.rows[0]).toEqual({ products: '10', orders: '10' });
      expect(statuses.rows.map(({ status }) => status)).toEqual([
        'cancelled', 'delivered', 'pending', 'processing', 'shipped',
      ]);
    } finally {
      await db.end();
    }
  });

  it('returns a structured 404 for an unknown product', async () => {
    const response = await bearer(api().get('/api/v1/products/999/stock')).expect(404);
    expectStructuredError(response, 'NOT_FOUND');
  });

  it.each(['abc', '0', '-1', '1.5', '01', '1%0A', '%FF', '9007199254740992'])('rejects malformed product ID %s', async (id) => {
    const response = await bearer(api().get(`/api/v1/products/${id}/stock`)).expect(400);
    expectStructuredError(response, 'INVALID_ID');
  });

  it('returns an order status when both credentials are valid', async () => {
    const response = await bearer(api().get('/api/v1/orders/1003/status'))
      .set('X-Order-Access-Code', demoOrderCode)
      .expect(200);
    expect(response.body).toEqual({
      orderId: 1003,
      status: 'shipped',
      estimatedDelivery: '2027-01-17',
      updatedAt: '2026-12-04T10:00:00.000Z',
    });
  });

  it('does not reveal whether an order exists when verification fails', async () => {
    const wrongCode = await bearer(api().get('/api/v1/orders/1003/status'))
      .set('X-Order-Access-Code', 'incorrect-code')
      .expect(403);
    const unknownOrder = await bearer(api().get('/api/v1/orders/9999/status'))
      .set('X-Order-Access-Code', demoOrderCode)
      .expect(403);
    const missingCode = await bearer(api().get('/api/v1/orders/1003/status')).expect(403);
    const malformedCode = await bearer(api().get('/api/v1/orders/1003/status'))
      .set('X-Order-Access-Code', 'two codes')
      .expect(403);

    expectStructuredError(wrongCode, 'ACCESS_DENIED');
    expectStructuredError(unknownOrder, 'ACCESS_DENIED');
    expectStructuredError(missingCode, 'ACCESS_DENIED');
    expectStructuredError(malformedCode, 'ACCESS_DENIED');
    expect(wrongCode.body.message).toBe(unknownOrder.body.message);
    expect(wrongCode.body.message).toBe(missingCode.body.message);
    expect(wrongCode.body.message).toBe(malformedCode.body.message);
  });

  it('rejects absent and invalid API keys with the same safe response', async () => {
    const missing = await api().get('/api/v1/products/1/stock').expect(401);
    const invalid = await api().get('/api/v1/products/1/stock')
      .set('Authorization', 'Bearer wrong-key')
      .expect(401);
    expectStructuredError(missing, 'UNAUTHORIZED');
    expectStructuredError(invalid, 'UNAUTHORIZED');
    expect(missing.body.message).toBe(invalid.body.message);
    expect(missing.headers['www-authenticate']).toMatch(/^Bearer/);
  });

  it('requires a Bearer credential on orders even when the access code is valid', async () => {
    const response = await api().get('/api/v1/orders/1003/status')
      .set('X-Order-Access-Code', demoOrderCode)
      .expect(401);
    expectStructuredError(response, 'UNAUTHORIZED');
  });

  it('documents both credentials in OpenAPI', async () => {
    const response = await api().get('/openapi.json').expect(200);
    const { bearer: bearerScheme, orderAccessCode } = response.body.components.securitySchemes;
    expect(bearerScheme).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(bearerScheme).not.toHaveProperty('bearerFormat');
    expect(orderAccessCode).toMatchObject({ type: 'apiKey', in: 'header', name: 'X-Order-Access-Code' });
    expect(response.body.paths['/api/v1/orders/{id}/status'].get.security).toEqual([
      { bearer: [], orderAccessCode: [] },
    ]);
  });

  it('maps a PostgreSQL query failure to a safe structured 500', async () => {
    const missingSchemaUrl = scopedUrl(testUrl!, `missing_${randomUUID().replaceAll('-', '')}`);
    process.env.DATABASE_URL = missingSchemaUrl;
    const failingApp = await createApp();
    await failingApp.init();
    try {
      const response = await request(failingApp.getHttpServer())
        .get('/api/v1/products/1/stock')
        .set('Authorization', `Bearer ${apiKey}`)
        .expect(500);
      expectStructuredError(response, 'INTERNAL_ERROR');
      expect(response.body.message).not.toMatch(/postgres|relation|sql|stack/i);
    } finally {
      await failingApp.close();
      process.env.DATABASE_URL = testUrl!;
    }
  });

  it('returns a structured 429 with a retry delay when the limit is exceeded', async () => {
    const responses = await Promise.all(Array.from({ length: 65 }, () =>
      bearer(api().get('/api/v1/products/1/stock')),
    ));
    const limited = responses.filter(({ status }) => status === 429);
    expect(limited.length).toBeGreaterThan(0);
    expectStructuredError(limited[0], 'RATE_LIMITED');
    expect(Number(limited[0].headers['retry-after'])).toBeGreaterThan(0);
    const unauthorized = await api().get('/api/v1/products/1/stock').expect(401);
    expectStructuredError(unauthorized, 'UNAUTHORIZED');
  });
});
