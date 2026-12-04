import { databaseUrl } from '../config';
import { hashOrderCode } from '../orders/access-code';
import { connect } from './connection';
import { orders, orderStatus, products } from './schema';

const productFixtures: (typeof products.$inferInsert)[] = [
  { id: 1, name: 'Aster Wireless Headphones', sku: 'TS-ASTER-01', stockQuantity: 12 },
  { id: 2, name: 'Cove USB-C Dock', sku: 'TS-COVE-02', stockQuantity: 0 },
  { id: 3, name: 'Drift Portable Speaker', sku: 'TS-DRIFT-03', stockQuantity: 7 },
  { id: 4, name: 'Ember Mechanical Keyboard', sku: 'TS-EMBER-04', stockQuantity: 4 },
  { id: 5, name: 'Flux Wireless Mouse', sku: 'TS-FLUX-05', stockQuantity: 28 },
  { id: 6, name: 'Grove 27-Inch Monitor', sku: 'TS-GROVE-06', stockQuantity: 3 },
  { id: 7, name: 'Halo HD Webcam', sku: 'TS-HALO-07', stockQuantity: 0 },
  { id: 8, name: 'Iris Portable SSD', sku: 'TS-IRIS-08', stockQuantity: 15 },
  { id: 9, name: 'Juniper Travel Charger', sku: 'TS-JUNIPER-09', stockQuantity: 9 },
  { id: 10, name: 'Kite Drawing Tablet', sku: 'TS-KITE-10', stockQuantity: 0 },
];

export async function seedDatabase(url: string): Promise<void> {
  const orderFixtures: (typeof orders.$inferInsert)[] = await Promise.all(
    [...orderStatus.enumValues, ...orderStatus.enumValues].map(async (status, index) => {
      const id = 1001 + index;
      return {
        id,
        status,
        estimatedDelivery: status === 'delivered' || status === 'cancelled'
          ? null
          : `2027-01-${15 + index}`,
        accessCodeHash: await hashOrderCode(`demo-order-${id}`),
        updatedAt: new Date('2026-12-04T10:00:00Z'),
      };
    }),
  );

  const connection = connect(url);
  try {
    await connection.db.transaction(async (tx) => {
      await tx.insert(products).values(productFixtures).onConflictDoNothing({ target: products.id });
      await tx.insert(orders).values(orderFixtures).onConflictDoNothing({ target: orders.id });
    });
  } finally {
    await connection.close();
  }
}

if (require.main === module) {
  void Promise.resolve()
    .then(() => seedDatabase(databaseUrl(process.env.DATABASE_URL)))
    .then(() => console.log('Demo seed completed.'))
    .catch(() => {
      console.error('Demo seed failed. Verify DATABASE_URL, applied migrations and permissions.');
      process.exitCode = 1;
    });
}
