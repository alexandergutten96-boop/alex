import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

const dataDir = path.join(process.cwd(), "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbPath = path.join(dataDir, "app.db");

export const db = new Database(dbPath);
db.pragma("journal_mode = WAL");

export function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      passwordHash TEXT NOT NULL,
      displayName TEXT NOT NULL,
      isAdmin INTEGER DEFAULT 0,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      description TEXT DEFAULT '',
      date TEXT NOT NULL,
      monthKey TEXT NOT NULL,
      FOREIGN KEY(userId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS quests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      isCompleted INTEGER DEFAULT 0,
      xpReward INTEGER NOT NULL,
      createdAt TEXT NOT NULL,
      completedAt TEXT,
      FOREIGN KEY(userId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS xp_progress (
      userId INTEGER PRIMARY KEY,
      xp INTEGER NOT NULL,
      level INTEGER NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY(userId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS savings_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      monthlyAmount REAL DEFAULT 0,
      yearlyAmount REAL DEFAULT 0,
      emergencyBufferTarget REAL DEFAULT 10000,
      largeBufferTarget REAL DEFAULT 100000,
      retirementMonthlyContribution REAL DEFAULT 0,
      age INTEGER,
      retirementAge INTEGER,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY(userId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS admin_config (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT UNIQUE NOT NULL,
      value TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budget_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      monthKey TEXT NOT NULL,
      totalIncome REAL NOT NULL,
      totalExpenses REAL NOT NULL,
      savings REAL NOT NULL,
      createdAt TEXT NOT NULL,
      FOREIGN KEY(userId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS steps_completed (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      stepId TEXT NOT NULL,
      completedAt TEXT NOT NULL,
      UNIQUE(userId, stepId),
      FOREIGN KEY(userId) REFERENCES users(id)
    );
  `);
}

export function seedAdminAndDefaults() {
  const now = new Date().toISOString();
  const hasAdmin = db.prepare("SELECT 1 FROM users WHERE isAdmin = 1 LIMIT 1").get();
  if (!hasAdmin) {
    const bcrypt = require("bcryptjs") as typeof import("bcryptjs");
    const hash = bcrypt.hashSync("admin123", 10);
    const insert = db.prepare(
      "INSERT INTO users (email, passwordHash, displayName, isAdmin, createdAt) VALUES (?, ?, ?, ?, ?)"
    );
    insert.run("admin@example.com", hash, "Admin", 1, now);
  }

  const defaults: Record<string, unknown> = {
    labels: {
      income: "Income",
      expenses: "Expenses",
      otherIncome: "Other Income",
      jobIncome: "Job Income",
      addEntry: "Add Entry",
      save: "Save"
    },
    quests: {
      weekly: [
        { title: "Do grocery shopping", description: "Cook at home this week", xp: 25 },
        { title: "Track expenses 3 days", description: "Log daily spend", xp: 20 }
      ],
      monthly: [
        { title: "Switch electricity provider", description: "Lower your bill", xp: 150 },
        { title: "Renegotiate internet plan", description: "Save monthly", xp: 150 }
      ]
    },
    steps: [
      { id: "step1", title: "Enter total monthly income" },
      { id: "step2", title: "Enter monthly expenses" },
      { id: "step3", title: "Start a savings plan (>= 50 NOK/month)" }
    ],
    messages: {
      motivation: "Small steps build big results. Keep going!"
    }
  };

  const upsert = db.prepare(
    "INSERT INTO admin_config (key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updatedAt=excluded.updatedAt"
  );
  for (const [key, val] of Object.entries(defaults)) {
    upsert.run(key, JSON.stringify(val), now);
  }
}
