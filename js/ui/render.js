/* 页面渲染：沿用原型模板与样式类名，状态由 js/ui/state.js 提供 */
import { state, UI } from './state.js';
import { icon, itemIcon, esc, pad2, $, $$ } from './dom.js';
import {
  PET_IDS, PET_META, STAGES, PET_LINES, PET_HAPPY, UNLOCK_COPY, BG_LIB, BG_DEFAULT,
  ICON_CHOICES, ICON_LABEL, TILE_BY_ICON, TILE_CLASSES, tileFor, WEEKDAY_CN,
  APP_VERSION
} from '../domain/constants.js';
import { previewReward, splitDay as domainSplitDay, deriveState } from '../domain/economy.js';
import { isTaskOnDate, taskScheduleLabel } from '../domain/schedule.js';
import { stageForXp, stageLabel as petStageLabel, progressOfPetXp } from '../domain/pet.js';

export function pendingCount() { return (state.redemptions || []).filter((r) => r.status === 'pending').length; }
export function activeCheckins(st) { return st.checkinItems.filter((c) => c.active).sort((a, b) => a.sort - b.sort); }
function isTaskToday(t) {
  if (!t.active) return false;
  if (t.type === 'daily') return true;
  if (t.type === 'weekly') return (t.weekdays || []).includes(stWeekday());
  if (t.type === 'once') return t.date === todayStr();
  return false;
}
function todayStr() { return state.today || new Date().toISOString().slice(0, 10); }
function stWeekday() {
  const s = state.today || '';
  if (!s) return 1;
  const [y, m, d] = s.split('-').map(Number);
  return (((new Date(y, m - 1, d).getDay() + 6) % 7) + 1);
}
export function todayTasks(st) {
  return st.tasks.filter((t) => isTaskToday(t)).sort((a, b) => (a.sort - b.sort) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}
export function todayE(st) {
  const c = activeCheckins(st).filter((x) => x.done).reduce((s, x) => s + x.reward, 0);
  const t = todayTasks(st).filter((x) => x.done).reduce((s, x) => s + x.reward, 0);
  return c + t;
}
export function todayDoneCount(st) {
  return activeCheckins(st).filter((x) => x.done).length + todayTasks(st).filter((x) => x.done).length;
}
function previewPills(p, size = '') {
  const cls = size ? `pill ${size}` : 'pill';
  let html = '';
  if (p.dStar > 0) html += `<span class="${cls} pill-star">${icon('star')}星星 +${p.dStar}</span>`;
  if (p.dGrowth > 0) html += `<span class="${cls} pill-growth">${icon('sprout')}成长星 +${p.dGrowth}</span>`;
  return html || `<span class="${cls} pill-neutral">+0</span>`;
}
function splitToastMain(dStar, dGrowth) {
  if (dStar > 0 && dGrowth > 0) return `星星 +${dStar}，成长星 +${dGrowth} 已存好`;
  if (dStar > 0) return `星星 +${dStar} 已存好`;
  return `成长星 +${dGrowth} 已存好`;
}
function checkinPreviewPills(st, item) {
  const p = previewReward(todayE(st), item.reward);
  return previewPills(p);
}
function scheduleLabel(t) { return taskScheduleLabel({ scheduleType: t.type, weekdays: t.weekdays, date: t.date }); }
function greeting(clock) {
  const h = Number(String(clock || '12:00').split(':')[0]);
  if (h >= 5 && h < 11) return '早上好';
  if (h >= 11 && h < 13) return '中午好';
  if (h >= 13 && h < 18) return '下午好';
  return '晚上好';
}
function nextId(prefix, list) {
  let id;
  do { id = prefix + 'x' + (++UI.seq); } while (Array.isArray(list) && list.some((x) => x.id === id));
  return id;
}
export function stageLabel(stage) { return petStageLabel(stage); }
export function progressOfPet(pet) { return progressOfPetXp(pet.xp); }
export function currentPet(st) { return st.pets[st.activePetId]; }
export function petDisplayName(st, id) { return st.pets[id] ? st.pets[id].name : (PET_META[id] ? PET_META[id].name : id); }
function splitDay(earned) { const r = domainSplitDay(earned); return { star: r.stars, growth: r.growth }; }

function starPoints(cx, cy, r, inner = 0.45) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * inner : r;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(2)},${(cy + Math.sin(a) * rr).toFixed(2)}`);
  }
  return pts.join(' ');
}
function starSvg(cx, cy, r, fill = '#FFC83D', stroke = '') {
  return `<polygon points="${starPoints(cx, cy, r)}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="2" stroke-linejoin="round"` : ''}/>`;
}
function sparkSvg(cx, cy, r, fill = '#FFD65C', opacity = 1) {
  const d = `M${cx} ${cy - r} Q${cx + r * 0.22} ${cy - r * 0.22} ${cx + r} ${cy} Q${cx + r * 0.22} ${cy + r * 0.22} ${cx} ${cy + r} Q${cx - r * 0.22} ${cy + r * 0.22} ${cx - r} ${cy} Q${cx - r * 0.22} ${cy - r * 0.22} ${cx} ${cy - r} Z`;
  return `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
}


function petArt(petId, stage, mood = 'normal', opts = {}) {
  const id = PET_META[petId] ? petId : PET_IDS[0];
  const lv = Math.max(1, Math.min(4, stage | 0));
  const cls = `pet-art mood-${mood} ${opts.mini ? 'pet-art-mini' : ''} ${opts.cls || ''}`;
  const src = `assets/pets/cut/pet-${id}-${lv}.png`;
  const fb = `assets/pets/pet-${id}-${lv}.jpg`;
  const form = PET_META[id].forms[lv - 1];
  return `<img class="${cls}" src="${src}" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${fb}';}" alt="${esc(petDisplayName(state, id))} · ${form}，Lv.${lv} ${STAGES[lv].name}" draggable="false">`;
}
function sceneBgSvg() {
  return `<svg class="scene-bg" viewBox="0 0 520 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="520" height="300" fill="#FFF4DC"/><circle cx="430" cy="56" r="34" fill="#FFE7A6" opacity=".8"/><g opacity=".8">${sparkSvg(64, 52, 8, '#FFC83D')}${starSvg(154, 34, 5, '#FFC83D')}${sparkSvg(252, 62, 6, '#FFC83D')}${starSvg(330, 30, 4, '#FFC83D')}${sparkSvg(468, 96, 5, '#FFC83D')}${starSvg(390, 100, 4, '#FFC83D')}</g><g fill="#FFFFFF" opacity=".92"><ellipse cx="104" cy="92" rx="34" ry="15"/><ellipse cx="136" cy="84" rx="24" ry="16"/><ellipse cx="72" cy="86" rx="20" ry="12"/><ellipse cx="396" cy="140" rx="30" ry="12"/><ellipse cx="424" cy="132" rx="20" ry="13"/></g><path d="M0 222 C90 184 190 196 270 214 C350 232 436 192 520 210 L520 300 L0 300 Z" fill="#CDEFD9"/><path d="M0 250 C110 222 210 236 300 248 C388 260 458 234 520 244 L520 300 L0 300 Z" fill="#A9E0BE"/><g opacity=".85"><circle cx="64" cy="246" r="4" fill="#FFE28A"/><circle cx="450" cy="232" r="4" fill="#FFE28A"/><circle cx="360" cy="272" r="3" fill="#FFF6D6"/><circle cx="118" cy="274" r="3" fill="#FFF6D6"/></g></svg>`;
}
function appMarkSvg() {
  return `<svg class="app-mark" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="96" height="96" rx="26" fill="#2F9E7D"/><path d="M0 72 C24 62 48 72 96 56 L96 96 L0 96 Z" fill="#1B7A5F" opacity=".55"/><circle cx="48" cy="57" r="26" fill="#FFF3D6"/><path d="M48 38 C42 28 46 20 48 18 C50 20 54 28 48 38Z" fill="#7BCFA8"/><path d="M50 37 C56 27 65 26 68 28 C65 34 59 39 50 37Z" fill="#A9E0BE"/>${starSvg(48, 21, 8.5, '#FFC83D', '#E79A00')}<circle cx="38" cy="55" r="3.8" fill="#2D2A4A"/><circle cx="58" cy="55" r="3.8" fill="#2D2A4A"/><circle cx="36.8" cy="53.8" r="1.2" fill="#fff"/><circle cx="56.8" cy="53.8" r="1.2" fill="#fff"/><ellipse cx="31.5" cy="63" rx="5.2" ry="3" fill="#FF8A73" opacity=".65"/><ellipse cx="64.5" cy="63" rx="5.2" ry="3" fill="#FF8A73" opacity=".65"/><path d="M43 64 q5 5 10 0" stroke="#2D2A4A" stroke-width="2.8" fill="none" stroke-linecap="round"/></svg>`;
}



/* ============================================================
   通用渲染片段
   ============================================================ */
const NAV_ITEMS = [
  { page: 'today', label: '今日', icon: 'nav-today' },
  { page: 'shop', label: '商店', icon: 'nav-shop' },
  { page: 'pet', label: '星芽', icon: 'nav-pet' },
  { page: 'records', label: '记录', icon: 'nav-records' }
];


function railHtml(active) {
  return `<aside class="rail" aria-label="主导航">
    <div class="rail-logo">${appMarkSvg()}<span>星芽</span></div>
    <nav class="rail-nav">${NAV_ITEMS.map((n) => `<button class="rail-item ${active === n.page ? 'active' : ''}" data-act="goto" data-page="${n.page}" aria-current="${active === n.page ? 'page' : 'false'}">${icon(n.icon)}<span>${n.label}</span></button>`).join('')}</nav>
  </aside>`;
}
function bottomNavHtml(active) {
  return `<nav class="bottom-nav" aria-label="底部导航">${NAV_ITEMS.map((n) => `<button class="bn-item ${active === n.page ? 'active' : ''}" data-act="goto" data-page="${n.page}" aria-current="${active === n.page ? 'page' : 'false'}"><span class="bn-ico">${icon(n.icon)}</span><span>${n.label}</span></button>`).join('')}</nav>`;
}
function topbarHtml() {
  let title = '';
  if (UI.page === 'today') {
    title = `<h1>${greeting(state.clock)}，${esc(state.childName)}</h1><span class="today-date">${esc(state.todayLabel || '')}</span>`;
  } else if (UI.page === 'shop') {
    title = `<h1>星星商店</h1><span class="page-sub">用努力换心愿</span>`;
  } else if (UI.page === 'pet') {
    title = `<h1>星芽乐园</h1><span class="page-sub">9 位伙伴都已解锁</span>`;
  } else if (UI.page === 'records') {
    title = `<h1>成长记录</h1><span class="page-sub">每天的努力都有迹可循</span>`;
  }
  const pend = pendingCount();
  return `<header class="topbar">
    <div class="topbar-title">${title}</div>
    <div class="topbar-right">
      <button class="pill-btn" data-act="goto" data-page="shop" aria-label="星星 ${state.S} 颗，前往星星商店"><span class="pill pill-star">${icon('star')}<span class="num">${state.S}</span></span></button>
      <button class="pill-btn" data-act="goto" data-page="pet" aria-label="成长星 ${state.G} 颗，前往星芽乐园"><span class="pill pill-growth">${icon('sprout')}<span class="num">${state.G}</span></span></button>
      <button class="parent-btn" data-act="open-pin" aria-label="家长入口">${icon('lock')}<span class="parent-txt">家长</span>${pend > 0 ? `<span class="parent-badge" aria-label="${pend} 个待兑现">${pend}</span>` : ''}</button>
    </div>
  </header>`;
}
function emptyState(iconName, text, btn = '') {
  return `<div class="empty"><div class="empty-art">${icon(iconName)}</div><p>${text}</p>${btn}</div>`;
}

/* ============================================================
   今日页
   ============================================================ */
function jarHintText(e) {
  if (e === 0) return '打卡或完成任务，把今天的星星罐装满吧。';
  if (e < 10) return `再得 ${10 - e}★ 装满，之后完成的打卡和任务会变成成长星。`;
  return '今天的 10★ 装满啦！再完成打卡或任务会得到成长星';
}
function todayHtml() {
  const e = todayE(state);
  const sp = splitDay(e);
  const pet = currentPet(state);
  const pInfo = progressOfPet(pet);
  const activeId = state.activePetId;
  const cItems = activeCheckins(state);
  const cDone = cItems.filter((c) => c.done).length;
  const tItems = todayTasks(state);
  const tDone = tItems.filter((t) => t.done).length;
  const allCheckDone = cItems.length > 0 && cDone === cItems.length;
  const allTaskDone = tItems.length > 0 && tDone === tItems.length;
  const beads = Array.from({ length: 10 }, (_, i) => `<span class="bead ${i < sp.star ? 'filled' : ''}">${icon('star')}</span>`).join('');
  const pmArt = petArt(activeId, pInfo.stage, 'normal', { mini: true });
  const midnight = state.midnight ? `<div class="midnight-banner">${icon('info')}<span>新的一天开始啦！今天的星星罐重新开始装啦。</span><button class="btn btn-secondary btn-md" data-act="dismiss-midnight">知道啦</button></div>` : '';

  const checkinTiles = cItems.length === 0
    ? emptyState('check-square', '还没有打卡项目，请爸爸妈妈在家长中心添加吧。')
    : `<div class="ctile-grid">${cItems.map((c) => {
        const tileCls = tileFor(c.icon, c.sort);
        if (c.done) {
          return `<div class="ctile done" aria-disabled="true">
            <span class="icontile ${tileCls}">${itemIcon(c.icon)}</span>
            <div class="ctile-body"><span class="ctile-name">${esc(c.name)}</span><span class="ctile-done-txt">已打卡 ✓ +${c.reward}★</span></div>
            <span class="ctile-check">${icon('check')}</span>
          </div>`;
        }
        const p = previewReward(e, c.reward);
        const aria = `打卡 ${c.name}，奖励${p.dStar > 0 ? `星星 ${p.dStar} 颗` : ''}${p.dStar > 0 && p.dGrowth > 0 ? '，' : ''}${p.dGrowth > 0 ? `成长星 ${p.dGrowth} 颗` : ''}`;
        return `<button class="ctile" data-act="complete-checkin" data-id="${c.id}" aria-label="${esc(aria)}">
          <span class="icontile ${tileCls}">${itemIcon(c.icon)}</span>
          <div class="ctile-body"><span class="ctile-name">${esc(c.name)}</span><span class="ctile-reward">${previewPills(p)}</span></div>
        </button>`;
      }).join('')}</div>`;

  let taskBar = '';
  if (allTaskDone) {
    const both = (cItems.length === 0 || allCheckDone);
    taskBar = `<div class="celebration-bar">${icon('trophy')}<span>${both ? '今天的打卡和任务全部完成啦！' : '今天的任务全部完成啦！'}</span></div>`;
  }
  const taskRows = tItems.map((t) => {
    const tileCls = tileFor(t.icon, t.sort);
    if (t.done) {
      return `<div class="task-row done">
        <div class="task-icon-wrap"><span class="icontile ${tileCls}">${itemIcon(t.icon)}</span><span class="task-check">${icon('check')}</span></div>
        <div class="task-name">${esc(t.name)}</div>
        <div class="task-rewards"><span class="task-done-label">已获得 +${t.reward}★</span></div>
        <button class="btn task-btn done-btn" disabled aria-disabled="true">已完成 ✓</button>
      </div>`;
    }
    const p = previewReward(e, t.reward);
    return `<div class="task-row">
      <div class="task-icon-wrap"><span class="icontile ${tileCls}">${itemIcon(t.icon)}</span></div>
      <div class="task-name">${esc(t.name)}</div>
      <div class="task-rewards">${previewPills(p)}</div>
      <button class="btn btn-primary task-btn" data-act="complete-task" data-id="${t.id}">完成</button>
    </div>`;
  }).join('');
  const tasksInner = tItems.length === 0
    ? emptyState('list', '今天没有安排额外任务，好好休息一下吧。')
    : `${taskBar}<div class="task-list">${taskRows}</div>`;
  const bgPicker = `<div class="card-bg-picker" role="group" aria-label="打卡与任务卡片底色">
    <span class="cbp-label">${icon('flower')}卡片底色</span>
    <div class="cbp-opts">${BG_LIB.map((b) => `<button class="cbp-opt ${b.key === state.cardBg ? 'active' : ''}" data-act="set-card-bg" data-bg="${b.key}" title="${b.name}" aria-label="底色：${b.name}" aria-pressed="${b.key === state.cardBg}" style="background-image:url('assets/bgs/bg-${b.key}.jpg')"></button>`).join('')}</div>
  </div>`;

  return `${midnight}
  ${bgPicker}
  <div class="today-top">
    <section class="card jar-card" aria-label="今日星星罐">
      <div class="jar-head">
        <div class="jar-title">${icon('star')}今日星星罐</div>
        <div class="jar-big" aria-label="今日星星罐，已装进 ${sp.star} 颗，上限 10 颗"><span>${sp.star}</span><small>/ 10</small><span class="star-glyph" aria-hidden="true">★</span></div>
      </div>
      <div class="beads" role="progressbar" aria-valuemin="0" aria-valuemax="10" aria-valuenow="${sp.star}" aria-label="今日星星罐，已装进 ${sp.star} 颗，上限 10 颗">${beads}</div>
      <div class="jar-hint">${jarHintText(e)}</div>
      <div class="jar-pills">${sp.growth > 0 ? `<span class="pill pill-growth">${icon('sprout')}今日成长星 +${sp.growth}</span>` : `<span class="pill pill-neutral">${icon('star')}今天已获得 ${e}★</span>`}</div>
    </section>
    <section class="card pet-mini" data-act="goto" data-page="pet" role="group" aria-label="当前宠物${esc(pet.name)}">
      <div class="pm-top">
        <div class="pm-art">${pmArt}</div>
        <div class="pm-info">
          <div class="pm-name"><b>${esc(pet.name)}</b><span class="pill pill-neutral">Lv.${pInfo.stage} ${STAGES[pInfo.stage].name}</span></div>
          <div class="pm-xp">${pInfo.stage === 4 ? '已满级 · 亲密值' : '成长值'} <b>${pet.xp}</b>${pInfo.stage === 4 ? '' : ` / ${STAGES[pInfo.stage].next}`}</div>
          <div class="progress thin" aria-hidden="true"><div class="progress-fill" style="width:${pInfo.pct}%"></div></div>
          <div class="pm-remain">${pInfo.stage === 4 ? '继续喂养会增加亲密值' : `还差 ${pInfo.remain} 颗就长大`}</div>
        </div>
      </div>
      <button class="btn btn-growth pm-btn" data-act="goto" data-page="pet">去喂${esc(pet.name)}</button>
    </section>
  </div>
  <section class="card checkin-card" aria-label="今日打卡">
    <div class="card-head">
      <div class="card-title">${icon('check-square')}今日打卡</div>
      ${cItems.length > 0 ? (allCheckDone ? `<span class="pill pill-growth">${icon('check')}已打卡 ${cDone} / ${cItems.length} · 全部完成</span>` : `<span class="pill pill-neutral">已打卡 ${cDone} / 共 ${cItems.length}</span>`) : ''}
    </div>
    ${checkinTiles}
  </section>
  <section class="card tasks-card" aria-label="额外任务">
    <div class="card-head">
      <div class="card-title">${icon('list')}额外任务</div>
      ${tItems.length > 0 ? `<span class="pill pill-neutral">待完成 ${tItems.length - tDone} / 共 ${tItems.length}</span>` : ''}
    </div>
    ${tasksInner}
  </section>`;
}

/* ============================================================
   星星商店
   ============================================================ */
function redemptionStatusPill(status) {
  if (status === 'pending') return `<span class="pill pill-star">${icon('clock')}待兑现</span>`;
  if (status === 'fulfilled') return `<span class="pill pill-growth">${icon('check')}已兑现</span>`;
  return `<span class="pill pill-neutral">已取消</span>`;
}


function shopHtml() {
  const pend = pendingCount();
  const tabs = `<div class="shop-tabs">
    <div class="seg" role="tablist" aria-label="商店页签">
      <button class="${UI.shopTab === 'rewards' ? 'active' : ''}" data-act="shop-tab" data-tab="rewards" role="tab" aria-selected="${UI.shopTab === 'rewards'}">${icon('gift')}奖励商店</button>
      <button class="${UI.shopTab === 'mine' ? 'active' : ''}" data-act="shop-tab" data-tab="mine" role="tab" aria-selected="${UI.shopTab === 'mine'}">${icon('receipt')}我的兑换 <span class="count">(${pend})</span></button>
    </div>
    <span class="pill pill-neutral pill-lg">${icon('star')}现在有 <span class="num">${state.S}</span>★</span>
  </div>`;
  if (UI.shopTab === 'rewards') {
    const items = state.rewards.filter((r) => r.active).sort((a, b) => a.sort - b.sort);
    const grid = items.length === 0
      ? `<div class="card">${emptyState('gift', '还没有奖励，请爸爸妈妈在家长中心添加吧。')}</div>`
      : `<div class="reward-grid">${items.map((r) => {
          const tileCls = tileFor(r.icon, r.sort);
          const can = state.S >= r.cost;
          return `<article class="card reward-card">
            <span class="icontile lg ${tileCls}">${itemIcon(r.icon)}</span>
            <div class="reward-name">${esc(r.name)}</div>
            <div class="reward-desc">${esc(r.desc || '')}</div>
            <div class="reward-foot">
              <span class="price-pill">${icon('star')}${r.cost}★</span>
              ${can ? `<button class="btn btn-primary reward-btn" data-act="redeem" data-id="${r.id}">兑换</button>` : `<button class="btn reward-btn short" disabled aria-disabled="true">还差 ${r.cost - state.S}★</button>`}
            </div>
          </article>`;
        }).join('')}</div>`;
    return `${tabs}${grid}`;
  }
  // 我的兑换
  if (state.redemptions.length === 0) {
    return `${tabs}<div class="card">${emptyState('receipt', '还没有兑换记录，去挑一个喜欢的心愿吧。', `<button class="btn btn-primary btn-md" data-act="shop-tab" data-tab="rewards">去奖励商店看看</button>`)}</div>`;
  }
  const groups = [
    { key: 'pending', title: '待兑现', tip: true, items: state.redemptions.filter((r) => r.status === 'pending').sort((a, b) => b.time.localeCompare(a.time)) },
    { key: 'fulfilled', title: '已兑现', items: state.redemptions.filter((r) => r.status === 'fulfilled').sort((a, b) => (b.handledAt || b.time).localeCompare(a.handledAt || a.time)) },
    { key: 'cancelled', title: '已取消', items: state.redemptions.filter((r) => r.status === 'cancelled').sort((a, b) => (b.handledAt || b.time).localeCompare(a.handledAt || a.time)) }
  ];
  let html = tabs;
  groups.forEach((g) => {
    if (g.items.length === 0) return;
    html += `<div class="card" style="margin-bottom:10px">
      <div class="card-head" style="margin-bottom:8px"><div class="card-title">${g.title} <span class="card-sub">（${g.items.length}）</span></div></div>
      <div class="redeem-list">${g.items.map((r) => `<div class="redeem-row" style="padding:8px 4px;border-bottom:1px dashed var(--line)">
        <span class="icontile sm ${tileFor(r.icon, 0)}">${itemIcon(r.icon)}</span>
        <div class="redeem-info"><div class="redeem-name">${esc(r.name)}</div><div class="redeem-meta">${esc(r.dateLabel || '')} ${r.time || ''} · ${r.cost}★</div></div>
        ${redemptionStatusPill(r.status)}
      </div>`).join('')}</div>
      ${g.tip ? `<div class="shop-tip">${icon('info')}请找爸爸妈妈兑现，或在兑现前请他们取消。</div>` : ''}
    </div>`;
  });
  return html;
}



/* ============================================================
   星芽乐园（多宠物）
   ============================================================ */
function feedHintHtml(pet, stage) {
  if (state.G === 0) {
    const pending = activeCheckins(state).filter((c) => !c.done).length + todayTasks(state).filter((t) => !t.done).length;
    return `<span>${stage === 4 ? `${esc(pet.name)}已经长成星芽守护者啦！继续喂养会增加亲密值` : '还没有成长星。每天超过 10★ 的星星会自动存到这里。'}</span>${pending > 0 ? `<button class="btn btn-secondary btn-md" data-act="goto" data-page="today">去完成今天的打卡或任务</button>` : ''}`;
  }
  if (state.G < 5) return `喂 5 颗还差 ${5 - state.G} 颗成长星`;
  if (stage === 4) return `${esc(pet.name)}已经长成星芽守护者啦！继续喂养会增加亲密值`;
  return '超出 10★ 的打卡和任务会变成成长星';
}
function petPageHtml() {
  const activeId = state.activePetId;
  const pet = currentPet(state);
  const info = progressOfPet(pet);
  const stage = info.stage;
  const mood = UI.anim.bouncePet === activeId && state.pets[activeId].mood === 'happy' ? 'happy' : (UI.anim.eatPet === activeId ? 'eat' : 'normal');
  const animCls = `${UI.anim.bouncePet === activeId ? 'bounce' : ''} ${UI.anim.eatPet === activeId ? 'eat' : ''}`;
  const bubble = UI.anim.happyText && UI.anim.bouncePet === activeId ? UI.anim.happyText : PET_LINES[activeId][stage - 1];
  const chips = PET_IDS.map((id) => {
    const p = state.pets[id];
    const st = stageForXp(p.xp);
    return `<button class="pet-chip ${id === activeId ? 'active' : ''}" data-act="switch-pet" data-id="${id}" aria-pressed="${id === activeId}" aria-label="${esc(p.name)}，Lv.${st} ${STAGES[st].name}${id === activeId ? '，当前宠物' : ''}">
      <span class="pet-chip-avatar">${petArt(id, st, 'normal', { mini: true })}</span>
      <span class="pet-chip-info"><span class="pet-chip-name">${esc(p.name)}</span><span class="pet-chip-lv">Lv.${st} · ${STAGES[st].name}</span></span>
    </button>`;
  }).join('');
  const nodes = [1, 2, 3, 4].map((lv) => {
    const cls = lv < stage ? 'past' : lv === stage ? 'current' : 'future';
    const ico = ['sprout', 'star', 'sparkle', 'trophy'][lv - 1];
    return `<span class="stage-node ${cls}" aria-label="${stageLabel(lv)}${lv === stage ? '，当前阶段' : lv < stage ? '，已达成' : '，未来阶段'}">${icon(ico)}</span>`;
  }).join('');
  const labels = [0, 30, 80, 150].map((n) => `<span>${n}</span>`).join('');
  const xpLabel = stage === 4 ? '已满级 · 亲密值' : '成长值';
  const xpBig = stage === 4 ? `<span class="arch-big">${pet.xp}<small> 亲密值</small></span>` : `<span class="arch-big">${pet.xp}<small> / ${STAGES[stage].next}</small></span>`;
  const archTip = stage === 4 ? '继续喂养会增加亲密值，不设等级上限' : `再吃 ${info.remain} 颗成长星，${esc(pet.name)}就会长大啦`;
  const nextName = stage === 4 ? '已满级' : `${STAGES[stage + 1].name}（${STAGES[stage + 1].min}）`;
  const nextLeft = stage === 4 ? '满级阶段' : '下一阶段';
  const nextRight = stage === 4 ? '星芽守护者' : nextName;
  return `<section class="card pet-selector" aria-label="宠物伙伴">
    <div class="ps-label"><b>宠物伙伴</b><span>${icon('check')}全部已解锁 · 点击切换</span></div>
    <div class="ps-chips">${chips}</div>
  </section>
  <div class="pet-grid">
    <section class="card scene-card" aria-label="${esc(pet.name)}的星芽岛场景">
      <div class="scene-head">
        <span class="pill pill-lg pill-neutral">${icon('paw')}${esc(pet.name)} · ${stageLabel(stage)}</span>
        <span class="pill pill-growth">${icon('heart')}已解锁</span>
      </div>
      <div class="scene-stage">
        ${sceneBgSvg()}
        <div class="scene-bubble" role="status">${esc(bubble)}</div>
        <button class="scene-pet-btn" data-act="tap-pet" aria-label="轻点${esc(pet.name)}打招呼">${petArt(activeId, stage, mood, { cls: animCls })}</button>
        <span class="scene-note">宠物形象 · 9 种伙伴</span>
      </div>
      <div class="scene-foot">${icon('heart')}轻点${esc(pet.name)}可以打招呼</div>
    </section>
    <section class="card archive-card" aria-label="成长档案">
      <div class="arch-head"><span class="arch-name">${esc(pet.name)} · ${stageLabel(stage)}</span>${stage === 4 ? `<span class="pill pill-star">${icon('trophy')}满级</span>` : ''}</div>
      <div class="arch-xp-row"><span class="arch-xp-label">${xpLabel}</span>${xpBig}</div>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(info.pct)}" aria-label="${esc(pet.name)}成长进度"><div class="progress-fill" style="width:${info.pct}%"></div></div>
      <div class="arch-tip">${archTip}</div>
      <div class="stage-strip" aria-label="四阶段路线条">
        <div class="stage-nodes">${nodes}</div>
        <div class="stage-labels">${labels}</div>
      </div>
      <div class="arch-next"><span>${nextLeft}</span><span>${esc(nextRight)}</span></div>
    </section>
  </div>
  <section class="card feed-card" aria-label="喂食">
    <div class="feed-left">
      <span class="icontile sm tile-growth">${icon('sprout')}</span>
      <span>喂给${esc(pet.name)} · 成长星 <b class="num">${state.G}</b> 颗</span>
    </div>
    <div class="feed-btns">
      <button class="btn btn-growth" data-act="feed" data-count="1" ${state.G < 1 ? 'disabled aria-disabled="true"' : ''}>${icon('heart')}喂 1 颗</button>
      <button class="btn btn-outline-growth" data-act="feed" data-count="5" ${state.G < 5 ? 'disabled aria-disabled="true"' : ''}>喂 5 颗</button>
    </div>
    <div class="feed-hint">${feedHintHtml(pet, stage)}</div>
  </section>`;
}

/* ============================================================
   成长记录
   ============================================================ */


/* ============================================================
   家长中心
   ============================================================ */
const PARENT_NAV = [
  { id: 'checkin', label: '打卡管理', icon: 'check-square' },
  { id: 'task', label: '任务管理', icon: 'list' },
  { id: 'reward', label: '奖励管理', icon: 'gift' },
  { id: 'fulfill', label: '兑换兑现', icon: 'receipt', badge: true },
  { id: 'records', label: '记录与调整', icon: 'nav-records' },
  { id: 'settings', label: '设置与数据', icon: 'settings' }
];
function parentNavHtml() {
  return `<nav class="pnav" aria-label="家长中心分区">${PARENT_NAV.map((n) => `<button class="pnav-item ${UI.parentSection === n.id ? 'active' : ''}" data-act="parent-section" data-section="${n.id}" aria-current="${UI.parentSection === n.id ? 'page' : 'false'}">${icon(n.icon)}<span>${n.label}</span>${n.badge && pendingCount() > 0 ? `<span class="pnav-badge">${pendingCount()}</span>` : ''}</button>`).join('')}</nav>`;
}
function parentHeadHtml(title, desc, action = '') {
  return `<div class="ps-head"><div><h2>${title}</h2><p>${desc}</p></div>${action}</div>`;
}
function adminFilter(kind) {
  const list = kind === 'checkin' ? state.checkinItems : kind === 'task' ? state.tasks : state.rewards;
  const cur = UI.filters[kind];
  const nA = list.filter((x) => x.active).length, nB = list.filter((x) => !x.active).length;
  return `<div class="seg" role="tablist"><button class="${cur === 'active' ? 'active' : ''}" data-act="admin-filter" data-kind="${kind}" data-val="active" role="tab" aria-selected="${cur === 'active'}">启用中 <span class="count">(${nA})</span></button><button class="${cur === 'archived' ? 'active' : ''}" data-act="admin-filter" data-kind="${kind}" data-val="archived" role="tab" aria-selected="${cur === 'archived'}">已归档 <span class="count">(${nB})</span></button></div>`;
}
function actionBtns(kind, item, isFirst, isLast, canDelete) {
  const archived = !item.active;
  return `<div class="admin-actions">
    <button class="icon-btn" data-act="admin-up" data-kind="${kind}" data-id="${item.id}" ${isFirst || archived ? 'disabled' : ''} aria-label="上移" title="上移">${icon('up')}</button>
    <button class="icon-btn" data-act="admin-down" data-kind="${kind}" data-id="${item.id}" ${isLast || archived ? 'disabled' : ''} aria-label="下移" title="下移">${icon('down')}</button>
    <button class="icon-btn" data-act="admin-edit" data-kind="${kind}" data-id="${item.id}" aria-label="编辑" title="编辑">${icon('edit')}</button>
    <button class="icon-btn ${archived ? '' : 'danger'}" data-act="${archived ? 'admin-restore' : 'admin-archive'}" data-kind="${kind}" data-id="${item.id}" aria-label="${archived ? '恢复' : '归档'}" title="${archived ? '恢复' : '归档'}">${icon(archived ? 'restore' : 'archive')}</button>
    ${canDelete ? `<button class="icon-btn danger" data-act="admin-delete" data-kind="${kind}" data-id="${item.id}" aria-label="删除" title="删除">${icon('trash')}</button>` : ''}
  </div>`;
}
function adminCheckinHtml() {
  const all = state.checkinItems.slice().sort((a, b) => a.sort - b.sort);
  const items = all.filter((c) => UI.filters.checkin === 'active' ? c.active : !c.active);
  const rows = items.map((c, i) => `<div class="admin-row ${c.active ? '' : 'archived'}">
    <span class="icontile ${tileFor(c.icon, c.sort)}">${itemIcon(c.icon)}</span>
    <div class="admin-main"><span class="admin-name">${esc(c.name)}</span><span class="admin-meta"><span class="pill pill-star">${icon('star')}+${c.reward}★</span><span class="pill pill-neutral">每天 · 1 次</span>${c.active ? (c.done ? `<span class="pill pill-growth">今日已打卡</span>` : `<span class="pill pill-neutral">今日待打卡</span>`) : `<span class="pill pill-danger">已归档</span>`}</span></div>
    ${actionBtns('checkin', c, i === 0, i === items.length - 1, !c.used)}
  </div>`).join('');
  const list = items.length ? `<div class="admin-list">${rows}</div>` : `<div class="card">${emptyState('check-square', UI.filters.checkin === 'active' ? '还没有打卡项目，点击右上角“新建打卡项目”开始吧。' : '没有已归档的打卡项目。')}</div>`;
  return parentHeadHtml('打卡管理', '设置孩子每天可以打卡的项目（如按时起床、认真刷牙、好好吃早餐）。每个项目每天可打卡 1 次，奖励 1–5★，全部计入每日 10★ 上限；需要按星期或单日安排的内容请用“任务管理”。', `<button class="btn btn-primary btn-md" data-act="admin-new" data-kind="checkin">${icon('plus')}新建打卡项目</button>`)
    + `<div class="admin-toolbar">${adminFilter('checkin')}<span class="mini-note">共 ${all.length} 个打卡项目 · 完成状态不改变顺序</span></div>${list}`;
}
function adminTaskHtml() {
  const all = state.tasks.slice().sort((a, b) => a.sort - b.sort);
  const items = all.filter((t) => UI.filters.task === 'active' ? t.active : !t.active);
  const rows = items.map((t, i) => `<div class="admin-row ${t.active ? '' : 'archived'}">
    <span class="icontile ${tileFor(t.icon, t.sort)}">${itemIcon(t.icon)}</span>
    <div class="admin-main"><span class="admin-name">${esc(t.name)}</span><span class="admin-meta"><span class="pill pill-star">${icon('star')}+${t.reward}★</span><span class="pill pill-neutral">${icon('clock')}${esc(scheduleLabel(t))}</span>${t.active ? (t.done ? `<span class="pill pill-growth">今日已完成</span>` : (isTaskToday(t) ? `<span class="pill pill-neutral">今日可做</span>` : `<span class="pill pill-neutral">今日不出现</span>`)) : `<span class="pill pill-danger">已归档</span>`}</span></div>
    ${actionBtns('task', t, i === 0, i === items.length - 1, !t.used)}
  </div>`).join('');
  const list = items.length ? `<div class="admin-list">${rows}</div>` : `<div class="card">${emptyState('list', UI.filters.task === 'active' ? '还没有额外任务，点击右上角“新建任务”添加一个吧。' : '没有已归档的任务。')}</div>`;
  return parentHeadHtml('任务管理', '在这里安排孩子的额外任务（可按每天 / 指定星期 / 仅某天出现）。打卡项目请到“打卡管理”设置。', `<button class="btn btn-primary btn-md" data-act="admin-new" data-kind="task">${icon('plus')}新建任务</button>`)
    + `<div class="admin-toolbar">${adminFilter('task')}<span class="mini-note">共 ${all.length} 个任务 · 奖励 1–10★</span></div>${list}`;
}
function adminRewardHtml() {
  const all = state.rewards.slice().sort((a, b) => a.sort - b.sort);
  const items = all.filter((r) => UI.filters.reward === 'active' ? r.active : !r.active);
  const rows = items.map((r, i) => {
    const everUsed = state.redemptions.some((x) => x.rewardId === r.id);
    return `<div class="admin-row ${r.active ? '' : 'archived'}">
      <span class="icontile ${tileFor(r.icon, r.sort)}">${itemIcon(r.icon)}</span>
      <div class="admin-main"><span class="admin-name">${esc(r.name)}</span><span class="admin-meta"><span class="pill pill-star">${icon('star')}${r.cost}★</span>${r.desc ? `<span class="admin-desc">${esc(r.desc)}</span>` : ''}${r.active ? `<span class="pill pill-growth">启用中</span>` : `<span class="pill pill-danger">已归档</span>`}</span></div>
      ${actionBtns('reward', r, i === 0, i === items.length - 1, !everUsed)}
    </div>`;
  }).join('');
  const list = items.length ? `<div class="admin-list">${rows}</div>` : `<div class="card">${emptyState('gift', UI.filters.reward === 'active' ? '还没有奖励，点击右上角“新建奖励”添加心愿吧。' : '没有已归档的奖励。')}</div>`;
  return parentHeadHtml('奖励管理', '设置孩子可以用星星兑换的心愿。孩子兑换后由你在“兑换兑现”中确认。', `<button class="btn btn-primary btn-md" data-act="admin-new" data-kind="reward">${icon('plus')}新建奖励</button>`)
    + `<div class="admin-toolbar">${adminFilter('reward')}<span class="mini-note">共 ${all.length} 个奖励 · 价格 1–99★</span></div>${list}`;
}
function fulfillHtml() {
  const pend = state.redemptions.filter((r) => r.status === 'pending').sort((a, b) => b.time.localeCompare(a.time));
  const history = state.redemptions.filter((r) => r.status !== 'pending').sort((a, b) => (b.handledAt || b.time).localeCompare(a.handledAt || a.time));
  const pendList = pend.length === 0
    ? `<div class="card">${emptyState('receipt', '现在没有待兑现的奖励，真轻松。')}</div>`
    : `<div class="card"><div class="card-head" style="margin-bottom:8px"><div class="card-title">${icon('clock')}待兑现 <span class="card-sub">（${pend.length}）</span></div></div><div class="admin-list">${pend.map((r) => `<div class="admin-row" style="flex-wrap:wrap">
        <span class="icontile ${tileFor(r.icon, 0)}">${itemIcon(r.icon)}</span>
        <div class="admin-main"><span class="admin-name">${esc(r.name)}</span><span class="admin-meta"><span class="pill pill-neutral">${icon('clock')}${esc(r.dateLabel || '')} ${r.time || ''} · ${r.cost}★</span><span class="pill pill-star">待兑现</span></span></div>
        <div class="admin-actions" style="width:auto;gap:6px">
          <button class="btn btn-growth btn-md" data-act="fulfill-open" data-id="${r.id}">${icon('check')}已兑现</button>
          <button class="btn btn-danger btn-md" data-act="cancel-redeem-open" data-id="${r.id}">取消并退星</button>
        </div>
      </div>`).join('')}</div></div>`;
  const histRows = history.map((r) => `<div class="redeem-row" style="padding:8px 4px;border-bottom:1px dashed var(--line)">
      <span class="icontile sm ${tileFor(r.icon, 0)}">${itemIcon(r.icon)}</span>
      <div class="redeem-info"><div class="redeem-name">${esc(r.name)}</div><div class="redeem-meta">${esc(r.dateLabel || '')} ${r.time || ''} · ${r.cost}★${r.handledAt ? ` · 处理于 ${r.handledAt}` : ''}</div></div>
      ${redemptionStatusPill(r.status)}
    </div>`).join('');
  const hist = `<details class="card" style="margin-top:10px;padding:6px 16px">
      <summary style="cursor:pointer;font-weight:700;min-height:56px;display:flex;align-items:center;gap:8px;font-size:16px">${icon('receipt')}历史记录（${history.length}）<span class="muted" style="font-weight:600;font-size:13px">已兑现 / 已取消，不可再操作</span></summary>
      <div style="padding:4px 0 8px">${history.length ? histRows : `<div class="mini-note" style="padding:8px 0 10px">还没有已兑现或已取消的兑换记录。</div>`}</div>
    </details>`;
  return parentHeadHtml('兑换兑现', '孩子兑换后立即扣星并进入“待兑现”。请在这里确认“已兑现”或“取消并退星”；取消会按兑换时的价格退回星星，且不计入每日 10★ 上限。') + pendList + hist;
}
function parentSettingsHtml() {
  const err = UI.settingsErr || {};
  const childVal = UI.childDraft ?? state.childName;
  const petRows = PET_IDS.map((id) => {
    const p = state.pets[id];
    const st = stageForXp(p.xp);
    const isActive = state.activePetId === id;
    const val = UI.petDrafts && UI.petDrafts[id] !== undefined ? UI.petDrafts[id] : p.name;
    const e = err['pet-' + id];
    return `<div class="pet-edit-row ${isActive ? 'active' : ''}">
      <span class="pet-edit-avatar">${petArt(id, st, 'normal', { mini: true })}</span>
      <div class="pet-edit-fields">
        <input class="input" data-set="pet" data-id="${id}" value="${esc(val)}" maxlength="6" aria-label="${PET_META[id].species}名字">
        <span class="pet-lv">${PET_META[id].species} · Lv.${st} ${STAGES[st].name} · 成长值 ${p.xp}${e ? ` · <span style="color:#B23B37">${esc(e)}</span>` : ''}</span>
      </div>
      <div class="pet-edit-actions">
        <button class="btn btn-secondary btn-md" data-act="save-pet" data-id="${id}">保存</button>
        ${isActive ? `<span class="pill pill-growth">${icon('check')}当前宠物</span>` : `<button class="btn btn-outline-growth btn-md" data-act="set-active-pet" data-id="${id}">设为当前</button>`}
      </div>
    </div>`;
  }).join('');
  const lastBackup = state.lastBackupAt;
  const backupDue = !lastBackup || !Number.isFinite(Date.parse(lastBackup)) || (Date.now() - Date.parse(lastBackup) > 7 * 24 * 3600 * 1000);
  const backupWarn = backupDue ? `<div class="warn-strip">${icon('alert')}<span>${lastBackup ? '距上次导出已超过 7 天' : '还没有导出过备份'}。数据只保存在这台 iPad 上，建议每周导出一次。</span></div>` : '';
  return parentHeadHtml('设置与数据', '管理家庭资料、宠物伙伴、声音与语音、家长密码，以及备份、导入与重置。')
  + `<div class="settings-grid">
    <section class="card setting-card wide">
      <div class="setting-head">${icon('nav-pet')}<h3>宠物伙伴</h3><span class="pill pill-growth">9 只全部已解锁</span></div>
      <div class="mini-note">9 只伙伴开局即可自由切换与喂养；改名只影响之后的新喂养记录，不追溯历史。当前宠物会显示在今日迷你卡与星芽乐园。</div>
      <div class="pet-edit-grid">${petRows}</div>
    </section>
    <section class="card setting-card">
      <div class="setting-head">${icon('user')}<h3>家庭资料</h3></div>
      <div class="field">
        <label for="child-name-input">孩子昵称 <span class="req">*</span><span class="count" id="childNameCount">${[...childVal].length}/8</span></label>
        <div class="inline-edit"><input class="input" id="child-name-input" data-set="child" value="${esc(childVal)}" maxlength="8" placeholder="例如：小满" aria-label="孩子昵称"><button class="btn btn-secondary btn-md" data-act="save-child">保存</button></div>
        ${err.child ? `<div class="error">${icon('alert')}<span>${esc(err.child)}</span></div>` : `<div class="hint">1–8 个字符；保存后顶栏问候语立即更新。</div>`}
      </div>
    </section>
    <section class="card setting-card">
      <div class="setting-head">${icon('speaker')}<h3>声音与语音</h3></div>
      <div class="sound-row">
        <span class="sound-ic tile-violet">${icon('speaker')}</span>
        <div class="sound-txt"><b>激励语音</b><small>打卡 / 任务完成时用设备本地中文语音朗读；Toast 第二行同步显示同一句话</small></div>
        <button class="btn btn-secondary btn-md" data-act="test-voice" ${state.voiceOn ? '' : 'disabled'}>试听</button>
        <span class="muted" style="font-size:13px;font-weight:700;min-width:22px;text-align:right">${state.voiceOn ? '开' : '关'}</span>
        <button class="switch" role="switch" aria-checked="${state.voiceOn}" aria-label="激励语音开关" data-act="toggle-voice"></button>
      </div>
      <div class="sound-row">
        <span class="sound-ic tile-growth">${icon('music')}</span>
        <div class="sound-txt"><b>宠物互动音</b><small>切换 / 轻点 / 喂养 / 进化时播放；9 只宠物各有音色，Web Audio 实时合成，无音频文件</small></div>
        <button class="btn btn-secondary btn-md" data-act="test-pet-sound" ${state.petSoundOn ? '' : 'disabled'}>试听</button>
        <span class="muted" style="font-size:13px;font-weight:700;min-width:22px;text-align:right">${state.petSoundOn ? '开' : '关'}</span>
        <button class="switch" role="switch" aria-checked="${state.petSoundOn}" aria-label="宠物互动音开关" data-act="toggle-pet-sound"></button>
      </div>
      <div class="mini-note">两个开关相互独立，关闭只静音对应声音，文字、动画与所有功能结果不变；不可用时自动静默，不发起外链请求、不使用麦克风。</div>
    </section>
    <section class="card setting-card">
      <div class="setting-head">${icon('download')}<h3>数据备份</h3></div>
      <div class="setting-text">上次导出：<b>${lastBackup ? esc(lastBackup) : '尚未导出'}</b><small>建议每周导出一次；导出文件为明文 JSON，请妥善保管。</small></div>
      ${backupWarn}
      <div class="backup-row">
        <button class="btn btn-primary btn-md" data-act="export-backup">${icon('download')}导出备份</button>
        <label class="btn btn-secondary btn-md" for="import-file">${icon('upload')}导入备份</label>
        <input id="import-file" type="file" accept=".json,application/json" class="hide" aria-label="选择备份文件">
      </div>
      <div class="mini-note">导入会先校验并预览，确认后覆盖当前设备上的全部数据；导入会校验格式与账本不变量，失败时不会修改当前数据。</div>
    </section>
    <section class="card setting-card">
      <div class="setting-head">${icon('lock')}<h3>家长密码</h3></div>
      <div class="setting-text">4 位数字 PIN，用于保护家长中心，防止孩子误改。<small>它只是本机防误触软锁，不加密数据；忘记时可通过“忘记 PIN？”重设，原数据保留。</small></div>
      <div><button class="btn btn-secondary btn-md" data-act="pin-change">${icon('shield')}修改家长密码</button></div>
    </section>
    <section class="card setting-card">
      <div class="setting-head">${icon('info')}<h3>安装与帮助</h3></div>
      <div class="setting-text">在 Safari 打开 → 分享 → 添加到主屏幕；正式数据请从主屏幕应用录入。<small>当前版本：v${APP_VERSION}${UI.updateReady ? ' · 有新版本可用，点击“立即更新”后页面会自动重载，数据不受影响。' : ''}</small></div>
      ${offlineStatusHtml()}
      <div><button class="btn ${UI.updateReady ? 'btn-primary' : 'btn-secondary'} btn-md" data-act="check-update">${icon('refresh')}${UI.updateReady ? '立即更新' : '检查更新'}</button></div>
    </section>
    <section class="card setting-card wide" style="border-color:rgba(214,75,71,.35)">
      <div class="setting-head" style="color:#B23B37">${icon('alert')}<h3>重置全部数据</h3></div>
      <div class="setting-text">将删除全部打卡项目、任务、奖励、星星、成长星、9 只宠物的成长与名字、声音设置与家长密码，且无法恢复。<small>建议先导出备份；重置后会回到首次启动引导。</small></div>
      <div><button class="btn btn-danger btn-md" data-act="reset-open">${icon('trash')}重置全部数据</button></div>
    </section>
  </div>`;
}
function offlineStatusHtml() {
  const o = UI.offline || {};
  if (!o.supported) return '';
  if (o.ready) {
    return `<div class="mini-note" style="color:#2F7D5B">${icon('shield')}离线已就绪：应用外壳已缓存，断网也可打开（缓存 ${o.cached}/${o.total} 个文件）。</div>`;
  }
  if (o.controlled) {
    return `<div class="mini-note" style="color:#B7791F">${icon('alert')}离线缓存仍在补齐（${o.cached}/${o.total} 个文件）。请保持联网并停留在应用内，补完后即可断网使用。</div>`;
  }
  return `<div class="mini-note" style="color:#B7791F">${icon('alert')}离线缓存尚未就绪。请保持联网，从主屏幕应用完整打开一次后再试。</div>`;
}
function parentSectionHtml() {
  switch (UI.parentSection) {
    case 'checkin': return adminCheckinHtml();
    case 'task': return adminTaskHtml();
    case 'reward': return adminRewardHtml();
    case 'fulfill': return fulfillHtml();
    case 'records': return parentHeadHtml('记录与调整', '复用成长记录组件：查看任意日期的时间线，撤销 active 完成记录，或做带原因的余额调整。') + recordsHtml(true);
    case 'settings': return parentSettingsHtml();
    default: return adminCheckinHtml();
  }
}
function parentHtml() {
  return `<div class="parent-app">
    <header class="parent-top">
      <div class="parent-top-left"><h1>家长中心</h1><span class="pill pill-violet pill-lg">${icon('shield')}家长模式</span></div>
      <button class="btn btn-secondary btn-md" data-act="exit-parent">${icon('left')}返回儿童模式</button>
    </header>
    <div class="parent-body">${parentNavHtml()}<div class="pcontent" id="pcontent"><div class="pcontent-inner">${parentSectionHtml()}</div></div></div>
  </div>`;
}

/* ============================================================
   首次启动引导
   ============================================================ */
function guidePreviewText() {
  const g = UI.guide;
  const name = (g.childName || '').trim() || '小朋友';
  const pet = (g.petName || '').trim() || PET_META[PET_IDS[0]].name;
  return `${greeting(state.clock)}，${name}！我是${pet}，以后请多关照。`;
}
function keypadHtml(act, fnLabel, fnAct, fnDisabled = false) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  let html = keys.map((k) => `<button class="pin-key" data-act="${act}" data-key="${k}">${k}</button>`).join('');
  html += `<button class="pin-key fn" data-act="${fnAct}" ${fnDisabled ? 'disabled' : ''}>${fnLabel}</button>`;
  html += `<button class="pin-key" data-act="${act}" data-key="0">0</button>`;
  html += `<button class="pin-key fn" data-act="${act}" data-key="del" aria-label="删除一位">⌫</button>`;
  return `<div class="pinpad">${html}</div>`;
}
/* 星星数量：点加减或直接键入数字（对家长更省事，不用连点 24 次） */
function starNumInput(field, value, min, max, label) {
  const n = Number(value);
  const v = value !== '' && value != null && Number.isFinite(n) ? n : '';
  return `<div class="stepper-input"><input type="text" inputmode="numeric" pattern="[0-9]*" data-form-num="${field}" data-min="${min}" data-max="${max}" value="${v}" aria-label="${label}（${min}–${max}）" autocomplete="off"><span class="unit" aria-hidden="true">★</span></div>`;
}
function refreshGuidePinDots() {
  const g = UI.guide;
  if (!g) return;
  const box = $('.guide-card .pin-dots');
  if (!box) { renderApp(); return; }
  const n = String(g.pinInput || '').length;
  const dots = box.querySelectorAll('.pin-dot');
  if (dots.length === 4) {
    dots.forEach((d, i) => d.classList.toggle('filled', i < n));
    box.setAttribute('aria-label', `已输入 ${n} 位`);
    box.classList.toggle('shake', !!g.shake);
    const err = $('.guide-card .pin-error');
    if (err) err.textContent = g.error || '';
  } else {
    renderApp();
  }
}
function guidePinDots() {
  const g = UI.guide;
  const n = g.pinInput.length;
  return `<div class="pin-dots ${g.shake ? 'shake' : ''}" aria-label="已输入 ${n} 位">${[0, 1, 2, 3].map((i) => `<span class="pin-dot ${i < n ? 'filled' : ''}"></span>`).join('')}</div>`;
}
function guideHtml() {
  const g = UI.guide;
  const step = g.step;
  const prog = `<div class="guide-progress" aria-label="引导进度">${[0, 1, 2].map((i) => `<span class="gp-dot ${i < step ? 'done' : i === step ? 'now' : ''}"></span>`).join('')}</div>`;
  let body = '';
  if (step === 0) {
    body = `<div class="guide-art">${appMarkSvg()}<div class="pet-holder">${petArt('fire', 2, 'happy')}</div></div>
      <h2 class="guide-title">欢迎来到星芽</h2>
      <p class="guide-sub">每天一点点，把好习惯装进星星罐，再和火苗兽还有它的伙伴们一起慢慢长大。</p>
      <div class="guide-actions"><button class="btn btn-primary" data-act="guide-start">开始设置</button></div>
      <div class="guide-foot">${icon('lock')}所有数据只保存在这台 iPad 上</div>`;
  } else if (step === 1) {
    const childLen = [...(g.childName || '')].length, petLen = [...(g.petName || '')].length;
    body = `<h2 class="guide-title">先认识一下你们</h2>
      <p class="guide-sub">先告诉星芽怎么称呼你们；之后都可以在家长中心修改。</p>
      <div class="guide-form">
        <div class="field ${g.errors && g.errors.childName ? 'invalid' : ''}">
          <label for="guide-child">孩子的昵称 <span class="req">*</span><span class="count" data-guide-count="childName">${childLen}/8</span></label>
          <input class="input" id="guide-child" data-guide="childName" value="${esc(g.childName || '')}" maxlength="8" placeholder="例如：小满" autocomplete="off">
          ${g.errors && g.errors.childName ? `<div class="error">${icon('alert')}<span>${esc(g.errors.childName)}</span></div>` : ''}
        </div>
        <div class="field ${g.errors && g.errors.petName ? 'invalid' : ''}">
          <label for="guide-pet">默认宠物“火苗兽”的名字 <span class="count" data-guide-count="petName">${petLen}/6</span></label>
          <input class="input" id="guide-pet" data-guide="petName" value="${esc(g.petName || '')}" maxlength="6" placeholder="火苗兽" autocomplete="off">
          <div class="hint">星芽岛还有青叶兽、电光兽等八位伙伴，<b>全部已经解锁</b>，之后可在家长中心改名。</div>
          ${g.errors && g.errors.petName ? `<div class="error">${icon('alert')}<span>${esc(g.errors.petName)}</span></div>` : ''}
        </div>
        <div class="guide-preview" id="guide-preview">${esc(guidePreviewText())}</div>
        <div class="template-box">
          <div><b>启用推荐打卡、任务和奖励</b><small>之后可在家长中心修改或归档；关闭模板时 9 只宠物仍全部可用。</small>
            ${g.templateOn ? `<div class="template-pills"><span class="pill pill-sm pill-star">3 个打卡</span><span class="pill pill-sm pill-sky">5 个任务</span><span class="pill pill-sm pill-coral">6 个奖励</span></div>` : `<div class="template-pills"><span class="pill pill-sm pill-neutral">关闭后将得到空白的打卡、任务与奖励</span></div>`}
          </div>
          <button class="switch" role="switch" aria-checked="${g.templateOn}" aria-label="启用推荐模板" data-act="guide-toggle-template"></button>
        </div>
        <div class="pin-error" style="text-align:left">${esc(g.error || '')}</div>
      </div>
      <div class="guide-actions"><button class="btn btn-secondary" data-act="guide-back">上一步</button><button class="btn btn-primary" data-act="guide-next">下一步</button></div>`;
  } else {
    const phase = g.pinPhase;
    body = `<h2 class="guide-title">设置家长密码</h2>
      <p class="guide-sub">家长密码用于保护打卡、任务、奖励和兑换兑现，避免孩子误改。它只是本机的防误触锁，请记住它。</p>
      <div class="pinpad-title" style="font-size:18px;margin-top:2px">${phase === 'new' ? '输入 4 位家长密码' : '再输入一次，确认密码'}</div>
      ${guidePinDots()}
      <div class="pin-error">${esc(g.error || '')}</div>
      ${keypadHtml('guide-key', '清空', 'guide-pin-clear')}
      <div class="guide-actions"><button class="btn btn-secondary" data-act="guide-back">上一步</button></div>
      <div class="guide-foot">${icon('shield')}密码仅保存在本机，并以加盐摘要保护</div>`;
  }
  return `<div class="guide-wrap"><div class="guide-brand">${appMarkSvg()}<b>星芽</b></div><div class="guide-card">${prog}${body}</div></div>`;
}

/* ============================================================
   浮层：PIN、弹层、进化庆祝
   ============================================================ */
function pinOverlayHtml() {
  const p = UI.pin;
  if (!p) return '';
  if (p.mode === 'forgot') {
    return `<div class="modal-mask" data-act="mask-close"><div class="modal sm" role="dialog" aria-modal="true" aria-label="忘记家长密码">
      <div class="modal-head"><div><div class="modal-title">忘记家长密码？</div><div class="modal-sub">本应用只有本机数据，家长密码只是防误触软锁。输入确认短语后可直接重设新密码，原有数据全部保留。</div></div><button class="modal-close" data-act="close-pin" aria-label="关闭">${icon('x')}</button></div>
      <div class="modal-body">
        <div class="field ${p.error ? 'invalid' : ''}"><label for="pin-phrase">请输入确认短语</label><input class="input" id="pin-phrase" data-pin="phrase" value="${esc(p.phrase || '')}" placeholder="重置家长密码" autocomplete="off">${p.error ? `<div class="error">${icon('alert')}<span>${esc(p.error)}</span></div>` : `<div class="hint">确认短语为：重置家长密码</div>`}</div>
      </div>
      <div class="modal-foot"><button class="btn btn-secondary btn-md" data-act="close-pin">取消</button><button class="btn btn-violet btn-md" data-act="pin-forgot-submit">确认重置</button></div>
    </div></div>`;
  }
  const titles = { verify: '家长验证', change: '修改家长密码', reset: '设置新家长密码' };
  const title = titles[p.mode] || '家长验证';
  let sub = '请输入 4 位家长密码';
  if (p.mode === 'change') sub = p.step === 'old' ? '请输入当前家长密码' : p.step === 'new' ? '请输入新的 4 位家长密码' : '请再次输入新密码确认';
  if (p.mode === 'reset') sub = p.step === 'new' ? '请输入新的 4 位家长密码' : '请再次输入新密码确认';
  const n = p.input.length;
  const dots = `<div class="pin-dots ${p.shake ? 'shake' : ''}" aria-label="已输入 ${n} 位">${[0, 1, 2, 3].map((i) => `<span class="pin-dot ${i < n ? 'filled' : ''}"></span>`).join('')}</div>`;
  const fnLabel = p.mode === 'verify' && p.step === 'old' ? '忘记 PIN？' : '清空';
  const fnAct = p.mode === 'verify' && p.step === 'old' ? 'pin-forgot-open' : 'pin-clear';
  return `<div class="modal-mask" data-act="mask-close"><div class="modal xs" role="dialog" aria-modal="true" aria-label="${title}" style="width:min(400px,100%)">
    <div class="modal-head" style="margin-bottom:2px"><div><div class="pinpad-title" style="text-align:left">${title}</div><div class="pinpad-sub" style="text-align:left">${sub}</div></div><button class="modal-close" data-act="close-pin" aria-label="关闭">${icon('x')}</button></div>
    <div class="modal-body" style="gap:2px">${dots}<div class="pin-error">${esc(p.error || '')}</div>${keypadHtml('pin-key', fnLabel, fnAct)}</div>
  </div></div>`;
}
function confirmModalHtml(inner, size = 'sm', extra = '') {
  return `<div class="modal-mask" data-act="mask-close"><div class="modal ${size}" role="dialog" aria-modal="true" ${extra}>${inner}</div></div>`;
}
function formError(field, msg) { return msg ? `<div class="error">${icon('alert')}<span>${esc(msg)}</span></div>` : ''; }
function iconPickerHtml(current) {
  return `<div class="icon-grid" role="group" aria-label="选择图标">${ICON_CHOICES.map((ic) => `<button type="button" class="icon-opt ${ic === current ? 'active' : ''}" data-act="form-icon" data-icon="${ic}" aria-label="${ICON_LABEL[ic] || ic}" aria-pressed="${ic === current}">${itemIcon(ic)}</button>`).join('')}</div>`;
}
function modalHtml() {
  const m = UI.modal;
  if (!m) return '';
  const X = `<button class="modal-close" data-act="close-modal" aria-label="关闭">${icon('x')}</button>`;
  if (m.type === 'redeem-confirm') {
    const r = state.rewards.find((x) => x.id === m.rewardId);
    if (!r) return '';
    return confirmModalHtml(`<div class="modal-head"><div></div>${X}</div>
      <div class="reward-hero"><span class="icontile lg ${tileFor(r.icon, r.sort)}">${itemIcon(r.icon)}</span><div class="modal-title">用 ${r.cost}★ 兑换「${esc(r.name)}」？</div>${r.desc ? `<div class="modal-sub">${esc(r.desc)}</div>` : ''}</div>
      <div class="modal-body" style="margin-top:12px"><div class="balance-preview"><span>现在 ${state.S}★</span><span class="arrow">→</span><span class="after">兑换后 ${state.S - r.cost}★</span></div><div class="mini-note" style="text-align:center">确认后立即扣星并进入“待兑现”，不提供 5 秒撤销；反悔可由家长在待兑现阶段取消并退星。</div></div>
      <div class="modal-foot"><button class="btn btn-secondary btn-md" data-act="close-modal">再想想</button><button class="btn btn-primary btn-md" data-act="confirm-redeem" data-id="${r.id}">确认兑换</button></div>`, 'sm');
  }
  if (m.type === 'fulfill-confirm') {
    const r = state.redemptions.find((x) => x.id === m.id);
    if (!r) return '';
    return confirmModalHtml(`<div class="modal-head"><div></div>${X}</div>
      <div class="confirm-center"><div class="modal-icon tile-growth">${icon('check')}</div><div class="modal-title">确认已经兑现「${esc(r.name)}」？</div><div class="modal-sub">确认后不可取消；星星已在兑换时扣除，不会再次扣星。</div></div>
      <div class="modal-foot" style="justify-content:center"><button class="btn btn-secondary btn-md" data-act="close-modal">再想想</button><button class="btn btn-growth btn-md" data-act="confirm-fulfill" data-id="${r.id}">确认已兑现</button></div>`, 'sm');
  }
  if (m.type === 'cancel-redeem-confirm') {
    const r = state.redemptions.find((x) => x.id === m.id);
    if (!r) return '';
    return confirmModalHtml(`<div class="modal-head"><div></div>${X}</div>
      <div class="confirm-center"><div class="modal-icon tile-coral">${icon('undo')}</div><div class="modal-title">取消这次兑换？</div></div>
      <div class="modal-body" style="margin-top:12px"><div class="confirm-box"><div>将把 <b>${r.cost}★</b> 退回星星罐；退星不计入今日 10★ 上限。</div><div>兑换记录会保留并标记为“已取消”，不会删除。</div></div></div>
      <div class="modal-foot" style="justify-content:center"><button class="btn btn-secondary btn-md" data-act="close-modal">再想想</button><button class="btn btn-danger-solid btn-md" data-act="confirm-cancel-redeem" data-id="${r.id}">确认取消并退星</button></div>`, 'sm');
  }
  if (m.type === 'admin-confirm') {
    const kindName = m.kind === 'checkin' ? '打卡项目' : m.kind === 'task' ? '任务' : '奖励';
    const item = (m.kind === 'checkin' ? state.checkinItems : m.kind === 'task' ? state.tasks : state.rewards).find((x) => x.id === m.id);
    const name = item ? item.name : '';
    if (m.action === 'archive') {
      return confirmModalHtml(`<div class="modal-head"><div><div class="modal-title">归档这个${kindName}？</div><div class="modal-sub">归档后孩子将看不到这个${kindName}，历史记录会保留；之后可随时恢复。</div></div>${X}</div>
        <div class="confirm-box"><b>${esc(name)}</b></div>
        <div class="modal-foot"><button class="btn btn-secondary btn-md" data-act="close-modal">取消</button><button class="btn btn-primary btn-md" data-act="confirm-admin" data-action="archive">确认归档</button></div>`, 'sm');
    }
    return confirmModalHtml(`<div class="modal-head"><div><div class="modal-title">删除这个${kindName}？</div><div class="modal-sub">只有从未被完成 / 兑换过的项目可以彻底删除，删除后无法恢复。</div></div>${X}</div>
      <div class="confirm-box"><b>${esc(name)}</b></div>
      <div class="modal-foot"><button class="btn btn-secondary btn-md" data-act="close-modal">取消</button><button class="btn btn-danger-solid btn-md" data-act="confirm-admin" data-action="delete">确认删除</button></div>`, 'sm');
  }
  if (m.type === 'revoke-confirm') {
    const c = (state.facts.completions || []).find((x) => x.id === m.id);
    if (!c || c.status !== 'active') return '';
    const dayInfo = (state.derived.daily || {})[c.date] || { earned: 0 };
    const eBefore = dayInfo.earned || 0;
    const eAfter = Math.max(0, eBefore - c.rewardStars);
    const a = splitDay(eBefore), b = splitDay(eAfter);
    const dStar = b.star - a.star, dGrowth = b.growth - a.growth;
    const newS = state.S + dStar, newG = state.G + dGrowth;
    const blocked = newS < 0 || newG < 0;
    const kindName = c.kind === 'checkin' ? '打卡' : '任务';
    return confirmModalHtml(`<div class="modal-head"><div><div class="modal-title">撤销这条${kindName}记录？</div><div class="modal-sub">${esc(c.nameSnapshot)} · 奖励 +${c.rewardStars}★</div></div>${X}</div>
      <div class="modal-body">
        <div class="confirm-box"><div>撤销后，当日获得变为 <b>${eAfter}★</b>：星星 <b>${dStar < 0 ? '−' + Math.abs(dStar) : dStar}★</b>、成长星 <b>${dGrowth < 0 ? '−' + Math.abs(dGrowth) : dGrowth}★</b>。</div>${blocked ? `<div>撤销后余额不足：星星 ${newS < 0 ? '−' + Math.abs(newS) : newS}★，成长星 ${newG < 0 ? '−' + Math.abs(newG) : newG}★。</div>` : `<div>撤销后余额仍充足（星星 ${newS}★，成长星 ${newG}）。</div>`}</div>
        ${blocked ? `<div class="warn-strip">${icon('alert')}<span>撤销后${newS < 0 ? '星星' : '成长星'}余额会变成负数，无法撤销。请先调整余额。</span></div>` : `<div class="mini-note">撤销后，该${kindName}${c.date === state.today ? '今天恢复为可重新完成' : '只回退账本，不生成今日可做项'}；旧记录保留并标记为“已撤销”。</div>`}
      </div>
      <div class="modal-foot">${blocked ? `<button class="btn btn-secondary btn-md" data-act="close-modal">知道了</button>` : `<button class="btn btn-secondary btn-md" data-act="close-modal">再想想</button><button class="btn btn-danger-solid btn-md" data-act="confirm-revoke">确认撤销</button>`}</div>`, 'sm');
  }
  if (m.type === 'adjust') {
    const amt = m.amount === '' || m.amount == null ? 0 : Number(m.amount) || 0;
    const sign = m.dir === 'inc' ? 1 : -1;
    const raw = m.account === 'stars' ? state.S + sign * amt : state.G + sign * amt;
    const invalid = raw < 0 || amt < 1;
    const unit = m.account === 'stars' ? '★' : '颗';
    const accName = m.account === 'stars' ? '星星' : '成长星';
    const reasonQuick = ['补录打卡', '活动奖励', '纠正误操作', '其他'];
    return confirmModalHtml(`<div class="modal-head"><div><div class="modal-title">余额调整</div><div class="modal-sub">调整不计入每日 10★ 上限；保存后生成不可修改的调整记录。</div></div>${X}</div>
      <div class="modal-body">
        <div class="row wrap"><span class="field-label">账户</span><div class="seg" style="min-height:56px"><button class="${m.account === 'stars' ? 'active' : ''}" data-act="adjust-set" data-key="account" data-val="stars">${icon('star')}星星</button><button class="${m.account === 'growth' ? 'active' : ''}" data-act="adjust-set" data-key="account" data-val="growth">${icon('sprout')}成长星</button></div></div>
        <div class="row wrap"><span class="field-label">方向</span><div class="seg" style="min-height:56px"><button class="${m.dir === 'inc' ? 'active' : ''}" data-act="adjust-set" data-key="dir" data-val="inc">增加</button><button class="${m.dir === 'dec' ? 'active' : ''}" data-act="adjust-set" data-key="dir" data-val="dec">减少</button></div></div>
        <div class="row wrap"><span class="field-label">数量</span><div class="stepper"><button data-act="adjust-amount" data-delta="-1" ${amt <= 1 ? 'disabled' : ''} aria-label="减少">−</button>${starNumInput('amount', m.amount, 1, 99, '调整数量')}<button data-act="adjust-amount" data-delta="1" ${amt >= 99 ? 'disabled' : ''} aria-label="增加">+</button></div><div class="quick-opts"><button class="quick-opt" data-act="adjust-quick" data-val="1">+1</button><button class="quick-opt" data-act="adjust-quick" data-val="5">+5</button><button class="quick-opt" data-act="adjust-quick" data-val="10">+10</button></div></div>
        <div class="field ${m.error ? 'invalid' : ''}"><label>原因 <span class="req">*</span></label><div class="quick-opts">${reasonQuick.map((r) => `<button type="button" class="quick-opt ${m.reason === r ? 'active' : ''}" data-act="adjust-reason" data-val="${r}">${r}</button>`).join('')}</div><input class="input" data-form="reason" value="${esc(m.reason || '')}" maxlength="40" placeholder="请填写原因（1–40 字符）" aria-label="调整原因">${formError('reason', m.error)}</div>
        <div class="confirm-box" style="${invalid ? 'border-color:rgba(214,75,71,.45);background:#FFF9F8;color:#9F2F2B' : ''}">
          <div data-adjust-preview>${amt < 1 ? '请输入 1–99 之间的数量' : invalid ? `余额不足，最多可减少 ${m.account === 'stars' ? state.S : state.G} ${unit}` : `调整后：${accName} ${raw}${unit}`}</div>
        </div>
      </div>
      <div class="modal-foot"><button class="btn btn-secondary btn-md" data-act="close-modal">取消</button><button class="btn btn-primary btn-md" data-act="confirm-adjust" ${invalid ? 'disabled' : ''}>保存调整</button></div>`, 'sm');
  }
  if (m.type === 'reset-confirm') {
    return confirmModalHtml(`<div class="modal-head"><div></div>${X}</div>
      <div class="confirm-center"><div class="modal-icon tile-coral" style="background:var(--danger-soft);color:#B23B37">${icon('alert')}</div><div class="modal-title">重置全部数据？</div></div>
      <div class="modal-body" style="margin-top:12px"><div class="confirm-box"><div>将删除全部打卡项目、任务、奖励、星星、成长星、9 只宠物的成长与名字、声音设置与家长密码，且无法恢复。</div><div>建议先导出备份；重置后会回到首次启动引导。</div></div>
        <button type="button" class="check-row ${m.checked ? 'checked' : ''}" data-act="toggle-reset-check" aria-pressed="${!!m.checked}"><span class="check-box">${m.checked ? icon('check') : ''}</span><span>我已了解并已备份（或确认不需要备份）</span></button>
      </div>
      <div class="modal-foot" style="justify-content:center"><button class="btn btn-secondary btn-md" data-act="close-modal">取消</button><button class="btn btn-danger-solid btn-md" data-act="confirm-reset" ${m.checked ? '' : 'disabled'}>重置全部数据</button></div>`, 'sm');
  }
  if (m.type === 'import-preview') {
    const sm = m.summary;
    return confirmModalHtml(`<div class="modal-head"><div><div class="modal-title">导入备份预览</div><div class="modal-sub">${esc(m.filename || '备份文件')} · 导出时间 ${esc(m.exportedAt || '未知')}</div></div>${X}</div>
      <div class="modal-body"><div class="confirm-box"><div>打卡项目 <b>${sm.checkinItems}</b> 个 · 任务 <b>${sm.tasks}</b> 个 · 奖励 <b>${sm.rewards}</b> 个</div><div>完成记录 <b>${sm.completions}</b> 条 · 兑换记录 <b>${sm.redemptions}</b> 条 · 喂养记录 <b>${sm.feedings}</b> 条</div><div>宠物伙伴 <b>${sm.pets}</b> 只 · 调整记录 <b>${sm.adjustments}</b> 条</div></div>
        <div class="warn-strip">${icon('alert')}<span>导入会覆盖当前设备上的全部数据，且不可撤销。建议先导出当前数据。</span></div></div>
      <div class="modal-foot"><button class="btn btn-secondary btn-md" data-act="close-modal">取消</button><button class="btn btn-primary btn-md" data-act="confirm-import">确认导入并覆盖</button></div>`, 'sm');
  }
  if (m.type === 'import-error') {
    return confirmModalHtml(`<div class="modal-head"><div><div class="modal-title">无法导入备份</div><div class="modal-sub">${esc(m.message || '不是有效的星芽备份文件')}</div></div>${X}</div>
      <div class="modal-body"><div class="confirm-box">请确认选择的是由本应用导出的 JSON 备份文件；当前数据没有被修改。</div></div>
      <div class="modal-foot"><button class="btn btn-secondary btn-md" data-act="close-modal">知道了</button></div>`, 'sm');
  }
  if (m.type === 'checkin-form' || m.type === 'task-form' || m.type === 'reward-form') {
    const isNew = m.mode === 'new';
    const errs = m.errors || {};
    const titles = m.type === 'checkin-form' ? '打卡项目' : m.type === 'task-form' ? '任务' : '奖励';
    let fields = '';
    if (m.type === 'checkin-form') {
      fields = `<div class="field ${errs.name ? 'invalid' : ''}"><label for="f-name">名称 <span class="req">*</span><span class="count" data-form-count="name">${[...(m.name || '')].length}/16</span></label><input class="input" id="f-name" data-form="name" value="${esc(m.name || '')}" maxlength="16" placeholder="例如：按时睡觉" autocomplete="off">${formError('name', errs.name)}</div>
        <div class="field ${errs.icon ? 'invalid' : ''}"><label>图标</label>${iconPickerHtml(m.icon)}${formError('icon', errs.icon)}</div>
        <div class="field ${errs.reward ? 'invalid' : ''}"><label>奖励星星（1–5★）</label><div class="row wrap"><div class="stepper"><button data-act="form-step" data-field="reward" data-delta="-1" ${Number(m.reward) <= 1 ? 'disabled' : ''} aria-label="减少">−</button>${starNumInput('reward', m.reward, 1, 5, '奖励星星')}<button data-act="form-step" data-field="reward" data-delta="1" ${Number(m.reward) >= 5 ? 'disabled' : ''} aria-label="增加">+</button></div><div class="quick-opts">${[1, 2, 3, 4, 5].map((n) => `<button class="quick-opt ${Number(m.reward) === n ? 'active' : ''}" data-act="form-set" data-field="reward" data-val="${n}">${n}★</button>`).join('')}</div></div><div class="hint">每个打卡项目每天可打卡 1 次，始终按每天出现；需要按星期或单日安排请用“任务管理”。</div>${formError('reward', errs.reward)}</div>`;
    } else if (m.type === 'task-form') {
      fields = `<div class="field ${errs.name ? 'invalid' : ''}"><label for="f-name">名称 <span class="req">*</span><span class="count" data-form-count="name">${[...(m.name || '')].length}/16</span></label><input class="input" id="f-name" data-form="name" value="${esc(m.name || '')}" maxlength="16" placeholder="例如：给植物浇水" autocomplete="off">${formError('name', errs.name)}</div>
        <div class="field ${errs.icon ? 'invalid' : ''}"><label>图标</label>${iconPickerHtml(m.icon)}${formError('icon', errs.icon)}</div>
        <div class="form-grid">
          <div class="field ${errs.reward ? 'invalid' : ''}"><label>奖励星星（1–10★）</label><div class="stepper"><button data-act="form-step" data-field="reward" data-delta="-1" ${Number(m.reward) <= 1 ? 'disabled' : ''} aria-label="减少">−</button>${starNumInput('reward', m.reward, 1, 10, '奖励星星')}<button data-act="form-step" data-field="reward" data-delta="1" ${Number(m.reward) >= 10 ? 'disabled' : ''} aria-label="增加">+</button></div>${formError('reward', errs.reward)}</div>
          <div class="field"><label>快捷奖励</label><div class="quick-opts">${[1, 2, 3, 5].map((n) => `<button class="quick-opt ${Number(m.reward) === n ? 'active' : ''}" data-act="form-set" data-field="reward" data-val="${n}">${n}★</button>`).join('')}</div><div class="hint">也可以直接点上面的数字框输入</div></div>
        </div>
        <div class="field ${errs.schedule ? 'invalid' : ''}"><label>重复方式</label><div class="seg" style="min-height:56px"><button class="${m.repeat === 'daily' ? 'active' : ''}" data-act="form-repeat" data-val="daily">每天</button><button class="${m.repeat === 'weekly' ? 'active' : ''}" data-act="form-repeat" data-val="weekly">指定星期</button><button class="${m.repeat === 'once' ? 'active' : ''}" data-act="form-repeat" data-val="once">仅某天</button></div>
          ${m.repeat === 'weekly' ? `<div class="weekday-row" style="margin-top:6px">${['一', '二', '三', '四', '五', '六', '日'].map((lbl, i) => `<button type="button" class="wd-btn ${m.weekdays.includes(i + 1) ? 'active' : ''}" data-act="form-weekday" data-day="${i + 1}" aria-pressed="${m.weekdays.includes(i + 1)}">${lbl}</button>`).join('')}</div><div class="hint">至少选择 1 天；例如“上学的日子”可选周一至周五。</div>` : ''}
          ${m.repeat === 'once' ? `<div style="margin-top:6px"><input class="input" type="date" data-form="date" value="${esc(m.date || state.today)}" aria-label="选择日期"><div class="hint">仅在该日期出现；早于今天的日期不会出现在今日。</div></div>` : ''}
          ${formError('schedule', errs.schedule)}
        </div>`;
    } else {
      fields = `<div class="field ${errs.name ? 'invalid' : ''}"><label for="f-name">名称 <span class="req">*</span><span class="count" data-form-count="name">${[...(m.name || '')].length}/16</span></label><input class="input" id="f-name" data-form="name" value="${esc(m.name || '')}" maxlength="16" placeholder="例如：周末全家去野餐" autocomplete="off">${formError('name', errs.name)}</div>
        <div class="field ${errs.desc ? 'invalid' : ''}"><label for="f-desc">说明（可选）<span class="count" data-form-count="desc">${[...(m.desc || '')].length}/40</span></label><textarea class="input" id="f-desc" data-form="desc" maxlength="40" placeholder="给孩子的一句说明，最多 40 字">${esc(m.desc || '')}</textarea>${formError('desc', errs.desc)}</div>
        <div class="field ${errs.icon ? 'invalid' : ''}"><label>图标</label>${iconPickerHtml(m.icon)}${formError('icon', errs.icon)}</div>
        <div class="field ${errs.cost ? 'invalid' : ''}"><label>所需星星（1–99★）</label><div class="row wrap"><div class="stepper"><button data-act="form-step" data-field="cost" data-delta="-1" ${Number(m.cost) <= 1 ? 'disabled' : ''} aria-label="减少">−</button>${starNumInput('cost', m.cost, 1, 99, '所需星星')}<button data-act="form-step" data-field="cost" data-delta="1" ${Number(m.cost) >= 99 ? 'disabled' : ''} aria-label="增加">+</button></div><div class="quick-opts"><button class="quick-opt" data-act="form-step" data-field="cost" data-delta="-5" ${Number(m.cost) <= 1 ? 'disabled' : ''}>−5</button><button class="quick-opt" data-act="form-step" data-field="cost" data-delta="5" ${Number(m.cost) >= 99 ? 'disabled' : ''}>+5</button></div></div><div class="hint">直接点数字框输入，例如 25；也可以用加减和 ±5 微调。</div>${formError('cost', errs.cost)}</div>`;
    }
    return confirmModalHtml(`<div class="modal-head"><div><div class="modal-title">${isNew ? '新建' : '编辑'}${titles}</div><div class="modal-sub">${m.type === 'checkin-form' ? '完成后获得星星，计入每日 10★ 上限；多个打卡项目互相独立。' : m.type === 'task-form' ? '保存后立即刷新今日列表；修改不会改变已有记录的展示快照。' : '保存后立即刷新星星商店；已有兑换记录保留当时的价格与名称快照。'}</div></div>${X}</div>
      <div class="modal-body">${fields}</div>
      <div class="modal-foot"><button class="btn btn-secondary btn-md" data-act="close-modal">取消</button><button class="btn btn-primary btn-md" data-act="save-${m.type === 'checkin-form' ? 'checkin' : m.type === 'task-form' ? 'task' : 'reward'}">保存</button></div>`, '');
  }
  return '';
}
function evoOverlayHtml() {
  const e = UI.evo;
  if (!e) return '';
  const pet = state.pets[e.petId];
  const title = `「${pet.name}」长大啦！`;
  const showBtn = e.showBtn || e.skipped;
  return `<div class="modal-mask evo-mask" data-act="evo-mask"><div class="evo-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <span class="evo-spark" style="left:28px;top:52px;font-size:26px" aria-hidden="true">✦</span>
    <span class="evo-spark" style="right:34px;top:88px;font-size:20px;animation-delay:.4s" aria-hidden="true">✦</span>
    <span class="evo-spark" style="left:56px;bottom:92px;font-size:18px;animation-delay:.8s" aria-hidden="true">✦</span>
    <span class="evo-spark" style="right:64px;bottom:64px;font-size:24px;animation-delay:.2s" aria-hidden="true">✦</span>
    <div class="evo-tag">${icon('sparkle')}成长时刻</div>
    <div class="evo-title">${esc(title)}</div>
    <div class="evo-stage-change">Lv.${e.oldStage} ${STAGES[e.oldStage].name} → Lv.${e.newStage} ${STAGES[e.newStage].name}</div>
    <div class="evo-art ${showBtn ? '' : 'animating'}">${petArt(e.petId, e.newStage, 'happy')}</div>
    <div class="evo-copy">${UNLOCK_COPY[e.newStage]}</div>
    ${showBtn ? `<button class="btn btn-primary evo-btn" data-act="evo-dismiss">太棒了！</button>` : `<div class="evo-hint">轻点任意位置跳过动画</div>`}
  </div></div>`;
}
function renderOverlay() {
  const root = $('#overlay-root');
  if (!root) return;
  const prevKey = root.dataset.key || '';
  let html = '';
  if (UI.pin) html += pinOverlayHtml();
  else if (UI.evo) html += evoOverlayHtml();
  else if (UI.modal) html += modalHtml();
  const nextKey = UI.pin ? 'pin' : UI.evo ? 'evo' : UI.modal ? `modal:${UI.modal.type}:${UI.modal.mode || ''}:${UI.modal.id || ''}` : '';
  // 同一弹层内的局部刷新（PIN 输入、步进器、图标选择等）跳过入场动画，避免整层重播造成闪烁
  root.dataset.key = nextKey;
  root.classList.toggle('no-anim', !!nextKey && nextKey === prevKey);
  root.innerHTML = html;
}

/* PIN 圆点原地更新：不重建弹层 DOM，避免整层动画重播 */
function refreshPinDots() {
  const p = UI.pin;
  if (!p) return;
  const box = $('#overlay-root .pin-dots');
  if (!box) { renderOverlay(); return; }
  const n = p.input.length;
  const dots = box.querySelectorAll('.pin-dot');
  if (dots.length === 4) {
    dots.forEach((d, i) => d.classList.toggle('filled', i < n));
    box.setAttribute('aria-label', `已输入 ${n} 位`);
    box.classList.toggle('shake', !!p.shake);
  } else {
    renderOverlay();
  }
}
function renderToast() {
  const root = $('#toast-root');
  if (!UI.toast) { root.innerHTML = ''; return; }
  const t = UI.toast;
  root.innerHTML = `<div class="toast ${t.undoable ? '' : 'toast-info'}" role="status">
    <div class="toast-body"><div class="toast-main">${esc(t.main)}</div>${t.sub ? `<div class="toast-sub">${esc(t.sub)}</div>` : ''}</div>
    ${t.undoable ? `<button class="toast-undo" data-act="toast-undo">撤销</button>` : ''}
    ${t.undoable ? `<div class="toast-progress" style="animation-duration:${t.timeout || 5000}ms"></div>` : ''}
  </div>`;
}
function showToast({ main, sub = '', undoable = false, undo = null, timeout = 5000 }) {
  if (UI.toastTimer) { clearTimeout(UI.toastTimer); UI.toastTimer = null; }
  const id = ++UI.seq;
  UI.toast = { id, main, sub, undoable, undo, timeout };
  renderToast();
  UI.toastTimer = setTimeout(() => {
    if (UI.toast && UI.toast.id === id) { UI.toast = null; renderToast(); }
  }, timeout);
}
function closeToast() {
  if (UI.toastTimer) { clearTimeout(UI.toastTimer); UI.toastTimer = null; }
  if (UI.toast) { UI.toast = null; renderToast(); }
}

/* ============ 成长记录（真实数据派生） ============ */
function dateKeyOf(month, day) {
  const y = state.recordsYear || new Date().getFullYear();
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
function dateTitle(month, day) { return `${month}月${day}日`; }
function dotsFor(month, day) {
  const key = dateKeyOf(month, day);
  const info = (state.derived.daily || {})[key] || { earned: 0, stars: 0, growth: 0 };
  return { star: info.stars > 0, growth: info.growth > 0 };
}
function totalsForMonth(st, month) {
  const y = state.recordsYear || new Date().getFullYear();
  const prefix = `${y}-${String(month).padStart(2, '0')}-`;
  const daily = st.derived.daily || {};
  let days = 0, stars = 0, growth = 0;
  const comps = (st.facts.completions || []).filter((c) => c.status === 'active' && String(c.date).startsWith(prefix));
  const checkinDates = new Set(comps.filter((c) => c.kind === 'checkin').map((c) => c.date));
  days = checkinDates.size;
  Object.keys(daily).forEach((k) => {
    if (k.startsWith(prefix)) { stars += daily[k].stars; growth += daily[k].growth; }
  });
  return { days, stars, growth };
}
function localTimeLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function localDateLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
function detailEventsForDate(key, parentMode) {
  const facts = state.facts;
  const events = [];
  (facts.completions || []).filter((c) => c.date === key).forEach((c) => {
    if (!parentMode && c.status !== 'active') return;
    events.push({
      time: localTimeLabel(c.createdAt), label: `${c.kind === 'checkin' ? '打卡' : '任务'} · ${c.nameSnapshot}`,
      amount: `+${c.rewardStars}★`, amountType: 'star', revoked: c.status === 'revoked',
      record: c.status === 'active' ? { kind: c.kind, id: c.id } : null, sortKey: c.createdAt
    });
  });
  (facts.redemptions || []).forEach((r) => {
    const createdKey = localDateKeyStr(new Date(r.createdAt));
    if (createdKey === key) {
      events.push({ time: localTimeLabel(r.createdAt), label: `兑换 · ${r.nameSnapshot}`, amount: `−${r.costStars}★`, amountType: 'minus', status: r.status, sortKey: r.createdAt });
    }
    if (r.status === 'cancelled' && r.cancelledAt) {
      const cancelKey = localDateKeyStr(new Date(r.cancelledAt));
      if (cancelKey === key) {
        events.push({ time: localTimeLabel(r.cancelledAt), label: `取消兑换 · ${r.nameSnapshot}`, amount: `+${r.costStars}★`, amountType: 'star', sortKey: r.cancelledAt });
      }
    }
  });
  (facts.feedings || []).forEach((f) => {
    if (f.status !== 'active' && !parentMode) return;
    const fKey = localDateKeyStr(new Date(f.createdAt));
    if (fKey !== key) return;
    events.push({
      time: localTimeLabel(f.createdAt), sortKey: f.createdAt,
      label: `喂养 · ${f.petNameSnapshot}${f.stageAfter > f.stageBefore ? `（进化到 Lv.${f.stageAfter}）` : ''}`,
      amount: `成长星 −${f.count} · 成长值 +${f.count}`, amountType: 'growth', revoked: f.status === 'revoked'
    });
  });
  (facts.adjustments || []).forEach((a) => {
    const aKey = localDateKeyStr(new Date(a.createdAt));
    if (aKey !== key) return;
    const sign = a.delta > 0 ? '+' : '−';
    events.push({
      time: localTimeLabel(a.createdAt), sortKey: a.createdAt,
      label: `调整 · ${a.account === 'stars' ? '星星' : '成长星'} ${sign}${Math.abs(a.delta)}（${a.reason}）`,
      amount: a.account === 'stars' ? `${sign}${Math.abs(a.delta)}★` : `成长星 ${sign}${Math.abs(a.delta)}`, amountType: a.account === 'stars' ? 'star' : 'growth'
    });
  });
  events.sort((a, b) => String(a.sortKey).localeCompare(String(b.sortKey)));
  return events;
}
function localDateKeyStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function detailHtml(parentMode) {
  const month = UI.records.month;
  const day = UI.records.selected;
  const key = dateKeyOf(month, day);
  const info = (state.derived.daily || {})[key] || { earned: 0, stars: 0, growth: 0 };
  const events = detailEventsForDate(key, parentMode);
  const isToday = key === state.today;
  const title = dateTitle(month, day);
  if (!events.length && !info.earned) {
    return `<div class="detail-head"><div class="detail-title">${esc(title)}${isToday ? '<span class="pill pill-star">今天</span>' : ''}</div></div>
      ${emptyState('calendar', '这一天没有记录')}`;
  }
  const summary = info.earned > 0
    ? `<div class="detail-sum">${isToday ? '今日' : '当日'}共获得 <b>${info.earned}★</b></div>
       <div class="sum-pills"><span class="pill pill-star">${icon('star')}星星 +${info.stars}★</span>${info.growth > 0 ? `<span class="pill pill-growth">${icon('sprout')}成长星 +${info.growth}</span>` : ''}</div>
       <div class="detail-note">前 10★ 进星星罐，超出自动转成长星</div>`
    : `<div class="detail-sum">这一天没有新的星星入账</div><div class="detail-note">完成打卡或任务后，前 10★ 会装进星星罐；兑换与喂养不计入每日上限。</div>`;
  const rows = events.map((ev) => tlRowHtml(ev, parentMode)).join('');
  return `<div class="detail-head">
      <div class="detail-title">${esc(title)}${isToday ? '<span class="pill pill-star">今天</span>' : ''}</div>
      ${parentMode && isToday ? `<button class="btn btn-secondary btn-md" data-act="adjust-open">${icon('wallet')}余额调整</button>` : ''}
    </div>
    ${parentMode && isToday ? `<div class="parent-bar">${icon('shield')}<span>家长操作：可撤销完成记录；余额调整与取消退星不计入每日 10★ 上限</span></div>` : ''}
    ${summary}
    <div class="detail-divider"></div>
    <div class="timeline">${rows}</div>`;
}
function tlRowHtml(ev, parentMode) {
  const statusPill = ev.status ? redemptionStatusPill(ev.status) : '';
  const revokedTag = ev.revoked ? `<span class="revoked-tag">已撤销</span>` : '';
  const canRevoke = parentMode && ev.record && !ev.revoked;
  const btn = canRevoke ? `<button class="tl-revoke-btn" data-act="revoke-open" data-kind="${ev.record.kind}" data-id="${ev.record.id}" aria-label="撤销${esc(ev.label)}">撤销</button>` : '';
  return `<div class="tl-item ${ev.revoked ? 'revoked' : ''} ${parentMode ? 'parent-tl' : ''}">
    <span class="tl-time">${ev.time}</span>
    <span class="tl-label">${esc(ev.label)} ${revokedTag} ${statusPill}</span>
    <span class="tl-amount ${ev.amountType}">${esc(ev.amount)}</span>
    ${parentMode ? (btn || '<span></span>') : ''}
  </div>`;
}
export function recordsHtml(parentMode) {
  const month = UI.records.month;
  const year = state.recordsYear || new Date().getFullYear();
  const totals = totalsForMonth(state, month);
  const first = new Date(year, month - 1, 1);
  const startCol = (first.getDay() + 6) % 7;
  const daysIn = new Date(year, month, 0).getDate();
  const todayKey = state.today;
  let cells = '';
  for (let i = 0; i < startCol; i++) cells += `<div class="cal-cell empty-cell" aria-hidden="true"></div>`;
  for (let day = 1; day <= daysIn; day++) {
    const key = dateKeyOf(month, day);
    const future = key > todayKey;
    const today = key === todayKey;
    const dots = dotsFor(month, day);
    const selected = UI.records.selected === day;
    cells += `<button class="cal-cell ${future ? 'future' : ''} ${today ? 'today' : ''} ${selected ? 'selected' : ''}" data-act="cal-day" data-day="${day}" ${future ? 'disabled' : ''} aria-pressed="${selected}" aria-label="${dateTitle(month, day)}${today ? '，今天' : ''}${dots.star ? '，有星星入账' : ''}${dots.growth ? '，有成长星入账' : ''}">${day}<span class="cal-dots">${dots.star ? '<span class="cal-dot star"></span>' : ''}${dots.growth ? '<span class="cal-dot growth"></span>' : ''}</span></button>`;
  }
  const stats = `<div class="stats-grid">
    <div class="card stat-card"><div><div class="stat-label">本月打卡</div><div class="stat-value">${totals.days}<small>天</small></div></div><span class="stat-icon tile-star">${icon('nav-records')}</span></div>
    <div class="card stat-card"><div><div class="stat-label">本月获得星星</div><div class="stat-value">${totals.stars}<small>★</small></div></div><span class="stat-icon tile-coral">${icon('star')}</span></div>
    <div class="card stat-card"><div><div class="stat-label">本月成长星</div><div class="stat-value">${totals.growth}<small>颗</small></div></div><span class="stat-icon tile-growth">${icon('sprout')}</span></div>
  </div>`;
  const prevM = month === 1 ? null : month - 1;
  const nextM = month === 12 ? null : month + 1;
  const calCard = `<section class="card cal-card" aria-label="月历">
    <div class="cal-head">
      <span class="cal-month">${year}年${month}月</span>
      <div class="cal-nav">
        <button data-act="cal-prev" ${!prevM ? 'disabled' : ''} aria-label="上个月">${icon('left')}<span class="nav-label">上月</span></button>
        <button data-act="cal-next" ${!nextM ? 'disabled' : ''} aria-label="下个月"><span class="nav-label">下月</span>${icon('right')}</button>
      </div>
    </div>
    <div class="cal-weekdays"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>
    <div class="cal-grid">${cells}</div>
    <div class="cal-legend"><span><i class="cal-dot star"></i>有星星入账</span><span><i class="cal-dot growth"></i>有成长星入账</span><span>点选日期查看明细</span></div>
  </section>`;
  const detailCard = `<section class="card detail-card" aria-label="当日记录">${detailHtml(parentMode)}</section>`;
  return `${stats}<div class="records-grid">${calCard}${detailCard}</div>`;
}

export function renderApp() {
  const app = $('#app');
  if (UI.page === 'guide') { app.innerHTML = guideHtml(); return; }
  if (UI.page === 'parent') { app.innerHTML = parentHtml(); return; }
  let content = '';
  if (UI.page === 'today') content = todayHtml();
  else if (UI.page === 'shop') content = shopHtml();
  else if (UI.page === 'pet') content = petPageHtml();
  else if (UI.page === 'records') content = recordsHtml(false);
  const bgCls = BG_LIB.some((b) => b.key === state.cardBg) ? ` bg-${state.cardBg}` : '';
  const shell = `<div class="shell">${railHtml(UI.page)}<div class="main">${topbarHtml()}<div class="content" id="content"><div class="page${bgCls}">${content}</div></div>${bottomNavHtml(UI.page)}</div></div>`;
  app.innerHTML = shell;
}
export function renderReview() { /* production 不显示评审条 */ }
export function renderAll() { renderApp(); renderOverlay(); renderReview(); renderToast(); }
export { iconPickerHtml, modalHtml, evoOverlayHtml, pinOverlayHtml, parentSectionHtml, guideHtml, todayHtml, shopHtml, petPageHtml, renderOverlay, refreshPinDots, refreshGuidePinDots, renderToast, showToast, closeToast, topbarHtml, guidePreviewText, confirmModalHtml, formError, keypadHtml, guidePinDots, parentHtml, parentNavHtml, parentHeadHtml, adminCheckinHtml, adminTaskHtml, adminRewardHtml, fulfillHtml, parentSettingsHtml, railHtml, bottomNavHtml, emptyState };
