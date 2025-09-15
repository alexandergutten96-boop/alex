import { Router } from "express";
import { db } from "./db";
import { requireAuth, signToken } from "./auth";
import { z } from "zod";
import bcrypt from "bcryptjs";

const r = Router();

// Auth
const Credentials = z.object({ email: z.string().email(), password: z.string().min(6) });
r.post("/auth/register", (req, res) => {
  const parsed = Credentials.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);
  const { email, password } = parsed.data;
  const exists = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (exists) return res.status(409).json({ error: "Email already used" });
  const hash = bcrypt.hashSync(password, 10);
  const now = new Date().toISOString();
  const info = db
    .prepare("INSERT INTO users (email, passwordHash, displayName, isAdmin, createdAt) VALUES (?, ?, ?, ?, ?)")
    .run(email, hash, email.split("@")[0], 0, now);
  const token = signToken({ userId: info.lastInsertRowid, email });
  db.prepare("INSERT OR IGNORE INTO xp_progress (userId, xp, level, updatedAt) VALUES (?, ?, ?, ?)").run(info.lastInsertRowid, 0, 1, now);
  return res.json({ token });
});

r.post("/auth/login", (req, res) => {
  const parsed = Credentials.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);
  const { email, password } = parsed.data;
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
  if (!user) return res.status(401).json({ error: "Invalid credentials" });
  const ok = bcrypt.compareSync(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });
  const token = signToken({ userId: user.id, email });
  return res.json({ token, isAdmin: !!user.isAdmin });
});

// Dashboard pie and xp
r.get("/dashboard", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const monthKey = new Date().toISOString().slice(0, 7);
  const incomeRow = db
    .prepare("SELECT IFNULL(SUM(amount),0) as total FROM entries WHERE userId=? AND monthKey=? AND type IN ('job_income','other_income')")
    .get(userId, monthKey) as { total: number } | undefined;
  const expensesRow = db
    .prepare("SELECT IFNULL(SUM(amount),0) as total FROM entries WHERE userId=? AND monthKey=? AND type='expense'")
    .get(userId, monthKey) as { total: number } | undefined;
  const income = incomeRow?.total ?? 0;
  const expenses = expensesRow?.total ?? 0;
  const xpRow = db.prepare("SELECT xp, level FROM xp_progress WHERE userId=?").get(userId) as any;
  res.json({ monthKey, income, expenses, xp: xpRow?.xp || 0, level: xpRow?.level || 1 });
});

// Entries CRUD
const EntrySchema = z.object({
  type: z.enum(["job_income", "other_income", "expense"]),
  amount: z.number().positive(),
  description: z.string().default(""),
  date: z.string().default(() => new Date().toISOString().slice(0, 10))
});

r.get("/entries", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const monthKey = (req.query.monthKey as string) || new Date().toISOString().slice(0, 7);
  const rows = db.prepare("SELECT * FROM entries WHERE userId=? AND monthKey=? ORDER BY date DESC, id DESC").all(userId, monthKey);
  res.json(rows);
});

r.post("/entries", requireAuth, (req, res) => {
  const parsed = EntrySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);
  const userId = (req as any).user.userId;
  const { type, amount, description, date } = parsed.data;
  const monthKey = date.slice(0, 7);
  const info = db
    .prepare("INSERT INTO entries (userId, type, amount, description, date, monthKey) VALUES (?, ?, ?, ?, ?, ?)")
    .run(userId, type, amount, description, date, monthKey);
  // Award XP for each entry
  const now = new Date().toISOString();
  const row = db.prepare("SELECT xp, level FROM xp_progress WHERE userId=?").get(userId) as any;
  let xp = row?.xp || 0;
  let level = row?.level || 1;
  xp += 5; // small XP for habit loop
  while (xp >= level * 100) {
    xp -= level * 100;
    level += 1;
  }
  db.prepare("INSERT INTO xp_progress (userId, xp, level, updatedAt) VALUES (?, ?, ?, ?) ON CONFLICT(userId) DO UPDATE SET xp=?, level=?, updatedAt=?")
    .run(userId, xp, level, now, xp, level, now);
  res.status(201).json({ id: info.lastInsertRowid });
});

// Quests
r.get("/quests", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const rows = db.prepare("SELECT * FROM quests WHERE userId=? ORDER BY createdAt DESC").all(userId);
  res.json(rows);
});

const QuestSchema = z.object({
  kind: z.enum(["weekly", "monthly"]),
  title: z.string().min(1),
  description: z.string().min(1),
  xpReward: z.number().int().positive()
});

r.post("/quests", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const parsed = QuestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);
  const now = new Date().toISOString();
  const info = db
    .prepare("INSERT INTO quests (userId, kind, title, description, xpReward, createdAt) VALUES (?, ?, ?, ?, ?, ?)")
    .run(userId, parsed.data.kind, parsed.data.title, parsed.data.description, parsed.data.xpReward, now);
  res.status(201).json({ id: info.lastInsertRowid });
});

r.post("/quests/:id/complete", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const id = Number(req.params.id);
  const quest = db.prepare("SELECT * FROM quests WHERE id=? AND userId=?").get(id, userId) as any;
  if (!quest) return res.status(404).json({ error: "Not found" });
  if (quest.isCompleted) return res.json({ ok: true });
  const now = new Date().toISOString();
  db.prepare("UPDATE quests SET isCompleted=1, completedAt=? WHERE id=?").run(now, id);
  // award XP
  const row = db.prepare("SELECT xp, level FROM xp_progress WHERE userId=?").get(userId) as any;
  let xp = row?.xp || 0;
  let level = row?.level || 1;
  xp += quest.xpReward;
  while (xp >= level * 100) {
    xp -= level * 100;
    level += 1;
  }
  db.prepare("INSERT INTO xp_progress (userId, xp, level, updatedAt) VALUES (?, ?, ?, ?) ON CONFLICT(userId) DO UPDATE SET xp=?, level=?, updatedAt=?")
    .run(userId, xp, level, now, xp, level, now);
  res.json({ ok: true });
});

// Steps (guided plan) endpoints
const StepToggleSchema = z.object({ stepId: z.string().min(1), done: z.boolean() });
r.get("/steps", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const completed = db.prepare("SELECT stepId FROM steps_completed WHERE userId=?").all(userId) as any[];
  const confRows = db.prepare("SELECT key, value FROM admin_config WHERE key='steps'").get() as any;
  const steps = confRows ? JSON.parse(confRows.value) : [];
  res.json({ steps, completed: completed.map(r => r.stepId) });
});

r.post("/steps/toggle", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const parsed = StepToggleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);
  const now = new Date().toISOString();
  if (parsed.data.done) {
    db.prepare("INSERT OR IGNORE INTO steps_completed (userId, stepId, completedAt) VALUES (?, ?, ?)").run(userId, parsed.data.stepId, now);
    // award XP
    const row = db.prepare("SELECT xp, level FROM xp_progress WHERE userId=?").get(userId) as any;
    let xp = row?.xp || 0;
    let level = row?.level || 1;
    xp += 20;
    while (xp >= level * 100) {
      xp -= level * 100;
      level += 1;
    }
    db.prepare("INSERT INTO xp_progress (userId, xp, level, updatedAt) VALUES (?, ?, ?, ?) ON CONFLICT(userId) DO UPDATE SET xp=?, level=?, updatedAt=?")
      .run(userId, xp, level, now, xp, level, now);
  } else {
    db.prepare("DELETE FROM steps_completed WHERE userId=? AND stepId=?").run(userId, parsed.data.stepId);
  }
  res.json({ ok: true });
});

// Savings plan
const SavingsSchema = z.object({
  monthlyAmount: z.number().nonnegative().optional(),
  yearlyAmount: z.number().nonnegative().optional(),
  emergencyBufferTarget: z.number().nonnegative().optional(),
  largeBufferTarget: z.number().nonnegative().optional(),
  retirementMonthlyContribution: z.number().nonnegative().optional(),
  age: z.number().int().min(0).max(120).nullable().optional(),
  retirementAge: z.number().int().min(30).max(80).nullable().optional()
});

r.get("/savings", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const row = db.prepare("SELECT * FROM savings_plans WHERE userId=?").get(userId);
  res.json(row || null);
});

r.post("/savings", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const parsed = SavingsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);
  const now = new Date().toISOString();
  const existing = db.prepare("SELECT id FROM savings_plans WHERE userId=?").get(userId) as any;
  const data = parsed.data as any;
  if (existing) {
    const sets: string[] = [];
    const vals: any[] = [];
    for (const [k, v] of Object.entries(data)) {
      sets.push(`${k} = ?`);
      vals.push(v);
    }
    sets.push("updatedAt = ?");
    vals.push(now, userId);
    db.prepare(`UPDATE savings_plans SET ${sets.join(", ")} WHERE userId = ?`).run(...vals);
  } else {
    db.prepare(
      "INSERT INTO savings_plans (userId, monthlyAmount, yearlyAmount, emergencyBufferTarget, largeBufferTarget, retirementMonthlyContribution, age, retirementAge, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(
      userId,
      data.monthlyAmount ?? 0,
      data.yearlyAmount ?? ((data.monthlyAmount ?? 0) * 12),
      data.emergencyBufferTarget ?? 10000,
      data.largeBufferTarget ?? 100000,
      data.retirementMonthlyContribution ?? 0,
      data.age ?? null,
      data.retirementAge ?? null,
      now
    );
  }
  res.json({ ok: true });
});

// Provider switch savings -> auto add to savings plan monthlyAmount
const SwitchSchema = z.object({ current: z.number().nonnegative(), next: z.number().nonnegative() });
r.post("/savings/switch-provider", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const parsed = SwitchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);
  const savedPerMonth = Math.max(parsed.data.current - parsed.data.next, 0);
  const now = new Date().toISOString();
  const row = db.prepare("SELECT * FROM savings_plans WHERE userId=?").get(userId) as any;
  if (row) {
    db.prepare("UPDATE savings_plans SET monthlyAmount = monthlyAmount + ?, yearlyAmount = (monthlyAmount + ?) * 12, updatedAt=? WHERE userId=?")
      .run(savedPerMonth, savedPerMonth, now, userId);
  } else {
    db.prepare(
      "INSERT INTO savings_plans (userId, monthlyAmount, yearlyAmount, emergencyBufferTarget, largeBufferTarget, retirementMonthlyContribution, age, retirementAge, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(userId, savedPerMonth, savedPerMonth * 12, 10000, 100000, 0, null, null, now);
  }
  res.json({ savedPerMonth });
});

// Budget snapshot and comparison
r.post("/budget/snapshot", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const monthKey = (req.body?.monthKey as string) || new Date().toISOString().slice(0, 7);
  const incomeRow = db
    .prepare("SELECT IFNULL(SUM(amount),0) as total FROM entries WHERE userId=? AND monthKey=? AND type IN ('job_income','other_income')")
    .get(userId, monthKey) as { total: number } | undefined;
  const expensesRow = db
    .prepare("SELECT IFNULL(SUM(amount),0) as total FROM entries WHERE userId=? AND monthKey=? AND type='expense'")
    .get(userId, monthKey) as { total: number } | undefined;
  const income = incomeRow?.total ?? 0;
  const expenses = expensesRow?.total ?? 0;
  const savings = Math.max(income - expenses, 0);
  const now = new Date().toISOString();
  db.prepare("INSERT INTO budget_snapshots (userId, monthKey, totalIncome, totalExpenses, savings, createdAt) VALUES (?, ?, ?, ?, ?, ?)")
    .run(userId, monthKey, income, expenses, savings, now);
  res.json({ ok: true });
});

r.get("/budget/compare", requireAuth, (req, res) => {
  const userId = (req as any).user.userId;
  const from = req.query.from as string;
  const to = req.query.to as string;
  if (!from || !to) return res.status(400).json({ error: "from and to required (YYYY-MM)" });
  const a = db.prepare("SELECT * FROM budget_snapshots WHERE userId=? AND monthKey=? ORDER BY createdAt DESC LIMIT 1").get(userId, from) as any;
  const b = db.prepare("SELECT * FROM budget_snapshots WHERE userId=? AND monthKey=? ORDER BY createdAt DESC LIMIT 1").get(userId, to) as any;
  if (!a || !b) return res.status(404).json({ error: "Snapshots not found" });
  res.json({
    from: a,
    to: b,
    deltas: {
      income: b.totalIncome - a.totalIncome,
      expenses: b.totalExpenses - a.totalExpenses,
      savings: b.savings - a.savings
    }
  });
});

// Admin config endpoints
r.get("/admin/config", requireAuth, (req, res) => {
  const user = (req as any).user;
  const isAdmin = db.prepare("SELECT isAdmin FROM users WHERE id=?").get(user.userId) as any;
  if (!isAdmin || !isAdmin.isAdmin) return res.status(403).json({ error: "Forbidden" });
  const rows = db.prepare("SELECT key, value FROM admin_config").all();
  const payload: Record<string, any> = {};
  for (const row of rows as any[]) payload[row.key] = JSON.parse(row.value);
  res.json(payload);
});

r.post("/admin/config", requireAuth, (req, res) => {
  const user = (req as any).user;
  const isAdmin = db.prepare("SELECT isAdmin FROM users WHERE id=?").get(user.userId) as any;
  if (!isAdmin || !isAdmin.isAdmin) return res.status(403).json({ error: "Forbidden" });
  const now = new Date().toISOString();
  const upsert = db.prepare(
    "INSERT INTO admin_config (key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updatedAt=excluded.updatedAt"
  );
  for (const [key, val] of Object.entries(req.body || {})) {
    upsert.run(key, JSON.stringify(val), now);
  }
  res.json({ ok: true });
});

export default r;
