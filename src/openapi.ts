import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function openApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('TechStore API')
    .setDescription('Product stock and verified order status for customer support agents.')
    .setVersion('1.0.0')
    .addSecurity('bearer', { type: 'http', scheme: 'bearer', description: 'Opaque TechStore API key.' })
    .addApiKey({
      type: 'apiKey',
      in: 'header',
      name: 'X-Order-Access-Code',
      description: 'Customer-supplied order access code. Use 8–128 ASCII letters, digits, underscores, or hyphens.',
    }, 'orderAccessCode')
    .build();
  return SwaggerModule.createDocument(app, config);
}

export function setupOpenApi(app: INestApplication): void {
  SwaggerModule.setup('docs', app, () => openApiDocument(app), { jsonDocumentUrl: '/openapi.json' });
}
