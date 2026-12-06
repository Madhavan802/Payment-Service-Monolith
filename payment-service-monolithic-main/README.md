

# Payment Service (Monolithic)

A RESTful TypeScript payment service with JWT authentication, multi-currency wallets, deposits, transfers, refunds, and transaction history.

## Tech Stack

- Node.js and Express
- TypeScript
- Zod for validation
- bcryptjs for password hashing
- JSON Web Tokens
- JSON file persistence
- Vitest and Supertest

## Getting Started

```bash
npm install
cp .env.example .env
npm run dev
```

On Windows PowerShell:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

The service listens on `http://localhost:8080` by default.

Create a production build with:

```bash
npm run build
npm start
```

Data is stored in `data/payment.json`. Copy `.env.example` to `.env` to override server settings.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | HTTP server port |
| `JWT_SECRET` | Development fallback | JWT signing secret |
| `JWT_EXPIRATION_MS` | `86400000` | JWT lifetime in milliseconds |
| `EXCHANGE_FEE_RATE` | `0.01` | Cross-currency fee rate |

## Tests

```bash
npm test
```

## API Overview

### Public

- `POST /api/v1/users/register` - Register a user and create a primary wallet
- `POST /api/v1/users/login` - Authenticate and receive a JWT

### Protected

All protected endpoints require `Authorization: Bearer <jwt-token>`:

- `GET /api/v1/wallets/user/{userId}` - List a user's wallets
- `POST /api/v1/wallets/deposit` - Add funds to a wallet
- `POST /api/v1/wallets/add-wallet` - Add a wallet for another supported currency
- `POST /api/v1/transactions` - Create an idempotent payment
- `POST /api/v1/transactions/refund` - Refund a successful payment
- `GET /api/v1/transactions/user/{userId}` - List a user's transactions

Supported currencies are `INR`, `USD`, and `EUR`. Registration creates a primary wallet with a `100.00` starting balance.

