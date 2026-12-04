import { Controller, ForbiddenException, Get, Module, Param, Req, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiProperty, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { eq } from 'drizzle-orm';
import type { Request } from 'express';
import { BearerApiKeyGuard, SecurityModule } from '../common/bearer-api-key.guard';
import { ApiErrorResponse } from '../common/errors';
import { PositiveIdPipe } from '../common/positive-id.pipe';
import { Database, DatabaseModule } from '../db/database.module';
import { orders, orderStatus } from '../db/schema';
import { orderCodePattern, verifyOrderCode } from './access-code';

class OrderStatusDto {
  @ApiProperty({ type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER })
  orderId!: number;

  @ApiProperty({ enum: orderStatus.enumValues })
  status!: (typeof orderStatus.enumValues)[number];

  @ApiProperty({ type: 'string', format: 'date', nullable: true })
  estimatedDelivery!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

@ApiTags('Orders')
@UseGuards(BearerApiKeyGuard, ThrottlerGuard)
@ApiSecurity({ bearer: [], orderAccessCode: [] })
@Controller('api/v1/orders')
class OrdersController {
  constructor(private readonly database: Database) {}

  @Get(':id/status')
  @ApiOperation({ operationId: 'getOrderStatus', summary: 'Check order status after verifying the order access code' })
  @ApiParam({
    name: 'id',
    description: 'Order ID in decimal notation without leading zeros.',
    schema: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
  })
  @ApiOkResponse({ type: OrderStatusDto })
  @ApiErrorResponse(400)
  @ApiErrorResponse(401)
  @ApiErrorResponse(403)
  @ApiErrorResponse(429)
  @ApiErrorResponse(500)
  async getStatus(@Param('id', PositiveIdPipe) id: number, @Req() request: Request): Promise<OrderStatusDto> {
    const values = request.headersDistinct['x-order-access-code'];
    const code = values?.length === 1 ? values[0] : undefined;
    if (!code || !orderCodePattern.test(code)) {
      throw new ForbiddenException();
    }

    const [order] = await this.database.db.select().from(orders).where(eq(orders.id, id)).limit(1);
    const verified = await verifyOrderCode(code, order?.accessCodeHash);
    if (!order || !verified) {
      throw new ForbiddenException();
    }

    return {
      orderId: order.id,
      status: order.status,
      estimatedDelivery: order.estimatedDelivery,
      updatedAt: order.updatedAt.toISOString(),
    };
  }
}

@Module({ imports: [DatabaseModule, SecurityModule], controllers: [OrdersController] })
export class OrdersModule {}
