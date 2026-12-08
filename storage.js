import {
  pad2,
  daysInMonth,
  addMonths,
  MACARON_THEMES,
  getCycleRangeForDate,
  calculateRuleCapSpend,
  computeAllTransactionResults,
} from './engine.js';

export const STORAGE_KEY = 'macaron_card_tracker_v3';
export const BACKUP_SCHEMA_VERSION = 1;
export const RETENTION_MONTHS = 6;

export function getSixMonthsCutoffYMD(now = new Date()) {
  const target = addMonths(now.getFullYear(), now.getMonth() + 1, -RETENTION_MONTHS);
  const clampedDay = Math.min(now.getDate(), daysInMonth(target.year, target.month));
  return `${target.year}-${pad2(target.month)}-${pad2(clampedDay)}`;
}

export function pruneExpiredTransactions(data, now = new Date()) {
  const cutoffYMD = getSixMonthsCutoffYMD(now);
  const txs = Array.isArray(data?.transactions) ? data.transactions : [];
  const kept = txs.filter((tx) => !tx.date || tx.date >= cutoffYMD);
  const prunedCount = txs.length - kept.length;
  return {
    data: {
      ...data,
      transactions: kept,
    },
    prunedCount,
    cutoffYMD,
  };
}

export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function inferPayoutTypeFromText(text = '') {
  const t = String(text);
  if (t.includes('次次') || t.includes('季末')) return 'next_next_statement';
  if (t.includes('次期') || t.includes('次月')) return 'next_statement';
  return 'current_statement';
}

export function createSampleData() {
  const cards = [
    {
      id: 'card_esun_ubear',
      name: '玉山 U Bear 卡',
      themeId: 'strawberry',
      cycleType: 'custom_statement_day',
      statementDay: 15,
      rules: [
        {
          id: 't_ubear_1',
          name: '一般消費基本回饋',
          rate: 1,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期帳單折抵',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_ubear_2',
          name: '網購/行動支付加碼 (+2%)',
          rate: 2,
          isUnlimited: false,
          capAmount: 150,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期帳單折抵',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_ubear_3',
          name: '指定數位訂閱 (10%獨立計算)',
          rate: 10,
          isUnlimited: false,
          capAmount: 100,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期帳單折抵',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
    {
      id: 'card_esun_unicard',
      name: '玉山 Unicard',
      themeId: 'taro',
      cycleType: 'calendar_month',
      statementDay: 1,
      rules: [
        {
          id: 't_uni_1',
          name: '一般消費基本回饋（全家不適用）',
          rate: 1,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '請款後入帳 (e point)',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_uni_2',
          name: '百大加碼-簡單選 (+2%)',
          rate: 2,
          isUnlimited: false,
          capAmount: 1000,
          roundingMode: 'floor',
          payoutType: 'next_statement',
          customPayoutLabel: '次月17日起入帳',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_uni_3',
          name: '百大加碼-任意選 (+2.5%)',
          rate: 2.5,
          isUnlimited: false,
          capAmount: 1000,
          roundingMode: 'floor',
          payoutType: 'next_statement',
          customPayoutLabel: '次月17日起入帳',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_uni_4',
          name: '百大加碼-UP選 (+3.5%)',
          rate: 3.5,
          isUnlimited: false,
          capAmount: 5000,
          roundingMode: 'floor',
          payoutType: 'next_statement',
          customPayoutLabel: '次月17日起入帳',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_uni_5',
          name: '全盈+PAY 全場域登錄加碼 (6%)',
          rate: 6,
          isUnlimited: false,
          capAmount: 100,
          roundingMode: 'floor',
          payoutType: 'next_statement',
          customPayoutLabel: '次月25日入帳 (上限100點)',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_uni_6',
          name: '全家專屬消費登錄加碼 (5%)',
          rate: 5,
          isUnlimited: false,
          capAmount: 50,
          roundingMode: 'floor',
          payoutType: 'next_statement',
          customPayoutLabel: '次月25日入帳 (上限50點)',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
    {
      id: 'card_sinopac_sport',
      name: '永豐 SPORT 卡',
      themeId: 'matcha',
      cycleType: 'calendar_month',
      statementDay: 1,
      rules: [
        {
          id: 't_sport_1',
          name: '一般消費基本回饋',
          rate: 1,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'next_next_statement',
          customPayoutLabel: '次次月帳單折抵',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_sport_2',
          name: '運動達標加碼 (+1%)',
          rate: 1,
          isUnlimited: false,
          capAmount: 50,
          roundingMode: 'floor',
          payoutType: 'next_next_statement',
          customPayoutLabel: '次次月帳單折抵',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_sport_3',
          name: '指定行動支付/通路加碼 (+3%)',
          rate: 3,
          isUnlimited: false,
          capAmount: 300,
          roundingMode: 'floor',
          payoutType: 'next_next_statement',
          customPayoutLabel: '次次月帳單折抵',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
    {
      id: 'card_cathay_cube',
      name: '國泰 CUBE 卡',
      themeId: 'mint',
      cycleType: 'custom_statement_day',
      statementDay: 15,
      rules: [
        {
          id: 't_cube_1',
          name: '權益方案回饋 (Level 2 自扣 3%)',
          rate: 3,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '請款後2-3日入帳 (小樹點)',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_cube_2',
          name: '一般消費基本回饋 (未切換/非指定)',
          rate: 0.3,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '請款後2-3日入帳 (小樹點)',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
    {
      id: 'card_taishin_richart',
      name: '台新 Richart 卡',
      themeId: 'blueberry',
      cycleType: 'custom_statement_day',
      statementDay: 15,
      rules: [
        {
          id: 't_richart_1',
          name: '7大切換方案指定通路 (3.3%)',
          rate: 3.3,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '請款後入帳 (台新Point)',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_richart_2',
          name: 'Pay著刷-LINE Pay (2.3%)',
          rate: 2.3,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '請款後入帳 (台新Point)',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_richart_4',
          name: '領券加碼-LINE Pay (+1.5%，合最高3.8%)',
          rate: 1.5,
          isUnlimited: false,
          capAmount: 500,
          roundingMode: 'floor',
          payoutType: 'next_next_statement',
          customPayoutLabel: '次次月底前入帳 (上限500點)',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_richart_3',
          name: '一般消費基本回饋',
          rate: 0.3,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '請款後入帳 (台新Point)',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
    {
      id: 'card_fubon_costco',
      name: '富邦 Costco 聯名卡',
      themeId: 'peach',
      cycleType: 'custom_statement_day',
      statementDay: 15,
      rules: [
        {
          id: 't_costco_1',
          name: 'Costco 店內消費 (2%無上限)',
          rate: 2,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期結帳後入帳 (好多金)',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_costco_2',
          name: 'Costco 線上購物 (3%無上限)',
          rate: 3,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期結帳後入帳 (好多金)',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_costco_3',
          name: 'Costco 自助加油加碼 (+1%)',
          rate: 1,
          isUnlimited: false,
          capAmount: 200,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期結帳後入帳 (好多金)',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_costco_4',
          name: '店外一般消費 (1%無上限)',
          rate: 1,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期結帳後入帳 (好多金)',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
    {
      id: 'card_sinopac_mitsui',
      name: '永豐 三井卡',
      themeId: 'lemon',
      cycleType: 'custom_statement_day',
      statementDay: 15,
      rules: [
        {
          id: 't_mitsui_1',
          name: '一般消費基本回饋',
          rate: 1,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期/次期帳單折抵',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_mitsui_2',
          name: '館外餐飲/全盈+PAY (登錄7%)',
          rate: 7,
          isUnlimited: false,
          capAmount: 100,
          roundingMode: 'floor',
          payoutType: 'next_statement',
          customPayoutLabel: '次期帳單折抵',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
    {
      id: 'card_dbs_aov',
      name: '星展 傳說對決卡',
      themeId: 'taro',
      cycleType: 'calendar_month',
      statementDay: 1,
      rules: [
        {
          id: 't_dbs_1',
          name: '國內外一般消費 (自扣1%)',
          rate: 1,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期結帳後入帳 (現金積點)',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_dbs_2',
          name: '生活玩家精選通路加碼 (+9%)',
          rate: 9,
          isUnlimited: false,
          capAmount: 500,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期結帳後入帳 (現金積點)',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_dbs_3',
          name: '日韓泰新美歐實體加碼 (+4%)',
          rate: 4,
          isUnlimited: false,
          capAmount: 500,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期結帳後入帳 (現金積點)',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
    {
      id: 'card_obank_debit',
      name: '王道 簽帳金融卡',
      themeId: 'mint',
      cycleType: 'calendar_month',
      statementDay: 1,
      rules: [
        {
          id: 't_obank_1',
          name: '國內外一般消費基本回饋',
          rate: 1,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'next_statement',
          customPayoutLabel: '次月入帳至存款帳戶',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_obank_2',
          name: '指定行動支付滿300登錄加碼 (+5%)',
          rate: 5,
          isUnlimited: false,
          capAmount: 1200,
          roundingMode: 'floor',
          payoutType: 'next_next_statement',
          customPayoutLabel: '消費後次次月底前入帳',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_obank_3',
          name: '海外消費登錄加碼 (+5%)',
          rate: 5,
          isUnlimited: false,
          capAmount: 1500,
          roundingMode: 'floor',
          payoutType: 'next_next_statement',
          customPayoutLabel: '消費後次次月底前入帳',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
    {
      id: 'card_feib_happy',
      name: '遠東 快樂卡',
      themeId: 'strawberry',
      cycleType: 'calendar_month',
      statementDay: 1,
      rules: [
        {
          id: 't_feib_1',
          name: '一般消費點數換算 (約0.5%)',
          rate: 0.5,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '當期結帳後入帳',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_feib_2',
          name: '指定百貨/網購/藥妝/LINE Pay (登錄5%)',
          rate: 5,
          isUnlimited: false,
          capAmount: 300,
          roundingMode: 'floor',
          payoutType: 'next_statement',
          customPayoutLabel: '次期/次次期帳單折抵',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_feib_3',
          name: '悠遊卡自動加值 (登錄5%)',
          rate: 5,
          isUnlimited: false,
          capAmount: 50,
          roundingMode: 'floor',
          payoutType: 'next_statement',
          customPayoutLabel: '次期帳單折抵',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
    {
      id: 'card_sc_world',
      name: '渣打 世界卡 (Beyond/優先理財)',
      themeId: 'blueberry',
      cycleType: 'custom_statement_day',
      statementDay: 15,
      rules: [
        {
          id: 't_sc_1',
          name: '一般消費基本回饋 (1%)',
          rate: 1,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'next_statement',
          customPayoutLabel: '次期帳單折抵',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_sc_2',
          name: '國內餐飲加碼 (+4%，季上限1萬)',
          rate: 4,
          isUnlimited: false,
          capAmount: 10000,
          roundingMode: 'floor',
          payoutType: 'next_next_statement',
          customPayoutLabel: '季末次月月底前入帳',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
        {
          id: 't_sc_3',
          name: '國外一般加碼 (+2%，季上限1萬)',
          rate: 2,
          isUnlimited: false,
          capAmount: 10000,
          roundingMode: 'floor',
          payoutType: 'next_next_statement',
          customPayoutLabel: '季末次月月底前入帳',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
    {
      id: 'card_sc_linebank',
      name: '渣打 LINE Bank 聯名世界卡',
      themeId: 'matcha',
      cycleType: 'calendar_month',
      statementDay: 1,
      rules: [
        {
          id: 't_sclb_1',
          name: '國內外一般消費/保費 (1%無上限)',
          rate: 1,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'next_statement',
          customPayoutLabel: '次月10號前入帳 (滿200點手動折抵)',
          customPayoutDate: '',
          isDefaultChecked: true,
        },
        {
          id: 't_sclb_2',
          name: '單筆滿千3期0利率 (無回饋)',
          rate: 0,
          isUnlimited: true,
          capAmount: null,
          roundingMode: 'floor',
          payoutType: 'current_statement',
          customPayoutLabel: '無回饋',
          customPayoutDate: '',
          isDefaultChecked: false,
        },
      ],
    },
  ];

  return {
    version: BACKUP_SCHEMA_VERSION,
    cards,
    transactions: [],
  };
}

export let lastAutoPrunedCount = 0;

export function loadAppData(now = new Date()) {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (!raw) {
      const sample = createSampleData();
      if (typeof localStorage !== 'undefined') saveAppData(sample);
      lastAutoPrunedCount = 0;
      return sample;
    }
    const normalized = normalizeData(JSON.parse(raw));
    const { data, prunedCount } = pruneExpiredTransactions(normalized, now);
    lastAutoPrunedCount = prunedCount;
    if (prunedCount > 0 && typeof localStorage !== 'undefined') {
      saveAppData(data);
    }
    return data;
  } catch {
    lastAutoPrunedCount = 0;
    return createSampleData();
  }
}

export function saveAppData(data) {
  const payload = {
    version: BACKUP_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    cards: data.cards || [],
    transactions: data.transactions || [],
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function normalizeRule(r) {
  const hasLimitField = Object.prototype.hasOwnProperty.call(r, 'limit');
  const isUnlimited = hasLimitField
    ? r.limit === null || r.limit === undefined || r.limit === ''
    : Boolean(r.isUnlimited);
  const rawCap = hasLimitField ? r.limit : r.capAmount;
  const payoutLabelRaw = r.customPayoutLabel || r.payoutTiming || '';
  const inferredPayoutType = r.payoutType || inferPayoutTypeFromText(payoutLabelRaw);

  return {
    id: String(r.id || generateId('rule')),
    name: String(r.name || '未命名規則'),
    rate: Math.max(0, Number(r.rate) || 0),
    isUnlimited,
    capAmount: isUnlimited ? null : Math.max(0, Number(rawCap) || 0),
    roundingMode: r.roundingMode === 'round' ? 'round' : 'floor',
    payoutType: ['current_statement', 'next_statement', 'next_next_statement', 'custom_date'].includes(
      inferredPayoutType
    )
      ? inferredPayoutType
      : 'current_statement',
    customPayoutLabel: String(payoutLabelRaw || ''),
    customPayoutDate: String(r.customPayoutDate || ''),
    isDefaultChecked: Object.prototype.hasOwnProperty.call(r, 'isDefault')
      ? Boolean(r.isDefault)
      : Boolean(r.isDefaultChecked),
  };
}

function normalizeCard(c, idx = 0) {
  if (!c || typeof c !== 'object' || !c.name) {
    throw new Error('卡片資料欄位不完整');
  }
  const rawRules = Array.isArray(c.rules) ? c.rules : Array.isArray(c.tiers) ? c.tiers : [];
  const rawCycleType = c.cycleType;
  const cycleType =
    rawCycleType === 'custom_statement_day' || rawCycleType === 'billing'
      ? 'custom_statement_day'
      : 'calendar_month';
  const rawDay = c.statementDay ?? c.billingDay ?? 1;
  const defaultTheme = MACARON_THEMES[idx % MACARON_THEMES.length].id;

  return {
    id: String(c.id || generateId('card')),
    name: String(c.name),
    themeId: String(c.themeId || defaultTheme),
    cycleType,
    statementDay: Math.min(31, Math.max(1, Number(rawDay) || 1)),
    rules: rawRules.map(normalizeRule),
  };
}

export function normalizeData(raw) {
  if (Array.isArray(raw)) {
    const cards = raw.map((c, idx) => normalizeCard(c, idx));
    return {
      version: BACKUP_SCHEMA_VERSION,
      cards,
      transactions: [],
      isCardsOnly: true,
    };
  }

  if (!raw || typeof raw !== 'object') {
    throw new Error('JSON 格式不正確');
  }
  if (!Array.isArray(raw.cards)) {
    throw new Error('缺少 cards 資料陣列');
  }

  const cards = raw.cards.map((c, idx) => normalizeCard(c, idx));
  const cardIds = new Set(cards.map((c) => c.id));
  const rawTxs = Array.isArray(raw.transactions) ? raw.transactions : [];

  const transactions = rawTxs
    .filter((t) => t && typeof t === 'object' && cardIds.has(String(t.cardId)))
    .map((t) => {
      const creditedRules = {};
      if (t.creditedRules && typeof t.creditedRules === 'object') {
        for (const [k, v] of Object.entries(t.creditedRules)) {
          creditedRules[String(k)] = Boolean(v);
        }
      }
      return {
        id: String(t.id || generateId('tx')),
        cardId: String(t.cardId),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(t.date || '')) ? String(t.date) : '',
        amount: Math.max(0, Number(t.amount) || 0),
        note: String(t.note || ''),
        ruleIds: Array.isArray(t.ruleIds) ? t.ruleIds.map(String) : [],
        creditedRules,
        createdAt: String(t.createdAt || new Date().toISOString()),
      };
    });

  return {
    version: BACKUP_SCHEMA_VERSION,
    cards,
    transactions,
    isCardsOnly: !Array.isArray(raw.transactions),
  };
}

export function mergeCardRulesData(existingData, importedData) {
  const existingMap = new Map((existingData.cards || []).map((c) => [c.id, c]));
  for (const incoming of importedData.cards || []) {
    existingMap.set(incoming.id, incoming);
  }
  return {
    version: BACKUP_SCHEMA_VERSION,
    cards: Array.from(existingMap.values()),
    transactions: existingData.transactions || [],
  };
}

export function restoreTransactionsOnlyData(existingData, importedData) {
  const currentCards = existingData.cards || [];
  const currentCardMap = new Map(currentCards.map((c) => [c.id, c]));
  const importedCardNameMap = new Map(
    (importedData.cards || []).map((c) => [c.id, c.name])
  );
  const currentCardByName = new Map(currentCards.map((c) => [c.name, c]));

  const txMap = new Map((existingData.transactions || []).map((t) => [t.id, t]));
  let restoredCount = 0;

  for (const tx of importedData.transactions || []) {
    let targetCard = currentCardMap.get(tx.cardId);
    if (!targetCard) {
      const oldCardName = importedCardNameMap.get(tx.cardId);
      if (oldCardName) targetCard = currentCardByName.get(oldCardName);
    }
    if (!targetCard) continue;

    const validRuleIds = new Set(targetCard.rules.map((r) => r.id));
    const mappedRuleIds = (tx.ruleIds || []).filter((rId) => validRuleIds.has(rId));
    const mappedCredited = {};
    if (tx.creditedRules && typeof tx.creditedRules === 'object') {
      for (const rId of mappedRuleIds) {
        if (tx.creditedRules[rId]) mappedCredited[rId] = true;
      }
    }

    txMap.set(tx.id, {
      ...tx,
      cardId: targetCard.id,
      ruleIds: mappedRuleIds,
      creditedRules: mappedCredited,
    });
    restoredCount += 1;
  }

  return {
    data: {
      version: BACKUP_SCHEMA_VERSION,
      cards: currentCards,
      transactions: Array.from(txMap.values()),
    },
    restoredCount,
  };
}

export function buildExportJson(data) {
  return JSON.stringify(
    {
      app: 'personal-credit-card-rewards-tracker',
      version: BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      cards: data.cards,
      transactions: data.transactions,
    },
    null,
    2
  );
}

/* ==================== LIGHTWEIGHT MACARON EXCEL EXPORT & IMPORT ==================== */

function xmlEscape(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function payoutTypeToExcelLabel(payoutType) {
  if (payoutType === 'next_statement') return '次期帳單折抵';
  if (payoutType === 'next_next_statement') return '次次期帳單折抵';
  return '當期帳單折抵';
}

/**
 * 產生原生 Excel 2003 XML (.xls) 檔案：無需外部肥大套件，開啟即呈現金黃粉紅馬卡龍配色、多工作表與自動加總公式
 */
export function buildMacaronExcelXml(data) {
  const cards = data.cards || [];
  const transactions = [...(data.transactions || [])].sort((a, b) => a.date.localeCompare(b.date));
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const allResults = computeAllTransactionResults(cards, transactions);

  const flatRows = [];
  for (const tx of transactions) {
    const card = cardMap.get(tx.cardId);
    if (!card) continue;
    const cycleInfo = getCycleRangeForDate(card, tx.date);
    const res = allResults[tx.id];
    const breakdowns = res ? res.ruleBreakdowns : [];

    if (breakdowns.length === 0) {
      flatRows.push({
        date: tx.date,
        cycleLabel: `${cycleInfo.cycleKey}期`,
        cardName: card.name,
        note: tx.note || '一般刷卡消費',
        amount: Number(tx.amount) || 0,
        ruleName: '無回饋規則',
        rate: 0,
        awarded: 0,
        payoutPeriod: '當期帳單折抵',
        payoutYM: cycleInfo.cycleKey,
        countdown: `${cycleInfo.cycleKey} 入帳`,
        isCredited: false,
      });
    } else {
      for (const rb of breakdowns) {
        flatRows.push({
          date: tx.date,
          cycleLabel: `${cycleInfo.cycleKey}期`,
          cardName: card.name,
          note: tx.note || '一般刷卡消費',
          amount: Number(tx.amount) || 0,
          ruleName: rb.ruleName,
          rate: Number(rb.rate) || 0,
          awarded: Number(rb.awarded) || 0,
          payoutPeriod: payoutTypeToExcelLabel(rb.payoutType),
          payoutYM: rb.payoutYM || cycleInfo.cycleKey,
          countdown: rb.isCredited ? '✓ 已入帳完成' : rb.dynamicCountdown,
          isCredited: Boolean(rb.isCredited),
        });
      }
    }
  }

  const totalSpend = flatRows.reduce((s, r) => s + r.amount, 0);
  const totalAwarded = flatRows.reduce((s, r) => s + r.awarded, 0);
  const creditedCount = flatRows.filter((r) => r.isCredited).length;

  const txRowsXml = flatRows
    .map((item, idx) => {
      const rowStyle = idx % 2 === 1 ? 'sPinkAlt' : 'sWhite';
      const statusStyle = item.isCredited ? 'sCredited' : 'sUncredited';
      return `<Row ss:Height="22">
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String">${xmlEscape(item.date)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String">${xmlEscape(item.cycleLabel)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}"><Data ss:Type="String">${xmlEscape(item.cardName)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}"><Data ss:Type="String">${xmlEscape(item.note)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}Num"><Data ss:Type="Number">${item.amount}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}"><Data ss:Type="String">${xmlEscape(item.ruleName)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}Pct"><Data ss:Type="Number">${(item.rate / 100).toFixed(4)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}Num" ss:Formula="=ROUNDDOWN(RC[-3]*RC[-1],0)"><Data ss:Type="Number">${item.awarded}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String">${xmlEscape(item.payoutPeriod)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String">${xmlEscape(item.payoutYM)}</Data></Cell>
        <Cell ss:StyleID="${statusStyle}"><Data ss:Type="String">${xmlEscape(item.countdown)}</Data></Cell>
        <Cell ss:StyleID="${statusStyle}"><Data ss:Type="String">${item.isCredited ? '已入帳' : '未入帳'}</Data></Cell>
      </Row>`;
    })
    .join('\n');

  // Blank input rows for desktop entry
  const blankRowsXml = Array.from({ length: 40 })
    .map((_, i) => {
      const idx = flatRows.length + i;
      const rowStyle = idx % 2 === 1 ? 'sPinkAlt' : 'sWhite';
      return `<Row ss:Height="22">
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String"></Data></Cell>
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String"></Data></Cell>
        <Cell ss:StyleID="${rowStyle}"><Data ss:Type="String"></Data></Cell>
        <Cell ss:StyleID="${rowStyle}"><Data ss:Type="String"></Data></Cell>
        <Cell ss:StyleID="${rowStyle}Num"><Data ss:Type="String"></Data></Cell>
        <Cell ss:StyleID="${rowStyle}"><Data ss:Type="String"></Data></Cell>
        <Cell ss:StyleID="${rowStyle}Pct"><Data ss:Type="String"></Data></Cell>
        <Cell ss:StyleID="${rowStyle}Num" ss:Formula="=IF(OR(RC[-3]=&quot;&quot;,RC[-1]=&quot;&quot;),0,ROUNDDOWN(RC[-3]*RC[-1],0))"><Data ss:Type="Number">0</Data></Cell>
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String"></Data></Cell>
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String"></Data></Cell>
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String"></Data></Cell>
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String"></Data></Cell>
      </Row>`;
    })
    .join('\n');

  const dashRowsXml = cards
    .map((card, idx) => {
      const rowStyle = idx % 2 === 1 ? 'sPinkAlt' : 'sWhite';
      const cRows = flatRows.filter((x) => x.cardName === card.name);
      const cSpend = cRows.reduce((s, x) => s + x.amount, 0);
      const cCredited = cRows.filter((x) => x.isCredited).reduce((s, x) => s + x.awarded, 0);
      const cUncredited = cRows.filter((x) => !x.isCredited).reduce((s, x) => s + x.awarded, 0);
      return `<Row ss:Height="22">
        <Cell ss:StyleID="${rowStyle}Bold"><Data ss:Type="String">${xmlEscape(card.name)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}Num"><Data ss:Type="Number">${cSpend}</Data></Cell>
        <Cell ss:StyleID="sCreditedNum"><Data ss:Type="Number">${cCredited}</Data></Cell>
        <Cell ss:StyleID="sUncreditedNum"><Data ss:Type="Number">${cUncredited}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}NumBold"><Data ss:Type="Number">${cCredited + cUncredited}</Data></Cell>
      </Row>`;
    })
    .join('\n');

  const cardListRowsXml = cards
    .map((card, idx) => {
      const rowStyle = idx % 2 === 1 ? 'sPinkAlt' : 'sWhite';
      const cycleDesc = card.cycleType === 'custom_statement_day' ? `每月${card.statementDay}日結帳` : '日曆月';
      const ruleNames = card.rules.map((x) => `${x.name} (${x.rate}%)`).join(' / ');
      const rates = card.rules.map((x) => `${x.rate}%`).join(' / ');
      const caps = card.rules.map((x) => (x.isUnlimited ? '無上限' : `${x.capAmount}`)).join(' / ');
      const spendCaps = card.rules
        .map((x) => (x.isUnlimited ? '無上限' : `${calculateRuleCapSpend(x)}`))
        .join(' / ');
      const payouts = Array.from(new Set(card.rules.map((x) => payoutTypeToExcelLabel(x.payoutType)))).join(' / ');

      return `<Row ss:Height="24">
        <Cell ss:StyleID="${rowStyle}Bold"><Data ss:Type="String">${xmlEscape(card.name)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String">${xmlEscape(cycleDesc)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}"><Data ss:Type="String">${xmlEscape(ruleNames)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String">${xmlEscape(rates)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}"><Data ss:Type="String">${xmlEscape(caps)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}"><Data ss:Type="String">${xmlEscape(spendCaps)}</Data></Cell>
        <Cell ss:StyleID="${rowStyle}Center"><Data ss:Type="String">${xmlEscape(payouts)}</Data></Cell>
      </Row>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Font ss:FontName="Microsoft JhengHei" ss:Size="10" ss:Color="#3A322F"/>
  </Style>
  <Style ss:ID="sBanner">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
   <Font ss:FontName="Microsoft JhengHei" ss:Size="13" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#E89CA8" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sNote">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
   <Font ss:FontName="Microsoft JhengHei" ss:Size="9" ss:Color="#6E635E"/>
   <Interior ss:Color="#FDFBF7" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sHeader">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:FontName="Microsoft JhengHei" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#D47E8D" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/>
   </Borders>
  </Style>
  <Style ss:ID="sWhite">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
   <Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/></Borders>
  </Style>
  <Style ss:ID="sWhiteBold" ss:Parent="sWhite"><Font ss:FontName="Microsoft JhengHei" ss:Size="10" ss:Bold="1" ss:Color="#3A322F"/></Style>
  <Style ss:ID="sWhiteCenter" ss:Parent="sWhite"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/></Style>
  <Style ss:ID="sWhiteNum" ss:Parent="sWhite"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><NumberFormat ss:Format="#,##0"/></Style>
  <Style ss:ID="sWhiteNumBold" ss:Parent="sWhiteNum"><Font ss:FontName="Microsoft JhengHei" ss:Size="10" ss:Bold="1" ss:Color="#3A322F"/></Style>
  <Style ss:ID="sWhitePct" ss:Parent="sWhite"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><NumberFormat ss:Format="0.0%"/></Style>

  <Style ss:ID="sPinkAlt">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/>
   <Interior ss:Color="#FDF4F6" ss:Pattern="Solid"/>
   <Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/></Borders>
  </Style>
  <Style ss:ID="sPinkAltBold" ss:Parent="sPinkAlt"><Font ss:FontName="Microsoft JhengHei" ss:Size="10" ss:Bold="1" ss:Color="#3A322F"/></Style>
  <Style ss:ID="sPinkAltCenter" ss:Parent="sPinkAlt"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/></Style>
  <Style ss:ID="sPinkAltNum" ss:Parent="sPinkAlt"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><NumberFormat ss:Format="#,##0"/></Style>
  <Style ss:ID="sPinkAltNumBold" ss:Parent="sPinkAltNum"><Font ss:FontName="Microsoft JhengHei" ss:Size="10" ss:Bold="1" ss:Color="#3A322F"/></Style>
  <Style ss:ID="sPinkAltPct" ss:Parent="sPinkAlt"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><NumberFormat ss:Format="0.0%"/></Style>

  <Style ss:ID="sCredited">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Microsoft JhengHei" ss:Size="10" ss:Bold="1" ss:Color="#3E597D"/>
   <Interior ss:Color="#E8F0FA" ss:Pattern="Solid"/>
   <Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/></Borders>
  </Style>
  <Style ss:ID="sCreditedNum" ss:Parent="sCredited"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><NumberFormat ss:Format="#,##0"/></Style>

  <Style ss:ID="sUncredited">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Microsoft JhengHei" ss:Size="10" ss:Bold="1" ss:Color="#994F5A"/>
   <Interior ss:Color="#FCE2E6" ss:Pattern="Solid"/>
   <Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/></Borders>
  </Style>
  <Style ss:ID="sUncreditedNum" ss:Parent="sUncredited"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><NumberFormat ss:Format="#,##0"/></Style>

  <Style ss:ID="sTotal">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Microsoft JhengHei" ss:Size="10" ss:Bold="1" ss:Color="#3A322F"/>
   <Interior ss:Color="#FDF0E4" ss:Pattern="Solid"/>
   <Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#E89CA8"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#E89CA8"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2DCD7"/></Borders>
  </Style>
  <Style ss:ID="sTotalNum" ss:Parent="sTotal"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><NumberFormat ss:Format="#,##0"/></Style>
 </Styles>

 <Worksheet ss:Name="消費與回饋明細">
  <Table>
   <Column ss:Width="85"/><Column ss:Width="90"/><Column ss:Width="150"/><Column ss:Width="190"/>
   <Column ss:Width="90"/><Column ss:Width="190"/><Column ss:Width="65"/><Column ss:Width="90"/>
   <Column ss:Width="100"/><Column ss:Width="90"/><Column ss:Width="125"/><Column ss:Width="75"/>
   <Row ss:Height="28"><Cell ss:MergeAcross="11" ss:StyleID="sBanner"><Data ss:Type="String">卡利追蹤 · 個人信用卡消費與回饋留存總表（馬卡龍粉彩版）</Data></Cell></Row>
   <Row ss:Height="20"><Cell ss:MergeAcross="11" ss:StyleID="sNote"><Data ss:Type="String">說明：由「卡利追蹤」App 匯出；電腦補打紀錄或切換「未入帳 / 已入帳」後另存，可直接匯回手機同步。</Data></Cell></Row>
   <Row ss:Height="25">
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">消費日期</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">歸屬帳單週期</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">信用卡名稱</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">消費項目 / 商家備註</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">消費金額 (元)</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">適用回饋規則</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">回饋率</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">獲得回饋 (元)</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">入帳期別</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">預計入帳年月</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">動態入帳進度</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">是否已入帳</Data></Cell>
   </Row>
   ${txRowsXml}
   ${blankRowsXml}
   <Row ss:Height="24">
    <Cell ss:StyleID="sTotal"><Data ss:Type="String">合計</Data></Cell>
    <Cell ss:StyleID="sTotal"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="sTotal"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="sTotal"><Data ss:Type="String">${flatRows.length} 筆明細</Data></Cell>
    <Cell ss:StyleID="sTotalNum"><Data ss:Type="Number">${totalSpend}</Data></Cell>
    <Cell ss:StyleID="sTotal"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="sTotal"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="sTotalNum"><Data ss:Type="Number">${totalAwarded}</Data></Cell>
    <Cell ss:StyleID="sTotal"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="sTotal"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="sTotal"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="sTotal"><Data ss:Type="String">已入帳 ${creditedCount} 筆</Data></Cell>
   </Row>
  </Table>
 </Worksheet>

 <Worksheet ss:Name="回饋入帳追蹤總覽">
  <Table>
   <Column ss:Width="170"/><Column ss:Width="105"/><Column ss:Width="105"/><Column ss:Width="105"/><Column ss:Width="110"/>
   <Row ss:Height="28"><Cell ss:MergeAcross="4" ss:StyleID="sBanner"><Data ss:Type="String">各信用卡回饋入帳進度與金額追蹤表</Data></Cell></Row>
   <Row ss:Height="25">
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">信用卡名稱</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">累積明細金額</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">已入帳回饋 (元)</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">待入帳回饋 (元)</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">總回饋合計 (元)</Data></Cell>
   </Row>
   ${dashRowsXml}
  </Table>
 </Worksheet>

 <Worksheet ss:Name="信用卡與規則清單">
  <Table>
   <Column ss:Width="160"/><Column ss:Width="95"/><Column ss:Width="260"/><Column ss:Width="95"/><Column ss:Width="120"/><Column ss:Width="120"/><Column ss:Width="110"/>
   <Row ss:Height="28"><Cell ss:MergeAcross="6" ss:StyleID="sBanner"><Data ss:Type="String">我的信用卡與多層次回饋規則設定表（與 App 同步）</Data></Cell></Row>
   <Row ss:Height="25">
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">信用卡名稱</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">結帳週期說明</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">回饋規則名稱</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">回饋比例</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">回饋上限 (元)</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">封頂可刷金額 (元)</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">預設入帳時間</Data></Cell>
   </Row>
   ${cardListRowsXml}
  </Table>
 </Worksheet>
</Workbook>`;
}

function normalizeDateText(raw) {
  const str = String(raw || '').trim().replace(/\//g, '-');
  const m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad2(Number(m[2]))}-${pad2(Number(m[3]))}`;
  return '';
}

function parseRowsFromXmlOrCsv(text) {
  const trimmed = String(text || '').trim();
  if (trimmed.startsWith('<?xml') || trimmed.includes('<Workbook')) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, 'text/xml');
    const ws = doc.querySelector('Worksheet');
    if (!ws) throw new Error('XML 檔案中找不到工作表');
    const rowNodes = Array.from(ws.querySelectorAll('Row'));
    return rowNodes.map((rowNode) => {
      const cells = [];
      let colIdx = 0;
      for (const cellNode of Array.from(rowNode.querySelectorAll('Cell'))) {
        const explicitIdx = cellNode.getAttribute('ss:Index');
        if (explicitIdx) colIdx = Number(explicitIdx) - 1;
        const dataNode = cellNode.querySelector('Data');
        cells[colIdx] = dataNode ? dataNode.textContent : '';
        colIdx += 1;
      }
      return cells;
    });
  }

  // Fallback CSV / TSV parser
  const lines = trimmed.split(/\r?\n/);
  return lines.map((line) => {
    const sep = line.includes('\t') ? '\t' : ',';
    return line.split(sep).map((v) => v.replace(/^"|"$/g, '').trim());
  });
}

/**
 * 匯入由 App 匯出的 Excel (.xls) 或另存的 CSV 檔案，同步新增消費與「已入帳 / 未入帳」狀態
 */
export function importTransactionsFromExcelText(rawText, existingData) {
  const rows = parseRowsFromXmlOrCsv(rawText);
  const cards = existingData.cards || [];
  const cardByName = new Map(cards.map((c) => [c.name.trim(), c]));

  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(10, rows.length); i++) {
    const rowStr = rows[i].map((v) => String(v || '').trim());
    if (rowStr.includes('消費日期') && rowStr.includes('信用卡名稱')) {
      headerRowIdx = i;
      break;
    }
  }
  if (headerRowIdx === -1) {
    throw new Error('找不到「消費日期」與「信用卡名稱」標題列，請確認匯入檔案格式（建議匯入 .xls 或另存為 CSV UTF-8）');
  }

  const headers = rows[headerRowIdx].map((v) => String(v || '').trim());
  const colDate = headers.indexOf('消費日期');
  const colCard = headers.indexOf('信用卡名稱');
  const colNote = headers.findIndex((h) => h.includes('消費項目') || h.includes('備註'));
  const colAmt = headers.findIndex((h) => h.includes('消費金額'));
  const colRule = headers.findIndex((h) => h.includes('適用回饋規則'));
  const colRate = headers.findIndex((h) => h.includes('回饋率'));
  const colStatus = headers.findIndex((h) => h.includes('是否已入帳') || h.includes('是否入帳'));

  const groupedTxMap = new Map();
  let skippedCardCount = 0;

  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;
    if (String(row[0] || '').trim() === '合計') break;

    const dateStr = normalizeDateText(row[colDate]);
    const cardName = String(row[colCard] || '').trim();
    const amount = Math.round(Number(String(row[colAmt] || '').replace(/,/g, '')) || 0);
    if (!dateStr || !cardName || amount <= 0) continue;

    const card = cardByName.get(cardName);
    if (!card) {
      skippedCardCount += 1;
      continue;
    }

    const note = colNote >= 0 ? String(row[colNote] || '').trim() : '';
    const ruleText = colRule >= 0 ? String(row[colRule] || '').trim() : '';
    const rateRawStr = colRate >= 0 ? String(row[colRate] || '').replace('%', '').trim() : '';
    const rawRate = rateRawStr ? Number(rateRawStr) : NaN;
    const ratePct = Number.isFinite(rawRate) ? (rawRate <= 1 && !String(row[colRate] || '').includes('%') ? rawRate * 100 : rawRate) : NaN;
    const statusVal = colStatus >= 0 ? String(row[colStatus] || '').trim() : '';
    const isCredited = statusVal === '已入帳' || statusVal === '✓';

    let matchedRule = null;
    if (ruleText && ruleText !== '無回饋規則') {
      matchedRule =
        card.rules.find((rl) => rl.name.trim() === ruleText) ||
        card.rules.find((rl) => ruleText.includes(rl.name.trim()) || rl.name.trim().includes(ruleText));
    }
    if (!matchedRule && Number.isFinite(ratePct) && ratePct > 0) {
      matchedRule = card.rules.find((rl) => Math.abs(Number(rl.rate) - ratePct) < 0.05);
    }

    const groupKey = `${dateStr}::${card.id}::${note}::${amount}`;
    if (!groupedTxMap.has(groupKey)) {
      groupedTxMap.set(groupKey, {
        id: generateId('tx'),
        cardId: card.id,
        date: dateStr,
        amount,
        note,
        ruleIds: [],
        creditedRules: {},
        createdAt: new Date().toISOString(),
      });
    }
    const txObj = groupedTxMap.get(groupKey);
    if (matchedRule) {
      if (!txObj.ruleIds.includes(matchedRule.id)) {
        txObj.ruleIds.push(matchedRule.id);
      }
      if (isCredited) {
        txObj.creditedRules[matchedRule.id] = true;
      }
    }
  }

  const existingByKey = new Map();
  for (const tx of existingData.transactions || []) {
    const key = `${tx.date}::${tx.cardId}::${(tx.note || '').trim()}::${tx.amount}`;
    existingByKey.set(key, tx);
  }

  const mergedMap = new Map((existingData.transactions || []).map((t) => [t.id, t]));
  let importedCount = 0;

  for (const [key, incoming] of groupedTxMap.entries()) {
    const existing = existingByKey.get(key);
    if (existing) {
      const combinedRules = Array.from(new Set([...(existing.ruleIds || []), ...incoming.ruleIds]));
      const combinedCredited = { ...(existing.creditedRules || {}), ...incoming.creditedRules };
      mergedMap.set(existing.id, {
        ...existing,
        ruleIds: combinedRules.length > 0 ? combinedRules : existing.ruleIds,
        creditedRules: combinedCredited,
      });
    } else {
      if (incoming.ruleIds.length === 0) {
        incoming.ruleIds =
          cards
            .find((c) => c.id === incoming.cardId)
            ?.rules.filter((r) => r.isDefaultChecked)
            .map((r) => r.id) || [];
      }
      mergedMap.set(incoming.id, incoming);
    }
    importedCount += 1;
  }

  const { data: prunedData, prunedCount } = pruneExpiredTransactions({
    version: BACKUP_SCHEMA_VERSION,
    cards,
    transactions: Array.from(mergedMap.values()),
  });

  return {
    data: prunedData,
    importedCount,
    skippedCardCount,
    prunedCount,
  };
}