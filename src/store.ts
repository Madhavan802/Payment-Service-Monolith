import fs from "node:fs";
import path from "node:path";
import type { Database, Transaction, User, Wallet } from "./types.js";

const dataDirectory = path.resolve(process.cwd(), "data");
const dataFile = path.join(dataDirectory, "payment.json");

function emptyDatabase(): Database {
  return { users: [], wallets: [], transactions: [] };
}

function loadDatabase(): Database {
  fs.mkdirSync(dataDirectory, { recursive: true });
  if (!fs.existsSync(dataFile)) {
    const database = emptyDatabase();
    fs.writeFileSync(dataFile, JSON.stringify(database, null, 2));
    return database;
  }
  return JSON.parse(fs.readFileSync(dataFile, "utf8")) as Database;
}

export const db = loadDatabase();

export function saveDatabase(): void {
  fs.writeFileSync(dataFile, JSON.stringify(db, null, 2));
}

export function findUserByEmail(email: string): User | undefined {
  return db.users.find((user) => user.email.toLowerCase() === email.toLowerCase());
}

export function findUserById(id: string): User | undefined {
  return db.users.find((user) => user.id === id);
}

export function findWalletById(id: string): Wallet | undefined {
  return db.wallets.find((wallet) => wallet.id === id);
}

export function findPrimaryWallet(userId: string): Wallet | undefined {
  return db.wallets.find((wallet) => wallet.userId === userId && wallet.primary);
}

export function findWalletByCurrency(userId: string, currency: Wallet["currency"]): Wallet | undefined {
  return db.wallets.find((wallet) => wallet.userId === userId && wallet.currency === currency);
}

export function findTransactionByIdempotencyKey(key: string): Transaction | undefined {
  return db.transactions.find((transaction) => transaction.idempotencyKey === key);
}

export function findTransactionById(id: string): Transaction | undefined {
  return db.transactions.find((transaction) => transaction.id === id);
}
