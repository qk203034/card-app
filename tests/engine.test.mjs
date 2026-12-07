import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCycleRangeForDate,
  calculateRuleCapSpend,
  roundReward,
  computeCycleBreakdown,
  previewExpenseAllocation,
  computeDashboardSummary,
} from '../engine.js';
import {
  getSixMonthsCutoffYMD,
  pruneExpiredTransactions,
  createSampleData,
  normalizeData,
  mergeCardRulesData,
} from '../storage.js';

test('calendar_month cycle calculation', () => {
  const card = { id: 'c1', cycleType: 'calendar_month', rules: [] };
  const range = getCycleRangeForDate(card, '2026-02-14');
  assert.equal(range.cycleKey, '2026-02');
  assert.equal(range.startDate, '2026-02-01');
  assert.equal(range.endDate, '2026-02-28');
});

test('custom_statement_day cycle calculation across month and leap/non-leap Feb', () => {
  const card10 = { id: 'c1', cycleType: 'custom_statement_day', statementDay: 10, rules: [] };
  // Dec 3 <= 10 -> 11/11 ~ 12/10
  const r1 = getCycleRangeForDate(card10, '2026-12-03');
  assert.equal(r1.cycleKey, '2026-12');
  assert.equal(r1.startDate, '2026-11-11');
  assert.equal(r1.endDate, '2026-12-10');

  // Dec 11 > 10 -> 12/11 ~ 01/10
  const r2 = getCycleRangeForDate(card10, '2026-12-11');
  assert.equal(r2.cycleKey, '2027-01');
  assert.equal(r2.startDate, '2026-12-11');
  assert.equal(r2.endDate, '2027-01-10');

  // Statement day 30 in Feb 2026 (28 days)
  const card30 = { id: 'c2', cycleType: 'custom_statement_day', statementDay: 30, rules: [] };
  const r3 = getCycleRangeForDate(card30, '2026-02-15');
  assert.equal(r3.cycleKey, '2026-02');
  assert.equal(r3.startDate, '2026-01-31');
  assert.equal(r3.endDate, '2026-02-28');

  const r4 = getCycleRangeForDate(card30, '2026-03-01');
  assert.equal(r4.cycleKey, '2026-03');
  assert.equal(r4.startDate, '2026-03-01');
  assert.equal(r4.endDate, '2026-03-30');
});

test('cap spend calculation and rounding modes', () => {
  assert.equal(calculateRuleCapSpend({ rate: 3, capAmount: 300, isUnlimited: false }), 10000);
  assert.equal(calculateRuleCapSpend({ rate: 2, capAmount: 500, isUnlimited: false }), 25000);
  assert.equal(calculateRuleCapSpend({ rate: 1, capAmount: null, isUnlimited: true }), null);

  // Floating-point safeguard: 1000 * 3% = 30
  assert.equal(roundReward((1000 * 3) / 100, 'floor'), 30);
  // 155 * 1% = 1.55 -> floor 1, round 2
  assert.equal(roundReward(1.55, 'floor'), 1);
  assert.equal(roundReward(1.55, 'round'), 2);
});

test('dynamic cap deduction stops at cap without affecting unlimited base rule', () => {
  const card = {
    id: 'gogo',
    name: 'Test Card',
    cycleType: 'calendar_month',
    rules: [
      {
        id: 'r_base',
        name: '基本回饋',
        rate: 1,
        isUnlimited: true,
        capAmount: null,
        roundingMode: 'floor',
        payoutType: 'current_statement',
        isDefaultChecked: true,
      },
      {
        id: 'r_online',
        name: '指定網購加碼',
        rate: 3,
        isUnlimited: false,
        capAmount: 300,
        roundingMode: 'floor',
        payoutType: 'next_statement',
        isDefaultChecked: false,
      },
    ],
  };

  const txs = [
    {
      id: 't1',
      cardId: 'gogo',
      date: '2026-12-01',
      amount: 8000,
      ruleIds: ['r_base', 'r_online'],
      createdAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 't2',
      cardId: 'gogo',
      date: '2026-12-03',
      amount: 5000,
      ruleIds: ['r_base', 'r_online'],
      createdAt: '2026-12-03T10:00:00Z',
    },
  ];

  const cycle = computeCycleBreakdown(card, txs, '2026-12', '2026-12');
  // t1: base = 80, online = 240 -> total 320
  assert.equal(cycle.txResults.t1.totalReward, 320);
  // t2: base = 50 (unlimited!), online raw = 150 but remaining cap = 60 -> awarded 60 -> total 110
  assert.equal(cycle.txResults.t2.totalReward, 110);
  const t2Online = cycle.txResults.t2.ruleBreakdowns.find((b) => b.ruleId === 'r_online');
  assert.equal(t2Online.awarded, 60);
  assert.equal(t2Online.hitCapThisTx, true);

  const onlineSummary = cycle.ruleSummaries.find((s) => s.ruleId === 'r_online');
  assert.equal(onlineSummary.usedReward, 300);
  assert.equal(onlineSummary.remainingReward, 0);
  assert.equal(onlineSummary.remainingSpendLimit, 0);
  assert.equal(onlineSummary.isCappedOut, true);

  const baseSummary = cycle.ruleSummaries.find((s) => s.ruleId === 'r_base');
  assert.equal(baseSummary.usedReward, 130);
});

test('previewExpenseAllocation matches saved computation and dashboard timeline sums accurately', () => {
  const card = {
    id: 'c1',
    name: 'Macaron Card',
    cycleType: 'calendar_month',
    rules: [
      {
        id: 'r1',
        name: '基本',
        rate: 1,
        isUnlimited: true,
        roundingMode: 'floor',
        payoutType: 'current_statement',
      },
      {
        id: 'r2',
        name: 'LinePay加碼',
        rate: 2,
        isUnlimited: false,
        capAmount: 100,
        roundingMode: 'floor',
        payoutType: 'next_statement',
      },
      {
        id: 'r3',
        name: '活動登錄',
        rate: 2,
        isUnlimited: false,
        capAmount: 200,
        roundingMode: 'floor',
        payoutType: 'custom_date',
        customPayoutDate: '2027-02-15',
      },
    ],
  };

  const txs = [
    {
      id: 't1',
      cardId: 'c1',
      date: '2026-12-02',
      amount: 3000,
      ruleIds: ['r1', 'r2', 'r3'],
      createdAt: '2026-12-02T09:00:00Z',
    },
  ];

  const preview = previewExpenseAllocation(card, txs, {
    date: '2026-12-03',
    amount: 4000,
    ruleIds: ['r1', 'r2', 'r3'],
  });
  // r1: 40, r2: cap 100 - 60 = 40, r3: 80 => 160
  assert.equal(preview.totalReward, 160);

  const summary = computeDashboardSummary([card], txs, '2026-12');
  assert.equal(summary.monthTotalSpend, 3000);
  assert.equal(summary.monthTotalReward, 150); // 30 + 60 + 60
  assert.equal(summary.timeline[0].total, 30); // current
  assert.equal(summary.timeline[1].total, 60); // next
  assert.equal(summary.timeline[2].total, 60); // future (2027-02-15)
});

test('deleting or editing a transaction recalculates remaining cap accurately', () => {
  const card = {
    id: 'gogo',
    name: 'Test Card',
    cycleType: 'calendar_month',
    rules: [
      { id: 'r_base', name: '基本', rate: 0.5, isUnlimited: true, roundingMode: 'floor', payoutType: 'current_statement' },
      { id: 'r_online', name: '網購', rate: 2.5, isUnlimited: false, capAmount: 500, roundingMode: 'floor', payoutType: 'next_statement' },
    ],
  };
  const tx1 = { id: 't1', cardId: 'gogo', date: '2026-12-01', amount: 12000, ruleIds: ['r_base', 'r_online'], createdAt: '2026-12-01T10:00:00Z' };
  const tx2 = { id: 't2', cardId: 'gogo', date: '2026-12-04', amount: 10000, ruleIds: ['r_base', 'r_online'], createdAt: '2026-12-04T10:00:00Z' };

  const withBoth = computeCycleBreakdown(card, [tx1, tx2], '2026-12', '2026-12');
  assert.equal(withBoth.txResults.t2.totalReward, 250); // 50 + capped 200
  assert.equal(withBoth.ruleSummaries.find((r) => r.ruleId === 'r_online').remainingSpendLimit, 0);

  // Delete tx2 -> remainingSpendLimit restores to 8000
  const afterDelete = computeCycleBreakdown(card, [tx1], '2026-12', '2026-12');
  assert.equal(afterDelete.ruleSummaries.find((r) => r.ruleId === 'r_online').remainingSpendLimit, 8000);
});

test('6-month retention cutoff and automatic transaction pruning', () => {
  assert.equal(getSixMonthsCutoffYMD(new Date(2026, 11, 4)), '2026-06-04');
  // Aug 31 -> Feb 28 in non-leap year 2026
  assert.equal(getSixMonthsCutoffYMD(new Date(2026, 7, 31)), '2026-02-28');

  const sampleData = {
    version: 1,
    cards: [{ id: 'c1', name: 'Keep Card', rules: [] }],
    transactions: [
      { id: 'old1', cardId: 'c1', date: '2026-06-03', amount: 100 },
      { id: 'edge', cardId: 'c1', date: '2026-06-04', amount: 200 },
      { id: 'new1', cardId: 'c1', date: '2026-12-03', amount: 300 },
    ],
  };

  const res = pruneExpiredTransactions(sampleData, new Date(2026, 11, 4));
  assert.equal(res.cutoffYMD, '2026-06-04');
  assert.equal(res.prunedCount, 1);
  assert.equal(res.data.cards.length, 1);
  assert.deepEqual(
    res.data.transactions.map((t) => t.id),
    ['edge', 'new1']
  );
});

test('12 preset cards and flexible card-array JSON import + merge preserving transactions', () => {
  const sample = createSampleData();
  assert.equal(sample.cards.length, 12);
  assert.equal(sample.transactions.length, 0);

  const linebank = sample.cards.find((c) => c.id === 'card_sc_linebank');
  assert.equal(linebank.name, '渣打 LINE Bank 聯名世界卡');
  assert.equal(linebank.rules[1].rate, 0);
  const lbPreview = previewExpenseAllocation(linebank, [], {
    date: '2026-12-04',
    amount: 2000,
    ruleIds: ['t_sclb_1', 't_sclb_2'],
  });
  assert.equal(lbPreview.totalReward, 20);

  const ubear = sample.cards.find((c) => c.id === 'card_esun_ubear');
  assert.equal(ubear.cycleType, 'custom_statement_day');
  assert.equal(ubear.statementDay, 15);
  assert.equal(ubear.rules[1].capAmount, 150);

  const cardArrayJson = [
    {
      id: 'card_esun_ubear',
      name: '玉山 U Bear 卡 (更新)',
      cycleType: 'billing',
      billingDay: 15,
      tiers: [
        { id: 't_ubear_1', name: '一般消費基本回饋', rate: 1, limit: null, payoutTiming: '當期帳單折抵', isDefault: true },
      ],
    },
    {
      id: 'card_new_test',
      name: '新卡片測試',
      cycleType: 'calendar',
      billingDay: 1,
      tiers: [
        { id: 't_new_1', name: '基本回饋', rate: 2, limit: 200, payoutTiming: '次月17日起入帳', isDefault: true },
      ],
    },
  ];

  const normalized = normalizeData(cardArrayJson);
  assert.equal(normalized.isCardsOnly, true);
  assert.equal(normalized.cards.length, 2);
  assert.equal(normalized.cards[0].cycleType, 'custom_statement_day');
  assert.equal(normalized.cards[1].rules[0].payoutType, 'next_statement');
  assert.equal(normalized.cards[1].rules[0].customPayoutLabel, '次月17日起入帳');

  const existing = {
    version: 1,
    cards: sample.cards,
    transactions: [{ id: 'tx1', cardId: 'card_esun_ubear', date: '2026-12-03', amount: 500, ruleIds: ['t_ubear_1'] }],
  };
  const merged = mergeCardRulesData(existing, normalized);
  assert.equal(merged.cards.length, 13);
  assert.equal(merged.transactions.length, 1);
  assert.equal(merged.cards.find((c) => c.id === 'card_esun_ubear').name, '玉山 U Bear 卡 (更新)');
});

