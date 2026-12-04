import { databaseUrl, readConfig } from '../src/config';
import { PositiveIdPipe } from '../src/common/positive-id.pipe';
import { hashOrderCode, verifyOrderCode } from '../src/orders/access-code';

describe('configuration', () => {
  const validEnv = {
    DATABASE_URL: 'postgresql://store:secret@localhost:5432/techstore',
    API_KEY: 'a'.repeat(40),
  };

  it('accepts a valid configuration and defaults the port', () => {
    expect(readConfig(validEnv)).toEqual({
      databaseUrl: validEnv.DATABASE_URL,
      apiKey: validEnv.API_KEY,
      port: 3000,
    });
  });

  it.each([
    undefined,
    '',
    'http://localhost/store',
    'postgresql://localhost',
  ])('rejects invalid database URL %s', (value) => {
    expect(() => databaseUrl(value)).toThrow('DATABASE_URL');
  });

  it('fails securely when the API key is missing or weak', () => {
    expect(() => readConfig({ ...validEnv, API_KEY: undefined })).toThrow('API_KEY');
    expect(() => readConfig({ ...validEnv, API_KEY: 'short' })).toThrow('API_KEY');
  });

  it('rejects invalid ports', () => {
    expect(() => readConfig({ ...validEnv, PORT: '0' })).toThrow('PORT');
    expect(() => readConfig({ ...validEnv, PORT: '3e3' })).toThrow('PORT');
  });
});

describe('positive safe integer path validation', () => {
  const pipe = new PositiveIdPipe();

  it.each(['1', '42', '9007199254740991'])('accepts canonical positive safe ID %s', (value) => {
    expect(pipe.transform(value)).toBe(Number(value));
  });

  it.each(['0', '-1', '1.2', '01', '1e2', '9007199254740992', 'abc', ''])('rejects malformed or unsafe ID %s', (value) => {
    expect(() => pipe.transform(value)).toThrow();
  });
});

describe('order access code hashing', () => {
  it('stores a salted hash and verifies only the correct code', async () => {
    const hash = await hashOrderCode('demo-order-1003');
    expect(hash).not.toContain('demo-order-1003');
    expect(await verifyOrderCode('demo-order-1003', hash)).toBe(true);
    expect(await verifyOrderCode('wrong-order-code', hash)).toBe(false);
    expect(await verifyOrderCode('demo-order-1003', 'invalid-hash')).toBe(false);
    expect(await verifyOrderCode('demo-order-1003')).toBe(false);
  });
});
