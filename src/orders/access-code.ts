import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
const keyLength = 32;
export const orderCodePattern = /^[A-Za-z0-9_-]{8,128}$/;
const dummyOrderHash = `${'00'.repeat(16)}:${'00'.repeat(keyLength)}`;

function derive(code: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(code, salt, keyLength, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashOrderCode(code: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(code, salt);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyOrderCode(code: string, hash?: string): Promise<boolean> {
  // Do the same hash work for unknown orders and unusable stored hashes.
  const validHash = hash !== undefined && /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(hash);
  const [salt, key] = (validHash ? hash : dummyOrderHash).split(':');
  const actual = await derive(code, Buffer.from(salt, 'hex'));
  const matches = timingSafeEqual(actual, Buffer.from(key, 'hex'));
  return validHash && matches;
}
