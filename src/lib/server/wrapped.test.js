import { describe, it, expect } from 'vitest';
import { db } from './db.js';
import { createCategory, addTransaction } from './queries.js';
import { wrappedYear, hasWrapped, buildWrapped } from './wrapped.js';

const NOW = new Date(2026, 11, 20);

// own id range, so these fixtures never collide with other test files' users
let nextUser = 9000;
function makeUser() {
  const id = nextUser++;
  db.prepare("INSERT INTO users (id, username, password_hash, currency) VALUES (?, ?, 'x', 'EUR')").run(id, `wr-user-${id}`);
  return id;
}
const makeAccount = (userId, name = 'Main', kind = 'checking') =>
  Number(db.prepare('INSERT INTO accounts (user_id, name, kind) VALUES (?, ?, ?)').run(userId, name, kind).lastInsertRowid);
const makeCategory = (u, acc, name, kind = 'expense') => createCategory(u, acc, name, kind, '#123456').id;
const add = (u, acc, date, amount, category_id = null, description = 'x') =>
  addTransaction(u, { date, description, amount, category_id, account_id: acc });

/** ten small payments, enough to be offered a Wrapped */
function filler(u, acc, cat, month = '03') {
  for (let i = 1; i <= 10; i++) add(u, acc, `2026-${month}-${String(i).padStart(2, '0')}`, -10, cat, `Starbucks ${i}`);
}

describe('the window', () => {
  it('is open from 14 to 31 December only', () => {
    expect(wrappedYear(new Date(2026, 11, 13, 23, 59))).toBeNull();
    expect(wrappedYear(new Date(2026, 11, 14, 0, 0))).toBe(2026);
    expect(wrappedYear(new Date(2026, 11, 31, 23, 59))).toBe(2026);
    expect(wrappedYear(new Date(2027, 0, 1))).toBeNull();
    expect(wrappedYear(new Date(2026, 5, 20))).toBeNull();
  });

  it('gives nothing outside it, or with too little to tell', () => {
    const u = makeUser();
    const acc = makeAccount(u);
    filler(u, acc, null);
    expect(hasWrapped(u, NOW)).toBe(true);
    expect(buildWrapped(u, { now: new Date(2026, 10, 30) })).toBeNull();
    const quiet = makeUser();
    add(quiet, makeAccount(quiet), '2026-02-02', -5);
    expect(hasWrapped(quiet, NOW)).toBe(false);
    expect(buildWrapped(quiet, { now: NOW })).toBeNull();
  });
});

describe('the year', () => {
  it('adds up all accounts, this year only, without counting a transfer or saving twice', () => {
    const u = makeUser();
    const main = makeAccount(u);
    const pot = makeAccount(u, 'Savings', 'savings');
    const food = makeCategory(u, main, 'Food');
    const food2 = makeCategory(u, pot, 'food');
    const pay = makeCategory(u, main, 'Pay', 'income');
    const save = makeCategory(u, main, 'Save', 'saving');
    const move = makeCategory(u, main, 'Move', 'transfer');
    const potSave = makeCategory(u, pot, 'Deposit', 'saving');
    filler(u, main, food);
    add(u, pot, '2026-04-01', -50, food2);
    add(u, main, '2026-01-25', 2000, pay);
    add(u, main, '2026-02-01', -300, save);
    add(u, pot, '2026-02-01', 300, potSave);
    add(u, main, '2026-02-02', -999, move);
    add(u, main, '2025-12-30', -5000, food);
    add(u, main, '2026-12-28', -5000, food); // dated after today

    const w = buildWrapped(u, { now: NOW });
    expect(w.year).toBe(2026);
    expect(w.totals).toMatchObject({ in: 2000, out: 150, kept: 1850, saved: 300, payments: 11 });
    expect(w.categories).toEqual([{ name: 'Food', color: '#123456', total: 150, share: 1 }]);
  });

  it('finds the favourite merchant, the biggest one-off and the extreme months', () => {
    const u = makeUser();
    const acc = makeAccount(u);
    filler(u, acc, null, '03');
    for (const m of ['01', '02', '04']) add(u, acc, `2026-${m}-01`, -800, null, 'Rent');
    add(u, acc, '2026-04-15', -450, null, 'New laptop');
    add(u, acc, '2026-12-02', -5000, null, 'December splurge one');
    add(u, acc, '2026-12-03', -6000, null, 'December splurge two');
    const w = buildWrapped(u, { now: NOW });
    expect(w.merchant).toMatchObject({ visits: 10, total: 100, domain: 'starbucks.com' });
    expect(w.biggest).toMatchObject({ description: 'December splurge two', amount: 6000 });
    expect(w.months).toEqual({ most: { ym: '2026-04', total: 1250 }, least: { ym: '2026-03', total: 100 } });
  });

  it('counts the whole months that stayed within budget', () => {
    const u = makeUser();
    const acc = makeAccount(u);
    const food = makeCategory(u, acc, 'Food');
    filler(u, acc, food, '03');
    add(u, acc, '2026-04-02', -500, food);
    db.prepare('INSERT INTO budgets (user_id, category_id, amount) VALUES (?, ?, ?)').run(u, food, 200);
    expect(buildWrapped(u, { now: NOW }).budgets).toEqual({ within: 1, checks: 2, best: { name: 'Food', within: 1, months: 2 } });
  });

  it('leaves out what it has nothing to say about', () => {
    const u = makeUser();
    const acc = makeAccount(u);
    for (let i = 0; i < 10; i++) add(u, acc, '2026-12-01', -10, null, `Shop ${'abcdefghij'[i]}`);
    const w = buildWrapped(u, { now: NOW });
    expect(w.merchant).toBeNull();
    expect(w.months).toBeNull();
    expect(w.budgets).toBeNull();
    expect(w.household).toBeNull();
  });
});
