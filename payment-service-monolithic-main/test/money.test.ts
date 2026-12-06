import { describe, expect, it } from "vitest";
import { add, calculateExchangeFee, subtract, getExchangeRate } from "../src/money.js";

describe("money helpers", () => {
  it("adds and subtracts exact decimal values", () => {
    expect(add("100.00", "500.25")).toBe("600.25");
    expect(subtract("600.25", "100.25")).toBe("500.00");
  });

  it("returns no fee for the same currency", () => {
    expect(calculateExchangeFee("INR", "INR", "100.00")).toBe("0.00");
  });

  it("calculates a cross-currency fee", () => {
    expect(calculateExchangeFee("USD", "EUR", "100.00")).toBe("1.00");
  });

  it("returns the configured static exchange rate", () => {
    expect(getExchangeRate("USD", "INR")).toBe("83.30");
  });
});
