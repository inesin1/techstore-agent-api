CREATE TYPE "public"."order_status" AS ENUM('pending', 'processing', 'shipped', 'delivered', 'cancelled');--> statement-breakpoint
CREATE TABLE "orders" (
	"id" bigint PRIMARY KEY NOT NULL,
	"status" "order_status" NOT NULL,
	"estimated_delivery" date,
	"access_code_hash" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_safe_id" CHECK ("orders"."id" between 1 and 9007199254740991)
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" bigint PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sku" text NOT NULL,
	"stock_quantity" integer NOT NULL,
	CONSTRAINT "products_sku_unique" UNIQUE("sku"),
	CONSTRAINT "products_safe_id" CHECK ("products"."id" between 1 and 9007199254740991),
	CONSTRAINT "products_nonnegative_stock" CHECK ("products"."stock_quantity" >= 0)
);
