import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { db, saveDatabase } from "../src/store.js";

beforeEach(() => {
  db.users.length = 0;
  db.wallets.length = 0;
  db.transactions.length = 0;
  saveDatabase();
});

describe("payment API", () => {
  it("registers a user with a primary wallet", async () => {
    const response = await request(app).post("/api/v1/users/register").send({
      name: "Balaji",
      email: "balaji@example.com",
      password: "StrongPassword123",
      currency: "INR"
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.email).toBe("balaji@example.com");

    const userId = response.body.data.id;
    const wallets = await request(app)
      .get(`/api/v1/wallets/user/${userId}`)
      .set("Authorization", `Bearer ${await loginToken()}`);

    expect(wallets.status).toBe(200);
    expect(wallets.body.data).toHaveLength(1);
    expect(wallets.body.data[0].balance).toBe(100);
  });

  it("rejects protected routes without a token", async () => {
    const response = await request(app).get("/api/v1/wallets/user/not-used");
    expect(response.status).toBe(401);
  });
});

async function loginToken(): Promise<string> {
  const response = await request(app).post("/api/v1/users/login").send({
    email: "balaji@example.com",
    password: "StrongPassword123"
  });
  return response.body.data.token;
}
