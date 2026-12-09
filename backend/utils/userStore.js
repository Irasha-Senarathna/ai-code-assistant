const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Tiny JSON-file "database" for demo purposes.
// Good enough for a portfolio project; swap for a real DB (Postgres, Mongo, etc.)
// before this ever touches real users.
const DB_PATH = path.join(__dirname, "../data/users.json");

function ensureFile() {
  if (!fs.existsSync(path.dirname(DB_PATH))) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, "[]");
  }
}

function loadUsers() {
  ensureFile();
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
  } catch (err) {
    console.error("Failed to read user store, resetting to empty:", err.message);
    return [];
  }
}

function saveUsers(users) {
  ensureFile();
  fs.writeFileSync(DB_PATH, JSON.stringify(users, null, 2));
}

function findUserByEmail(email) {
  const users = loadUsers();
  return users.find((u) => u.email.toLowerCase() === String(email).toLowerCase());
}

function createUser({ email, passwordHash }) {
  const users = loadUsers();
  const user = {
    id: crypto.randomUUID(),
    email,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  saveUsers(users);
  return user;
}

module.exports = { loadUsers, saveUsers, findUserByEmail, createUser };
