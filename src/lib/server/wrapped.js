/**
 * "Tally Wrapped": one person's year, across all of their own accounts.
 *
 * This is the one place accounts are added together. To keep the figures
 * honest, transfers and opening balances are left out, and money counted as
 * saved is taken from the everyday accounts only — the other side of the same
 * move, arriving in a savings account, would otherwise count it twice.
 */
import { db } from './db.js';
import { householdMemberTotals } from './queries.js';
import { guessDomain } from '$lib/logo.js';

const FIRST_DAY = 14; // of December
const MIN_PAYMENTS = 10; // fewer than this is not a year worth retelling
const TOP_CATEGORIES = 5;
const MIN_VISITS = 3;

const pad = (n) => String(n).padStart(2, '0');

/**
 * Wrapped is open from 14 to 31 December, by the server's own clock (set TZ to
 * move it). Returns the year being wrapped, or null outside those days.
 */
export function wrappedYear(now = new Date()) {
  return now.getMonth() === 11 && now.getDate() >= FIRST_DAY ? now.getFullYear() : null;
}

/** Every transaction of the year so far, on any of the user's accounts. */
function yearRows(userId, year, today) {
  return db
    .prepare(
      `SELECT t.date, t.description, t.amount, t.category_id AS categoryId,
              c.name AS category, c.color AS color, COALESCE(c.kind, 'expense') AS kind,
              a.kind AS accountKind
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN accounts a ON a.id = t.account_id
       WHERE t.user_id = @userId AND t.date >= @from AND t.date <= @to
       ORDER BY t.date`
    )
    .all({ userId, from: `${year}-01-01`, to: today });
}

const isPayment = (r) => r.kind !== 'saving' && r.kind !== 'transfer' && r.kind !== 'opening_balance' && r.amount < 0;

/** Whether there is enough this year to make a Wrapped of. */
export function hasWrapped(userId, now = new Date()) {
  const year = wrappedYear(now);
  if (!year) return false;
  const today = `${year}-12-${pad(now.getDate())}`;
  return yearRows(userId, year, today).filter(isPayment).length >= MIN_PAYMENTS;
}

function topCategories(payments, out) {
  const byName = new Map();
  for (const r of payments) {
    const name = r.category ?? 'Uncategorised';
    // the same category on two accounts is one category here
    const e = byName.get(name.toLowerCase()) ?? { name, color: r.color, total: 0 };
    e.total -= r.amount;
    byName.set(name.toLowerCase(), e);
  }
  return [...byName.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, TOP_CATEGORIES)
    .map((c) => ({ ...c, share: out ? c.total / out : 0 }));
}

/** Who a payment went to: a known merchant, else the description without its reference numbers. */
function merchantKey(description) {
  return guessDomain(description) ?? description.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim();
}

function merchants(payments) {
  const byKey = new Map();
  for (const r of payments) {
    const key = merchantKey(r.description || '');
    if (!key) continue;
    const e = byKey.get(key) ?? { visits: 0, total: 0, names: new Map(), domain: guessDomain(r.description) };
    e.visits++;
    e.total -= r.amount;
    e.names.set(r.description, (e.names.get(r.description) ?? 0) + 1);
    byKey.set(key, e);
  }
  return byKey;
}

function favouriteMerchant(byKey) {
  const best = [...byKey.values()].sort((a, b) => b.visits - a.visits || b.total - a.total)[0];
  if (!best || best.visits < MIN_VISITS) return null;
  const name = [...best.names].sort((a, b) => b[1] - a[1])[0][0];
  return { name, visits: best.visits, total: best.total, domain: best.domain };
}

/**
 * The largest one-off: rent would otherwise win every year, so payments to
 * anyone paid more than twice are set aside unless there is nothing else.
 */
function biggestPayment(payments, byKey) {
  const oneOffs = payments.filter((r) => (byKey.get(merchantKey(r.description || ''))?.visits ?? 1) <= 2);
  const pool = oneOffs.length ? oneOffs : payments;
  const r = pool.reduce((a, b) => (b.amount < a.amount ? b : a));
  return { description: r.description || r.category || 'A payment', amount: -r.amount, date: r.date };
}

/** Whole months only: December is still running. */
function extremeMonths(payments, currentMonth) {
  const byMonth = new Map();
  for (const r of payments) {
    const ym = r.date.slice(0, 7);
    if (ym !== currentMonth) byMonth.set(ym, (byMonth.get(ym) ?? 0) - r.amount);
  }
  if (byMonth.size < 2) return null;
  const sorted = [...byMonth].map(([ym, total]) => ({ ym, total })).sort((a, b) => b.total - a.total);
  return { most: sorted[0], least: sorted[sorted.length - 1] };
}

/**
 * How often monthly spending stayed within budget. Tally keeps only today's
 * targets, so every month is measured against those.
 */
function budgetRecord(userId, rows, payments, currentMonth) {
  const budgets = db
    .prepare('SELECT b.category_id AS id, b.amount, c.name FROM budgets b JOIN categories c ON c.id = b.category_id WHERE b.user_id = ? AND c.kind = ?')
    .all(userId, 'expense');
  const months = [...new Set(rows.map((r) => r.date.slice(0, 7)))].filter((m) => m !== currentMonth);
  if (!budgets.length || !months.length) return null;
  const spent = new Map();
  for (const r of payments) {
    const key = `${r.categoryId}|${r.date.slice(0, 7)}`;
    spent.set(key, (spent.get(key) ?? 0) - r.amount);
  }
  const each = budgets.map((b) => ({ name: b.name, within: months.filter((m) => (spent.get(`${b.id}|${m}`) ?? 0) <= b.amount).length }));
  const best = [...each].sort((a, b) => b.within - a.within)[0];
  return {
    within: each.reduce((s, b) => s + b.within, 0),
    checks: each.length * months.length,
    best: best.within ? { name: best.name, within: best.within, months: months.length } : null
  };
}

function householdYear(userId, household, year) {
  if (!household) return null;
  const totals = householdMemberTotals(userId, `${year}-01`, `${year}-12`);
  if (!totals.length) return null;
  return {
    name: household.name,
    total: totals.reduce((s, m) => s + m.total, 0),
    members: totals.map((m) => ({ username: m.username, total: m.total, you: m.id === userId }))
  };
}

/**
 * Everything the story shows, or null when it is not on offer. A part with
 * nothing worth saying is null, and its slide is skipped.
 */
export function buildWrapped(userId, { household = null, now = new Date() } = {}) {
  const year = wrappedYear(now);
  if (!year) return null;
  const today = `${year}-12-${pad(now.getDate())}`;
  const currentMonth = today.slice(0, 7);
  const rows = yearRows(userId, year, today);
  const payments = rows.filter(isPayment);
  if (payments.length < MIN_PAYMENTS) return null;

  const counted = rows.filter((r) => r.kind !== 'transfer' && r.kind !== 'opening_balance');
  const moneyIn = counted.filter((r) => r.kind !== 'saving' && r.amount > 0).reduce((s, r) => s + r.amount, 0);
  const out = payments.reduce((s, r) => s - r.amount, 0);
  const saved = counted.filter((r) => r.kind === 'saving' && r.accountKind !== 'savings').reduce((s, r) => s - r.amount, 0);
  const byKey = merchants(payments);

  return {
    year,
    totals: { in: moneyIn, out, kept: moneyIn - out, saved, payments: payments.length },
    categories: topCategories(payments, out),
    merchant: favouriteMerchant(byKey),
    biggest: biggestPayment(payments, byKey),
    months: extremeMonths(payments, currentMonth),
    budgets: budgetRecord(userId, rows, payments, currentMonth),
    household: householdYear(userId, household, year)
  };
}
