"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("./db");
const auth_1 = require("./auth");
const zod_1 = require("zod");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const r = (0, express_1.Router)();
// Auth
const Credentials = zod_1.z.object({ email: zod_1.z.string().email(), password: zod_1.z.string().min(6) });
r.post("/auth/register", (req, res) => {
    const parsed = Credentials.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json(parsed.error);
    const { email, password } = parsed.data;
    const exists = db_1.db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (exists)
        return res.status(409).json({ error: "Email already used" });
    const hash = bcryptjs_1.default.hashSync(password, 10);
    const now = new Date().toISOString();
    const info = db_1.db
        .prepare("INSERT INTO users (email, passwordHash, displayName, isAdmin, createdAt) VALUES (?, ?, ?, ?, ?)")
        .run(email, hash, email.split("@")[0], 0, now);
    const token = (0, auth_1.signToken)({ userId: info.lastInsertRowid, email });
    db_1.db.prepare("INSERT OR IGNORE INTO xp_progress (userId, xp, level, updatedAt) VALUES (?, ?, ?, ?)").run(info.lastInsertRowid, 0, 1, now);
    return res.json({ token });
});
r.post("/auth/login", (req, res) => {
    const parsed = Credentials.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json(parsed.error);
    const { email, password } = parsed.data;
    const user = db_1.db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user)
        return res.status(401).json({ error: "Invalid credentials" });
    const ok = bcryptjs_1.default.compareSync(password, user.passwordHash);
    if (!ok)
        return res.status(401).json({ error: "Invalid credentials" });
    const token = (0, auth_1.signToken)({ userId: user.id, email });
    return res.json({ token, isAdmin: !!user.isAdmin });
});
// Dashboard pie and xp
r.get("/dashboard", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const monthKey = new Date().toISOString().slice(0, 7);
    const incomeRow = db_1.db
        .prepare("SELECT IFNULL(SUM(amount),0) as total FROM entries WHERE userId=? AND monthKey=? AND type IN ('job_income','other_income')")
        .get(userId, monthKey);
    const expensesRow = db_1.db
        .prepare("SELECT IFNULL(SUM(amount),0) as total FROM entries WHERE userId=? AND monthKey=? AND type='expense'")
        .get(userId, monthKey);
    const income = incomeRow?.total ?? 0;
    const expenses = expensesRow?.total ?? 0;
    const xpRow = db_1.db.prepare("SELECT xp, level FROM xp_progress WHERE userId=?").get(userId);
    res.json({ monthKey, income, expenses, xp: xpRow?.xp || 0, level: xpRow?.level || 1 });
});
// Entries CRUD
const EntrySchema = zod_1.z.object({
    type: zod_1.z.enum(["job_income", "other_income", "expense"]),
    amount: zod_1.z.number().positive(),
    description: zod_1.z.string().default(""),
    date: zod_1.z.string().default(() => new Date().toISOString().slice(0, 10))
});
r.get("/entries", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const monthKey = req.query.monthKey || new Date().toISOString().slice(0, 7);
    const rows = db_1.db.prepare("SELECT * FROM entries WHERE userId=? AND monthKey=? ORDER BY date DESC, id DESC").all(userId, monthKey);
    res.json(rows);
});
r.post("/entries", auth_1.requireAuth, (req, res) => {
    const parsed = EntrySchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json(parsed.error);
    const userId = req.user.userId;
    const { type, amount, description, date } = parsed.data;
    const monthKey = date.slice(0, 7);
    const info = db_1.db
        .prepare("INSERT INTO entries (userId, type, amount, description, date, monthKey) VALUES (?, ?, ?, ?, ?, ?)")
        .run(userId, type, amount, description, date, monthKey);
    // Award XP for each entry
    const now = new Date().toISOString();
    const row = db_1.db.prepare("SELECT xp, level FROM xp_progress WHERE userId=?").get(userId);
    let xp = row?.xp || 0;
    let level = row?.level || 1;
    xp += 5; // small XP for habit loop
    while (xp >= level * 100) {
        xp -= level * 100;
        level += 1;
    }
    db_1.db.prepare("INSERT INTO xp_progress (userId, xp, level, updatedAt) VALUES (?, ?, ?, ?) ON CONFLICT(userId) DO UPDATE SET xp=?, level=?, updatedAt=?")
        .run(userId, xp, level, now, xp, level, now);
    res.status(201).json({ id: info.lastInsertRowid });
});
// Quests
r.get("/quests", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const rows = db_1.db.prepare("SELECT * FROM quests WHERE userId=? ORDER BY createdAt DESC").all(userId);
    res.json(rows);
});
const QuestSchema = zod_1.z.object({
    kind: zod_1.z.enum(["weekly", "monthly"]),
    title: zod_1.z.string().min(1),
    description: zod_1.z.string().min(1),
    xpReward: zod_1.z.number().int().positive()
});
r.post("/quests", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const parsed = QuestSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json(parsed.error);
    const now = new Date().toISOString();
    const info = db_1.db
        .prepare("INSERT INTO quests (userId, kind, title, description, xpReward, createdAt) VALUES (?, ?, ?, ?, ?, ?)")
        .run(userId, parsed.data.kind, parsed.data.title, parsed.data.description, parsed.data.xpReward, now);
    res.status(201).json({ id: info.lastInsertRowid });
});
r.post("/quests/:id/complete", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const id = Number(req.params.id);
    const quest = db_1.db.prepare("SELECT * FROM quests WHERE id=? AND userId=?").get(id, userId);
    if (!quest)
        return res.status(404).json({ error: "Not found" });
    if (quest.isCompleted)
        return res.json({ ok: true });
    const now = new Date().toISOString();
    db_1.db.prepare("UPDATE quests SET isCompleted=1, completedAt=? WHERE id=?").run(now, id);
    // award XP
    const row = db_1.db.prepare("SELECT xp, level FROM xp_progress WHERE userId=?").get(userId);
    let xp = row?.xp || 0;
    let level = row?.level || 1;
    xp += quest.xpReward;
    while (xp >= level * 100) {
        xp -= level * 100;
        level += 1;
    }
    db_1.db.prepare("INSERT INTO xp_progress (userId, xp, level, updatedAt) VALUES (?, ?, ?, ?) ON CONFLICT(userId) DO UPDATE SET xp=?, level=?, updatedAt=?")
        .run(userId, xp, level, now, xp, level, now);
    res.json({ ok: true });
});
// Steps (guided plan) endpoints
const StepToggleSchema = zod_1.z.object({ stepId: zod_1.z.string().min(1), done: zod_1.z.boolean() });
r.get("/steps", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const completed = db_1.db.prepare("SELECT stepId FROM steps_completed WHERE userId=?").all(userId);
    const confRows = db_1.db.prepare("SELECT key, value FROM admin_config WHERE key='steps'").get();
    const steps = confRows ? JSON.parse(confRows.value) : [];
    res.json({ steps, completed: completed.map(r => r.stepId) });
});
r.post("/steps/toggle", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const parsed = StepToggleSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json(parsed.error);
    const now = new Date().toISOString();
    if (parsed.data.done) {
        db_1.db.prepare("INSERT OR IGNORE INTO steps_completed (userId, stepId, completedAt) VALUES (?, ?, ?)").run(userId, parsed.data.stepId, now);
        // award XP
        const row = db_1.db.prepare("SELECT xp, level FROM xp_progress WHERE userId=?").get(userId);
        let xp = row?.xp || 0;
        let level = row?.level || 1;
        xp += 20;
        while (xp >= level * 100) {
            xp -= level * 100;
            level += 1;
        }
        db_1.db.prepare("INSERT INTO xp_progress (userId, xp, level, updatedAt) VALUES (?, ?, ?, ?) ON CONFLICT(userId) DO UPDATE SET xp=?, level=?, updatedAt=?")
            .run(userId, xp, level, now, xp, level, now);
    }
    else {
        db_1.db.prepare("DELETE FROM steps_completed WHERE userId=? AND stepId=?").run(userId, parsed.data.stepId);
    }
    res.json({ ok: true });
});
// Savings plan
const SavingsSchema = zod_1.z.object({
    monthlyAmount: zod_1.z.number().nonnegative().optional(),
    yearlyAmount: zod_1.z.number().nonnegative().optional(),
    emergencyBufferTarget: zod_1.z.number().nonnegative().optional(),
    largeBufferTarget: zod_1.z.number().nonnegative().optional(),
    retirementMonthlyContribution: zod_1.z.number().nonnegative().optional(),
    age: zod_1.z.number().int().min(0).max(120).nullable().optional(),
    retirementAge: zod_1.z.number().int().min(30).max(80).nullable().optional()
});
r.get("/savings", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const row = db_1.db.prepare("SELECT * FROM savings_plans WHERE userId=?").get(userId);
    res.json(row || null);
});
r.post("/savings", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const parsed = SavingsSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json(parsed.error);
    const now = new Date().toISOString();
    const existing = db_1.db.prepare("SELECT id FROM savings_plans WHERE userId=?").get(userId);
    const data = parsed.data;
    if (existing) {
        const sets = [];
        const vals = [];
        for (const [k, v] of Object.entries(data)) {
            sets.push(`${k} = ?`);
            vals.push(v);
        }
        sets.push("updatedAt = ?");
        vals.push(now, userId);
        db_1.db.prepare(`UPDATE savings_plans SET ${sets.join(", ")} WHERE userId = ?`).run(...vals);
    }
    else {
        db_1.db.prepare("INSERT INTO savings_plans (userId, monthlyAmount, yearlyAmount, emergencyBufferTarget, largeBufferTarget, retirementMonthlyContribution, age, retirementAge, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(userId, data.monthlyAmount ?? 0, data.yearlyAmount ?? ((data.monthlyAmount ?? 0) * 12), data.emergencyBufferTarget ?? 10000, data.largeBufferTarget ?? 100000, data.retirementMonthlyContribution ?? 0, data.age ?? null, data.retirementAge ?? null, now);
    }
    res.json({ ok: true });
});
// Provider switch savings -> auto add to savings plan monthlyAmount
const SwitchSchema = zod_1.z.object({ current: zod_1.z.number().nonnegative(), next: zod_1.z.number().nonnegative() });
r.post("/savings/switch-provider", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const parsed = SwitchSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json(parsed.error);
    const savedPerMonth = Math.max(parsed.data.current - parsed.data.next, 0);
    const now = new Date().toISOString();
    const row = db_1.db.prepare("SELECT * FROM savings_plans WHERE userId=?").get(userId);
    if (row) {
        db_1.db.prepare("UPDATE savings_plans SET monthlyAmount = monthlyAmount + ?, yearlyAmount = (monthlyAmount + ?) * 12, updatedAt=? WHERE userId=?")
            .run(savedPerMonth, savedPerMonth, now, userId);
    }
    else {
        db_1.db.prepare("INSERT INTO savings_plans (userId, monthlyAmount, yearlyAmount, emergencyBufferTarget, largeBufferTarget, retirementMonthlyContribution, age, retirementAge, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(userId, savedPerMonth, savedPerMonth * 12, 10000, 100000, 0, null, null, now);
    }
    res.json({ savedPerMonth });
});
// Budget snapshot and comparison
r.post("/budget/snapshot", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const monthKey = req.body?.monthKey || new Date().toISOString().slice(0, 7);
    const incomeRow = db_1.db
        .prepare("SELECT IFNULL(SUM(amount),0) as total FROM entries WHERE userId=? AND monthKey=? AND type IN ('job_income','other_income')")
        .get(userId, monthKey);
    const expensesRow = db_1.db
        .prepare("SELECT IFNULL(SUM(amount),0) as total FROM entries WHERE userId=? AND monthKey=? AND type='expense'")
        .get(userId, monthKey);
    const income = incomeRow?.total ?? 0;
    const expenses = expensesRow?.total ?? 0;
    const savings = Math.max(income - expenses, 0);
    const now = new Date().toISOString();
    db_1.db.prepare("INSERT INTO budget_snapshots (userId, monthKey, totalIncome, totalExpenses, savings, createdAt) VALUES (?, ?, ?, ?, ?, ?)")
        .run(userId, monthKey, income, expenses, savings, now);
    res.json({ ok: true });
});
r.get("/budget/compare", auth_1.requireAuth, (req, res) => {
    const userId = req.user.userId;
    const from = req.query.from;
    const to = req.query.to;
    if (!from || !to)
        return res.status(400).json({ error: "from and to required (YYYY-MM)" });
    const a = db_1.db.prepare("SELECT * FROM budget_snapshots WHERE userId=? AND monthKey=? ORDER BY createdAt DESC LIMIT 1").get(userId, from);
    const b = db_1.db.prepare("SELECT * FROM budget_snapshots WHERE userId=? AND monthKey=? ORDER BY createdAt DESC LIMIT 1").get(userId, to);
    if (!a || !b)
        return res.status(404).json({ error: "Snapshots not found" });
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
r.get("/admin/config", auth_1.requireAuth, (req, res) => {
    const user = req.user;
    const isAdmin = db_1.db.prepare("SELECT isAdmin FROM users WHERE id=?").get(user.userId);
    if (!isAdmin || !isAdmin.isAdmin)
        return res.status(403).json({ error: "Forbidden" });
    const rows = db_1.db.prepare("SELECT key, value FROM admin_config").all();
    const payload = {};
    for (const row of rows)
        payload[row.key] = JSON.parse(row.value);
    res.json(payload);
});
r.post("/admin/config", auth_1.requireAuth, (req, res) => {
    const user = req.user;
    const isAdmin = db_1.db.prepare("SELECT isAdmin FROM users WHERE id=?").get(user.userId);
    if (!isAdmin || !isAdmin.isAdmin)
        return res.status(403).json({ error: "Forbidden" });
    const now = new Date().toISOString();
    const upsert = db_1.db.prepare("INSERT INTO admin_config (key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updatedAt=excluded.updatedAt");
    for (const [key, val] of Object.entries(req.body || {})) {
        upsert.run(key, JSON.stringify(val), now);
    }
    res.json({ ok: true });
});
exports.default = r;
