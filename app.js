import {
  MACARON_THEMES,
  PAYOUT_LABELS,
  getTodayYMD,
  getCurrentMonthYM,
  addMonths,
  pad2,
  formatDisplayDate,
  getCycleRangeForDate,
  shiftCycleKey,
  calculateRuleCapSpend,
  computeCycleBreakdown,
  computeAllTransactionResults,
  previewExpenseAllocation,
  computeDashboardSummary,
  getThemeById,
} from './engine.js';
import {
  loadAppData,
  saveAppData,
  createSampleData,
  normalizeData,
  mergeCardRulesData,
  restoreTransactionsOnlyData,
  buildExportJson,
  buildMacaronExcelXml,
  importTransactionsFromExcelText,
  generateId,
  getSixMonthsCutoffYMD,
  pruneExpiredTransactions,
  lastAutoPrunedCount,
} from './storage.js';

const state = {
  data: loadAppData(),
  activeTab: 'dashboard',
  selectedMonthYM: getCurrentMonthYM(),
  // Expense modal draft state
  txEditingId: null,
  txSelectedCardId: null,
  txCheckedRuleIds: new Set(),
  // Card modal draft state
  cardEditingId: null,
  cardSelectedThemeId: 'strawberry',
  cardDraftRules: [],
  // Detail modal state
  detailCardId: null,
  detailCycleKey: null,
  detailShowAll: false,
  // Confirm / Import state
  confirmCallback: null,
  pendingImportData: null,
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(n) {
  const num = Number(n) || 0;
  return `NT$ ${num.toLocaleString('zh-TW', { maximumFractionDigits: 2 })}`;
}

function formatNum(n) {
  const num = Number(n) || 0;
  return num.toLocaleString('zh-TW', { maximumFractionDigits: 2 });
}

function formatMonthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return `${y}年${m}月`;
}

let toastTimer = null;
function showToast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3000);
}

function openModal(id) {
  const el = $(`#${id}`);
  if (el) el.hidden = false;
}

function closeModal(id) {
  const el = $(`#${id}`);
  if (el) el.hidden = true;
}

function openConfirm({ title = '請確認操作', message, confirmText = '確認執行', onConfirm }) {
  $('#confirm-modal-title').textContent = title;
  $('#confirm-modal-message').textContent = message;
  $('#btn-confirm-ok').textContent = confirmText;
  state.confirmCallback = onConfirm;
  openModal('confirm-modal');
}

function persistAndRender() {
  saveAppData(state.data);
  renderAll();
}

function getCardDisplayCycleKey(card) {
  const currentYM = getCurrentMonthYM();
  if (state.selectedMonthYM === currentYM) {
    return getCycleRangeForDate(card, getTodayYMD()).cycleKey;
  }
  return state.selectedMonthYM;
}

/**
 * 整批切換某一張卡在某個預計入帳年月的全部回饋入帳狀態
 */
function toggleBatchCreditedStatus(cardId, payoutYM) {
  const summary = computeDashboardSummary(
    state.data.cards,
    state.data.transactions,
    state.selectedMonthYM
  );
  const group = summary.payoutBatchGroups.find(
    (g) => g.cardId === cardId && g.payoutYM === payoutYM
  );
  if (!group || group.items.length === 0) return;

  const targetState = !group.isAllCredited;
  const txMap = new Map(state.data.transactions.map((t) => [t.id, t]));

  for (const item of group.items) {
    const tx = txMap.get(item.txId);
    if (!tx) continue;
    if (!tx.creditedRules || typeof tx.creditedRules !== 'object') {
      tx.creditedRules = {};
    }
    tx.creditedRules[item.ruleId] = targetState;
  }

  persistAndRender();
  showToast(
    targetState
      ? `☑ 已勾選「${group.cardName} (${payoutYM})」共 ${formatNum(group.totalAmount)} 元已入帳`
      : `☐ 已取消「${group.cardName} (${payoutYM})」已入帳勾選`
  );
}

/* ==================== RENDERING ==================== */

function renderAll() {
  $('#current-month-label').textContent = formatMonthLabel(state.selectedMonthYM);
  renderDashboard();
  renderHistory();
  renderCardsManager();
  renderSettingsStats();
  if (!$('#card-detail-modal').hidden && state.detailCardId) {
    renderCardDetailModal();
  }
}

function renderDashboard() {
  const { cards, transactions } = state.data;
  const summary = computeDashboardSummary(cards, transactions, state.selectedMonthYM);

  const totalPayout = summary.timeline.reduce((acc, b) => acc + b.total, 0);
  const segWidths = summary.timeline.map((b) =>
    totalPayout > 0 ? Math.max(b.total > 0 ? 4 : 0, (b.total / totalPayout) * 100) : 0
  );

  $('#dashboard-summary-container').innerHTML = `
    <section class="hero-summary" aria-label="本月總覽統計">
      <div class="hero-top-row">
        <span class="hero-kicker">${escapeHtml(formatMonthLabel(state.selectedMonthYM))} 刷卡與回饋統計（共 ${summary.txCount} 筆）</span>
        <span class="hero-rate-pill">平均回饋率 ${summary.effectiveRate}%</span>
      </div>

      <div class="hero-metrics-grid">
        <div class="hero-metric-box">
          <span class="hero-metric-label">本月總消費金額</span>
          <strong class="hero-metric-value">${formatMoney(summary.monthTotalSpend)}</strong>
        </div>
        <div class="hero-metric-box">
          <span class="hero-metric-label">本月累計預計獲得總回饋</span>
          <strong class="hero-metric-value is-reward">${formatMoney(summary.monthTotalReward)}</strong>
        </div>
      </div>

      <div class="timeline-card" style="margin-bottom: 10px;">
        <div class="timeline-head">
          <span class="timeline-title">本月各信用卡回饋明細</span>
          <span class="timeline-sub">共 ${summary.cardBreakdown.length} 張卡片產生消費</span>
        </div>
        ${
          summary.cardBreakdown.length > 0
            ? `<div style="display:flex; flex-direction:column; gap:7px;">
                ${summary.cardBreakdown
                  .map((cb) => {
                    const theme = getThemeById(cb.themeId);
                    const rulesText = cb.rules
                      .map((r) => `${r.name} +${formatNum(r.amount)}元`)
                      .join(' · ');
                    return `
                      <div style="background: var(--bg-page); border: 1px solid var(--border-soft); border-radius: var(--radius-sm); padding: 8px 11px; display:flex; align-items:center; justify-content:space-between; gap:10px;">
                        <div style="min-width:0;">
                          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                            <span class="tx-card-badge" style="background:${theme.bg}; color:${theme.ink};">${escapeHtml(cb.cardName)}</span>
                            <span style="font-size:0.75rem; color:var(--ink-muted);">刷 ${formatMoney(cb.spend)}</span>
                          </div>
                          ${rulesText ? `<div style="font-size:0.74rem; color:var(--ink-secondary); margin-top:3px;">${escapeHtml(rulesText)}</div>` : ''}
                        </div>
                        <strong class="num" style="font-size:0.98rem; color:var(--sage-ink); white-space:nowrap;">+${formatMoney(cb.reward)}</strong>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
            : `<div class="timeline-details" style="border-top:none; padding-top:0; margin-top:0;"><span class="timeline-detail-chip">本月尚無刷卡回饋明細</span></div>`
        }
      </div>

      <div class="timeline-card">
        <div class="timeline-head">
          <span class="timeline-title">預計入帳時間軸 / 整批打勾確認</span>
          <span class="timeline-sub">已入帳 ${formatMoney(summary.monthCreditedReward)} · 待入帳 ${formatMoney(summary.monthUncreditedReward)}</span>
        </div>
        <div class="timeline-bar" aria-hidden="true">
          <div class="timeline-seg-current" style="width:${segWidths[0]}%"></div>
          <div class="timeline-seg-next" style="width:${segWidths[1]}%"></div>
          <div class="timeline-seg-future" style="width:${segWidths[2]}%"></div>
        </div>
        <div class="timeline-buckets">
          ${summary.timeline
            .map(
              (b) => `
            <div class="timeline-bucket">
              <span class="bucket-label"><span class="bucket-dot dot-${b.key}"></span>${escapeHtml(b.title)}</span>
              <strong class="bucket-amount">${formatMoney(b.total)}</strong>
            </div>
          `
            )
            .join('')}
        </div>

        <div class="batch-credit-list">
          ${
            summary.payoutBatchGroups.length > 0
              ? summary.payoutBatchGroups
                  .map((grp) => {
                    const theme = getThemeById(grp.themeId);
                    return `
                      <button
                        type="button"
                        class="batch-credit-row ${grp.isAllCredited ? 'is-credited' : ''}"
                        data-toggle-batch-card="${escapeHtml(grp.cardId)}"
                        data-toggle-batch-ym="${escapeHtml(grp.payoutYM)}"
                        aria-pressed="${grp.isAllCredited ? 'true' : 'false'}"
                      >
                        <span class="batch-check-box" aria-hidden="true">${grp.isAllCredited ? '✓' : ''}</span>
                        <span class="batch-row-main">
                          <span class="batch-row-top">
                            <span class="tx-card-badge" style="background:${theme.bg}; color:${theme.ink};">${escapeHtml(grp.cardName)}</span>
                            <span class="batch-timing-text">${escapeHtml(grp.dynamicCountdown)}</span>
                          </span>
                          <span class="batch-row-sub">${escapeHtml(grp.payoutLabel)} · 共 ${grp.items.length} 項回饋</span>
                        </span>
                        <strong class="batch-row-amount num">${grp.isAllCredited ? '已入帳 ' : '共 '}${formatNum(grp.totalAmount)} 元</strong>
                      </button>
                    `;
                  })
                  .join('')
              : `<div class="timeline-details" style="border-top:none; padding-top:4px; margin-top:4px;"><span class="timeline-detail-chip">本月尚無預計入帳回饋</span></div>`
          }
        </div>
      </div>
    </section>
  `;

  const grid = $('#dashboard-cards-grid');
  if (cards.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <h3 class="empty-state-title">尚未新增任何信用卡</h3>
        <p class="empty-state-desc">新增您的第一張信用卡並設定多層次回饋規則，即可自動追蹤額度進度。</p>
        <button type="button" id="btn-empty-add-card" class="btn-primary">＋ 立即新增信用卡</button>
      </div>
    `;
    $('#btn-empty-add-card')?.addEventListener('click', () => openCardModal());
    return;
  }

  grid.innerHTML = cards
    .map((card) => {
      const theme = getThemeById(card.themeId);
      const cycleKey = getCardDisplayCycleKey(card);
      const cycle = computeCycleBreakdown(card, transactions, cycleKey, state.selectedMonthYM);
      const cycleBadgeText =
        card.cycleType === 'custom_statement_day'
          ? `每月${card.statementDay}日結帳 · ${cycle.cycleRange.shortLabel}`
          : `日曆月 · ${cycle.cycleRange.shortLabel}`;

      const cappedRules = cycle.ruleSummaries.filter((r) => !r.isUnlimited);
      const unlimitedRules = cycle.ruleSummaries.filter((r) => r.isUnlimited);

      return `
        <article class="macaron-card" data-open-card="${escapeHtml(card.id)}" style="background: linear-gradient(150deg, ${theme.bg} 0%, ${theme.bgStrong} 100%); color: ${theme.ink};">
          <div class="macaron-card-head">
            <div>
              <h3 class="macaron-card-title">${escapeHtml(card.name)}</h3>
              <span class="macaron-card-cycle">${escapeHtml(cycleBadgeText)}</span>
            </div>
            <div class="macaron-card-actions">
              <button type="button" class="card-mini-btn" data-quick-tx="${escapeHtml(card.id)}">＋ 記一筆</button>
              <button type="button" class="card-mini-btn" data-edit-card="${escapeHtml(card.id)}">設定</button>
            </div>
          </div>

          <div class="card-period-stats">
            <div>
              <span class="card-stat-label">本期累積刷卡金額</span>
              <strong class="card-stat-val">${formatMoney(cycle.totalSpend)}</strong>
            </div>
            <div>
              <span class="card-stat-label">本期累計預計回饋</span>
              <strong class="card-stat-val">${formatMoney(cycle.totalReward)}</strong>
            </div>
          </div>

          <div class="card-rules-section">
            ${cappedRules
              .map((r) => {
                const statusClass = r.isCappedOut
                  ? 'status-full'
                  : r.utilizationPct >= 75
                  ? 'status-warning'
                  : 'status-healthy';
                const fillClass = r.isCappedOut
                  ? 'fill-full'
                  : r.utilizationPct >= 75
                  ? 'fill-warning'
                  : 'fill-healthy';

                return `
                  <div class="capped-rule-box">
                    <div class="capped-rule-top">
                      <span class="capped-rule-name">
                        ${escapeHtml(r.name)}
                        <span class="rate-tag">${r.rate}%</span>
                        <span class="payout-mini-tag">${escapeHtml(r.payoutLabel)}</span>
                      </span>
                      <span class="remaining-spend-pill ${statusClass}">
                        ${r.isCappedOut ? '已封頂 $0' : `剩餘可刷 ${formatMoney(r.remainingSpendLimit)}`}
                      </span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill ${fillClass}" style="width: ${r.utilizationPct}%"></div>
                    </div>
                    <div class="capped-rule-meta">
                      <span>已用額度 ${formatMoney(r.usedSpendEquivalent)} / 封頂 ${formatMoney(r.capSpendLimit)}</span>
                      <span>回饋 ${formatNum(r.usedReward)} / ${formatNum(r.capAmount)} 元（${r.utilizationPct}%）</span>
                    </div>
                  </div>
                `;
              })
              .join('')}

            ${
              unlimitedRules.length > 0
                ? `<div class="unlimited-rules-row">
                    ${unlimitedRules
                      .map(
                        (r) =>
                          `<span class="unlimited-pill">${escapeHtml(r.name)} ${r.rate}% · 無上限 · 已得 ${formatNum(r.usedReward)} 元</span>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>

          <div class="card-footer-hint">
            <span>本期共 ${cycle.transactions.length} 筆消費</span>
            <span>點此查看當期明細 ›</span>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderTransactionCard(tx, card, txResult) {
  const theme = card ? getThemeById(card.themeId) : MACARON_THEMES[0];
  const cardName = card ? card.name : '已刪除卡片';
  const totalReward = txResult ? txResult.totalReward : 0;
  const breakdowns = txResult ? txResult.ruleBreakdowns : [];
  const cycleTag = txResult?.cycleKey ? `計入 ${txResult.cycleKey}期` : '';

  return `
    <article class="tx-item">
      <div class="tx-item-top">
        <div>
          <div class="tx-date-card">
            <span class="tx-date">${escapeHtml(formatDisplayDate(tx.date))}</span>
            <span class="tx-card-badge" style="background:${theme.bg}; color:${theme.ink};">${escapeHtml(cardName)}</span>
            ${cycleTag ? `<span class="payout-mini-tag">${escapeHtml(cycleTag)}</span>` : ''}
          </div>
          <div class="tx-note">${escapeHtml(tx.note || '一般刷卡消費')}</div>
        </div>
        <div class="tx-amounts">
          <div class="tx-spend">${formatMoney(tx.amount)}</div>
          <span class="tx-reward-badge">回饋 +${formatNum(totalReward)} 元</span>
        </div>
      </div>

      ${
        breakdowns.length > 0
          ? `<div class="tx-breakdowns">
              ${breakdowns
                .map(
                  (b) => `
                  <span class="tx-rule-pill ${b.isCredited ? 'is-credited' : ''} ${b.hitCapThisTx || b.alreadyCappedBefore ? 'is-capped' : ''}">
                    ${b.isCredited ? '☑ ' : ''}${escapeHtml(b.ruleName)} ${b.rate}%：+${formatNum(b.awarded)}元（${b.isCredited ? '已入帳' : escapeHtml(b.dynamicCountdown)}${b.hitCapThisTx ? '·達上限' : b.alreadyCappedBefore ? '·已滿額' : ''}）
                  </span>
                `
                )
                .join('')}
            </div>`
          : ''
      }

      <div class="tx-item-actions">
        <button type="button" class="btn-soft-pill btn-xs" data-edit-tx="${escapeHtml(tx.id)}">修改</button>
        <button type="button" class="btn-danger-soft btn-xs" data-delete-tx="${escapeHtml(tx.id)}">刪除</button>
      </div>
    </article>
  `;
}

function renderHistory() {
  const { cards, transactions } = state.data;
  const cardSelect = $('#filter-card');
  const prevVal = cardSelect.value || 'all';
  cardSelect.innerHTML =
    `<option value="all">全部信用卡</option>` +
    cards.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
  if (cards.some((c) => c.id === prevVal) || prevVal === 'all') {
    cardSelect.value = prevVal;
  }

  const filterCardId = cardSelect.value;
  const filterPeriod = $('#filter-period').value;
  const filterCredited = $('#filter-credited')?.value || 'all';
  const query = ($('#filter-search-input').value || '').trim().toLowerCase();

  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const allResults = computeAllTransactionResults(cards, transactions, getCurrentMonthYM());

  const filtered = transactions
    .filter((tx) => {
      if (filterCardId !== 'all' && tx.cardId !== filterCardId) return false;
      if (filterPeriod === 'month' && !tx.date.startsWith(state.selectedMonthYM)) return false;

      const res = allResults[tx.id];
      const bds = res?.ruleBreakdowns || [];
      if (filterCredited === 'credited') {
        if (!bds.some((b) => b.awarded > 0 && b.isCredited)) return false;
      } else if (filterCredited === 'uncredited') {
        if (!bds.some((b) => b.awarded > 0 && !b.isCredited)) return false;
      }

      if (query) {
        const cardName = (cardMap.get(tx.cardId)?.name || '').toLowerCase();
        const note = (tx.note || '').toLowerCase();
        const ruleNames = bds.map((r) => r.ruleName.toLowerCase()).join(' ');
        if (!cardName.includes(query) && !note.includes(query) && !ruleNames.includes(query)) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => (a.date === b.date ? (b.createdAt || '').localeCompare(a.createdAt || '') : b.date.localeCompare(a.date)));

  const totalSpend = filtered.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
  const totalReward = filtered.reduce((sum, tx) => sum + (allResults[tx.id]?.totalReward || 0), 0);
  const creditedReward = filtered.reduce(
    (sum, tx) =>
      sum +
      (allResults[tx.id]?.ruleBreakdowns || [])
        .filter((b) => b.isCredited)
        .reduce((s, b) => s + b.awarded, 0),
    0
  );

  $('#history-summary-strip').innerHTML = `
    <span>篩選結果：<strong>${filtered.length} 筆</strong></span>
    <span>總消費：<strong>${formatMoney(totalSpend)}</strong></span>
    <span>總回饋：<strong>${formatMoney(totalReward)}</strong>（已入帳 ${formatMoney(creditedReward)}）</span>
  `;

  const listEl = $('#history-list');
  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <h3 class="empty-state-title">沒有符合條件的消費紀錄</h3>
        <p class="empty-state-desc">可嘗試切換期間為「全部期間」或調整篩選條件。</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered
    .map((tx) => renderTransactionCard(tx, cardMap.get(tx.cardId), allResults[tx.id]))
    .join('');
}

function renderCardsManager() {
  const { cards } = state.data;
  const listEl = $('#cards-manager-list');
  if (cards.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <h3 class="empty-state-title">目前沒有信用卡</h3>
        <p class="empty-state-desc">點擊右上角「＋ 新增信用卡」開始建立您的卡片與回饋規則。</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = cards
    .map((card, idx) => {
      const theme = getThemeById(card.themeId);
      const cycleDesc =
        card.cycleType === 'custom_statement_day'
          ? `每月 ${card.statementDay} 日結帳`
          : '依日曆月（1號～月底）';
      const currentCycle = getCycleRangeForDate(card, getTodayYMD());

      return `
        <article class="manager-card-item" style="background: linear-gradient(150deg, ${theme.bg} 0%, ${theme.bgStrong} 100%); color: ${theme.ink};">
          <div class="macaron-card-head">
            <div>
              <h3 class="macaron-card-title">#${idx + 1} ${escapeHtml(card.name)}</h3>
              <span class="macaron-card-cycle">${escapeHtml(cycleDesc)} · ${escapeHtml(currentCycle.shortLabel)}</span>
            </div>
            <div class="macaron-card-actions">
              <button type="button" class="card-mini-btn" data-move-card="${escapeHtml(card.id)}" data-dir="-1" ${idx === 0 ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''} title="往前移">↑</button>
              <button type="button" class="card-mini-btn" data-move-card="${escapeHtml(card.id)}" data-dir="1" ${idx === cards.length - 1 ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''} title="往後移">↓</button>
              <button type="button" class="card-mini-btn" data-edit-card="${escapeHtml(card.id)}">編輯</button>
              <button type="button" class="card-mini-btn" data-delete-card="${escapeHtml(card.id)}">刪除</button>
            </div>
          </div>

          <div class="manager-rules-table">
            ${card.rules
              .map((r) => {
                const capSpend = calculateRuleCapSpend(r);
                const capText = r.isUnlimited
                  ? '無上限'
                  : `上限 ${formatNum(r.capAmount)} 元（封頂可刷 ${formatMoney(capSpend)}）`;
                const roundText = r.roundingMode === 'round' ? '四捨五入' : '無條件捨去';
                const payoutText =
                  r.payoutType === 'custom_date' && r.customPayoutDate
                    ? `自訂 ${formatDisplayDate(r.customPayoutDate)}`
                    : r.customPayoutLabel || PAYOUT_LABELS[r.payoutType] || '當期帳單折抵';

                return `
                  <div class="manager-rule-row">
                    <div>
                      <strong>${escapeHtml(r.name)}</strong>
                      <span class="rate-tag">${r.rate}%</span>
                      ${r.isDefaultChecked ? '<span class="payout-mini-tag">預設勾選</span>' : ''}
                    </div>
                    <div style="font-size:0.75rem; color: var(--ink-secondary);">
                      ${escapeHtml(capText)} · ${roundText} · ${escapeHtml(payoutText)}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </article>
      `;
    })
    .join('');
}

function renderSettingsStats() {
  const { cards, transactions } = state.data;
  const cutoff = formatDisplayDate(getSixMonthsCutoffYMD());
  $('#storage-stats-pill').textContent = `資料時效半年（自動保留 ${cutoff} 起之消費）｜本機已存：${cards.length} 張卡片、${transactions.length} 筆消費`;
}

/* ==================== EXPENSE MODAL & LIVE PREVIEW ==================== */

function openExpenseModal({ cardId = null, editTxId = null } = {}) {
  const { cards, transactions } = state.data;
  if (cards.length === 0) {
    showToast('請先新增至少一張信用卡');
    openCardModal();
    return;
  }

  state.txEditingId = editTxId;
  const editingTx = editTxId ? transactions.find((t) => t.id === editTxId) : null;

  if (editingTx) {
    $('#expense-modal-title').textContent = '修改刷卡消費';
    $('#btn-save-tx').textContent = '更新並重新計算';
    $('#tx-edit-id').value = editingTx.id;
    $('#tx-date').value = editingTx.date;
    $('#tx-amount').value = editingTx.amount;
    $('#tx-note').value = editingTx.note || '';
    state.txSelectedCardId = editingTx.cardId;
    state.txCheckedRuleIds = new Set(editingTx.ruleIds || []);
  } else {
    $('#expense-modal-title').textContent = '新增刷卡消費';
    $('#btn-save-tx').textContent = '儲存並計算回饋';
    $('#tx-edit-id').value = '';
    $('#tx-date').value = getTodayYMD();
    $('#tx-amount').value = '';
    $('#tx-note').value = '';
    state.txSelectedCardId =
      cardId && cards.some((c) => c.id === cardId) ? cardId : cards[0].id;
    applyDefaultCheckedRules(state.txSelectedCardId);
  }

  renderExpenseCardPills();
  renderExpenseRuleChips();
  updateExpenseLivePreview();
  openModal('expense-modal');
  if (!editingTx) {
    setTimeout(() => $('#tx-amount')?.focus(), 80);
  }
}

function applyDefaultCheckedRules(cardId) {
  const card = state.data.cards.find((c) => c.id === cardId);
  state.txCheckedRuleIds = new Set();
  if (!card) return;
  for (const r of card.rules) {
    if (r.isDefaultChecked) {
      state.txCheckedRuleIds.add(r.id);
    }
  }
  if (state.txCheckedRuleIds.size === 0 && card.rules.length > 0) {
    const basic = card.rules.find((r) => r.name.includes('基本'));
    if (basic) state.txCheckedRuleIds.add(basic.id);
  }
}

function renderExpenseCardPills() {
  const container = $('#tx-card-selector');
  container.innerHTML = state.data.cards
    .map((card) => {
      const theme = getThemeById(card.themeId);
      const selected = card.id === state.txSelectedCardId;
      return `
        <button
          type="button"
          class="card-select-pill ${selected ? 'is-selected' : ''}"
          data-select-tx-card="${escapeHtml(card.id)}"
          style="background:${theme.bg}; color:${theme.ink};"
        >
          ${escapeHtml(card.name)}
        </button>
      `;
    })
    .join('');
}

function renderExpenseRuleChips() {
  const card = state.data.cards.find((c) => c.id === state.txSelectedCardId);
  const container = $('#tx-rules-chips');
  if (!card) {
    container.innerHTML = '';
    return;
  }

  const dateVal = $('#tx-date').value || getTodayYMD();
  const cycleInfo = getCycleRangeForDate(card, dateVal);
  $('#tx-cycle-hint').textContent = `計入週期：${cycleInfo.cycleKey}期（${cycleInfo.shortLabel}）`;

  const otherTxs = state.data.transactions.filter((t) => t.id !== state.txEditingId);
  const cycleBefore = computeCycleBreakdown(card, otherTxs, cycleInfo.cycleKey, getCurrentMonthYM());
  const summaryMap = new Map(cycleBefore.ruleSummaries.map((s) => [s.ruleId, s]));

  if (card.rules.length === 0) {
    container.innerHTML = '<p class="field-hint">此卡片尚未設定回饋規則</p>';
    return;
  }

  container.innerHTML = card.rules
    .map((rule) => {
      const checked = state.txCheckedRuleIds.has(rule.id);
      const sum = summaryMap.get(rule.id);
      const capHint = rule.isUnlimited
        ? '無上限'
        : sum && sum.isCappedOut
        ? '本期已達上限（剩餘 $0）'
        : `剩餘可刷 ${formatMoney(sum ? sum.remainingSpendLimit : calculateRuleCapSpend(rule))}（剩餘回饋 ${formatNum(sum ? sum.remainingReward : rule.capAmount)} 元）`;

      return `
        <label class="rule-check-chip ${checked ? 'is-checked' : ''}">
          <span class="rule-check-left">
            <input
              type="checkbox"
              class="rule-check-box"
              data-toggle-rule="${escapeHtml(rule.id)}"
              ${checked ? 'checked' : ''}
            />
            <span>
              <span class="rule-check-name">${escapeHtml(rule.name)}（${rule.rate}%）</span>
              <span class="rule-check-meta" style="display:block;">${escapeHtml(capHint)}</span>
            </span>
          </span>
          <span class="payout-mini-tag">${escapeHtml(sum ? sum.payoutLabel : '當期')}</span>
        </label>
      `;
    })
    .join('');
}

function updateExpenseLivePreview() {
  const card = state.data.cards.find((c) => c.id === state.txSelectedCardId);
  const amount = Number($('#tx-amount').value) || 0;
  const dateStr = $('#tx-date').value || getTodayYMD();
  const box = $('#tx-live-preview');

  if (!card || amount <= 0 || state.txCheckedRuleIds.size === 0) {
    box.innerHTML = `
      <div class="preview-header">
        <span style="font-size:0.84rem; font-weight:700; color:var(--ink-secondary);">動態拆算試算</span>
        <span class="preview-total">NT$ 0</span>
      </div>
      <p class="field-hint">輸入金額並勾選回饋規則，系統將自動依當期剩餘上限拆算。</p>
    `;
    return;
  }

  const preview = previewExpenseAllocation(
    card,
    state.data.transactions,
    {
      date: dateStr,
      amount,
      ruleIds: Array.from(state.txCheckedRuleIds),
    },
    state.txEditingId
  );

  const cutoffYMD = getSixMonthsCutoffYMD();
  const isExpiredDate = dateStr < cutoffYMD;

  box.innerHTML = `
    <div class="preview-header">
      <span style="font-size:0.84rem; font-weight:700;">本筆預計獲得總回饋</span>
      <span class="preview-total">${formatMoney(preview.totalReward)}</span>
    </div>
    ${
      isExpiredDate
        ? `<p class="field-hint" style="color:var(--rose-ink); margin-bottom:6px;">提醒：此日期早於 ${escapeHtml(formatDisplayDate(cutoffYMD))}（已超過半年時效），下次開啟時將自動清空。</p>`
        : ''
    }
    <div class="preview-rows">
      ${preview.ruleBreakdowns
        .map(
          (b) => `
          <div class="preview-row">
            <span>
              <strong>${escapeHtml(b.ruleName)}</strong> (${b.rate}%) · ${escapeHtml(b.dynamicCountdown)}
              ${
                b.hitCapThisTx
                  ? `<span class="preview-cap-warn">觸及上限（原 ${formatNum(b.uncappedReward)} 元，僅計至封頂）</span>`
                  : b.alreadyCappedBefore
                  ? `<span class="preview-cap-warn">本期已額滿</span>`
                  : ''
              }
            </span>
            <strong class="num">+${formatNum(b.awarded)} 元</strong>
          </div>
        `
        )
        .join('')}
    </div>
  `;
}

function handleExpenseSubmit(e) {
  e.preventDefault();
  const card = state.data.cards.find((c) => c.id === state.txSelectedCardId);
  if (!card) return;

  const date = $('#tx-date').value;
  const amount = Math.round(Number($('#tx-amount').value));
  const note = $('#tx-note').value.trim();
  const ruleIds = Array.from(state.txCheckedRuleIds);

  if (!date || !Number.isFinite(amount) || amount <= 0) {
    showToast('請輸入有效的消費日期與金額');
    return;
  }

  const isEdit = Boolean(state.txEditingId);
  let savedId = state.txEditingId;

  if (isEdit) {
    const idx = state.data.transactions.findIndex((t) => t.id === state.txEditingId);
    if (idx !== -1) {
      state.data.transactions[idx] = {
        ...state.data.transactions[idx],
        cardId: card.id,
        date,
        amount,
        note,
        ruleIds,
      };
    }
  } else {
    savedId = generateId('tx');
    state.data.transactions.push({
      id: savedId,
      cardId: card.id,
      date,
      amount,
      note,
      ruleIds,
      creditedRules: {},
      createdAt: new Date().toISOString(),
    });
  }

  persistAndRender();
  closeModal('expense-modal');

  const cycleKey = getCycleRangeForDate(card, date).cycleKey;
  const breakdown = computeCycleBreakdown(card, state.data.transactions, cycleKey, getCurrentMonthYM());
  const txRes = breakdown.txResults[savedId];
  showPostSaveResult(card, txRes, isEdit);
}

function showPostSaveResult(card, txRes, isEdit) {
  if (!txRes) return;
  $('#result-modal-title').textContent = isEdit ? '消費修改完成 · 重新拆算' : '記帳成功 · 回饋拆算結果';
  $('#result-modal-body').innerHTML = `
    <div class="result-hero">
      <div style="font-size:0.82rem; color:var(--ink-secondary); margin-bottom:4px;">
        ${escapeHtml(card.name)}（計入 ${escapeHtml(txRes.cycleKey)}期） · 消費 ${formatMoney(txRes.amount)}
      </div>
      <div style="font-size:0.88rem; font-weight:700; margin-bottom:2px;">總計獲得回饋</div>
      <div class="result-total-amount">${formatMoney(txRes.totalReward)}</div>
    </div>

    <div style="font-size:0.82rem; font-weight:700; margin-bottom:8px;">各筆回饋與預計入帳年月</div>
    <div class="result-breakdown-list">
      ${
        txRes.ruleBreakdowns.length > 0
          ? txRes.ruleBreakdowns
              .map(
                (b) => `
                <div class="result-breakdown-item">
                  <div>
                    <strong>${escapeHtml(b.ruleName)}（${b.rate}%）</strong>
                    <div style="font-size:0.74rem; color:var(--ink-muted);">
                      預計入帳：${escapeHtml(b.dynamicCountdown)}（${escapeHtml(b.payoutLabel)}）
                      ${b.hitCapThisTx ? ' · 已達上限滿額' : b.alreadyCappedBefore ? ' · 本期已無額度' : ''}
                    </div>
                  </div>
                  <strong class="num" style="color:var(--sage-ink);">+${formatNum(b.awarded)} 元</strong>
                </div>
              `
              )
              .join('')
          : '<div class="result-breakdown-item"><span>未勾選任何回饋規則</span><strong>0 元</strong></div>'
      }
    </div>

    <div class="modal-footer">
      <button type="button" class="btn-primary" data-close-modal="result-modal">太棒了，完成</button>
    </div>
  `;
  openModal('result-modal');
}

/* ==================== CARD & MULTI-TIER EDITOR MODAL ==================== */

function createBlankRule(isFirst = false) {
  return {
    id: generateId('rule'),
    name: isFirst ? '國內基本回饋' : '',
    rate: isFirst ? 1.0 : 2.0,
    isUnlimited: isFirst,
    capAmount: isFirst ? null : 300,
    roundingMode: 'floor',
    payoutType: isFirst ? 'current_statement' : 'next_statement',
    customPayoutDate: '',
    isDefaultChecked: isFirst,
  };
}

function openCardModal(editCardId = null) {
  state.cardEditingId = editCardId;
  const existing = editCardId ? state.data.cards.find((c) => c.id === editCardId) : null;

  if (existing) {
    $('#card-modal-title').textContent = '編輯信用卡與回饋規則';
    $('#card-edit-id').value = existing.id;
    $('#card-name-input').value = existing.name;
    state.cardSelectedThemeId = existing.themeId || 'strawberry';
    const cycleInput = $(`input[name="card-cycle-type"][value="${existing.cycleType}"]`);
    if (cycleInput) cycleInput.checked = true;
    $('#card-statement-day').value = existing.statementDay || 15;
    state.cardDraftRules = existing.rules.map((r) => ({ ...r }));
  } else {
    $('#card-modal-title').textContent = '新增信用卡';
    $('#card-edit-id').value = '';
    $('#card-name-input').value = '';
    const nextTheme = MACARON_THEMES[state.data.cards.length % MACARON_THEMES.length];
    state.cardSelectedThemeId = nextTheme.id;
    $('input[name="card-cycle-type"][value="calendar_month"]').checked = true;
    $('#card-statement-day').value = 15;
    state.cardDraftRules = [createBlankRule(true)];
  }

  renderCardThemePicker();
  updateStatementDayVisibility();
  renderTierRulesEditor();
  openModal('card-modal');
}

function renderCardThemePicker() {
  $('#card-theme-picker').innerHTML = MACARON_THEMES.map(
    (t) => `
      <button
        type="button"
        class="theme-swatch-btn ${t.id === state.cardSelectedThemeId ? 'is-selected' : ''}"
        data-pick-theme="${t.id}"
        style="background:${t.bg}; color:${t.ink};"
      >
        <span class="swatch-dot" style="background:${t.bar};"></span>
        ${escapeHtml(t.name)}
      </button>
    `
  ).join('');
}

function updateStatementDayVisibility() {
  const cycleType = $('input[name="card-cycle-type"]:checked')?.value || 'calendar_month';
  const row = $('#statement-day-row');
  row.hidden = cycleType !== 'custom_statement_day';
  if (!row.hidden) {
    const dayVal = Math.min(31, Math.max(1, Number($('#card-statement-day').value) || 15));
    const preview = getCycleRangeForDate(
      { cycleType: 'custom_statement_day', statementDay: dayVal },
      getTodayYMD()
    );
    $('#statement-cycle-preview').textContent = `目前週期：${preview.label}`;
  }
}

function renderTierRulesEditor() {
  const container = $('#card-tiers-editor');
  container.innerHTML = state.cardDraftRules
    .map((rule, idx) => {
      const capSpend = calculateRuleCapSpend(rule);
      const capSpendDisplay =
        rule.isUnlimited
          ? '無刷卡上限'
          : capSpend !== null && capSpend > 0
          ? `封頂可刷金額：${formatMoney(capSpend)}（上限 ${formatNum(rule.capAmount)} ÷ ${rule.rate}%）`
          : '請輸入回饋比例與上限金額';

      return `
        <div class="tier-editor-card" data-tier-index="${idx}">
          <div class="tier-editor-top">
            <span class="tier-index-badge">回饋規則 #${idx + 1}</span>
            ${
              state.cardDraftRules.length > 1
                ? `<button type="button" class="tier-remove-btn" data-remove-tier="${idx}">移除規則</button>`
                : ''
            }
          </div>

          <div class="tier-grid">
            <div class="tier-full">
              <label class="field-label">規則名稱</label>
              <input type="text" class="input-control" data-tier-field="name" data-idx="${idx}" value="${escapeHtml(rule.name)}" placeholder="例如：指定網購加碼、LINE Pay 加碼" required />
            </div>

            <div>
              <label class="field-label">回饋比例（%）</label>
              <input type="number" class="input-control" data-tier-field="rate" data-idx="${idx}" step="0.1" min="0" max="100" value="${rule.rate}" required />
            </div>

            <div>
              <label class="field-label">計算方式</label>
              <select class="input-control" data-tier-field="roundingMode" data-idx="${idx}">
                <option value="floor" ${rule.roundingMode === 'floor' ? 'selected' : ''}>無條件捨去至整數</option>
                <option value="round" ${rule.roundingMode === 'round' ? 'selected' : ''}>四捨五入至整數</option>
              </select>
            </div>

            <div class="tier-full">
              <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
                <label class="field-label" style="margin:0;">回饋上限金額（元）</label>
                <label class="checkbox-inline">
                  <input type="checkbox" data-tier-field="isUnlimited" data-idx="${idx}" ${rule.isUnlimited ? 'checked' : ''} />
                  無上限
                </label>
              </div>
              <input
                type="number"
                class="input-control"
                data-tier-field="capAmount"
                data-idx="${idx}"
                min="1"
                step="1"
                placeholder="例如：300"
                value="${rule.isUnlimited ? '' : rule.capAmount ?? ''}"
                ${rule.isUnlimited ? 'disabled' : 'required'}
              />
              <span class="tier-cap-spend-pill" data-cap-spend-display="${idx}">${escapeHtml(capSpendDisplay)}</span>
            </div>

            <div class="${rule.payoutType === 'custom_date' ? '' : 'tier-full'}">
              <label class="field-label">預計入帳時間</label>
              <select class="input-control" data-tier-field="payoutType" data-idx="${idx}">
                <option value="current_statement" ${rule.payoutType === 'current_statement' ? 'selected' : ''}>當期帳單折抵</option>
                <option value="next_statement" ${rule.payoutType === 'next_statement' ? 'selected' : ''}>次期帳單折抵</option>
                <option value="next_next_statement" ${rule.payoutType === 'next_next_statement' ? 'selected' : ''}>次次期帳單折抵</option>
                <option value="custom_date" ${rule.payoutType === 'custom_date' ? 'selected' : ''}>自訂入帳月份 / 日期</option>
              </select>
            </div>

            ${
              rule.payoutType === 'custom_date'
                ? `<div>
                    <label class="field-label">指定入帳日期</label>
                    <input type="date" class="input-control" data-tier-field="customPayoutDate" data-idx="${idx}" value="${escapeHtml(rule.customPayoutDate || '')}" required />
                  </div>`
                : ''
            }

            <div class="tier-full">
              <label class="checkbox-inline">
                <input type="checkbox" data-tier-field="isDefaultChecked" data-idx="${idx}" ${rule.isDefaultChecked ? 'checked' : ''} />
                新增消費時預設自動勾選此規則（適合基本回饋）
              </label>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function handleCardSubmit(e) {
  e.preventDefault();
  const name = $('#card-name-input').value.trim();
  if (!name) {
    showToast('請輸入卡片名稱');
    return;
  }

  const cycleType = $('input[name="card-cycle-type"]:checked')?.value || 'calendar_month';
  const statementDay = Math.min(31, Math.max(1, Number($('#card-statement-day').value) || 15));

  const cleanedRules = state.cardDraftRules.map((r) => ({
    id: r.id || generateId('rule'),
    name: (r.name || '未命名規則').trim(),
    rate: Math.max(0, Number(r.rate) || 0),
    isUnlimited: Boolean(r.isUnlimited),
    capAmount: r.isUnlimited ? null : Math.max(1, Number(r.capAmount) || 0),
    roundingMode: r.roundingMode === 'round' ? 'round' : 'floor',
    payoutType: r.payoutType || 'current_statement',
    customPayoutLabel: r.payoutType === 'custom_date' ? '' : (r.customPayoutLabel || ''),
    customPayoutDate: r.payoutType === 'custom_date' ? r.customPayoutDate || '' : '',
    isDefaultChecked: Boolean(r.isDefaultChecked),
  }));

  if (state.cardEditingId) {
    const idx = state.data.cards.findIndex((c) => c.id === state.cardEditingId);
    if (idx !== -1) {
      state.data.cards[idx] = {
        ...state.data.cards[idx],
        name,
        themeId: state.cardSelectedThemeId,
        cycleType,
        statementDay,
        rules: cleanedRules,
      };
    }
    showToast(`已更新「${name}」設定`);
  } else {
    state.data.cards.push({
      id: generateId('card'),
      name,
      themeId: state.cardSelectedThemeId,
      cycleType,
      statementDay,
      rules: cleanedRules,
    });
    showToast(`已新增信用卡「${name}」`);
  }

  persistAndRender();
  closeModal('card-modal');
}

/* ==================== CARD DETAIL MODAL ==================== */

function openCardDetailModal(cardId) {
  const card = state.data.cards.find((c) => c.id === cardId);
  if (!card) return;
  state.detailCardId = cardId;
  state.detailCycleKey = getCardDisplayCycleKey(card);
  state.detailShowAll = false;
  renderCardDetailModal();
  openModal('card-detail-modal');
}

function renderCardDetailModal() {
  const card = state.data.cards.find((c) => c.id === state.detailCardId);
  if (!card) {
    closeModal('card-detail-modal');
    return;
  }

  const theme = getThemeById(card.themeId);
  const cycle = computeCycleBreakdown(
    card,
    state.data.transactions,
    state.detailCycleKey,
    getCurrentMonthYM()
  );
  const allResults = computeAllTransactionResults(
    state.data.cards,
    state.data.transactions,
    getCurrentMonthYM()
  );

  const txList = state.detailShowAll
    ? state.data.transactions
        .filter((t) => t.cardId === card.id)
        .sort((a, b) => b.date.localeCompare(a.date))
    : [...cycle.transactions].reverse();

  $('#detail-card-title').textContent = `${card.name} · 消費明細`;
  $('#card-detail-body').innerHTML = `
    <div class="detail-cycle-bar">
      <div style="display:flex; align-items:center; gap:6px;">
        <button type="button" class="icon-btn-sm" id="btn-detail-prev-cycle" aria-label="上期">‹</button>
        <span style="font-size:0.84rem; font-weight:700;">
          ${state.detailShowAll ? '全部歷史紀錄' : cycle.cycleRange.label}
        </span>
        <button type="button" class="icon-btn-sm" id="btn-detail-next-cycle" aria-label="下期">›</button>
      </div>
      <button type="button" class="btn-soft-pill btn-xs" id="btn-detail-toggle-all">
        ${state.detailShowAll ? '切回單期檢視' : '查看全部'}
      </button>
    </div>

    <div class="card-period-stats" style="background:${theme.bg}; color:${theme.ink}; margin-bottom:14px;">
      <div>
        <span class="card-stat-label">${state.detailShowAll ? '全部累積消費' : '本期累積刷卡'}</span>
        <strong class="card-stat-val">
          ${formatMoney(
            state.detailShowAll
              ? txList.reduce((s, t) => s + t.amount, 0)
              : cycle.totalSpend
          )}
        </strong>
      </div>
      <div>
        <span class="card-stat-label">${state.detailShowAll ? '全部預計回饋' : '本期累計回饋'}</span>
        <strong class="card-stat-val">
          ${formatMoney(
            state.detailShowAll
              ? txList.reduce((s, t) => s + (allResults[t.id]?.totalReward || 0), 0)
              : cycle.totalReward
          )}
        </strong>
      </div>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <span style="font-size:0.86rem; font-weight:700;">消費清單（${txList.length} 筆）</span>
      <button type="button" class="btn-primary btn-xs" id="btn-detail-add-tx">＋ 此卡記一筆</button>
    </div>

    <div class="tx-list">
      ${
        txList.length > 0
          ? txList.map((tx) => renderTransactionCard(tx, card, allResults[tx.id])).join('')
          : `<div class="empty-state">
              <h3 class="empty-state-title">此週期尚無消費紀錄</h3>
              <p class="empty-state-desc">點擊右上角「＋ 此卡記一筆」新增刷卡紀錄。</p>
            </div>`
      }
    </div>
  `;
}

/* ==================== EXCEL & JSON BACKUP EXPORT / IMPORT ==================== */

function handleExportExcel() {
  try {
    const xml = buildMacaronExcelXml(state.data);
    const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `信用卡消費與回饋留存表-${getTodayYMD()}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('已下載馬卡龍粉彩 Excel 留存表（可儲存到 Google 雲端硬碟）');
  } catch (err) {
    showToast(err.message || 'Excel 匯出失敗');
  }
}

function handleImportExcelFileChange(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const { data, importedCount, skippedCardCount, prunedCount } =
        importTransactionsFromExcelText(reader.result, state.data);
      state.data = data;
      persistAndRender();
      const extraNotes = [];
      if (skippedCardCount > 0) extraNotes.push(`${skippedCardCount} 列無對應卡片已略過`);
      if (prunedCount > 0) extraNotes.push(`${prunedCount} 筆超過半年舊紀錄已略過`);
      showToast(
        `已從 Excel 同步 ${importedCount} 筆消費與入帳狀態${extraNotes.length ? `（${extraNotes.join('、')}）` : ''}`
      );
    } catch (err) {
      showToast(`Excel 匯入失敗：${err.message || '格式不正確'}`);
    }
  };
  reader.readAsText(file, 'utf-8');
}

function handleExportJson() {
  const json = buildExportJson(state.data);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `card-rewards-backup-${getTodayYMD()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('已下載 JSON 備份檔案');
}

async function handleCopyJson() {
  const json = buildExportJson(state.data);
  try {
    await navigator.clipboard.writeText(json);
    showToast('已複製 JSON 備份內容到剪貼簿');
  } catch {
    showToast('無法存取剪貼簿，請改用下載檔案功能');
  }
}

function processImportJsonText(rawText) {
  try {
    const parsed = JSON.parse(String(rawText || ''));
    const normalized = normalizeData(parsed);
    const { data: prunedData, prunedCount } = pruneExpiredTransactions(normalized);
    state.pendingImportData = prunedData;

    const pruneNote =
      prunedCount > 0 ? `（另有 ${prunedCount} 筆超過半年之舊消費已略過）` : '';

    const restoreTxBtn = $('#btn-import-restore-txs');
    if (normalized.isCardsOnly || prunedData.transactions.length === 0) {
      restoreTxBtn.hidden = true;
      $('#import-mode-summary').textContent = `偵測到「純信用卡回饋規則」共 ${prunedData.cards.length} 張卡片。建議選擇「僅匯入／更新卡片規則」，以保留您現有的消費紀錄！`;
      $('#btn-import-overwrite-all').textContent = '完整覆蓋（清空現有消費，僅載入這組卡片）';
    } else {
      restoreTxBtn.hidden = false;
      $('#import-mode-summary').textContent = `偵測到 ${prunedData.cards.length} 張信用卡與 ${prunedData.transactions.length} 筆半年內消費紀錄${pruneNote}，請選擇匯入方式：`;
      $('#btn-import-overwrite-all').textContent = '完整覆蓋全部資料（卡片與消費）';
    }
    openModal('import-mode-modal');
  } catch (err) {
    showToast(`匯入失敗：${err.message || 'JSON 格式不正確'}`);
  }
}

function handleImportFileChange(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    processImportJsonText(reader.result);
  };
  reader.readAsText(file);
}

/* ==================== NAVIGATION & EVENTS ==================== */

function switchTab(tabName) {
  state.activeTab = tabName;
  $$('.app-view').forEach((el) => {
    el.classList.toggle('is-active', el.id === `view-${tabName}`);
  });
  $$('[data-nav]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.nav === tabName);
  });
}

function bindEvents() {
  document.addEventListener('click', (e) => {
    const navBtn = e.target.closest('[data-nav]');
    if (navBtn) {
      switchTab(navBtn.dataset.nav);
      return;
    }

    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      closeModal(closeBtn.dataset.closeModal);
      return;
    }

    if (e.target.classList.contains('modal-backdrop')) {
      e.target.hidden = true;
      return;
    }

    const batchToggleBtn = e.target.closest('[data-toggle-batch-card]');
    if (batchToggleBtn) {
      e.stopPropagation();
      toggleBatchCreditedStatus(
        batchToggleBtn.dataset.toggleBatchCard,
        batchToggleBtn.dataset.toggleBatchYm
      );
      return;
    }

    const quickTxBtn = e.target.closest('[data-quick-tx]');
    if (quickTxBtn) {
      e.stopPropagation();
      openExpenseModal({ cardId: quickTxBtn.dataset.quickTx });
      return;
    }

    const moveCardBtn = e.target.closest('[data-move-card]');
    if (moveCardBtn) {
      e.stopPropagation();
      const cardId = moveCardBtn.dataset.moveCard;
      const dir = Number(moveCardBtn.dataset.dir);
      const idx = state.data.cards.findIndex((c) => c.id === cardId);
      const targetIdx = idx + dir;
      if (idx !== -1 && targetIdx >= 0 && targetIdx < state.data.cards.length) {
        const list = state.data.cards;
        [list[idx], list[targetIdx]] = [list[targetIdx], list[idx]];
        persistAndRender();
        showToast('已更新信用卡順序');
      }
      return;
    }

    const editCardBtn = e.target.closest('[data-edit-card]');
    if (editCardBtn) {
      e.stopPropagation();
      openCardModal(editCardBtn.dataset.editCard);
      return;
    }

    const delCardBtn = e.target.closest('[data-delete-card]');
    if (delCardBtn) {
      e.stopPropagation();
      const card = state.data.cards.find((c) => c.id === delCardBtn.dataset.deleteCard);
      if (!card) return;
      const relatedCount = state.data.transactions.filter((t) => t.cardId === card.id).length;
      openConfirm({
        title: '刪除信用卡',
        message: `確定要刪除「${card.name}」嗎？${relatedCount > 0 ? `此動作也會一併移除該卡的 ${relatedCount} 筆消費紀錄。` : ''}`,
        confirmText: '確認刪除',
        onConfirm: () => {
          state.data.cards = state.data.cards.filter((c) => c.id !== card.id);
          state.data.transactions = state.data.transactions.filter((t) => t.cardId !== card.id);
          persistAndRender();
          showToast(`已刪除「${card.name}」`);
        },
      });
      return;
    }

    const openCardEl = e.target.closest('[data-open-card]');
    if (openCardEl) {
      openCardDetailModal(openCardEl.dataset.openCard);
      return;
    }

    const editTxBtn = e.target.closest('[data-edit-tx]');
    if (editTxBtn) {
      openExpenseModal({ editTxId: editTxBtn.dataset.editTx });
      return;
    }

    const delTxBtn = e.target.closest('[data-delete-tx]');
    if (delTxBtn) {
      const txId = delTxBtn.dataset.deleteTx;
      const tx = state.data.transactions.find((t) => t.id === txId);
      if (!tx) return;
      openConfirm({
        title: '刪除消費紀錄',
        message: `確定要刪除 ${formatDisplayDate(tx.date)} 的「${tx.note || '刷卡消費'}」（${formatMoney(tx.amount)}）嗎？同週期內其他消費的回饋上限將自動重新計算。`,
        confirmText: '確認刪除',
        onConfirm: () => {
          state.data.transactions = state.data.transactions.filter((t) => t.id !== txId);
          persistAndRender();
          showToast('已刪除消費並重新計算上限');
        },
      });
      return;
    }

    const txCardBtn = e.target.closest('[data-select-tx-card]');
    if (txCardBtn) {
      state.txSelectedCardId = txCardBtn.dataset.selectTxCard;
      applyDefaultCheckedRules(state.txSelectedCardId);
      renderExpenseCardPills();
      renderExpenseRuleChips();
      updateExpenseLivePreview();
      return;
    }

    const themeBtn = e.target.closest('[data-pick-theme]');
    if (themeBtn) {
      state.cardSelectedThemeId = themeBtn.dataset.pickTheme;
      renderCardThemePicker();
      return;
    }

    const removeTierBtn = e.target.closest('[data-remove-tier]');
    if (removeTierBtn) {
      const idx = Number(removeTierBtn.dataset.removeTier);
      state.cardDraftRules.splice(idx, 1);
      renderTierRulesEditor();
      return;
    }

    if (e.target.id === 'btn-detail-prev-cycle') {
      state.detailShowAll = false;
      state.detailCycleKey = shiftCycleKey(state.detailCycleKey, -1);
      renderCardDetailModal();
      return;
    }
    if (e.target.id === 'btn-detail-next-cycle') {
      state.detailShowAll = false;
      state.detailCycleKey = shiftCycleKey(state.detailCycleKey, 1);
      renderCardDetailModal();
      return;
    }
    if (e.target.id === 'btn-detail-toggle-all') {
      state.detailShowAll = !state.detailShowAll;
      renderCardDetailModal();
      return;
    }
    if (e.target.id === 'btn-detail-add-tx') {
      openExpenseModal({ cardId: state.detailCardId });
      return;
    }
  });

  $('#btn-prev-month').addEventListener('click', () => {
    const [y, m] = state.selectedMonthYM.split('-').map(Number);
    const prev = addMonths(y, m, -1);
    state.selectedMonthYM = `${prev.year}-${pad2(prev.month)}`;
    renderAll();
  });

  $('#btn-next-month').addEventListener('click', () => {
    const [y, m] = state.selectedMonthYM.split('-').map(Number);
    const next = addMonths(y, m, 1);
    state.selectedMonthYM = `${next.year}-${pad2(next.month)}`;
    renderAll();
  });

  $('#btn-desktop-add-tx').addEventListener('click', () => openExpenseModal());
  $('#btn-mobile-add-tx').addEventListener('click', () => openExpenseModal());
  $('#btn-quick-add-card').addEventListener('click', () => openCardModal());
  $('#btn-manage-add-card').addEventListener('click', () => openCardModal());

  $('#tx-date').addEventListener('change', () => {
    renderExpenseRuleChips();
    updateExpenseLivePreview();
  });
  $('#tx-amount').addEventListener('input', updateExpenseLivePreview);
  $('#tx-rules-chips').addEventListener('change', (e) => {
    const box = e.target.closest('[data-toggle-rule]');
    if (!box) return;
    const rId = box.dataset.toggleRule;
    if (box.checked) state.txCheckedRuleIds.add(rId);
    else state.txCheckedRuleIds.delete(rId);
    box.closest('.rule-check-chip')?.classList.toggle('is-checked', box.checked);
    updateExpenseLivePreview();
  });
  $('#expense-form').addEventListener('submit', handleExpenseSubmit);

  $$('input[name="card-cycle-type"]').forEach((r) =>
    r.addEventListener('change', updateStatementDayVisibility)
  );
  $('#card-statement-day').addEventListener('input', updateStatementDayVisibility);
  $('#btn-add-tier-rule').addEventListener('click', () => {
    state.cardDraftRules.push(createBlankRule(false));
    renderTierRulesEditor();
  });

  $('#card-tiers-editor').addEventListener('input', (e) => {
    const field = e.target.dataset.tierField;
    if (!field) return;
    const idx = Number(e.target.dataset.idx);
    const rule = state.cardDraftRules[idx];
    if (!rule) return;

    if (field === 'rate' || field === 'capAmount') {
      rule[field] = e.target.value === '' ? '' : Number(e.target.value);
      const capEl = $(`[data-cap-spend-display="${idx}"]`);
      if (capEl) {
        const capSpend = calculateRuleCapSpend(rule);
        capEl.textContent = rule.isUnlimited
          ? '無刷卡上限'
          : capSpend > 0
          ? `封頂可刷金額：${formatMoney(capSpend)}（上限 ${formatNum(rule.capAmount)} ÷ ${rule.rate}%）`
          : '請輸入回饋比例與上限金額';
      }
    } else if (field === 'name' || field === 'customPayoutDate') {
      rule[field] = e.target.value;
    }
  });

  $('#card-tiers-editor').addEventListener('change', (e) => {
    const field = e.target.dataset.tierField;
    if (!field) return;
    const idx = Number(e.target.dataset.idx);
    const rule = state.cardDraftRules[idx];
    if (!rule) return;

    if (field === 'isUnlimited') {
      rule.isUnlimited = e.target.checked;
      if (!rule.isUnlimited && !rule.capAmount) rule.capAmount = 300;
      renderTierRulesEditor();
    } else if (field === 'isDefaultChecked') {
      rule.isDefaultChecked = e.target.checked;
    } else if (field === 'roundingMode') {
      rule.roundingMode = e.target.value;
    } else if (field === 'payoutType') {
      rule.payoutType = e.target.value;
      rule.customPayoutLabel = '';
      renderTierRulesEditor();
    }
  });

  $('#card-form').addEventListener('submit', handleCardSubmit);

  $('#filter-card').addEventListener('change', renderHistory);
  $('#filter-period').addEventListener('change', renderHistory);
  $('#filter-credited')?.addEventListener('change', renderHistory);
  $('#filter-search-input').addEventListener('input', renderHistory);

  $('#btn-export-excel').addEventListener('click', handleExportExcel);
  $('#input-import-excel').addEventListener('change', handleImportExcelFileChange);

  $('#btn-export-json').addEventListener('click', handleExportJson);
  $('#btn-copy-json').addEventListener('click', handleCopyJson);
  $('#input-import-json').addEventListener('change', handleImportFileChange);
  $('#btn-open-paste-json').addEventListener('click', () => {
    $('#paste-json-textarea').value = '';
    openModal('paste-json-modal');
  });
  $('#btn-parse-paste-json').addEventListener('click', () => {
    const txt = $('#paste-json-textarea').value.trim();
    if (!txt) {
      showToast('請先貼上 JSON 文字內容');
      return;
    }
    closeModal('paste-json-modal');
    processImportJsonText(txt);
  });
  $('#btn-import-restore-txs').addEventListener('click', () => {
    if (!state.pendingImportData) return;
    const { data, restoredCount } = restoreTransactionsOnlyData(state.data, state.pendingImportData);
    state.data = data;
    state.pendingImportData = null;
    persistAndRender();
    closeModal('import-mode-modal');
    showToast(`已還原 ${restoredCount} 筆消費紀錄（保留最新卡片規則）！`);
  });
  $('#btn-import-merge-cards').addEventListener('click', () => {
    if (!state.pendingImportData) return;
    state.data = mergeCardRulesData(state.data, state.pendingImportData);
    state.pendingImportData = null;
    persistAndRender();
    closeModal('import-mode-modal');
    showToast('已匯入／更新信用卡回饋規則（保留現有消費）！');
  });
  $('#btn-import-overwrite-all').addEventListener('click', () => {
    if (!state.pendingImportData) return;
    state.data = {
      version: state.pendingImportData.version || 1,
      cards: state.pendingImportData.cards || [],
      transactions: state.pendingImportData.transactions || [],
    };
    state.pendingImportData = null;
    persistAndRender();
    closeModal('import-mode-modal');
    showToast('已完成資料匯入並覆蓋！');
  });

  $('#btn-reset-sample').addEventListener('click', () => {
    openConfirm({
      title: '載入預設信用卡清單',
      message: '這將會覆蓋目前所有卡片與消費紀錄，並載入預設的 12 張常用信用卡回饋規則（不含消費紀錄）。確定要繼續嗎？',
      confirmText: '載入預設卡片',
      onConfirm: () => {
        state.data = createSampleData();
        state.selectedMonthYM = getCurrentMonthYM();
        persistAndRender();
        showToast('已載入預設 12 張信用卡規則');
      },
    });
  });

  $('#btn-clear-all').addEventListener('click', () => {
    openConfirm({
      title: '清空全部資料',
      message: '確定要清空所有信用卡與消費紀錄嗎？建議先下載 Excel 留存表或 JSON 備份檔案，清空後無法復原。',
      confirmText: '確認清空',
      onConfirm: () => {
        state.data = { version: 1, cards: [], transactions: [] };
        persistAndRender();
        showToast('已清空全部資料');
      },
    });
  });

  $('#btn-confirm-ok').addEventListener('click', () => {
    const cb = state.confirmCallback;
    state.confirmCallback = null;
    closeModal('confirm-modal');
    if (typeof cb === 'function') cb();
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js?v=8').catch(() => {});
    });
  }
}

bindEvents();
renderAll();
registerServiceWorker();
if (lastAutoPrunedCount > 0) {
  showToast(`已自動清空 ${lastAutoPrunedCount} 筆超過半年的消費紀錄`);
}