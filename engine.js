/**
 * 個人信用卡回饋與額度追蹤 - 核心計算引擎
 * 支援：日曆月 / 自訂結帳日週期、多層次回饋規則、無條件捨去/四捨五入、
 * 動態上限扣減（不影響其他無上限規則）、預計入帳時間軸分組與各卡明細統計。
 */

export const MACARON_THEMES = [
  {
    id: 'strawberry',
    name: '草莓牛奶',
    bg: '#FCE8EC',
    bgStrong: '#F7D5DC',
    accent: '#C97A8B',
    ink: '#5A363E',
    bar: '#D98899',
  },
  {
    id: 'matcha',
    name: '抹茶拿鐵',
    bg: '#E8F2EA',
    bgStrong: '#D3E6D7',
    accent: '#689274',
    ink: '#2F4736',
    bar: '#7FA88A',
  },
  {
    id: 'taro',
    name: '芋泥歐蕾',
    bg: '#EFEAF8',
    bgStrong: '#DFD6F2',
    accent: '#8772AC',
    ink: '#3F3454',
    bar: '#9B86BD',
  },
  {
    id: 'peach',
    name: '蜜桃布丁',
    bg: '#FDF0E4',
    bgStrong: '#F9DFC8',
    accent: '#C58355',
    ink: '#583A24',
    bar: '#D99B72',
  },
  {
    id: 'blueberry',
    name: '藍莓優格',
    bg: '#E8F0FA',
    bgStrong: '#D2E2F5',
    accent: '#6A88B4',
    ink: '#2E3E57',
    bar: '#7D9AC2',
  },
  {
    id: 'mint',
    name: '海鹽蘇打',
    bg: '#E4F3F2',
    bgStrong: '#CBE8E6',
    accent: '#5C9691',
    ink: '#274644',
    bar: '#73ABA6',
  },
  {
    id: 'lemon',
    name: '檸檬奶霜',
    bg: '#FAF4DF',
    bgStrong: '#F4E8C1',
    accent: '#AD9140',
    ink: '#4D411D',
    bar: '#C9AD58',
  },
];

export const PAYOUT_LABELS = {
  current_statement: '當期帳單折抵',
  next_statement: '次期帳單折抵',
  next_next_statement: '次次期帳單折抵',
  custom_date: '自訂入帳時間',
};

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function getTodayYMD(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function getCurrentMonthYM(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function parseYMD(ymd) {
  const [y, m, d] = String(ymd).split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function formatYMD(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function formatDisplayDate(ymd) {
  if (!ymd) return '';
  return ymd.replace(/-/g, '/');
}

export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

export function addMonths(year, month, delta) {
  const total = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

export function addDaysYMD(ymd, deltaDays) {
  const { year, month, day } = parseYMD(ymd);
  const dt = new Date(year, month - 1, day + deltaDays);
  return formatYMD(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

export function compareYMD(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function getCycleRangeForDate(card, dateStr) {
  const { year, month, day } = parseYMD(dateStr);

  if (!card || card.cycleType !== 'custom_statement_day') {
    const lastDay = daysInMonth(year, month);
    const startDate = formatYMD(year, month, 1);
    const endDate = formatYMD(year, month, lastDay);
    const cycleKey = `${year}-${pad2(month)}`;
    return {
      cycleKey,
      startDate,
      endDate,
      label: `${formatDisplayDate(startDate)} ～ ${formatDisplayDate(endDate)}`,
      shortLabel: `${month}/1 ～ ${month}/${lastDay}`,
    };
  }

  const stmtDay = Math.min(31, Math.max(1, Number(card.statementDay) || 1));
  const thisMonthCloseDay = Math.min(stmtDay, daysInMonth(year, month));

  let closeYear = year;
  let closeMonth = month;
  if (day > thisMonthCloseDay) {
    const next = addMonths(year, month, 1);
    closeYear = next.year;
    closeMonth = next.month;
  }

  const endDay = Math.min(stmtDay, daysInMonth(closeYear, closeMonth));
  const endDate = formatYMD(closeYear, closeMonth, endDay);

  const prev = addMonths(closeYear, closeMonth, -1);
  const prevCloseDay = Math.min(stmtDay, daysInMonth(prev.year, prev.month));
  const prevCloseDate = formatYMD(prev.year, prev.month, prevCloseDay);
  const startDate = addDaysYMD(prevCloseDate, 1);

  const cycleKey = `${closeYear}-${pad2(closeMonth)}`;
  const { month: sM, day: sD } = parseYMD(startDate);
  const { month: eM, day: eD } = parseYMD(endDate);

  return {
    cycleKey,
    startDate,
    endDate,
    label: `${formatDisplayDate(startDate)} ～ ${formatDisplayDate(endDate)}`,
    shortLabel: `${sM}/${sD} ～ ${eM}/${eD}`,
  };
}

export function getCycleRangeByKey(card, cycleKey) {
  const [y, m] = cycleKey.split('-').map(Number);
  if (!card || card.cycleType !== 'custom_statement_day') {
    return getCycleRangeForDate(card, formatYMD(y, m, 1));
  }
  const stmtDay = Math.min(31, Math.max(1, Number(card.statementDay) || 1));
  const closeDay = Math.min(stmtDay, daysInMonth(y, m));
  return getCycleRangeForDate(card, formatYMD(y, m, closeDay));
}

export function shiftCycleKey(cycleKey, deltaMonths) {
  const [y, m] = cycleKey.split('-').map(Number);
  const shifted = addMonths(y, m, deltaMonths);
  return `${shifted.year}-${pad2(shifted.month)}`;
}

export function calculateRuleCapSpend(rule) {
  if (!rule || rule.isUnlimited) return null;
  const cap = Number(rule.capAmount);
  const rate = Number(rule.rate);
  if (!Number.isFinite(cap) || cap <= 0 || !Number.isFinite(rate) || rate <= 0) {
    return 0;
  }
  return Math.round((cap / (rate / 100)) * 100) / 100;
}

export function roundReward(rawAmount, roundingMode = 'floor') {
  const normalized = Number(rawAmount.toFixed(8));
  if (roundingMode === 'round') {
    return Math.round(normalized);
  }
  return Math.floor(normalized);
}

export function resolvePayoutInfo(rule, refMonthYM) {
  const payoutType = rule.payoutType || 'current_statement';
  const overrideLabel = (rule.customPayoutLabel || '').trim();

  if (payoutType === 'current_statement') {
    return {
      payoutType,
      bucket: 'current',
      label: overrideLabel || '當期帳單折抵',
    };
  }
  if (payoutType === 'next_statement') {
    return {
      payoutType,
      bucket: 'next',
      label: overrideLabel || '次期帳單折抵',
    };
  }
  if (payoutType === 'next_next_statement') {
    return {
      payoutType,
      bucket: 'future',
      label: overrideLabel || '次次期帳單折抵',
    };
  }

  const customRaw = (rule.customPayoutDate || '').trim();
  if (!customRaw) {
    return {
      payoutType: 'custom_date',
      bucket: 'future',
      label: '自訂入帳時間',
    };
  }

  const parts = customRaw.split('-').map(Number);
  const customY = parts[0];
  const customM = parts[1];
  const [refY, refM] = refMonthYM.split('-').map(Number);
  const monthDiff = (customY - refY) * 12 + (customM - refM);

  let bucket = 'future';
  if (monthDiff <= 0) bucket = 'current';
  else if (monthDiff === 1) bucket = 'next';
  else bucket = 'future';

  return {
    payoutType: 'custom_date',
    bucket,
    label: `自訂 ${formatDisplayDate(customRaw)}`,
    customDate: customRaw,
  };
}

function sortTransactionsChronologically(txs) {
  return [...txs].sort((a, b) => {
    const dc = compareYMD(a.date, b.date);
    if (dc !== 0) return dc;
    const ca = a.createdAt || '';
    const cb = b.createdAt || '';
    if (ca !== cb) return ca < cb ? -1 : 1;
    const ia = a.id || '';
    const ib = b.id || '';
    return ia < ib ? -1 : ia > ib ? 1 : 0;
  });
}

export function computeCycleBreakdown(card, allTransactions, cycleKey, refMonthYM = null) {
  const cycleRange = getCycleRangeByKey(card, cycleKey);
  const rules = Array.isArray(card.rules) ? card.rules : [];
  const effectiveRefMonth = refMonthYM || cycleKey;

  const cycleTxs = sortTransactionsChronologically(
    allTransactions.filter(
      (tx) =>
        tx.cardId === card.id &&
        getCycleRangeForDate(card, tx.date).cycleKey === cycleKey
    )
  );

  const usedRewardByRule = {};
  const eligibleSpendByRule = {};
  for (const r of rules) {
    usedRewardByRule[r.id] = 0;
    eligibleSpendByRule[r.id] = 0;
  }

  const txResults = {};
  let totalSpend = 0;
  let totalReward = 0;

  for (const tx of cycleTxs) {
    const amount = Number(tx.amount) || 0;
    totalSpend += amount;
    const checkedRuleIds = Array.isArray(tx.ruleIds) ? tx.ruleIds : [];
    const ruleBreakdowns = [];
    let txRewardTotal = 0;

    for (const rule of rules) {
      if (!checkedRuleIds.includes(rule.id)) continue;

      const rate = Number(rule.rate) || 0;
      const rawReward = Number(((amount * rate) / 100).toFixed(8));
      const uncappedReward = roundReward(rawReward, rule.roundingMode);
      const payout = resolvePayoutInfo(rule, effectiveRefMonth);

      let awarded = uncappedReward;
      let hitCapThisTx = false;
      let alreadyCappedBefore = false;
      let remainingCapBefore = null;
      let remainingCapAfter = null;

      if (!rule.isUnlimited) {
        const cap = Math.max(0, Number(rule.capAmount) || 0);
        const priorUsed = usedRewardByRule[rule.id] || 0;
        remainingCapBefore = Math.max(0, cap - priorUsed);
        alreadyCappedBefore = remainingCapBefore <= 0;
        awarded = Math.min(uncappedReward, remainingCapBefore);
        hitCapThisTx = uncappedReward > remainingCapBefore;
        usedRewardByRule[rule.id] = priorUsed + awarded;
        remainingCapAfter = Math.max(0, cap - usedRewardByRule[rule.id]);
      } else {
        usedRewardByRule[rule.id] = (usedRewardByRule[rule.id] || 0) + awarded;
      }

      eligibleSpendByRule[rule.id] = (eligibleSpendByRule[rule.id] || 0) + amount;
      txRewardTotal += awarded;

      ruleBreakdowns.push({
        ruleId: rule.id,
        ruleName: rule.name,
        rate,
        roundingMode: rule.roundingMode || 'floor',
        isUnlimited: Boolean(rule.isUnlimited),
        capAmount: rule.isUnlimited ? null : Number(rule.capAmount) || 0,
        rawReward,
        uncappedReward,
        awarded,
        hitCapThisTx,
        alreadyCappedBefore,
        remainingCapBefore,
        remainingCapAfter,
        payoutType: payout.payoutType,
        payoutBucket: payout.bucket,
        payoutLabel: payout.label,
      });
    }

    totalReward += txRewardTotal;
    txResults[tx.id] = {
      txId: tx.id,
      amount,
      date: tx.date,
      totalReward: txRewardTotal,
      ruleBreakdowns,
    };
  }

  const ruleSummaries = rules.map((rule) => {
    const usedReward = usedRewardByRule[rule.id] || 0;
    const rate = Number(rule.rate) || 0;
    const isUnlimited = Boolean(rule.isUnlimited);

    if (isUnlimited) {
      return {
        ruleId: rule.id,
        name: rule.name,
        rate,
        isUnlimited: true,
        roundingMode: rule.roundingMode || 'floor',
        payoutType: rule.payoutType || 'current_statement',
        payoutLabel: resolvePayoutInfo(rule, effectiveRefMonth).label,
        usedReward,
        eligibleSpend: eligibleSpendByRule[rule.id] || 0,
        capAmount: null,
        remainingReward: null,
        capSpendLimit: null,
        usedSpendEquivalent: eligibleSpendByRule[rule.id] || 0,
        remainingSpendLimit: null,
        utilizationPct: 0,
        isCappedOut: false,
      };
    }

    const capAmount = Math.max(0, Number(rule.capAmount) || 0);
    const remainingReward = Math.max(0, capAmount - usedReward);
    const capSpendLimit = calculateRuleCapSpend(rule) || 0;
    const remainingSpendLimit =
      rate > 0 ? Math.max(0, Math.floor((remainingReward / (rate / 100)) + 1e-8)) : 0;
    const usedSpendEquivalent =
      remainingReward === 0
        ? capSpendLimit
        : Math.max(0, Math.round((capSpendLimit - remainingSpendLimit) * 100) / 100);
    const utilizationPct =
      capAmount > 0 ? Math.min(100, Math.round((usedReward / capAmount) * 100)) : 100;

    return {
      ruleId: rule.id,
      name: rule.name,
      rate,
      isUnlimited: false,
      roundingMode: rule.roundingMode || 'floor',
      payoutType: rule.payoutType || 'current_statement',
      payoutLabel: resolvePayoutInfo(rule, effectiveRefMonth).label,
      usedReward,
      eligibleSpend: eligibleSpendByRule[rule.id] || 0,
      capAmount,
      remainingReward,
      capSpendLimit,
      usedSpendEquivalent,
      remainingSpendLimit,
      utilizationPct,
      isCappedOut: capAmount > 0 && remainingReward <= 0,
    };
  });

  return {
    cardId: card.id,
    cycleKey,
    cycleRange,
    transactions: cycleTxs,
    txResults,
    ruleSummaries,
    totalSpend,
    totalReward,
  };
}

export function computeAllTransactionResults(cards, transactions, refMonthYM = getCurrentMonthYM()) {
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const cycleGroups = new Map();

  for (const tx of transactions) {
    const card = cardMap.get(tx.cardId);
    if (!card) continue;
    const { cycleKey } = getCycleRangeForDate(card, tx.date);
    const groupKey = `${card.id}::${cycleKey}`;
    if (!cycleGroups.has(groupKey)) {
      cycleGroups.set(groupKey, { card, cycleKey });
    }
  }

  const allTxResults = {};
  for (const { card, cycleKey } of cycleGroups.values()) {
    const breakdown = computeCycleBreakdown(card, transactions, cycleKey, refMonthYM);
    Object.assign(allTxResults, breakdown.txResults);
  }

  return allTxResults;
}

export function previewExpenseAllocation(card, allTransactions, draftTx, editingTxId = null) {
  if (!card) return null;
  const dateStr = draftTx.date || getTodayYMD();
  const amount = Math.max(0, Number(draftTx.amount) || 0);
  const ruleIds = Array.isArray(draftTx.ruleIds) ? draftTx.ruleIds : [];

  const draftId = editingTxId || '__draft_preview__';
  const existingTx = editingTxId
    ? allTransactions.find((t) => t.id === editingTxId)
    : null;

  const virtualTx = {
    id: draftId,
    cardId: card.id,
    date: dateStr,
    amount,
    ruleIds,
    note: draftTx.note || '',
    createdAt: existingTx?.createdAt || new Date().toISOString(),
  };

  const mergedTransactions = allTransactions
    .filter((t) => t.id !== editingTxId)
    .concat(virtualTx);

  const { cycleKey, label: cycleLabel } = getCycleRangeForDate(card, dateStr);
  const refMonthYM = dateStr.slice(0, 7);
  const breakdown = computeCycleBreakdown(card, mergedTransactions, cycleKey, refMonthYM);
  const result = breakdown.txResults[draftId];

  return {
    cycleKey,
    cycleLabel,
    amount,
    totalReward: result ? result.totalReward : 0,
    ruleBreakdowns: result ? result.ruleBreakdowns : [],
    ruleSummaries: breakdown.ruleSummaries,
  };
}

/**
 * 計算首頁頂部總覽區：
 * - 指定月份（YYYY-MM）總消費金額
 * - 指定月份累計預計獲得總回饋 + 各信用卡明細（cardBreakdown）
 * - 預計入帳時間軸 / 分組統計（當期、次期、未來，及細項）
 */
export function computeDashboardSummary(cards, transactions, monthYM = getCurrentMonthYM()) {
  const allTxResults = computeAllTransactionResults(cards, transactions, monthYM);
  const cardMap = new Map(cards.map((c) => [c.id, c]));

  let monthTotalSpend = 0;
  let monthTotalReward = 0;

  const buckets = {
    current: { key: 'current', title: '當期帳單', total: 0, items: new Map() },
    next: { key: 'next', title: '次期帳單', total: 0, items: new Map() },
    future: { key: 'future', title: '未來入帳', total: 0, items: new Map() },
  };

  const cardStatsMap = new Map();
  for (const c of cards) {
    cardStatsMap.set(c.id, {
      cardId: c.id,
      cardName: c.name,
      themeId: c.themeId,
      spend: 0,
      reward: 0,
      rulesMap: new Map(),
    });
  }

  const monthTxs = transactions.filter((tx) => tx.date && tx.date.startsWith(monthYM));

  for (const tx of monthTxs) {
    const res = allTxResults[tx.id];
    if (!res) continue;
    monthTotalSpend += res.amount;
    monthTotalReward += res.totalReward;

    const card = cardMap.get(tx.cardId);
    const cardStat = cardStatsMap.get(tx.cardId);
    if (cardStat) {
      cardStat.spend += res.amount;
      cardStat.reward += res.totalReward;
    }

    for (const rb of res.ruleBreakdowns) {
      if (rb.awarded <= 0) continue;

      if (cardStat) {
        const prevRuleAmt = cardStat.rulesMap.get(rb.ruleName) || 0;
        cardStat.rulesMap.set(rb.ruleName, prevRuleAmt + rb.awarded);
      }

      const bucket = buckets[rb.payoutBucket] || buckets.future;
      bucket.total += rb.awarded;

      const detailKey = `${card ? card.name + ' · ' : ''}${rb.payoutLabel}`;
      const existing = bucket.items.get(detailKey) || {
        label: detailKey,
        amount: 0,
        sources: new Set(),
      };
      existing.amount += rb.awarded;
      if (card) existing.sources.add(card.name);
      bucket.items.set(detailKey, existing);
    }
  }

  const timeline = ['current', 'next', 'future'].map((key) => {
    const b = buckets[key];
    return {
      key: b.key,
      title: b.title,
      total: b.total,
      details: Array.from(b.items.values()).map((item) => ({
        label: item.label,
        amount: item.amount,
        sources: Array.from(item.sources),
      })),
    };
  });

  const cardBreakdown = Array.from(cardStatsMap.values())
    .filter((item) => item.spend > 0 || item.reward > 0)
    .map((item) => ({
      cardId: item.cardId,
      cardName: item.cardName,
      themeId: item.themeId,
      spend: item.spend,
      reward: item.reward,
      rules: Array.from(item.rulesMap.entries()).map(([name, amount]) => ({ name, amount })),
    }));

  const effectiveRate =
    monthTotalSpend > 0
      ? Math.round((monthTotalReward / monthTotalSpend) * 1000) / 10
      : 0;

  return {
    monthYM,
    monthTotalSpend,
    monthTotalReward,
    effectiveRate,
    txCount: monthTxs.length,
    timeline,
    cardBreakdown,
    allTxResults,
  };
}

export function getThemeById(themeId) {
  return MACARON_THEMES.find((t) => t.id === themeId) || MACARON_THEMES[0];
}