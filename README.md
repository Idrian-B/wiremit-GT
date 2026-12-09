# Wiremit Transfers Service (v1)

First version of Wiremit's USD transfers service built with **Node.js (Express)** and **PostgreSQL**. Customers can send USD transfers between **\$10.00 and \$1,000.00** to their saved recipients, with a fee of **3% (minimum \$2.00)**.

---

## Project Structure

```text
wiremit-transfers/
├── .github/
│   └── workflows/
│       └── ci.yml             # Task 4: GitHub Actions CI pipeline
├── docker-compose.yml         # Task 4: Starts PostgreSQL + API with one command
├── .env.example               # Task 4: Environment variable template
├── .gitignore                 # Excludes node_modules and .env
├── README.md                  # Project documentation
└── server/
    ├── sql/
    │   ├── schema.sql         # Task 1: Tables, constraints, indexes, and sample data
    │   └── queries.sql        # Task 1: Reporting queries (a), (b), and (c)
    ├── src/
    │   ├── db.js              # PostgreSQL connection pool
    │   ├── fee.js             # Task 2: Fixed fee calculation and validation logic
    │   ├── app.js             # Task 3: Express REST API routes
    │   └── server.js          # Task 3: HTTP server entry point
    ├── tests/
    │   ├── fee.test.js        # Task 2: Fee calculation unit tests
    │   └── api.test.js        # Task 3: API endpoint integration tests
    ├── Dockerfile             # Task 4: Container image for the Node.js API
    └── package.json
```

---

## How to Start the Service

### Option 1: Docker Compose (Recommended)
Starts both PostgreSQL (automatically initialized with `server/sql/schema.sql` and sample data) and the Node.js API with a single command from the repository root:

```bash
# Optional: create a local .env file from the template
cp .env.example .env

# Build and start the containers
docker compose up --build
```

Verify the service is healthy:
```bash
curl http://localhost:5000/health
```

### Option 2: Run Locally Without Docker
1. Create a PostgreSQL database named `wiremit` and execute `server/sql/schema.sql` to create the tables and load sample data.
2. Copy `.env.example` to `server/.env` and update `DATABASE_URL` with your PostgreSQL credentials.
3. Install dependencies and start the API from inside `server/`:
   ```bash
   cd server
   npm install
   npm start
   ```

---

## How to Run the Tests

Ensure PostgreSQL is running with `server/sql/schema.sql` loaded and `DATABASE_URL` set in `server/.env` (or as an environment variable), then run:

```bash
cd server
npm test
```

This runs both the unit test suite (`tests/fee.test.js`) and the API integration tests (`tests/api.test.js`) using Node's built-in test runner (`node:test`).

---

## API Endpoints (Task 3)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Returns `200 {"status": "ok"}` if the database is reachable, or `503` otherwise. |
| `POST` | `/transfers` | Validates `customerId`, recipient ownership, and amount (`$10–$1,000`), calculates fee & total, saves as `PENDING`, and returns `201`. |
| `GET` | `/transfers/:id` | Returns a single transfer (`200`), or `404` if not found. |
| `PATCH` | `/transfers/:id/cancel` | Cancels a `PENDING` transfer (`200`), or returns `409` if the status is not `PENDING`. |
| `GET` | `/customers/:id/transfers` | Lists a customer's transfers newest first. Supports optional `?status=` filtering (`PENDING`, `PAID`, `FAILED`, `CANCELLED`). |

---

## Summary of Implementation & Key Decisions

### Task 1: Database (`server/sql/schema.sql` & `server/sql/queries.sql`)
- **Monetary Precision:** Used `NUMERIC(10, 2)` for `amount`, `fee`, and `total` to prevent floating-point rounding drift.
- **Database-Level Integrity:** Added `CHECK` constraints enforcing the `$10.00–$1,000.00` range, exact `GREATEST(2.00, ROUND(amount * 0.03, 2))` fee math, `total = amount + fee`, and valid status values.
- **Recipient Ownership:** Added a composite foreign key `(recipient_id, customer_id)` referencing `recipients(id, customer_id)` so a transfer cannot be created to another customer's recipient.
- **Reporting Assumption:** Query `(b)` filters to `status = 'PAID'` so failed, cancelled, or incomplete transfers are excluded from monthly volume and fee totals.

### Task 2: Fee Calculation Fix (`server/src/fee.js`)
Fixed five issues in the original function:
1. **Rate typo:** Changed `0.3` (30%) to `0.03` (3%).
2. **Comparison bug:** Replaced `fee == 2` (equality check) with `Math.max` to properly enforce the `$2.00` minimum fee.
3. **Decimal rounding:** Rounded to 2 decimal places instead of whole integers.
4. **Floating-point safety:** Converted amounts to integer cents before calculating percentages to avoid binary floating-point rounding inaccuracies.
5. **Input validation:** Added strict validation for numeric types, max 2 decimal places, and the `$10.00–$1,000.00` range.

---

## What I Would Do Next

1. **Authentication & Authorization:** Add JWT/OAuth authentication so customers can only view and initiate transfers for their own account rather than passing `customerId` in the request body.
2. **Async Settlement & Expiry Workers:** Add a background job or webhook handler to transition `PENDING` transfers to `PAID`/`FAILED` and automatically expire stale `PENDING` transfers.
3. **Pagination & Rate Limiting:** Add limit/cursor pagination on `GET /customers/:id/transfers` and request rate limiting on transfer creation endpoints.
