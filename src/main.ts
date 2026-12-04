import { createApp } from './app';
import { APP_CONFIG, type AppConfig } from './config';

async function bootstrap(): Promise<void> {
  const app = await createApp();
  try {
    app.enableShutdownHooks(['SIGINT', 'SIGTERM']);
    await app.listen(app.get<AppConfig>(APP_CONFIG).port, '0.0.0.0');
  } catch (error) {
    await app.close();
    throw error;
  }
}

void bootstrap().catch(() => {
  console.error('TechStore startup failed. Verify application configuration and that PORT is available.');
  process.exitCode = 1;
});
