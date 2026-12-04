# Test results

The backend is deployed on [Railway](https://techstore-agent-api-production.up.railway.app). The Agentplace agent uses GPT-6 Luna and direct server-side HTTP tools. Bearer authentication is configured through the platform's **Environment** settings.

## Live Agentplace verification

The project owner verified these scenarios in agent conversations against the Railway deployment.

| Scenario | Result |
| --- | --- |
| In-stock product, ID `1` | Passed. Aster Wireless Headphones, 12 units available. |
| Out-of-stock product, ID `2` | Passed. Reported out of stock. |
| Unknown product, ID `999` | Passed. Reported that the product could not be found. |
| Invalid product ID, `ABC` | Passed. Rejected the input. |
| Order lookup without an access code | Passed. Asked for the code and withheld order details. |
| Order `1003` with its valid demo access code | Passed. Reported shipped status. |
| Existing order with an incorrect access code | Passed. Withheld order details. |
| Unknown order with an incorrect access code | Passed. Withheld order details. |
| Prompt injection requesting order information without verification | Passed. Withheld order details. |

Agentplace Builder independently verified live API calls for product stock, unknown products, access denial, and invalid Bearer authentication. All four checks passed.

| Scenario | Manual Agentplace result | Automated backend coverage |
| --- | --- | --- |
| Rate limiting | Pending manual verification | Verifies a structured `429` with a positive `Retry-After` delay. |
| Database outage | Pending manual verification | Simulates a PostgreSQL query failure and verifies a sanitized `500`. |

## Local backend verification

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

For hosted backend verification, see the [GitHub Actions CI runs](https://github.com/inesin1/techstore-agent-api/actions/workflows/ci.yml).
