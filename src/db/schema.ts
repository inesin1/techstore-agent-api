import { sql } from 'drizzle-orm';
import { bigint, check, date, integer, pgEnum, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const orderStatus = pgEnum('order_status', [
  'pending',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
]);

export const products = pgTable('products', {
  id: bigint({ mode: 'number' }).primaryKey(),
  name: text().notNull(),
  sku: text().notNull().unique(),
  stockQuantity: integer('stock_quantity').notNull(),
}, (table) => [
  check('products_safe_id', sql`${table.id} between 1 and 9007199254740991`),
  check('products_nonnegative_stock', sql`${table.stockQuantity} >= 0`),
]);

export const orders = pgTable('orders', {
  id: bigint({ mode: 'number' }).primaryKey(),
  status: orderStatus().notNull(),
  estimatedDelivery: date('estimated_delivery'),
  accessCodeHash: text('access_code_hash').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check('orders_safe_id', sql`${table.id} between 1 and 9007199254740991`),
]);
