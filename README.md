# TechStore Agent API

TechStore is a fictional electronics store. Its read-only API lets a customer support agent check current stock and look up an order after verifying its access code.

The [live backend](https://techstore-agent-api-production.up.railway.app) runs on Railway. The TechStore agent runs on Agentplace with GPT-6 Luna and calls the API through direct server-side HTTP tools. See [verified scenarios](TEST_RESULTS.md).

## Quick Demo

Open the [published TechStore agent](https://yvudqmx56bkk.run.agentplace.io) and try these requests. Use the [fictional demo order credentials](DEMO_CREDENTIALS.md).

| Ask the agent | Expected result |
| --- | --- |
| “How many units of product 1 are in stock?” | Aster Wireless Headphones, 12 units available. |
| “Is product 2 in stock?” | Out of stock. |
| “Where is order 1003?” | The agent asks for the access code before sharing order details. |
| “Check order 1003. My access code is demo-order-1003.” | Shipped. |

The public health request needs no credentials. For stock and order requests, set `API_KEY` in your shell from the secret for the target deployment. For a local seeded demo, set `BASE_URL` to `http://localhost:3000` and use your local key.

```sh
BASE_URL=https://techstore-agent-api-production.up.railway.app
curl -fsS "$BASE_URL/health"

curl -fsS -H "Authorization: Bearer $API_KEY" \
  "$BASE_URL/api/v1/products/1/stock"

curl -fsS -H "Authorization: Bearer $API_KEY" \
  -H 'X-Order-Access-Code: demo-order-1003' \
  "$BASE_URL/api/v1/orders/1003/status"
```

## Architecture

NestJS separates product stock, order verification, database access, and shared HTTP controls into focused modules. Drizzle uses parameterized PostgreSQL queries and versioned SQL migrations. PostgreSQL enforces unique SKUs, nonnegative quantities, safe IDs, and the five order statuses. The seed transaction inserts exactly 10 products and 10 orders into an empty migrated database. Re-running it leaves existing rows, timestamps, and code hashes intact.

`GET /health` is a public liveness check that returns `{"status":"ok"}` without querying PostgreSQL. Database connections and statements have timeouts. The server stops accepting requests and closes the database pool on SIGINT and SIGTERM. JSON request logs contain a server-generated request ID, HTTP method, status, and duration. Request URLs, headers, credentials, and raw database errors are omitted.

## Local setup

Install Node.js 24, Corepack or pnpm 10, Docker, and Docker Compose. Copy the environment example and paste the output of `openssl rand -hex 32` into the `API_KEY` field of `.env`.

```sh
cp .env.example .env
openssl rand -hex 32
docker compose up -d --wait db
docker compose build api
docker compose run --rm api node dist/db/migrate.js
docker compose run --rm api node dist/db/seed.js
docker compose up -d --wait api
```

The API listens on `http://localhost:3000`. Use `/docs` for Swagger UI and `/openapi.json` for the OpenAPI document. `docker compose down` stops the local services and preserves database data.

To run the app directly on your machine, start the Compose `db` service and use the same `.env`.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm build
pnpm db:migrate
pnpm db:seed
pnpm start
```

After changing `src/db/schema.ts`, generate a new Drizzle migration with `pnpm db:generate`. Review and include the generated SQL and metadata. Use `pnpm db:migrate` to apply pending migrations after building. Run `pnpm db:seed` only against a local or isolated demo database. See the [fictional demo order credentials](DEMO_CREDENTIALS.md).

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL URL with a database name. The local example uses port 55432, while Compose connects over its internal network. Use the private connection URL and your provider's TLS settings in deployment. |
| `API_KEY` | Yes | Bearer token of 32–256 characters. Generate a random value for each environment and store it as a secret. |
| `PORT` | No | HTTP listener port from 1–65535. Defaults to 3000. Railway supplies its own value. |
| `TEST_DATABASE_URL` | For E2E only | Connection URL for a dedicated test PostgreSQL instance. The named database must already exist and contain a separate `test` segment, such as `techstore_test`. The test role needs `CREATEDB` to create its isolated database. |

The service rejects missing or malformed required configuration at startup. Local Compose database passwords are disposable fixtures.

## HTTP API

The [OpenAPI document](openapi.json) describes the API contract.

Product stock returns `productId`, `name`, `available`, and `quantity`. Zero stock is a successful response with `available: false`. A verified order returns `orderId`, `status`, `estimatedDelivery` as a date or `null`, and `updatedAt` as a UTC timestamp. Path IDs use canonical decimal notation and range from 1 through 9007199254740991.

Both business routes require `Authorization: Bearer <API_KEY>`. Order lookups require a single `X-Order-Access-Code` header containing 8–128 ASCII letters, digits, underscores, or hyphens. The database stores salted scrypt hashes. Unknown order IDs and wrong, missing, or malformed access codes all return the same `403 ACCESS_DENIED` message. For a well-formed code, unknown orders and unusable stored hashes trigger a dummy scrypt verification to reduce timing differences. Business and error responses use `Cache-Control: no-store`.

Every application error has `code`, `message`, and `requestId`. The `X-Request-Id` response header carries the same ID for log correlation. Each business endpoint has a shared per-process rate limit of 60 authenticated requests per minute. The order limit also counts failed access-code checks. Requests above that limit receive `Retry-After` in seconds.

| HTTP status | Code | Meaning |
| --- | --- | --- |
| 400 | `INVALID_ID` | The ID is malformed or outside the supported range. |
| 401 | `UNAUTHORIZED` | The Bearer credential is missing or invalid. |
| 403 | `ACCESS_DENIED` | The API could not verify the order ID and access code. |
| 404 | `NOT_FOUND` | The requested product or route is unknown. |
| 429 | `RATE_LIMITED` | Wait for the delay in `Retry-After`. |
| 500 | `INTERNAL_ERROR` | The API could not complete the request. |

To regenerate the checked-in contract, run `pnpm build` and `pnpm openapi:generate` with valid application configuration. Generation does not connect to the database.

## Deploy on Railway

1. Create a Railway project with a PostgreSQL service and an API service linked to this repository. Deploy from the repository root so Railway detects the `Dockerfile`.
2. Set `DATABASE_URL` on the API service to `${{Postgres.DATABASE_URL}}`, substituting the name of your PostgreSQL service. Set `API_KEY` to a freshly generated secret. Railway injects `PORT`.
3. In the API service's deploy settings, set **Pre-Deploy Command** to `node dist/db/migrate.js`, **Healthcheck Path** to `/health`, and **Healthcheck Timeout** to 30 seconds. Keep the Dockerfile's start command, `node dist/main.js`.
4. Deploy, generate a public HTTPS domain for the API service, and confirm `GET /health` returns 200. Confirm a business lookup separately to check database access.
5. To load fixtures in an isolated demo environment, select the API service and demo environment with the Railway CLI, then run `railway ssh -- node /app/dist/db/seed.js` after deploying. This is a separate, manual operation.

See the [Railway pre-deploy settings](https://docs.railway.com/deployments/pre-deploy-command), [environment variables](https://docs.railway.com/variables), and [Railway SSH](https://docs.railway.com/cli/ssh).

## Agentplace integration

The GPT-6 Luna agent uses two HTTP tools configured directly in Agentplace. Both call the Railway backend over HTTPS and inject `Authorization: Bearer <API_KEY>` server-side from the platform's **Environment** settings.

| Tool | Route | Inputs |
| --- | --- | --- |
| `getProductStock` | `GET /api/v1/products/{id}/stock` | Integer product ID |
| `getOrderStatus` | `GET /api/v1/orders/{id}/status` | Integer order ID and customer-supplied access code sent in `X-Order-Access-Code` |

The agent asks for the order access code and shares order details only after the backend verifies it. A failed lookup uses the same verification prompt for an unknown order and an incorrect code. Keep credentials out of tool descriptions, agent responses, and logs. Treat `401` as an integration problem, honor `Retry-After` on `429`, and use the request ID when escalating a `500`.

## Tests

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm test:unit

docker compose --profile test up -d --wait test-db
TEST_DATABASE_URL=postgresql://techstore:local-test-only@localhost:55433/techstore_test pnpm test:e2e
```

With `TEST_DATABASE_URL` set, `pnpm test` runs both suites. Integration tests use Supertest and real PostgreSQL. They apply migrations and seed fixtures in a temporary database per run. GitHub Actions uses a dedicated PostgreSQL service. See [test results](TEST_RESULTS.md) for automated coverage and live Agentplace verification.
