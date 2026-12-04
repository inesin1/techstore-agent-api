import { Controller, Get, Module, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiParam, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { eq } from 'drizzle-orm';
import { BearerApiKeyGuard, SecurityModule } from '../common/bearer-api-key.guard';
import { ApiErrorResponse } from '../common/errors';
import { PositiveIdPipe } from '../common/positive-id.pipe';
import { Database, DatabaseModule } from '../db/database.module';
import { products } from '../db/schema';

class ProductStockDto {
  @ApiProperty({ type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER })
  productId!: number;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  available!: boolean;

  @ApiProperty({ type: 'integer', minimum: 0 })
  quantity!: number;
}

@ApiTags('Products')
@UseGuards(BearerApiKeyGuard, ThrottlerGuard)
@ApiBearerAuth('bearer')
@Controller('api/v1/products')
class ProductsController {
  constructor(private readonly database: Database) {}

  @Get(':id/stock')
  @ApiOperation({ operationId: 'getProductStock', summary: 'Check stock for a product ID' })
  @ApiParam({
    name: 'id',
    description: 'Product ID in decimal notation without leading zeros.',
    schema: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
  })
  @ApiOkResponse({ type: ProductStockDto })
  @ApiErrorResponse(400)
  @ApiErrorResponse(401)
  @ApiErrorResponse(404)
  @ApiErrorResponse(429)
  @ApiErrorResponse(500)
  async getStock(@Param('id', PositiveIdPipe) id: number): Promise<ProductStockDto> {
    const [product] = await this.database.db.select({
      productId: products.id,
      name: products.name,
      quantity: products.stockQuantity,
    }).from(products).where(eq(products.id, id)).limit(1);
    if (!product) {
      throw new NotFoundException();
    }
    return { ...product, available: product.quantity > 0 };
  }
}

@Module({ imports: [DatabaseModule, SecurityModule], controllers: [ProductsController] })
export class ProductsModule {}
