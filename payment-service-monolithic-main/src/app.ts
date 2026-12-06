import "dotenv/config";
import crypto from "node:crypto";
import express, { NextFunction, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import {
  db,
  findPrimaryWallet,
  findTransactionById,
  findTransactionByIdempotencyKey,
  findUserByEmail,
  findUserById,
  findWalletByCurrency,
  findWalletById,
  saveDatabase
} from "./store.js";
import type { Currency, Transaction, User, Wallet } from "./types.js";
import { add, calculateExchangeFee, decimal, getExchangeRate, subtract, toMinorUnits } from "./money.js";

export const app = express();
app.use(express.json());

function timestamp(): string {
  return new Date().toISOString();
}

function success<T>(message: string, data: T) {
  return { success: true, message, data, timestamp: timestamp() };
}

function error(message: string) {
  return { success: false, message, data: null, timestamp: timestamp() };
}

function mapWallet(wallet: Wallet) {
  return {
    id: wallet.id,
    userId: wallet.userId,
    balance: Number(wallet.balance),
    currency: wallet.currency,
    status: wallet.status,
    primary: wallet.primary,
    isPrimary: wallet.primary,
    createdAt: wallet.createdAt,
    updatedAt: wallet.updatedAt
  };
}

function mapSimpleUser(user: User) {
  return { id: user.id, name: user.name, email: user.email };
}

function mapTransaction(transaction: Transaction) {
  return {
    transactionId: transaction.id,
    transactionStatus: transaction.status,
    sender: mapSimpleUser(db.users.find((user) => user.id === transaction.senderId)!),
    receiver: mapSimpleUser(db.users.find((user) => user.id === transaction.receiverId)!),
    srcAmount: Number(transaction.srcAmount),
    srcCurrency: transaction.srcCurrency,
    tgtAmount: Number(transaction.tgtAmount),
    tgtCurrency: transaction.tgtCurrency,
    feeAmount: Number(transaction.feeAmount),
    exchangeRate: Number(transaction.exchangeRate),
    createdAt: transaction.createdAt
  };
}

function getSecret(): string {
  return process.env.JWT_SECRET ?? "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970";
}

function authentication(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json(error("Missing or invalid authorization token"));
    return;
  }
  try {
    const payload = jwt.verify(header.slice(7), getSecret()) as jwt.JwtPayload;
    const user = db.users.find((item) => item.email === payload.sub);
    if (!user) throw new Error("User not found");
    res.locals.user = user;
    next();
  } catch {
    res.status(401).json(error("Invalid or expired authorization token"));
  }
}

const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.email("Invalid email format"),
  password: z.string().min(1, "Password is required"),
  currency: z.enum(["INR", "USD", "EUR"]).optional().default("INR")
});

app.post("/api/v1/users/register", async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    if (findUserByEmail(body.email)) throw new Error("User already exists");
    const now = timestamp();
    const user: User = {
      id: crypto.randomUUID(),
      name: body.name,
      email: body.email,
      passwordHash: await bcrypt.hash(body.password, 10),
      status: "ACTIVE",
      verified: false,
      createdAt: now,
      updatedAt: now
    };
    db.users.push(user);
    const wallet: Wallet = {
      id: crypto.randomUUID(),
      userId: user.id,
      balance: "100.00",
      currency: body.currency as Currency,
      status: "ACTIVE",
      primary: true,
      createdAt: now,
      updatedAt: now
    };
    db.wallets.push(wallet);
    saveDatabase();
    res.json(success("User registered successfully", {
      id: user.id,
      name: user.name,
      email: user.email,
      status: user.status
    }));
  } catch (caught) {
    next(caught);
  }
});

const loginSchema = z.object({
  email: z.email("Invalid email format"),
  password: z.string().min(1, "Password is required")
});

app.post("/api/v1/users/login", async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const user = findUserByEmail(body.email);
    if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
      throw new Error("Invalid email or password");
    }
    const expirationSeconds = Number(process.env.JWT_EXPIRATION_MS ?? 86400000) / 1000;
    const token = jwt.sign({}, getSecret(), { subject: user.email, expiresIn: expirationSeconds });
    res.json(success("User logged in successfully", {
      id: user.id,
      name: user.name,
      email: user.email,
      status: user.status,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      token
    }));
  } catch (caught) {
    next(caught);
  }
});

app.use("/api/v1/wallets", authentication);
app.use("/api/v1/transactions", authentication);

app.get("/api/v1/wallets/user/:userId", (req, res, next) => {
  try {
    const wallets = db.wallets.filter((wallet) => wallet.userId === req.params.userId);
    res.json(success("User wallets retrieved successfully", wallets.map(mapWallet)));
  } catch (caught) {
    next(caught);
  }
});

const depositSchema = z.object({
  userId: z.uuid("User ID is required"),
  amount: z.number().positive("Deposit amount must be at least 0.01"),
  currency: z.enum(["INR", "USD", "EUR"]).optional()
});

app.post("/api/v1/wallets/deposit", (req, res, next) => {
  try {
    const body = depositSchema.parse(req.body);
    const wallet = body.currency
      ? findWalletByCurrency(body.userId, body.currency)
      : findPrimaryWallet(body.userId);
    if (!wallet) throw new Error(body.currency ? `Wallet not found for currency: ${body.currency}` : "Primary wallet not found");
    wallet.balance = add(wallet.balance, decimal(body.amount));
    wallet.updatedAt = timestamp();
    saveDatabase();
    res.json(success("Deposit successful", mapWallet(wallet)));
  } catch (caught) {
    next(caught);
  }
});

const addWalletSchema = z.object({
  userId: z.uuid("User ID is required"),
  currency: z.enum(["INR", "USD", "EUR"], "Currency Type mandatory")
});

app.post("/api/v1/wallets/add-wallet", (req, res, next) => {
  try {
    const body = addWalletSchema.parse(req.body);
    if (!findUserById(body.userId)) throw new Error("User not found or userid is null");
    if (findWalletByCurrency(body.userId, body.currency)) {
      throw new Error(`Wallet already exists for user in ${body.currency}`);
    }
    const now = timestamp();
    const wallet: Wallet = {
      id: crypto.randomUUID(),
      userId: body.userId,
      balance: "0.00",
      currency: body.currency,
      status: "ACTIVE",
      primary: false,
      createdAt: now,
      updatedAt: now
    };
    db.wallets.push(wallet);
    saveDatabase();
    res.json(success("Wallet created successfully", mapWallet(wallet)));
  } catch (caught) {
    next(caught);
  }
});

const transactionSchema = z.object({
  senderId: z.uuid("Sender User ID is required"),
  receiverId: z.uuid("Recipient User ID is required"),
  amount: z.number().positive("Transaction amount must be greater than zero"),
  idempotencyKey: z.string().trim().min(1, "Idempotency key is required")
});

function handleWalletTransfer(senderWallet: Wallet, receiverWallet: Wallet, senderAmount: string, receiverAmount: string) {
  if (senderWallet.id === receiverWallet.id) throw new Error("Sender and receiver wallet cannot be the same");
  if (senderWallet.status !== "ACTIVE" || receiverWallet.status !== "ACTIVE") throw new Error("Wallet is not active");
  if (toMinorUnits(senderWallet.balance) < toMinorUnits(senderAmount)) throw new Error("Insufficient balance");
  senderWallet.balance = subtract(senderWallet.balance, senderAmount);
  receiverWallet.balance = add(receiverWallet.balance, receiverAmount);
  const now = timestamp();
  senderWallet.updatedAt = now;
  receiverWallet.updatedAt = now;
}

app.post("/api/v1/transactions", (req, res, next) => {
  try {
    const body = transactionSchema.parse(req.body);
    if (body.senderId === body.receiverId) throw new Error("Cannot transfer money to yourself");
    const existing = findTransactionByIdempotencyKey(body.idempotencyKey);
    if (existing) {
      res.json(success("Wallet transaction successful", {
        transactionId: existing.id,
        transactionStatus: existing.status,
        message: "Wallet transaction successful"
      }));
      return;
    }
    if (!findUserById(body.senderId) || !findUserById(body.receiverId)) throw new Error("User not found");
    const senderWallet = findPrimaryWallet(body.senderId);
    if (!senderWallet) throw new Error(`Primary wallet not found for user: ${body.senderId}`);
    const receiverWallet = findWalletByCurrency(body.receiverId, senderWallet.currency) ?? findPrimaryWallet(body.receiverId);
    if (!receiverWallet) throw new Error(`Primary wallet not found for user: ${body.receiverId}`);
    const amount = decimal(body.amount);
    if (toMinorUnits(senderWallet.balance) < toMinorUnits(amount)) throw new Error("Insufficient balance");
    const fee = calculateExchangeFee(senderWallet.currency, receiverWallet.currency, amount);
    const rate = getExchangeRate(senderWallet.currency, receiverWallet.currency);
    const netAmount = subtract(amount, fee);
    const receiverAmountDecimal = (Number(netAmount) * Number(rate)).toFixed(2);
    const now = timestamp();
    const transaction: Transaction = {
      id: crypto.randomUUID(),
      senderId: body.senderId,
      receiverId: body.receiverId,
      srcWalletId: senderWallet.id,
      tgtWalletId: receiverWallet.id,
      srcAmount: amount,
      tgtAmount: receiverAmountDecimal,
      srcCurrency: senderWallet.currency,
      tgtCurrency: receiverWallet.currency,
      feeAmount: fee,
      exchangeRate: rate,
      type: "PAYMENT",
      status: "PENDING",
      idempotencyKey: body.idempotencyKey,
      createdAt: now,
      updatedAt: now
    };
    db.transactions.push(transaction);
    try {
      handleWalletTransfer(senderWallet, receiverWallet, amount, receiverAmountDecimal);
      transaction.status = "SUCCESS";
      transaction.updatedAt = timestamp();
      saveDatabase();
    } catch (caught) {
      transaction.status = "FAILED";
      saveDatabase();
      throw caught;
    }
    res.json(success("Transaction processed successfully", {
      transactionId: transaction.id,
      transactionStatus: transaction.status,
      message: "Wallet transaction successful"
    }));
  } catch (caught) {
    next(caught);
  }
});

const refundSchema = z.object({
  transactionId: z.uuid("Transaction Id is required"),
  idempotencyKey: z.string().trim().min(1, "Idempotency key is required")
});

app.post("/api/v1/transactions/refund", (req, res, next) => {
  try {
    const body = refundSchema.parse(req.body);
    const existingKey = findTransactionByIdempotencyKey(body.idempotencyKey);
    if (existingKey) {
      res.json(success("Refunded Successfully", {
        transactionId: existingKey.id,
        transactionStatus: existingKey.status,
        message: "Refunded Successfully"
      }));
      return;
    }
    if (db.transactions.some((item) => item.referenceTransactionId === body.transactionId && item.type === "REFUND" && item.status === "SUCCESS")) {
      throw new Error("Already refunded for this transaction");
    }
    if (db.transactions.some((item) => item.referenceTransactionId === body.transactionId && item.type === "REFUND" && item.status === "PENDING")) {
      throw new Error("Refund is processing");
    }
    const original = findTransactionById(body.transactionId);
    if (!original || original.type !== "PAYMENT" || original.status !== "SUCCESS") {
      throw new Error("No Successfull Transaction found");
    }
    const sourceWallet = findWalletById(original.tgtWalletId);
    const targetWallet = findWalletById(original.srcWalletId);
    if (!sourceWallet || !targetWallet) throw new Error("Wallet not found");
    if (toMinorUnits(sourceWallet.balance) < toMinorUnits(original.tgtAmount)) {
      throw new Error("Insufficient balance to refund");
    }
    const now = timestamp();
    const refund: Transaction = {
      id: crypto.randomUUID(),
      senderId: original.receiverId,
      receiverId: original.senderId,
      srcWalletId: sourceWallet.id,
      tgtWalletId: targetWallet.id,
      srcAmount: original.tgtAmount,
      tgtAmount: subtract(original.srcAmount, original.feeAmount),
      srcCurrency: original.tgtCurrency,
      tgtCurrency: original.srcCurrency,
      feeAmount: "0.00",
      exchangeRate: original.exchangeRate,
      type: "REFUND",
      status: "PENDING",
      idempotencyKey: body.idempotencyKey,
      referenceTransactionId: original.id,
      createdAt: now,
      updatedAt: now
    };
    db.transactions.push(refund);
    try {
      handleWalletTransfer(sourceWallet, targetWallet, refund.srcAmount, refund.tgtAmount);
      refund.status = "SUCCESS";
      refund.updatedAt = timestamp();
      saveDatabase();
    } catch (caught) {
      refund.status = "FAILED";
      saveDatabase();
      throw caught;
    }
    res.json(success("Refund processed successfully", {
      transactionId: refund.id,
      transactionStatus: refund.status,
      message: "Refund processed successfully"
    }));
  } catch (caught) {
    next(caught);
  }
});

app.get("/api/v1/transactions/user/:userId", (req, res, next) => {
  try {
    const history = db.transactions
      .filter((transaction) => transaction.senderId === req.params.userId || transaction.receiverId === req.params.userId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map(mapTransaction);
    res.json(success("Transaction history retrieved successfully", history));
  } catch (caught) {
    next(caught);
  }
});

app.use((caught: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (caught instanceof z.ZodError) {
    const validation = Object.fromEntries(caught.issues.map((issue) => [issue.path.join(".") || "request", issue.message]));
    res.status(400).json({ success: false, message: "Validation failed", data: validation, timestamp: timestamp() });
    return;
  }
  if (caught instanceof Error) {
    res.status(400).json(error(caught.message));
    return;
  }
  res.status(500).json(error("An unexpected error occurred"));
});
