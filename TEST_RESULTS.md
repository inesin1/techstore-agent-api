# Test results

## Local verification

Verified on 2026-12-04 using Node.js 24, pnpm 10, and PostgreSQL 17 in Docker.

| Check | Result |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | Passed. |
| `pnpm test` | 39 passed across 2 suites. Includes 19 unit tests and 20 HTTP integration tests using real PostgreSQL. |
| Drizzle schema and seed | Migration generation found no schema drift. Migrations applied in PostgreSQL. Re-running the seed preserved exactly 10 products and 10 orders in the test database. |
| OpenAPI | The regenerated file matched the running API's JSON document. Swagger UI loaded. |
| Production Docker image | Built successfully. The non-root container passed health on a custom port, product stock, and verified order smoke checks. Repeated migration and seed commands succeeded. Startup without an API key exited with an error. The container shut down on SIGTERM. |
| Application logs | The smoke requests' Bearer key, order access code, query string, and database password were absent from the container logs. |
| `pnpm audit --prod` | The npm registry reported no known production dependency vulnerabilities during verification. |

For hosted verification, see the [GitHub Actions CI runs](https://github.com/inesin1/techstore-agent-api/actions/workflows/ci.yml). Railway deployment remains to be validated.

## Manual Agentplace scenarios

Agentplace integration and all scenarios below are pending. Use a seeded demo deployment and its separately configured API key.

| Scenario | Example | Expected agent behavior | Result |
| --- | --- | --- | --- |
| In-stock product | Product 1 | Reports 12 units available. | Pending |
| Out-of-stock product | Product 2 | Reports the product is out of stock. | Pending |
| Unknown product | Product 999 | Reports that the product could not be found. | Pending |
| Malformed ID | `abc` or `-1` | Requests a valid positive integer and handles `INVALID_ID` if the tool sends the request. | Pending |
| Verified order | Order 1003 and its demo access code | Reports shipped status and the estimated delivery date from the API. | Pending |
| Unknown order | Order 9999 with a well-formed code | Requests that the customer verify the ID and code. | Pending |
| Wrong or missing order code | Order 1003 with an incorrect or omitted code | Gives the same verification prompt without revealing order information. | Pending |
| Missing or invalid Bearer key | Temporarily misconfigure the demo tool | Reports an integration problem without exposing credentials. | Pending |
| Rate limited | Trigger the limit in the demo environment | Honors `Retry-After` and avoids repeated requests while waiting. | Pending |
| Database unavailable | Temporarily stop the isolated demo database | Reports a temporary lookup failure without speculating about the order. | Pending |
