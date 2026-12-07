import { pad2, daysInMonth, addMonths, MACARON_THEMES } from './engine.js';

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
    .map((t) => ({
      id: String(t.id || generateId('tx')),
      cardId: String(t.cardId),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(t.date || '')) ? String(t.date) : '',
      amount: Math.max(0, Number(t.amount) || 0),
      note: String(t.note || ''),
      ruleIds: Array.isArray(t.ruleIds) ? t.ruleIds.map(String) : [],
      createdAt: String(t.createdAt || new Date().toISOString()),
    }));

  return {
    version: BACKUP_SCHEMA_VERSION,
    cards,
    transactions,
    isCardsOnly: !Array.isArray(raw.transactions),
  };
}

/**
 * 僅匯入／合併卡片與回饋規則，保留現有的消費紀錄
 */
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

/**
 * 僅還原消費紀錄，完全保留目前最新版本的卡片與回饋規則
 */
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

    txMap.set(tx.id, {
      ...tx,
      cardId: targetCard.id,
      ruleIds: mappedRuleIds,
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