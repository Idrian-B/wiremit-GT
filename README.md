# Wiremit-GT

First version of Wiremit's USD transfers service built with **Node.js (Express)**, **PostgreSQL**, and **React**. Customers can send USD transfers between **\$10.00 and \$1,000.00** to their saved recipients, with a fee of **3% (minimum \$2.00)**.

---

## Where I Chose to Focus & Why

I chose to focus on **Backend Engineering and Web Frontend Development** because my strongest interest lies in building reliable end-to-end product experiences—where financial rules are strictly protected on the server and made transparent and intuitive for users in the browser:

- **Backend & Financial Integrity (`server/`):** Because Wiremit handles money movement, rounding errors, invalid amounts, or mismatched recipients create real financial risk. I enforced business rules at two layers—using integer-cent arithmetic in Node.js to prevent floating-point drift, and backing it up with PostgreSQL `CHECK` constraints, a composite foreign key `(recipient_id, customer_id)`, and atomic status updates (`UPDATE ... WHERE status = 'PENDING'`).
- **Web Experience (`client/`):** Transfers feel trustworthy when customers can see exact fees before committing. I built a responsive React dashboard (using Axios) that dynamically loads each customer's saved recipients, previews the 3% fee (or \$2.00 minimum) and total payable in real time as the user types, filters transfer history by status, and lets users cancel `PENDING` transfers with immediate feedback.

---

## Project Structure

```text
wiremit-transfers/
├── .github/
│   └── workflows/
│       └── ci.yml             # Task 4: GitHub Actions CI pipeline
├── docker-compose.yml         # Task 4: Runs PostgreSQL, API, and React client
├── .env.example               # Task 4: Environment variable template
├── .gitignore                 # Excludes node_modules, build artifacts, and .env
├── README.md                  # Project documentation
├── client/                    # React + Axios web frontend
│   ├── src/
│   │   ├── App.js             # Transfer creation, live fee preview, and history UI
│   │   ├── App.css            # Responsive styling
│   │   └── index.js
│   ├── nginx.conf             # Production static server + /api reverse proxy
│   ├── Dockerfile             # Multi-stage React build + Nginx container
│   └── package.json
└── server/                    # Node.js + Express + PostgreSQL backend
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
    ├── Dockerfile             # Container image for the Node.js API
    └── package.json
```

---

## How to Start the Service

### Option 1: Docker Compose (Recommended)
Starts PostgreSQL (automatically initialized with `server/sql/schema.sql` and sample data), the Express API, and the React frontend with a single command from the repository root:

```bash
# Optional: create a local .env file from the template
cp .env.example .env

# Build and start all services
docker compose up --build
```

Once running, access the services at:
- **Web App (React):** `http://localhost:3000`
- **REST API (Express):** `http://localhost:5000` (Health check: `http://localhost:5000/health`)

### Option 2: Run Locally Without Docker
1. **Database:** Create a PostgreSQL database named `wiremit` and run `server/sql/schema.sql` to create the tables and sample data.
2. **Backend (`server/`):** Copy `.env.example` to `server/.env`, update `DATABASE_URL` and `PORT` (e.g., `5000`), then start the API:
   ```bash
   cd server
   npm install
   npm start
   ```
3. **Frontend (`client/`):** In a second terminal, install dependencies and start the React dev server:
   ```bash
   cd client
   npm install
   npm start
   ```

---

## How to Run the Tests

Ensure PostgreSQL is running with `server/sql/schema.sql` loaded and `DATABASE_URL` set in `server/.env` (or passed as an environment variable), then run:

```bash
cd server
npm test
```

This runs both the unit test suite (`tests/fee.test.js`) and the API integration tests (`tests/api.test.js`) using Node's built-in test runner (`node:test`) and Supertest.

---

## API Endpoints (Task 3)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Returns `200 {"status": "ok"}` if the database is reachable, or `503` otherwise. |
| `POST` | `/transfers` | Validates `customerId`, recipient ownership, and amount (`$10–$1,000`), calculates fee & total, saves as `PENDING`, and returns `201`. |
| `GET` | `/transfers/:id` | Returns a single transfer (`200`), or `404` if not found. |
| `PATCH` | `/transfers/:id/cancel` | Cancels a `PENDING` transfer (`200`), or returns `409` if the status is not `PENDING`. |
| `GET` | `/customers/:id/transfers` | Lists a customer's transfers newest first. Supports optional `?status=` filtering (`PENDING`, `PAID`, `FAILED`, `CANCELLED`). |
| `GET` | `/customers` | Lists available customers (used by the web UI customer switcher). |
| `GET` | `/customers/:id/recipients` | Lists saved recipients belonging to a customer (used by the web UI recipient selector). |

---

## Summary of Implementation & Key Decisions

### Task 1: Database (`server/sql/schema.sql` & `server/sql/queries.sql`)
- **Monetary Precision:** Used `NUMERIC(10, 2)` for `amount`, `fee`, and `total` to prevent floating-point rounding drift.
- **Database-Level Integrity:** Added `CHECK` constraints enforcing the `$10.00–$1,000.00` range, exact `GREATEST(2.00, ROUND(amount * 0.03, 2))` fee math, `total = amount + fee`, and valid status values.
- **Recipient Ownership:** Added a composite foreign key `(recipient_id, customer_id)` referencing `recipients(id, customer_id)` so a transfer cannot be linked to another customer's recipient.
- **Reporting Assumption:** Query `(b)` filters to `status = 'PAID'` so failed, cancelled, or incomplete transfers do not inflate monthly volume and fee totals.

### Task 2: Fee Calculation Fix (`server/src/fee.js`)
Fixed five bugs in the original function:
1. **Rate typo:** Changed `0.3` (30%) to `0.03` (3%).
2. **Comparison bug:** Replaced `fee == 2` (equality check) with `Math.max` to properly enforce the `$2.00` minimum fee.
3. **Decimal rounding:** Rounded to 2 decimal places instead of whole integers.
4. **Floating-point safety:** Converted amounts to integer cents before calculating percentages to avoid binary floating-point inaccuracies.
5. **Input validation:** Added strict validation for numeric types, max 2 decimal places, and the `$10.00–$1,000.00` range.

---

## What I Would Do Next

1. **Authentication & Authorization:** Replace the UI's customer switcher with JWT/OAuth authentication so `customerId` is derived from an authenticated session rather than trusted from the client.
2. **Async Settlement & Expiry Workers:** Add background jobs or payment webhooks to transition `PENDING` transfers to `PAID`/`FAILED` and auto-expire stale `PENDING` transfers.
3. **Frontend Component Tests & Pagination:** Add React Testing Library tests for the transfer form and cursor/limit pagination on `GET /customers/:id/transfers`.
