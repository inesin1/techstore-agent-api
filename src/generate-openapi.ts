import { writeFile } from 'node:fs/promises';
import { createApp } from './app';
import { openApiDocument } from './openapi';

async function generate(): Promise<void> {
  const app = await createApp();
  try {
    await writeFile('openapi.json', JSON.stringify(openApiDocument(app), null, 2) + '\n');
  } finally {
    await app.close();
  }
}

void generate().catch(() => {
  console.error('OpenAPI generation failed. Verify application configuration and output permissions.');
  process.exitCode = 1;
});
