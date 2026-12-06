import type { Currency } from "./types.js";

export function decimal(value: number | string): string {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) {
    throw new Error("Invalid amount");
  }
  return number.toFixed(2);
}

export function toMinorUnits(value: number | string): bigint {
  const normalized = decimal(value);
  const [whole, fraction = ""] = normalized.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2));
}

export function fromMinorUnits(value: bigint): string {
  const sign = value < 0n ? "-" : "";
  const absolute = value < 0n ? -value : value;
  return `${sign}${(absolute / 100n).toString()}.${(absolute % 100n).toString().padStart(2, "0")}`;
}

export function add(left: number | string, right: number | string): string {
  return fromMinorUnits(toMinorUnits(left) + toMinorUnits(right));
}

export function subtract(left: number | string, right: number | string): string {
  return fromMinorUnits(toMinorUnits(left) - toMinorUnits(right));
}

export function multiply(left: number | string, right: number | string): string {
  const result = (toMinorUnits(left) * toMinorUnits(right)) / 100n;
  return fromMinorUnits(result);
}

export function getExchangeRate(source: Currency, target: Currency): string {
  if (source === target) return "1";
  const rates: Record<string, string> = {
    "INR-USD": "0.012",
    "USD-INR": "83.30",
    "EUR-INR": "90.50",
    "INR-EUR": "0.011"
  };
  const rate = rates[`${source}-${target}`];
  if (!rate) throw new Error(`Exchange rate not supported for: ${source}-${target}`);
  return rate;
}

export function calculateExchangeFee(source: Currency, target: Currency, amount: number | string): string {
  if (source === target) return "0.00";
  return multiply(amount, process.env.EXCHANGE_FEE_RATE ?? "0.01");
}
