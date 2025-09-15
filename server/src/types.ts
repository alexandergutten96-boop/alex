export type User = {
  id: number;
  email: string;
  passwordHash: string;
  displayName: string;
  isAdmin: number;
  createdAt: string;
};

export type Entry = {
  id: number;
  userId: number;
  type: "job_income" | "other_income" | "expense";
  amount: number;
  description: string;
  date: string;
  monthKey: string; // YYYY-MM for budget grouping
};

export type Quest = {
  id: number;
  userId: number;
  kind: "weekly" | "monthly";
  title: string;
  description: string;
  isCompleted: number;
  xpReward: number;
  createdAt: string;
  completedAt?: string | null;
};

export type SavingsPlan = {
  id: number;
  userId: number;
  monthlyAmount: number;
  yearlyAmount: number;
  emergencyBufferTarget: number;
  largeBufferTarget: number;
  retirementMonthlyContribution: number;
  age: number | null;
  retirementAge: number | null;
  updatedAt: string;
};

export type AdminConfig = {
  id: number;
  key: string;
  value: string; // JSON string for flexible storage
  updatedAt: string;
};

export type XpProgress = {
  userId: number;
  xp: number;
  level: number;
  updatedAt: string;
};

export type BudgetSnapshot = {
  id: number;
  userId: number;
  monthKey: string; // YYYY-MM
  totalIncome: number;
  totalExpenses: number;
  savings: number;
  createdAt: string;
};
