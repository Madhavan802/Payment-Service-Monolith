export type Currency = "INR" | "USD" | "EUR";
export type WalletStatus = "ACTIVE" | "INACTIVE";
export type TransactionStatus = "PENDING" | "SUCCESS" | "FAILED";
export type TransactionType = "PAYMENT" | "REFUND";

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  status: "ACTIVE";
  verified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Wallet {
  id: string;
  userId: string;
  balance: string;
  currency: Currency;
  status: WalletStatus;
  primary: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  senderId: string;
  receiverId: string;
  srcWalletId: string;
  tgtWalletId: string;
  srcAmount: string;
  tgtAmount: string;
  srcCurrency: Currency;
  tgtCurrency: Currency;
  feeAmount: string;
  exchangeRate: string;
  type: TransactionType;
  status: TransactionStatus;
  idempotencyKey: string;
  referenceTransactionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Database {
  users: User[];
  wallets: Wallet[];
  transactions: Transaction[];
}
