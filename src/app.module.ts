import { Controller, Get, Module } from '@nestjs/common';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule } from './config';
import { OrdersModule } from './orders/orders.module';
import { ProductsModule } from './products/products.module';

@Controller()
class HealthController {
  @Get('health')
  @ApiOperation({ operationId: 'getHealth', summary: 'Check whether the HTTP service is running' })
  @ApiOkResponse({
    schema: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['ok'] } } },
  })
  getHealth(): { status: 'ok' } {
    return { status: 'ok' };
  }
}

@Module({
  imports: [
    AppConfigModule,
    OrdersModule,
    ProductsModule,
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 60 }],
      // shortcut: one bucket per endpoint per process, use a shared gateway limit if scaling.
      getTracker: () => 'shared',
    }),
  ],
  controllers: [HealthController],
})
export class AppModule {}
