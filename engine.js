/**
 * 個人信用卡回饋與額度追蹤 - 核心計算引擎
 * 支援：日曆月 / 自訂結帳日週期、多層次回饋規則、無條件捨去/四捨五入、
 * 動態上限扣減、絕對入帳年月 (YYYY-MM) 隨今天日期自動倒數更新，以及「卡片 × 入帳期別」分組打勾彙整。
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

/**
 * 計算絕對目標入帳年月 (YYYY-MM) 以及相對於參考月份 (refMonthYM) 的動態倒數標籤
 */
export function resolvePayoutInfo(rule, refMonthYM, cycleKey = null) {
  const payoutType = rule.payoutType || 'current_statement';
  const overrideLabel = (rule.customPayoutLabel || '').trim();
  const baseCycleYM = cycleKey || refMonthYM;

  let payoutYM = baseCycleYM;
  if (payoutType === 'next_statement') {
    payoutYM = shiftCycleKey(baseCycleYM, 1);
  } else if (payoutType === 'next_next_statement') {
    payoutYM = shiftCycleKey(baseCycleYM, 2);
  } else if (payoutType === 'custom_date' && (rule.customPayoutDate || '').trim()) {
    payoutYM = (rule.customPayoutDate || '').trim().slice(0, 7);
  }

  const [pY, pM] = payoutYM.split('-').map(Number);
  const [refY, refM] = refMonthYM.split('-').map(Number);
  const monthDiff = (pY - refY) * 12 + (pM - refM);

  let bucket = 'future';
  if (monthDiff <= 0) bucket = 'current';
  else if (monthDiff === 1) bucket = 'next';
  else bucket = 'future';

  let dynamicCountdown = `預計 ${payoutYM} 入帳`;
  if (monthDiff < 0) dynamicCountdown = `已到期 (${payoutYM})`;
  else if (monthDiff === 0) dynamicCountdown = `本月入帳 (${payoutYM})`;
  else if (monthDiff === 1) dynamicCountdown = `次月入帳 (${payoutYM})`;
  else if (monthDiff === 2) dynamicCountdown = `次次月入帳 (${payoutYM})`;

  if (payoutType === 'custom_date' && (rule.customPayoutDate || '').trim()) {
    const customRaw = (rule.customPayoutDate || '').trim();
    return {
      payoutType: 'custom_date',
      payoutYM,
      monthDiff,
      bucket,
      label: `自訂 ${formatDisplayDate(customRaw)}`,
      dynamicCountdown,
      customDate: customRaw,
    };
  }

  return {
    payoutType,
    payoutYM,
    monthDiff,
    bucket,
    label: overrideLabel || PAYOUT_LABELS[payoutType] || '當期帳單折抵',
    dynamicCountdown,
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
  const effectiveRefMonth = refMonthYM || getCurrentMonthYM();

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
    const creditedMap = tx.creditedRules && typeof tx.creditedRules === 'object' ? tx.creditedRules : {};
    const ruleBreakdowns = [];
    let txRewardTotal = 0;

    for (const rule of rules) {
      if (!checkedRuleIds.includes(rule.id)) continue;

      const rate = Number(rule.rate) || 0;
      const rawReward = Number(((amount * rate) / 100).toFixed(8));
      const uncappedReward = roundReward(rawReward, rule.roundingMode);
      const payout = resolvePayoutInfo(rule, effectiveRefMonth, cycleKey);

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
        payoutYM: payout.payoutYM,
        payoutBucket: payout.bucket,
        payoutLabel: payout.label,
        dynamicCountdown: payout.dynamicCountdown,
        isCredited: Boolean(creditedMap[rule.id]),
      });
    }

    totalReward += txRewardTotal;
    txResults[tx.id] = {
      txId: tx.id,
      amount,
      date: tx.date,
      cycleKey,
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
        payoutLabel: resolvePayoutInfo(rule, effectiveRefMonth, cycleKey).label,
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
      payoutLabel: resolvePayoutInfo(rule, effectiveRefMonth, cycleKey).label,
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
    creditedRules: existingTx?.creditedRules || {},
    note: draftTx.note || '',
    createdAt: existingTx?.createdAt || new Date().toISOString(),
  };

  const mergedTransactions = allTransactions
    .filter((t) => t.id !== editingTxId)
    .concat(virtualTx);

  const { cycleKey, label: cycleLabel } = getCycleRangeForDate(card, dateStr);
  const breakdown = computeCycleBreakdown(card, mergedTransactions, cycleKey, getCurrentMonthYM());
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
 * 產生「卡片 × 預計入帳年月」批次打勾群組 (payoutBatchGroups)，讓使用者一鍵整批確認入帳
 */
export function computeDashboardSummary(cards, transactions, monthYM = getCurrentMonthYM()) {
  const realCurrentYM = getCurrentMonthYM();
  const allTxResults = computeAllTransactionResults(cards, transactions, realCurrentYM);
  const cardMap = new Map(cards.map((c) => [c.id, c]));

  let monthTotalSpend = 0;
  let monthTotalReward = 0;
  let monthCreditedReward = 0;
  let monthUncreditedReward = 0;

  const buckets = {
    current: { key: 'current', title: '當期 / 本月入帳', total: 0 },
    next: { key: 'next', title: '次期 / 次月入帳', total: 0 },
    future: { key: 'future', title: '次次期 / 未來入帳', total: 0 },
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

  // Batch groups keyed by `${cardId}::${payoutYM}`
  const batchGroupMap = new Map();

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

      if (rb.isCredited) monthCreditedReward += rb.awarded;
      else monthUncreditedReward += rb.awarded;

      if (cardStat) {
        const prevRuleAmt = cardStat.rulesMap.get(rb.ruleName) || 0;
        cardStat.rulesMap.set(rb.ruleName, prevRuleAmt + rb.awarded);
      }

      const bucket = buckets[rb.payoutBucket] || buckets.future;
      bucket.total += rb.awarded;

      const batchKey = `${tx.cardId}::${rb.payoutYM}`;
      if (!batchGroupMap.has(batchKey)) {
        batchGroupMap.set(batchKey, {
          batchKey,
          cardId: tx.cardId,
          cardName: card ? card.name : '未知卡片',
          themeId: card ? card.themeId : 'strawberry',
          payoutYM: rb.payoutYM,
          dynamicCountdown: rb.dynamicCountdown,
          payoutLabel: rb.payoutLabel,
          totalAmount: 0,
          creditedAmount: 0,
          uncreditedAmount: 0,
          items: [],
        });
      }
      const grp = batchGroupMap.get(batchKey);
      grp.totalAmount += rb.awarded;
      if (rb.isCredited) grp.creditedAmount += rb.awarded;
      else grp.uncreditedAmount += rb.awarded;
      grp.items.push({ txId: tx.id, ruleId: rb.ruleId, isCredited: rb.isCredited });
    }
  }

  const timeline = ['current', 'next', 'future'].map((key) => ({
    key: buckets[key].key,
    title: buckets[key].title,
    total: buckets[key].total,
  }));

  // Order batch groups by card order then payoutYM
  const cardOrderMap = new Map(cards.map((c, idx) => [c.id, idx]));
  const payoutBatchGroups = Array.from(batchGroupMap.values())
    .map((grp) => ({
      ...grp,
      isAllCredited: grp.items.length > 0 && grp.uncreditedAmount === 0,
    }))
    .sort((a, b) => {
      const ca = cardOrderMap.get(a.cardId) ?? 999;
      const cb = cardOrderMap.get(b.cardId) ?? 999;
      if (ca !== cb) return ca - cb;
      return a.payoutYM.localeCompare(b.payoutYM);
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
    monthCreditedReward,
    monthUncreditedReward,
    effectiveRate,
    txCount: monthTxs.length,
    timeline,
    payoutBatchGroups,
    cardBreakdown,
    allTxResults,
  };
}

export function getThemeById(themeId) {
  return MACARON_THEMES.find((t) => t.id === themeId) || MACARON_THEMES[0];
}