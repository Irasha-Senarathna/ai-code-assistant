// Auth tests run against an in-memory fake user store (mocked below), so
// they never touch backend/data/users.json and stay deterministic/isolated
// from whatever's been uploaded/registered locally.
process.env.JWT_SECRET = "test_secret";
process.env.MOCK_AI = "true";

jest.mock("../utils/userStore", () => {
  let users = [];
  return {
    findUserByEmail: (email) =>
      users.find((u) => u.email.toLowerCase() === email.toLowerCase()),
    createUser: ({ email, passwordHash }) => {
      const user = { id: String(users.length + 1), email, passwordHash };
      users.push(user);
      return user;
    },
    __reset: () => {
      users = [];
    },
  };
});

const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../server");
const userStore = require("../utils/userStore");

beforeEach(() => {
  userStore.__reset();
});

describe("POST /auth/register", () => {
  it("creates a new user and never echoes the password back", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "demo@example.com", password: "password123" });

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({ id: expect.any(String), email: "demo@example.com" });
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it("rejects a duplicate email", async () => {
    await request(app).post("/auth/register").send({ email: "demo@example.com", password: "password123" });
    const res = await request(app).post("/auth/register").send({ email: "demo@example.com", password: "password123" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already exists/i);
  });

  it("rejects missing fields", async () => {
    const res = await request(app).post("/auth/register").send({ email: "demo@example.com" });
    expect(res.status).toBe(400);
  });
});

describe("POST /auth/login", () => {
  beforeEach(async () => {
    await request(app).post("/auth/register").send({ email: "demo@example.com", password: "password123" });
  });

  it("returns a valid JWT for correct credentials", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "demo@example.com", password: "password123" });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();

    const decoded = jwt.verify(res.body.token, process.env.JWT_SECRET);
    expect(decoded.email).toBe("demo@example.com");
  });

  it("rejects an unknown email", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "nobody@example.com", password: "password123" });
    expect(res.status).toBe(401);
  });

  it("rejects a wrong password", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "demo@example.com", password: "wrong-password" });
    expect(res.status).toBe(401);
  });
});
