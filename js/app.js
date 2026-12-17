/* 星芽 PWA 应用入口：启动、事实持久化、动作与事件委托 */
import {
  APP_VERSION, PET_IDS, PET_META, PET_LINES, PET_HAPPY, BG_LIB, BG_DEFAULT,
  TEMPLATE_CHECKINS, TEMPLATE_TASKS, TEMPLATE_REWARDS, WEEKDAY_CN, ICON_LABEL, LIMITS
} from './domain/constants.js';
import {
  deriveState, localDateKey, isoNow as domainIsoNow, planCompleteCheckin, planCompleteTask,
  planUndoCompletion, planRevokeCompletion, planRedeem, planFulfill, planCancelRedemption,
  planFeed, planUndoFeeding, planAdjust, planSetActivePet, planRenamePet, planUpdateSettings,
  planAddOrUpdateCheckin, planAddOrUpdateTask, planAddOrUpdateReward, applyChanges, checkInvariants
} from './domain/economy.js';
import { validateCheckinForm, validateTaskForm, validateRewardForm, validateText } from './domain/validation.js';
import { serializeBackup, parseBackupJson, summarizeBackup, exportFilename } from './domain/backup.js';
import { stageForXp, stageLabel } from './domain/pet.js';
import { openDB } from './data/db.js';
import { loadFacts, commitChanges, replaceAllFacts, clearAllFacts } from './data/repo.js';
import { downloadText, readFileText } from './data/files.js';
import { now, setClockProvider, todayKey, startDayWatcher } from './services/clock.js';
import { playPetSound, petSoundLabel } from './services/sound.js';
import { pickEncouragement, speakLine, initVoices, stopSpeech } from './services/speech.js';
import { initSW, checkForUpdate, hasUpdate, applyUpdate, getOfflineStatus, fillCache } from './services/sw-register.js';
import { $, $$, esc, icon, pad2 } from './ui/dom.js';
import { state, UI } from './ui/state.js';
import {
  renderApp, renderOverlay, renderToast, renderAll, renderReview,
  refreshPinDots, refreshGuidePinDots,
  showToast, closeToast, guidePreviewText, recordsHtml, activeCheckins, todayTasks,
  todayE, pendingCount
} from './ui/render.js';

let db = null;
let bc = null;
let guideBusy = false;

/* ============================ 基础工具 ============================ */
function uid() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch (_) { /* fallback */ }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10) + '-' + (++UI.seq);
}
function newId(prefix) { return `${prefix}_${uid()}`; }
function toIso(d) { return new Date(d).toISOString(); }
function fmtTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function fmtDateLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
function dateKeyOfIso(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return localDateKey(d);
}
function toastMain(dStar, dGrowth) {
  if (dStar > 0 && dGrowth > 0) return `星星 +${dStar}，成长星 +${dGrowth} 已存好`;
  if (dStar > 0) return `星星 +${dStar} 已存好`;
  return `成长星 +${dGrowth} 已存好`;
}
function failToast(main, sub) { showToast({ main, sub: sub || '', undoable: false, timeout: 3400 }); }
function clearTimer(name) { if (UI[name]) { clearTimeout(UI[name]); UI[name] = null; } }
function clearTransient() {
  ['petTimer', 'evoShowTimer', 'evoCloseTimer', 'toastTimer', 'shakeTimer'].forEach(clearTimer);
  UI.modal = null; UI.pin = null; UI.evo = null; UI.toast = null;
  UI.anim = { bouncePet: null, eatPet: null, happyText: null };
  UI.lastUndo = null; UI.importParsed = null;
  renderOverlay(); renderToast();
}

/* ============================ PBKDF2 PIN ============================ */
const PBKDF2_ITERATIONS = 100000;
function bytesToB64(bytes) {
  let s = '';
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s);
}
function b64ToBytes(b64) {
  const s = atob(b64 || '');
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
function genSalt() {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return bytesToB64(arr);
}
async function hashPin(pin, saltB64, iterations = PBKDF2_ITERATIONS) {
  if (!crypto || !crypto.subtle) throw new Error('当前页面无法使用加密模块（请在 HTTPS 或 localhost 下打开）');
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(String(pin)), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: b64ToBytes(saltB64), iterations, hash: 'SHA-256' }, keyMaterial, 256
  );
  return bytesToB64(new Uint8Array(bits));
}
async function verifyPin(pin, settings) {
  if (!settings || !settings.parentPinSalt || !settings.parentPinHash) return false;
  try {
    const h = await hashPin(pin, settings.parentPinSalt, settings.pinIterations || PBKDF2_ITERATIONS);
    return h === settings.parentPinHash;
  } catch (e) { return false; }
}

/* ============================ 初始数据 ============================ */
function buildInitialFacts({ childName, petName, pinSalt, pinHash, pinIterations, templateOn }) {
  const stamp = toIso(now());
  const firstId = PET_IDS[0];
  const pets = PET_IDS.map((id, i) => ({
    id,
    name: id === firstId ? (petName || PET_META[id].name) : PET_META[id].name,
    sortOrder: i + 1,
    celebratedStage: 1,
    createdAt: stamp,
    updatedAt: stamp
  }));
  const checkinItems = templateOn ? TEMPLATE_CHECKINS.map((c, i) => ({
    id: c.id, name: c.name, icon: c.icon, rewardStars: c.rewardStars, active: true, archivedAt: null,
    sortOrder: i + 1, createdAt: stamp, updatedAt: stamp
  })) : [];
  const tasks = templateOn ? TEMPLATE_TASKS.map((t, i) => ({
    id: t.id, name: t.name, icon: t.icon, rewardStars: t.rewardStars, scheduleType: 'daily',
    weekdays: [], date: null, active: true, archivedAt: null, sortOrder: i + 1, createdAt: stamp, updatedAt: stamp
  })) : [];
  const rewards = templateOn ? TEMPLATE_REWARDS.map((r, i) => ({
    id: r.id, name: r.name, description: r.description || '', icon: r.icon, costStars: r.costStars,
    active: true, archivedAt: null, sortOrder: i + 1, createdAt: stamp, updatedAt: stamp
  })) : [];
  return {
    settings: {
      schemaVersion: 1, childName, activePetId: firstId, voiceOn: true, petSoundOn: true, cardBg: BG_DEFAULT,
      parentPinSalt: pinSalt, parentPinHash: pinHash, pinIterations: pinIterations || PBKDF2_ITERATIONS,
      lastBackupAt: null, onboardingDone: true, createdAt: stamp, updatedAt: stamp
    },
    meta: { installId: uid(), appVersion: APP_VERSION, createdAt: stamp, updatedAt: stamp },
    checkinItems, pets, tasks, rewards,
    completions: [], redemptions: [], feedings: [], adjustments: []
  };
}

/* ============================ 事实 → 视图状态 ============================ */
function buildView(facts) {
  const derived = deriveState(facts);
  const nowDate = now();
  const today = localDateKey(nowDate);
  const year = nowDate.getFullYear();
  const month = nowDate.getMonth() + 1;
  const day = nowDate.getDate();
  const settings = facts.settings || {};
  const activeComps = (facts.completions || []).filter((c) => c.status === 'active');
  const doneKey = new Set(activeComps.map((c) => `${c.kind}|${c.sourceId}|${c.date}`));
  const isDone = (kind, sourceId) => doneKey.has(`${kind}|${sourceId}|${today}`);
  const checkinUsed = new Set((facts.completions || []).filter((c) => c.kind === 'checkin').map((c) => c.sourceId));
  const taskUsed = new Set((facts.completions || []).filter((c) => c.kind === 'task').map((c) => c.sourceId));
  const checkinItems = (facts.checkinItems || []).map((c) => ({
    id: c.id, name: c.name, icon: c.icon, reward: c.rewardStars, active: c.active,
    sort: c.sortOrder, done: isDone('checkin', c.id), used: checkinUsed.has(c.id), createdAt: c.createdAt
  }));
  const tasks = (facts.tasks || []).map((t) => ({
    id: t.id, name: t.name, icon: t.icon, reward: t.rewardStars, type: t.scheduleType,
    weekdays: t.weekdays || [], date: t.date || null, active: t.active, sort: t.sortOrder,
    done: isDone('task', t.id), used: taskUsed.has(t.id), createdAt: t.createdAt
  }));
  const redemptionsRaw = facts.redemptions || [];
  const rewards = (facts.rewards || []).map((r) => ({
    id: r.id, name: r.name, desc: r.description || '', icon: r.icon, cost: r.costStars,
    active: r.active, sort: r.sortOrder, used: redemptionsRaw.some((x) => x.rewardId === r.id)
  }));
  const redemptions = redemptionsRaw.map((r) => ({
    id: r.id, rewardId: r.rewardId, name: r.nameSnapshot, icon: r.iconSnapshot, cost: r.costStars,
    status: r.status, time: fmtTime(r.createdAt), date: dateKeyOfIso(r.createdAt), dateLabel: fmtDateLabel(r.createdAt),
    createdAt: r.createdAt,
    handledAt: r.fulfilledAt ? `${fmtDateLabel(r.fulfilledAt)} ${fmtTime(r.fulfilledAt)}` : (r.cancelledAt ? `${fmtDateLabel(r.cancelledAt)} ${fmtTime(r.cancelledAt)}` : '')
  }));
  const pets = {};
  PET_IDS.forEach((id) => {
    const p = (facts.pets || []).find((x) => x.id === id);
    const meta = PET_META[id];
    pets[id] = {
      name: p ? p.name : meta.name,
      xp: derived.xp[id] || 0,
      celebratedStage: p ? p.celebratedStage : 1,
      mood: 'normal'
    };
  });
  const clock = `${pad2(nowDate.getHours())}:${pad2(nowDate.getMinutes())}`;
  return {
    facts, derived, S: derived.S, G: derived.G, clock,
    childName: settings.childName || '',
    voiceOn: settings.voiceOn !== false,
    petSoundOn: settings.petSoundOn !== false,
    cardBg: BG_LIB.some((b) => b.key === settings.cardBg) ? settings.cardBg : BG_DEFAULT,
    lastBackupAt: settings.lastBackupAt || null,
    onboardingDone: !!settings.onboardingDone,
    activePetId: PET_IDS.includes(settings.activePetId) ? settings.activePetId : PET_IDS[0],
    pets, checkinItems, tasks, rewards, redemptions,
    feedings: (facts.feedings || []).slice().sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))),
    adjustments: (facts.adjustments || []).slice().sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))),
    today, todayLabel: `${month}月${day}日 ${WEEKDAY_CN[nowDate.getDay()]}`,
    recordsYear: year
  };
}
function applyFactsView(facts) {
  const view = buildView(facts);
  Object.assign(state, view);
}

/* ============================ 持久化与渲染 ============================ */
function broadcastChange() {
  try { if (bc) bc.postMessage({ type: 'changed', at: Date.now() }); } catch (_) { /* noop */ }
}
async function reloadFactsAndRender() {
  const facts = await loadFacts(db);
  if (!facts.settings || !facts.settings.onboardingDone) {
    applyFactsView({
      settings: { onboardingDone: false, activePetId: PET_IDS[0], childName: '', voiceOn: true, petSoundOn: true, cardBg: BG_DEFAULT, lastBackupAt: null },
      meta: facts.meta || {}, checkinItems: [], pets: [], tasks: [], rewards: [], completions: [], redemptions: [], feedings: [], adjustments: []
    });
    return false;
  }
  applyFactsView(facts);
  return true;
}

async function commitPlan(plan, after) {
  if (!plan || !plan.ok) {
    failToast('操作没有完成', plan && plan.message ? plan.message : '请再试一次');
    return false;
  }
  if (UI.writeLock) return false;
  UI.writeLock = true;
  try {
    await commitChanges(db, plan.changes);
    broadcastChange();
    await reloadFactsAndRender();
    renderAll();
    if (typeof after === 'function') await after(plan);
    return true;
  } catch (e) {
    console.error(e);
    failToast('保存失败，数据保持不变', '请重试；若仍失败请重新加载页面');
    try { await reloadFactsAndRender(); renderAll(); } catch (_) { /* noop */ }
    return false;
  } finally {
    UI.writeLock = false;
  }
}

async function commitRawChanges(changes, { after, failTitle = '操作没有完成' } = {}) {
  if (UI.writeLock) return false;
  const next = applyChanges(state.facts, changes);
  const inv = checkInvariants(next);
  if (!inv.ok) { failToast(failTitle, inv.errors[0] || '数据校验失败'); return false; }
  UI.writeLock = true;
  try {
    await commitChanges(db, changes);
    broadcastChange();
    await reloadFactsAndRender();
    renderAll();
    if (typeof after === 'function') await after();
    return true;
  } catch (e) {
    console.error(e);
    failToast('保存失败，数据保持不变', '请重试');
    try { await reloadFactsAndRender(); renderAll(); } catch (_) { /* noop */ }
    return false;
  } finally {
    UI.writeLock = false;
  }
}

/* ============================ 弹层 / 路由 ============================ */
function openModal(m) {
  closeToast(); UI.pin = null; UI.evo = null; UI.modal = m; renderOverlay();
}
function closeModal() {
  UI.modal = null; renderOverlay();
  if (UI.todayStale) { UI.todayStale = false; refreshForNewDay(false); }
}
function closePin() { UI.pin = null; renderOverlay(); }
function closeEvo() {
  clearTimer('evoShowTimer'); clearTimer('evoCloseTimer');
  UI.evo = null; renderOverlay(); renderApp();
  if (UI.todayStale) { UI.todayStale = false; refreshForNewDay(false); }
}
function gotoPage(page) {
  if (UI.writeLock) return;
  closeToast(); UI.lastUndo = null;
  UI.page = ['today', 'shop', 'pet', 'records'].includes(page) ? page : 'today';
  renderApp();
  const c = $('#content'); if (c) c.scrollTop = 0;
}
function initSettingsDrafts() {
  UI.childDraft = state.childName;
  UI.petDrafts = {};
  PET_IDS.forEach((id) => { if (state.pets[id]) UI.petDrafts[id] = state.pets[id].name; });
  UI.settingsErr = {};
}
function enterParent() {
  closeToast();
  UI.returnPage = ['today', 'shop', 'pet', 'records'].includes(UI.page) ? UI.page : 'today';
  UI.page = 'parent';
  UI.parentSection = 'checkin';
  UI.filters = { checkin: 'active', task: 'active', reward: 'active' };
  initSettingsDrafts();
  renderApp();
}
function exitParent() {
  closeToast();
  UI.page = ['today', 'shop', 'pet', 'records'].includes(UI.returnPage) ? UI.returnPage : 'today';
  renderApp();
}
function openPinOverlay(mode = 'verify') {
  closeToast();
  UI.modal = null;
  UI.pin = { mode, step: 'old', input: '', first: '', error: '', shake: false };
  if (mode === 'reset') { UI.pin.mode = 'reset'; UI.pin.step = 'new'; }
  renderOverlay();
}

/* ============================ 今日 / 打卡 / 任务 ============================ */
function allTodayDone() {
  const cs = activeCheckins(state), ts = todayTasks(state);
  return (cs.length + ts.length) > 0 && cs.every((c) => c.done) && ts.every((t) => t.done);
}
async function completeCheckin(id) {
  if (UI.writeLock) return;
  closeToast(); UI.lastUndo = null;
  const plan = planCompleteCheckin(state.facts, { sourceId: id, now: now(), id: newId('cp') });
  if (!plan.ok) { failToast('还不能打卡', plan.message); return; }
  await commitPlan(plan, () => {
    const count = state.facts.completions.filter((c) => c.status === 'active' && c.date === state.today).length;
    const index = Math.max(0, count - 1);
    const allDone = allTodayDone();
    const sub = pickEncouragement({ allDone, dGrowth: plan.delta.dGrowth, kind: 'checkin', index });
    UI.lastUndo = { type: 'completion', id: plan.completion.id };
    showToast({ main: toastMain(plan.delta.dStar, plan.delta.dGrowth), sub, undoable: true, timeout: 5000 });
    speakLine(sub, state.voiceOn);
  });
  if (UI.modal && UI.modal.type) { /* noop */ }
}
async function completeTask(id) {
  if (UI.writeLock) return;
  closeToast(); UI.lastUndo = null;
  const plan = planCompleteTask(state.facts, { sourceId: id, now: now(), id: newId('cp') });
  if (!plan.ok) { failToast('还不能完成任务', plan.message); return; }
  await commitPlan(plan, () => {
    const count = state.facts.completions.filter((c) => c.status === 'active' && c.date === state.today).length;
    const index = Math.max(0, count - 1);
    const allDone = allTodayDone();
    const sub = pickEncouragement({ allDone, dGrowth: plan.delta.dGrowth, kind: 'task', index });
    UI.lastUndo = { type: 'completion', id: plan.completion.id };
    showToast({ main: toastMain(plan.delta.dStar, plan.delta.dGrowth), sub, undoable: true, timeout: 5000 });
    speakLine(sub, state.voiceOn);
  });
}
async function undoLast() {
  const last = UI.lastUndo;
  if (!last || UI.writeLock) return;
  UI.lastUndo = null;
  let plan;
  if (last.type === 'completion') plan = planUndoCompletion(state.facts, { completionId: last.id, now: now(), by: 'undo' });
  else if (last.type === 'feeding') plan = planUndoFeeding(state.facts, { feedingId: last.id, now: now() });
  else return;
  if (!plan.ok) { failToast('无法撤销', plan.message); return; }
  closeToast();
  await commitPlan(plan, () => {
    showToast({ main: last.type === 'feeding' ? '已撤销这次喂养' : '已撤销上一条记录', sub: last.type === 'feeding' ? '成长星与成长值已退回' : '旧记录保留并标记为已撤销', undoable: false, timeout: 3000 });
  });
}

/* ============================ 商店 / 兑换 ============================ */
function openRedeem(id) { openModal({ type: 'redeem-confirm', rewardId: id }); }
async function confirmRedeem() {
  const m = UI.modal;
  if (!m || m.type !== 'redeem-confirm') return;
  const rewardId = m.rewardId;
  const plan = planRedeem(state.facts, { rewardId, now: now(), id: newId('rd') });
  if (!plan.ok) { failToast('还不能兑换', plan.message); closeModal(); return; }
  await commitPlan(plan, () => {
    UI.modal = null; renderOverlay();
    showToast({ main: '兑换成功！记得找爸爸妈妈兑现哦。', sub: `用 ${plan.redemption.costStars}★ 兑换了「${plan.redemption.nameSnapshot}」`, undoable: false, timeout: 4200 });
  });
}
async function confirmFulfill() {
  const m = UI.modal;
  if (!m || m.type !== 'fulfill-confirm') return;
  const plan = planFulfill(state.facts, { redemptionId: m.id, now: now() });
  if (!plan.ok) { failToast('操作没有完成', plan.message); closeModal(); return; }
  await commitPlan(plan, () => {
    UI.modal = null; renderOverlay();
    showToast({ main: `已确认兑现「${plan.redemption.nameSnapshot}」`, sub: '这份心愿已经完成啦', undoable: false, timeout: 3200 });
  });
}
async function confirmCancelRedeem() {
  const m = UI.modal;
  if (!m || m.type !== 'cancel-redeem-confirm') return;
  const plan = planCancelRedemption(state.facts, { redemptionId: m.id, now: now() });
  if (!plan.ok) { failToast('操作没有完成', plan.message); closeModal(); return; }
  await commitPlan(plan, () => {
    UI.modal = null; renderOverlay();
    showToast({ main: `已取消并退回星星 +${plan.redemption.costStars}★`, sub: '退星不计入每日 10★ 上限', undoable: false, timeout: 3600 });
  });
}

/* ============================ 星芽乐园 / 喂食 ============================ */
async function switchPet(id) {
  if (UI.writeLock) return;
  if (!PET_IDS.includes(id) || id === state.activePetId) return;
  closeToast(); UI.lastUndo = null;
  const plan = planSetActivePet(state.facts, { petId: id, now: now() });
  await commitPlan(plan, () => {
    if (state.petSoundOn) playPetSound('greet', id);
    const p = state.pets[id];
    if (p) { p.mood = 'happy'; UI.anim.bouncePet = id; UI.anim.happyText = null; }
    renderApp();
    clearTimer('petTimer');
    UI.petTimer = setTimeout(() => { if (UI.anim.bouncePet === id) { UI.anim.bouncePet = null; UI.anim.happyText = null; if (state.pets[id]) state.pets[id].mood = 'normal'; renderApp(); } }, 620);
  });
}
function tapPet() {
  const id = state.activePetId;
  const t = Date.now();
  if (t - (UI.lastTapAt || 0) < 3000) return;
  UI.lastTapAt = t;
  const lines = PET_HAPPY[id] || ['好开心！'];
  UI.happyIndex = ((UI.happyIndex || 0) + 1) % lines.length;
  const line = lines[UI.happyIndex];
  UI.anim.bouncePet = id; UI.anim.happyText = line;
  if (state.pets[id]) state.pets[id].mood = 'happy';
  renderApp();
  if (state.petSoundOn) playPetSound('greet', id);
  clearTimer('petTimer');
  UI.petTimer = setTimeout(() => { UI.anim.bouncePet = null; UI.anim.happyText = null; if (state.pets[id]) state.pets[id].mood = 'normal'; renderApp(); }, 620);
}
async function feedPet(count) {
  if (UI.writeLock) return;
  if (UI.evo) return;
  closeToast(); UI.lastUndo = null;
  const petId = state.activePetId;
  const plan = planFeed(state.facts, { petId, count, now: now(), id: newId('fd') });
  if (!plan.ok) { failToast('还不能喂哦', plan.message); return; }
  await commitPlan(plan, () => {
    if (plan.evolved) {
      UI.anim.bouncePet = null; UI.anim.eatPet = null; UI.anim.happyText = null;
      UI.evo = { petId, oldStage: plan.stageBefore, newStage: plan.stageAfter, showBtn: false, skipped: false };
      renderOverlay();
      if (state.petSoundOn) playPetSound('evolve', petId);
      clearTimer('evoShowTimer');
      UI.evoShowTimer = setTimeout(() => { if (UI.evo) { UI.evo.showBtn = true; renderOverlay(); } }, 2400);
    } else {
      UI.anim.eatPet = petId;
      if (state.petSoundOn) playPetSound('feed', petId);
      UI.lastUndo = { type: 'feeding', id: plan.feeding.id };
      renderApp();
      showToast({ main: `成长星 −${count} · 成长值 +${count}`, sub: `${plan.pet.name} 吃得好开心！`, undoable: true, timeout: 5000 });
      clearTimer('petTimer');
      UI.petTimer = setTimeout(() => { UI.anim.eatPet = null; renderApp(); }, 650);
    }
  });
}
function evoMaskClick(e) {
  if (!UI.evo) return;
  if (!UI.evo.showBtn && !UI.evo.skipped) {
    UI.evo.skipped = true; UI.evo.showBtn = true; renderOverlay();
    return;
  }
  if (UI.evo.showBtn) closeEvo();
}

/* ============================ 记录与家长撤销 / 调整 ============================ */
function shiftMonth(delta) {
  const nowDate = now();
  const curY = nowDate.getFullYear(), curM = nowDate.getMonth() + 1, curD = nowDate.getDate();
  let m = UI.records.month + delta, y = state.recordsYear || curY;
  if (m < 1) { m = 12; y -= 1; }
  if (m > 12) { m = 1; y += 1; }
  if (y > curY || (y === curY && m > curM)) return;
  state.recordsYear = y;
  UI.records.month = m;
  UI.records.selected = (y === curY && m === curM) ? curD : 1;
  renderApp();
}
function calSelect(day) { UI.records.selected = day; renderApp(); }
function openRevoke(kind, id) { openModal({ type: 'revoke-confirm', kind, id }); }
async function confirmRevoke() {
  const m = UI.modal;
  if (!m || m.type !== 'revoke-confirm') return;
  const plan = planRevokeCompletion(state.facts, { completionId: m.id, now: now() });
  if (!plan.ok) { failToast('无法撤销', plan.message); return; }
  await commitPlan(plan, () => {
    UI.modal = null; renderOverlay();
    const note = plan.completion && plan.completion.date === state.today ? '当日可重新完成' : '只回退账本，不生成今日可做项';
    showToast({ main: '已撤销这条记录', sub: `旧记录保留并标记为已撤销；${note}`, undoable: false, timeout: 3600 });
  });
}
function openAdjust() { openModal({ type: 'adjust', account: 'stars', dir: 'inc', amount: 5, reason: '', error: '' }); }
function adjustSet(key, val) {
  const m = UI.modal; if (!m || m.type !== 'adjust') return;
  if (key === 'account') m.account = val === 'growth' ? 'growth' : 'stars';
  else if (key === 'dir') m.dir = val === 'dec' ? 'dec' : 'inc';
  m.error = '';
  renderOverlay();
}
function adjustAmount(delta) {
  const m = UI.modal; if (!m || m.type !== 'adjust') return;
  const cur = m.amount === '' || m.amount == null || !Number.isFinite(Number(m.amount)) ? 1 : Number(m.amount);
  m.amount = Math.max(1, Math.min(99, cur + delta));
  m.error = '';
  renderOverlay();
}
function adjustQuick(val) {
  const m = UI.modal; if (!m || m.type !== 'adjust') return;
  const cur = m.amount === '' || m.amount == null || !Number.isFinite(Number(m.amount)) ? 1 : Number(m.amount);
  m.amount = Math.max(1, Math.min(99, cur + val));
  m.error = '';
  renderOverlay();
}
function adjustReason(val) {
  const m = UI.modal; if (!m || m.type !== 'adjust') return;
  m.reason = val; m.error = '';
  renderOverlay();
}
async function confirmAdjust() {
  const m = UI.modal;
  if (!m || m.type !== 'adjust') return;
  if (m.amount === '' || m.amount == null || !Number.isFinite(Number(m.amount)) || Number(m.amount) < 1) { m.error = '请输入 1–99 之间的数量'; renderOverlay(); return; }
  m.amount = Number(m.amount);
  const reason = String(m.reason || '').trim();
  const plan = planAdjust(state.facts, {
    account: m.account, direction: m.dir, delta: m.amount, reason, now: now(), id: newId('adj')
  });
  if (!plan.ok) { m.error = plan.message || '请检查填写内容'; renderOverlay(); return; }
  await commitPlan(plan, () => {
    UI.modal = null; renderOverlay();
    const a = plan.adjustment;
    const sign = a.delta > 0 ? '+' : '−';
    showToast({ main: `已调整${a.account === 'stars' ? '星星' : '成长星'} ${sign}${Math.abs(a.delta)}`, sub: '调整不计入每日 10★ 上限', undoable: false, timeout: 3400 });
  });
}

/* ============================ 打卡 / 任务 / 奖励管理 ============================ */
function adminItems(kind) {
  return kind === 'checkin' ? state.checkinItems : kind === 'task' ? state.tasks : state.rewards;
}
function openAdminNew(kind) {
  if (kind === 'checkin') openModal({ type: 'checkin-form', mode: 'new', name: '', icon: 'star', reward: 1, errors: {} });
  else if (kind === 'task') openModal({ type: 'task-form', mode: 'new', name: '', icon: 'star', reward: 1, repeat: 'daily', weekdays: [1, 2, 3, 4, 5], date: state.today, errors: {} });
  else openModal({ type: 'reward-form', mode: 'new', name: '', desc: '', icon: 'gift', cost: 5, errors: {} });
}
function openAdminEdit(kind, id) {
  const item = adminItems(kind).find((x) => x.id === id);
  if (!item) return;
  if (kind === 'checkin') openModal({ type: 'checkin-form', mode: 'edit', id, name: item.name, icon: item.icon, reward: item.reward, errors: {} });
  else if (kind === 'task') openModal({
    type: 'task-form', mode: 'edit', id, name: item.name, icon: item.icon, reward: item.reward,
    repeat: item.type, weekdays: [...(item.weekdays || [])], date: item.date || state.today, errors: {}
  });
  else openModal({ type: 'reward-form', mode: 'edit', id, name: item.name, desc: item.desc || '', icon: item.icon, cost: item.cost, errors: {} });
}
function openAdminConfirm(action, kind, id) {
  openModal({ type: 'admin-confirm', action, kind, id });
}
function adminOriginal(kind, id) {
  const list = kind === 'checkin' ? state.facts.checkinItems : kind === 'task' ? state.facts.tasks : state.facts.rewards;
  return (list || []).find((x) => x.id === id);
}
async function confirmAdmin() {
  const m = UI.modal;
  if (!m || m.type !== 'admin-confirm') return;
  const item = adminOriginal(m.kind, m.id);
  if (!item) { failToast('操作没有完成', '项目不存在'); closeModal(); return; }
  const stamp = toIso(now());
  if (m.action === 'archive') {
    const next = { ...item, active: false, archivedAt: stamp, updatedAt: stamp };
    await commitRawChanges([{ store: m.kind === 'checkin' ? 'checkinItems' : m.kind === 'task' ? 'tasks' : 'rewards', type: 'put', value: next }], {
      after: () => { UI.modal = null; renderOverlay(); showToast({ main: '已归档', sub: '历史记录会保留，随时可以恢复', undoable: false, timeout: 2800 }); }
    });
  } else if (m.action === 'delete') {
    if (m.kind === 'reward') {
      if ((state.facts.redemptions || []).some((r) => r.rewardId === m.id)) { failToast('不能删除', '这个奖励已经产生过兑换记录，只能归档'); closeModal(); return; }
      await commitRawChanges([{ store: 'rewards', type: 'delete', key: m.id }], {
        after: () => { UI.modal = null; renderOverlay(); showToast({ main: '已删除奖励', undoable: false, timeout: 2400 }); }
      });
    } else {
      const used = (state.facts.completions || []).some((c) => c.sourceId === m.id);
      if (used) { failToast('不能删除', '这个项目已经产生过完成记录，只能归档'); closeModal(); return; }
      const store = m.kind === 'checkin' ? 'checkinItems' : 'tasks';
      await commitRawChanges([{ store, type: 'delete', key: m.id }], {
        after: () => { UI.modal = null; renderOverlay(); showToast({ main: `已删除${m.kind === 'checkin' ? '打卡项目' : '任务'}`, undoable: false, timeout: 2400 }); }
      });
    }
  }
}
async function restoreAdmin(kind, id) {
  const item = adminOriginal(kind, id);
  if (!item) return;
  const stamp = toIso(now());
  const store = kind === 'checkin' ? 'checkinItems' : kind === 'task' ? 'tasks' : 'rewards';
  await commitRawChanges([{ store, type: 'put', value: { ...item, active: true, archivedAt: null, updatedAt: stamp } }], {
    after: () => showToast({ main: '已恢复为启用中', undoable: false, timeout: 2400 })
  });
}
async function moveAdmin(kind, id, dir) {
  const store = kind === 'checkin' ? 'checkinItems' : kind === 'task' ? 'tasks' : 'rewards';
  const all = (state.facts[store] || []).slice();
  const item = all.find((x) => x.id === id);
  if (!item) return;
  const group = all.filter((x) => x.active === item.active).sort((a, b) => (a.sortOrder - b.sortOrder) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  const idx = group.findIndex((x) => x.id === id);
  const j = idx + dir;
  if (idx < 0 || j < 0 || j >= group.length) return;
  const other = group[j];
  const stamp = toIso(now());
  const changes = [
    { store, type: 'put', value: { ...item, sortOrder: other.sortOrder, updatedAt: stamp } },
    { store, type: 'put', value: { ...other, sortOrder: item.sortOrder, updatedAt: stamp } }
  ];
  await commitRawChanges(changes);
}
async function saveAdminForm(kind) {
  const m = UI.modal;
  if (!m) return;
  let errors = {}, plan;
  if (m.type === 'checkin-form') {
    const form = { name: m.name, icon: m.icon, rewardStars: Number(m.reward) };
    errors = validateCheckinForm(form);
    if (Object.keys(errors).length) { m.errors = errors; renderOverlay(); return; }
    plan = planAddOrUpdateCheckin(state.facts, {
      mode: m.mode, id: m.mode === 'edit' ? m.id : newId('ci'), name: m.name, icon: m.icon, rewardStars: Number(m.reward), now: now()
    });
  } else if (m.type === 'task-form') {
    const form = { name: m.name, icon: m.icon, rewardStars: Number(m.reward), scheduleType: m.repeat, weekdays: m.weekdays, date: m.date };
    errors = validateTaskForm(form);
    if (Object.keys(errors).length) { m.errors = errors; renderOverlay(); return; }
    plan = planAddOrUpdateTask(state.facts, {
      mode: m.mode, id: m.mode === 'edit' ? m.id : newId('tk'), name: m.name, icon: m.icon, rewardStars: Number(m.reward),
      scheduleType: m.repeat, weekdays: m.weekdays, date: m.date, now: now()
    });
  } else if (m.type === 'reward-form') {
    const form = { name: m.name, description: m.desc || '', icon: m.icon, costStars: Number(m.cost) };
    errors = validateRewardForm(form);
    if (Object.keys(errors).length) { m.errors = errors; renderOverlay(); return; }
    plan = planAddOrUpdateReward(state.facts, {
      mode: m.mode, id: m.mode === 'edit' ? m.id : newId('rw'), name: m.name, description: m.desc || '', icon: m.icon, costStars: Number(m.cost), now: now()
    });
  }
  if (!plan) return;
  if (!plan.ok) { m.errors = { name: plan.message || '请检查填写内容' }; renderOverlay(); return; }
  await commitPlan(plan, () => {
    UI.modal = null; renderOverlay();
    showToast({ main: '已保存', sub: '修改不影响已有历史记录的展示快照', undoable: false, timeout: 2600 });
  });
}

/* ============================ 设置 / Pin / 备份 ============================ */
async function saveChildName() {
  const val = UI.childDraft !== null && UI.childDraft !== undefined ? UI.childDraft : state.childName;
  const err = validateText(val, LIMITS.childName, '孩子昵称');
  if (err) { UI.settingsErr = { ...(UI.settingsErr || {}), child: err }; renderApp(); return; }
  const plan = planUpdateSettings(state.facts, { childName: val }, now());
  if (!plan.ok) { UI.settingsErr = { ...(UI.settingsErr || {}), child: plan.message }; renderApp(); return; }
  UI.settingsErr = {}; UI.childDraft = null;
  await commitPlan(plan, () => showToast({ main: '昵称已保存', undoable: false, timeout: 2400 }));
}
async function savePetName(id) {
  const val = (UI.petDrafts && UI.petDrafts[id] !== undefined) ? UI.petDrafts[id] : (state.pets[id] ? state.pets[id].name : '');
  const err = validateText(val, LIMITS.petName, '宠物名字');
  if (err) { UI.settingsErr = { ...(UI.settingsErr || {}), ['pet-' + id]: err }; renderApp(); return; }
  const plan = planRenamePet(state.facts, { petId: id, name: val, now: now() });
  if (!plan.ok) { UI.settingsErr = { ...(UI.settingsErr || {}), ['pet-' + id]: plan.message }; renderApp(); return; }
  UI.settingsErr = {}; if (UI.petDrafts) delete UI.petDrafts[id];
  await commitPlan(plan, () => showToast({ main: '宠物名字已保存', undoable: false, timeout: 2400 }));
}
async function setActivePet(id) {
  if (!PET_IDS.includes(id) || id === state.activePetId) return;
  const plan = planSetActivePet(state.facts, { petId: id, now: now() });
  await commitPlan(plan, () => showToast({ main: `已切换当前宠物为${state.pets[id].name}`, undoable: false, timeout: 2400 }));
}
async function toggleSound(kind) {
  const plan = planUpdateSettings(state.facts, kind === 'voice' ? { voiceOn: !state.voiceOn } : { petSoundOn: !state.petSoundOn }, now());
  await commitPlan(plan, () => {
    const on = kind === 'voice' ? state.voiceOn : state.petSoundOn;
    showToast({ main: kind === 'voice' ? `激励语音已${on ? '开启' : '关闭'}` : `宠物互动音已${on ? '开启' : '关闭'}`, sub: on ? '' : '文字与动画仍会正常显示', undoable: false, timeout: 2400 });
  });
}
function testVoice() {
  if (!state.voiceOn) return;
  speakLine('你今天真棒，我们为你骄傲！', true);
  showToast({ main: '试听激励语音', sub: '使用设备本地中文语音合成', undoable: false, timeout: 2400 });
}
function testPetSound() {
  if (!state.petSoundOn) return;
  const id = state.activePetId;
  playPetSound('greet', id);
  showToast({ main: '试听宠物互动音', sub: petSoundLabel(id, 'greet'), undoable: false, timeout: 2400 });
}

function updatePinDisplayError(msg) {
  if (!UI.pin) return;
  UI.pin.error = msg; UI.pin.shake = true; UI.pin.input = '';
  renderOverlay();
  clearTimer('shakeTimer');
  UI.shakeTimer = setTimeout(() => { if (UI.pin) { UI.pin.shake = false; refreshPinDots(); } }, 420);
}
async function handlePinKey(key) {
  const p = UI.pin;
  if (!p) return;
  if (key === 'del') { p.input = p.input.slice(0, -1); refreshPinDots(); return; }
  if (!/^\d$/.test(String(key))) return;
  if (p.input.length >= 4) return;
  p.input += String(key);
  if (p.input.length < 4) { refreshPinDots(); return; }
  const pin = p.input;
  if (p.mode === 'verify') {
    const ok = await verifyPin(pin, state.facts.settings);
    if (ok) { UI.pin = null; renderOverlay(); enterParent(); }
    else { updatePinDisplayError('密码不对，再试一次'); }
    return;
  }
  if (p.mode === 'change') {
    if (p.step === 'old') {
      const ok = await verifyPin(pin, state.facts.settings);
      if (ok) { p.step = 'new'; p.input = ''; p.error = ''; renderOverlay(); }
      else updatePinDisplayError('当前密码不对，请重试');
      return;
    }
    if (p.step === 'new') { p.first = pin; p.input = ''; p.step = 'confirm'; p.error = ''; renderOverlay(); return; }
    if (p.step === 'confirm') {
      if (pin !== p.first) { p.step = 'new'; p.first = ''; p.input = ''; updatePinDisplayError('两次输入不一致，请重新设置'); return; }
      try {
        const salt = genSalt();
        const hash = await hashPin(pin, salt, PBKDF2_ITERATIONS);
        const plan = planUpdateSettings(state.facts, { parentPinSalt: salt, parentPinHash: hash, pinIterations: PBKDF2_ITERATIONS }, now());
        if (!plan.ok) { updatePinDisplayError(plan.message || '保存失败'); return; }
        await commitPlan(plan, () => { UI.pin = null; renderOverlay(); showToast({ main: '家长密码已修改', undoable: false, timeout: 2600 }); });
      } catch (e) { updatePinDisplayError('密码保存失败，请重试'); }
      return;
    }
  }
  if (p.mode === 'reset') {
    if (p.step === 'new') { p.first = pin; p.input = ''; p.step = 'confirm'; p.error = ''; renderOverlay(); return; }
    if (pin !== p.first) { p.step = 'new'; p.first = ''; p.input = ''; updatePinDisplayError('两次输入不一致，请重新设置'); return; }
    try {
      const salt = genSalt();
      const hash = await hashPin(pin, salt, PBKDF2_ITERATIONS);
      const plan = planUpdateSettings(state.facts, { parentPinSalt: salt, parentPinHash: hash, pinIterations: PBKDF2_ITERATIONS }, now());
      if (!plan.ok) { updatePinDisplayError(plan.message || '保存失败'); return; }
      await commitPlan(plan, () => { UI.pin = null; renderOverlay(); showToast({ main: '家长密码已重置', sub: '原有数据全部保留', undoable: false, timeout: 2800 }); });
    } catch (e) { updatePinDisplayError('密码保存失败，请重试'); }
    return;
  }
}
function openForgotPin() {
  if (!UI.pin) return;
  UI.pin = { mode: 'forgot', phrase: '', error: '' };
  renderOverlay();
}
async function submitForgotPhrase() {
  const p = UI.pin;
  if (!p || p.mode !== 'forgot') return;
  if (String(p.phrase || '').trim() !== '重置家长密码') {
    p.error = '确认短语不正确，请输入“重置家长密码”';
    renderOverlay(); return;
  }
  UI.pin = { mode: 'reset', step: 'new', input: '', first: '', error: '', shake: false };
  renderOverlay();
}

async function exportBackup() {
  if (UI.writeLock) return;
  try {
    const backup = serializeBackup(state.facts, now());
    const filename = exportFilename(now());
    downloadText(filename, JSON.stringify(backup, null, 2), 'application/json');
    const plan = planUpdateSettings(state.facts, { lastBackupAt: toIso(now()) }, now());
    if (plan.ok) {
      await commitChanges(db, plan.changes);
      broadcastChange();
      await reloadFactsAndRender();
      renderAll();
    }
    showToast({ main: '备份已导出', sub: filename, undoable: false, timeout: 3200 });
  } catch (e) {
    console.error(e);
    failToast('导出失败', '请重试');
  }
}
async function handleImportFile(file) {
  try {
    const text = await readFileText(file);
    const parsed = parseBackupJson(text);
    if (!parsed.ok) { openModal({ type: 'import-error', message: parsed.error || '不是有效的星芽备份文件' }); return; }
    UI.importParsed = parsed;
    openModal({
      type: 'import-preview', filename: file.name, exportedAt: parsed.backup.exportedAt,
      summary: summarizeBackup(parsed)
    });
  } catch (e) {
    openModal({ type: 'import-error', message: '读取文件失败，请重试' });
  }
}
async function confirmImport() {
  const parsed = UI.importParsed;
  if (!parsed || !parsed.ok) { failToast('导入失败', '没有可导入的备份'); closeModal(); return; }
  if (UI.writeLock) return;
  UI.writeLock = true;
  try {
    const stamp = toIso(now());
    const facts = parsed.facts;
    facts.settings = { ...facts.settings, updatedAt: stamp };
    await replaceAllFacts(db, facts);
    broadcastChange();
    await reloadFactsAndRender();
    UI.modal = null; UI.importParsed = null;
    initSettingsDrafts();
    renderAll();
    showToast({ main: '备份已导入，数据已恢复', sub: `星星 ${state.S}★ · 成长星 ${state.G} 颗`, undoable: false, timeout: 3600 });
  } catch (e) {
    console.error(e);
    failToast('导入失败，当前数据未改变', '请重试');
  } finally {
    UI.writeLock = false;
  }
}
async function confirmReset() {
  if (UI.writeLock) return;
  UI.writeLock = true;
  try {
    await clearAllFacts(db);
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith('xingya')) localStorage.removeItem(k);
      }
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith('xingya')) sessionStorage.removeItem(k);
      }
    } catch (_) { /* noop */ }
    broadcastChange();
    UI.modal = null; renderOverlay();
    startGuide();
  } catch (e) {
    console.error(e);
    failToast('重置失败', '请重试');
  } finally {
    UI.writeLock = false;
  }
}

/* ============================ 引导流程 ============================ */
function resetGuideState() {
  return {
    step: 0, childName: '', petName: PET_META[PET_IDS[0]].name, templateOn: true,
    pinPhase: 'new', pinInput: '', pinFirst: '', error: '', errors: {}, shake: false
  };
}
function startGuide() {
  clearTransient();
  UI.page = 'guide';
  UI.guide = resetGuideState();
  UI.records = { month: new Date().getMonth() + 1, selected: new Date().getDate() };
  applyFactsView({
    settings: { onboardingDone: false, activePetId: PET_IDS[0], childName: '', voiceOn: true, petSoundOn: true, cardBg: BG_DEFAULT, lastBackupAt: null },
    meta: {}, checkinItems: [], pets: [], tasks: [], rewards: [], completions: [], redemptions: [], feedings: [], adjustments: []
  });
  renderAll();
}
function guideBack() {
  const g = UI.guide;
  if (g.step > 0) { g.step -= 1; g.error = ''; g.errors = {}; g.pinInput = ''; g.shake = false; renderApp(); }
}
function guideNext() {
  const g = UI.guide;
  if (g.step === 0) { g.step = 1; renderApp(); return; }
  const child = String(g.childName || '').trim(), pet = String(g.petName || '').trim();
  const errors = {};
  const ce = validateText(child, LIMITS.childName, '昵称'); if (ce) errors.childName = ce;
  const pe = validateText(pet, LIMITS.petName, '宠物名字'); if (pe) errors.petName = pe;
  g.errors = errors;
  if (Object.keys(errors).length) { renderApp(); return; }
  g.childName = child; g.petName = pet; g.step = 2;
  g.pinPhase = 'new'; g.pinInput = ''; g.pinFirst = ''; g.error = ''; g.shake = false;
  renderApp();
}
function handleGuideKey(key) {
  const g = UI.guide;
  if (guideBusy) return;
  if (key === 'del') { g.pinInput = g.pinInput.slice(0, -1); g.error = ''; refreshGuidePinDots(); return; }
  if (!/^\d$/.test(String(key))) return;
  if (g.pinInput.length >= 4) return;
  g.pinInput += String(key);
  g.error = '';
  if (g.pinInput.length < 4) { refreshGuidePinDots(); return; }
  const pin = g.pinInput;
  if (g.pinPhase === 'new') {
    g.pinFirst = pin; g.pinInput = ''; g.pinPhase = 'confirm'; renderApp(); return;
  }
  if (pin !== g.pinFirst) {
    g.error = '两次输入不一致，请重新设置';
    g.pinPhase = 'new'; g.pinInput = ''; g.pinFirst = ''; g.shake = true;
    renderApp();
    clearTimer('shakeTimer');
    UI.shakeTimer = setTimeout(() => { if (UI.guide) { UI.guide.shake = false; refreshGuidePinDots(); } }, 420);
    return;
  }
  guideFinish(pin);
}
async function guideFinish(pin) {
  if (guideBusy) return;
  guideBusy = true;
  try {
    const g = UI.guide;
    const child = String(g.childName || '').trim();
    const petName = String(g.petName || '').trim() || PET_META[PET_IDS[0]].name;
    const salt = genSalt();
    const hash = await hashPin(pin, salt, PBKDF2_ITERATIONS);
    const facts = buildInitialFacts({
      childName: child, petName, pinSalt: salt, pinHash: hash, pinIterations: PBKDF2_ITERATIONS, templateOn: g.templateOn
    });
    await replaceAllFacts(db, facts);
    broadcastChange();
    applyFactsView(facts);
    UI.page = 'today';
    const d = now();
    UI.records = { month: d.getMonth() + 1, selected: d.getDate() };
    UI.guide = resetGuideState();
    renderAll();
    showToast({
      main: '设置完成，开始收集星星吧！',
      sub: g.templateOn ? '已启用 3 个打卡、5 个任务与 6 个奖励；9 只宠物全部已解锁' : '已跳过模板：可在家长中心添加打卡、任务与奖励；9 只宠物全部已解锁',
      undoable: false, timeout: 3800
    });
  } catch (e) {
    console.error(e);
    if (UI.guide) { UI.guide.error = '初始化失败，请重试'; UI.guide.pinInput = ''; UI.guide.pinPhase = 'new'; UI.guide.pinFirst = ''; renderApp(); }
  } finally {
    guideBusy = false;
  }
}

/* ============================ 日期变化 ============================ */
function refreshForNewDay(showBanner = true) {
  if (!state.facts) return;
  closeToast(); UI.lastUndo = null;
  applyFactsView(state.facts);
  const d = now();
  UI.records = { month: d.getMonth() + 1, selected: d.getDate() };
  if (showBanner) state.midnight = true;
  if (UI.page === 'parent') UI.filters = { checkin: 'active', task: 'active', reward: 'active' };
  renderAll();
  if (UI.page === 'today' && showBanner) {
    showToast({ main: '新的一天开始啦！', sub: '今天的星星罐重新开始装啦', undoable: false, timeout: 3600 });
  }
}
function onDayChanged() {
  const overlaysOpen = !!(UI.modal || UI.pin || UI.evo);
  if (overlaysOpen) { UI.todayStale = true; closeToast(); UI.lastUndo = null; return; }
  refreshForNewDay(true);
}

/* ============================ 更新提示 ============================ */
async function refreshOfflineStatus() {
  try { UI.offline = await getOfflineStatus(); } catch (_) { /* noop */ }
}

async function checkUpdateAction() {
  try {
    const has = await checkForUpdate();
    if (has || hasUpdate()) {
      UI.updateReady = true;
      showToast({ main: '正在更新到新版本', sub: '不会清空任何数据', undoable: false, timeout: 1800 });
      applyUpdate();
      return;
    } else {
      showToast({ main: '当前已是最新版本', sub: '发现新版本时会在家长中心提示；更新不会清空任何数据', undoable: false, timeout: 3000 });
    }
  } catch (e) {
    showToast({ main: '当前已是最新版本', undoable: false, timeout: 2400 });
  }
}

/* ============================ 事件委托 ============================ */
/* 事项图标 PNG 加载失败时回退到内联线性 SVG（error 事件不冒泡，用捕获阶段） */
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img && img.tagName === 'IMG' && img.classList.contains('item-icon')) img.dataset.failed = '1';
}, true);
/* 浏览器从缓存恢复页面（bfcache）时重新检查可能漏掉失败的图片 */
window.addEventListener('pageshow', () => {
  document.querySelectorAll('img.item-icon').forEach((img) => {
    if (img.complete && img.naturalWidth === 0) img.dataset.failed = '1';
  });
});
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'mask-close') {
    if (e.target !== el) return;
    if (UI.pin) closePin(); else closeModal();
    return;
  }
  if (act === 'evo-mask') { evoMaskClick(e); return; }
  if (act === 'evo-dismiss') { closeEvo(); return; }
  if (UI.evo && act !== 'evo-mask' && act !== 'evo-dismiss') return;
  if (UI.writeLock && !['mask-close', 'close-modal', 'close-pin'].includes(act)) return;
  switch (act) {
    case 'goto': gotoPage(el.dataset.page); break;
    case 'set-card-bg': {
      if (!BG_LIB.some((b) => b.key === el.dataset.bg)) break;
      const plan = planUpdateSettings(state.facts, { cardBg: el.dataset.bg }, now());
      await commitPlan(plan);
      break;
    }
    case 'dismiss-midnight': state.midnight = false; renderApp(); break;
    case 'open-pin': openPinOverlay('verify'); break;
    case 'pin-change': openPinOverlay('change'); break;
    case 'pin-forgot-open': openForgotPin(); break;
    case 'pin-forgot-submit': await submitForgotPhrase(); break;
    case 'close-pin': closePin(); break;
    case 'shop-tab': closeToast(); UI.lastUndo = null; UI.shopTab = el.dataset.tab === 'mine' ? 'mine' : 'rewards'; renderApp(); break;
    case 'complete-checkin': await completeCheckin(el.dataset.id); break;
    case 'complete-task': await completeTask(el.dataset.id); break;
    case 'toast-undo': await undoLast(); break;
    case 'redeem': openRedeem(el.dataset.id); break;
    case 'confirm-redeem': await confirmRedeem(); break;
    case 'fulfill-open': openModal({ type: 'fulfill-confirm', id: el.dataset.id }); break;
    case 'cancel-redeem-open': openModal({ type: 'cancel-redeem-confirm', id: el.dataset.id }); break;
    case 'confirm-fulfill': await confirmFulfill(); break;
    case 'confirm-cancel-redeem': await confirmCancelRedeem(); break;
    case 'switch-pet': await switchPet(el.dataset.id); break;
    case 'tap-pet': tapPet(); break;
    case 'feed': await feedPet(parseInt(el.dataset.count, 10)); break;
    case 'cal-prev': shiftMonth(-1); break;
    case 'cal-next': shiftMonth(1); break;
    case 'cal-day': calSelect(parseInt(el.dataset.day, 10)); break;
    case 'revoke-open': openRevoke(el.dataset.kind, el.dataset.id); break;
    case 'confirm-revoke': await confirmRevoke(); break;
    case 'adjust-open': openAdjust(); break;
    case 'adjust-set': adjustSet(el.dataset.key, el.dataset.val); break;
    case 'adjust-amount': adjustAmount(parseInt(el.dataset.delta, 10)); break;
    case 'adjust-quick': adjustQuick(parseInt(el.dataset.val, 10)); break;
    case 'adjust-reason': adjustReason(el.dataset.val); break;
    case 'confirm-adjust': await confirmAdjust(); break;
    case 'exit-parent': exitParent(); break;
    case 'parent-section': closeToast(); UI.parentSection = el.dataset.section; renderApp(); { const pc = $('#pcontent'); if (pc) pc.scrollTop = 0; } if (UI.parentSection === 'settings') refreshOfflineStatus().then(renderApp).catch(() => {}); break;
    case 'admin-filter': UI.filters[el.dataset.kind] = el.dataset.val; renderApp(); break;
    case 'admin-up': await moveAdmin(el.dataset.kind, el.dataset.id, -1); break;
    case 'admin-down': await moveAdmin(el.dataset.kind, el.dataset.id, 1); break;
    case 'admin-new': openAdminNew(el.dataset.kind); break;
    case 'admin-edit': openAdminEdit(el.dataset.kind, el.dataset.id); break;
    case 'admin-archive': openAdminConfirm('archive', el.dataset.kind, el.dataset.id); break;
    case 'admin-delete': openAdminConfirm('delete', el.dataset.kind, el.dataset.id); break;
    case 'admin-restore': await restoreAdmin(el.dataset.kind, el.dataset.id); break;
    case 'confirm-admin': await confirmAdmin(); break;
    case 'close-modal': closeModal(); break;
    case 'form-icon': if (UI.modal) { UI.modal.icon = el.dataset.icon; if (UI.modal.errors) delete UI.modal.errors.icon; renderOverlay(); } break;
    case 'form-step': if (UI.modal) {
        const f = el.dataset.field, d = parseInt(el.dataset.delta, 10);
        const min = 1, max = f === 'reward' ? (UI.modal.type === 'checkin-form' ? 5 : 10) : 99;
        const raw = UI.modal[f];
        const cur = raw === '' || raw == null || !Number.isFinite(Number(raw)) ? min : Number(raw);
        UI.modal[f] = Math.max(min, Math.min(max, cur + d));
        if (UI.modal.errors) delete UI.modal.errors[f];
        renderOverlay();
      } break;
    case 'form-set': if (UI.modal) { UI.modal[el.dataset.field] = parseInt(el.dataset.val, 10); if (UI.modal.errors) delete UI.modal.errors[el.dataset.field]; renderOverlay(); } break;
    case 'form-repeat': if (UI.modal) { UI.modal.repeat = el.dataset.val; if (UI.modal.errors) delete UI.modal.errors.schedule; renderOverlay(); } break;
    case 'form-weekday': if (UI.modal) {
        const d = parseInt(el.dataset.day, 10); const arr = UI.modal.weekdays || [];
        const i = arr.indexOf(d); if (i >= 0) arr.splice(i, 1); else arr.push(d);
        arr.sort((a, b) => a - b);
        UI.modal.weekdays = arr; if (UI.modal.errors) delete UI.modal.errors.schedule; renderOverlay();
      } break;
    case 'save-checkin': await saveAdminForm('checkin'); break;
    case 'save-task': await saveAdminForm('task'); break;
    case 'save-reward': await saveAdminForm('reward'); break;
    case 'toggle-reset-check': if (UI.modal && UI.modal.type === 'reset-confirm') { UI.modal.checked = !UI.modal.checked; renderOverlay(); } break;
    case 'reset-open': openModal({ type: 'reset-confirm', checked: false }); break;
    case 'confirm-reset': await confirmReset(); break;
    case 'confirm-import': await confirmImport(); break;
    case 'save-child': await saveChildName(); break;
    case 'save-pet': await savePetName(el.dataset.id); break;
    case 'set-active-pet': await setActivePet(el.dataset.id); break;
    case 'toggle-voice': await toggleSound('voice'); break;
    case 'toggle-pet-sound': await toggleSound('pet'); break;
    case 'test-voice': testVoice(); break;
    case 'test-pet-sound': testPetSound(); break;
    case 'export-backup': await exportBackup(); break;
    case 'check-update': await checkUpdateAction(); break;
    case 'pin-key': await handlePinKey(el.dataset.key); break;
    case 'pin-clear': if (UI.pin) { UI.pin.input = ''; UI.pin.error = ''; renderOverlay(); } break;
    case 'guide-start': UI.guide.step = 1; UI.guide.errors = {}; UI.guide.error = ''; renderApp(); break;
    case 'guide-back': guideBack(); break;
    case 'guide-next': guideNext(); break;
    case 'guide-toggle-template': UI.guide.templateOn = !UI.guide.templateOn; renderApp(); break;
    case 'guide-key': handleGuideKey(el.dataset.key); break;
    case 'guide-pin-clear': if (UI.guide) { UI.guide.pinInput = ''; UI.guide.error = ''; refreshGuidePinDots(); } break;
    default: break;
  }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.guide) {
    const key = t.dataset.guide;
    UI.guide[key] = t.value;
    if (UI.guide.errors) delete UI.guide.errors[key];
    const cnt = document.querySelector(`[data-guide-count="${key}"]`);
    if (cnt) cnt.textContent = `${[...t.value].length}/${key === 'childName' ? 8 : 6}`;
    const prev = document.getElementById('guide-preview');
    if (prev) prev.textContent = guidePreviewText();
    return;
  }
  if (t.dataset.pin === 'phrase' && UI.pin) { UI.pin.phrase = t.value; return; }
  if (t.dataset.formNum && UI.modal) {
    const field = t.dataset.formNum;
    const max = parseInt(t.dataset.max, 10) || 99;
    const digits = String(t.value).replace(/[^\d]/g, '');
    let n = digits === '' ? null : parseInt(digits, 10);
    if (n !== null && n > max) n = max;
    if (t.value !== digits) t.value = digits;
    if (n !== null && String(n) !== digits) t.value = String(n);
    UI.modal[field] = n === null ? '' : n;
    if (UI.modal.errors) delete UI.modal.errors[field];
    if (UI.modal.type === 'adjust' && field === 'amount') {
      const btn = document.querySelector('[data-act="confirm-adjust"]');
      if (btn) btn.disabled = n === null || n < 1;
      const pv = document.querySelector('[data-adjust-preview]');
      if (pv) {
        const accName = UI.modal.account === 'stars' ? '星星' : '成长星';
        const unit = UI.modal.account === 'stars' ? '★' : '颗';
        const sign = UI.modal.dir === 'inc' ? 1 : -1;
        const base = UI.modal.account === 'stars' ? state.S : state.G;
        const val = n === null ? 0 : n;
        const raw = base + sign * val;
        pv.textContent = (n === null || n < 1) ? '请输入 1–99 之间的数量' : raw < 0 ? `余额不足，最多可减少 ${base} ${unit}` : `调整后：${accName} ${raw}${unit}`;
        pv.style.color = (n === null || n < 1 || raw < 0) ? '#9F2F2B' : '';
      }
    }
    return;
  }
  if (t.dataset.form && UI.modal) {
    const field = t.dataset.form;
    UI.modal[field] = t.value;
    if (UI.modal.errors) delete UI.modal.errors[field];
    const cnt = document.querySelector(`[data-form-count="${field}"]`);
    if (cnt) cnt.textContent = `${[...t.value].length}/${field === 'desc' ? 40 : 16}`;
    return;
  }
  if (t.dataset.set === 'child') {
    UI.childDraft = t.value;
    const cnt = document.getElementById('childNameCount');
    if (cnt) cnt.textContent = `${[...t.value].length}/8`;
    if (UI.settingsErr && UI.settingsErr.child) { delete UI.settingsErr.child; }
    return;
  }
  if (t.dataset.set === 'pet' && t.dataset.id) {
    if (!UI.petDrafts) UI.petDrafts = {};
    UI.petDrafts[t.dataset.id] = t.value;
    return;
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.formNum && UI.modal) {
    const field = t.dataset.formNum;
    const min = parseInt(t.dataset.min, 10) || 1;
    const max = parseInt(t.dataset.max, 10) || 99;
    const n = parseInt(String(t.value).replace(/[^\d]/g, ''), 10);
    const v = Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min;
    UI.modal[field] = v;
    t.value = String(v);
    if (UI.modal.errors) delete UI.modal.errors[field];
    return;
  }
  if (t.id === 'import-file') {
    const file = t.files && t.files[0];
    if (file) handleImportFile(file);
    t.value = '';
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (UI.pin) closePin();
    else if (UI.evo) {
      if (UI.evo.showBtn || UI.evo.skipped) closeEvo();
      else { UI.evo.showBtn = true; UI.evo.skipped = true; renderOverlay(); }
    } else if (UI.modal) closeModal();
  }
});

/* ============================ 启动 ============================ */
function showBlockedError(err) {
  const root = document.getElementById('boot-root') || document.body;
  root.innerHTML = `<div class="boot-screen"><div class="blocked-card"><svg class="app-mark" viewBox="0 0 96 96" aria-hidden="true"><rect width="96" height="96" rx="26" fill="#2F9E7D"/><circle cx="48" cy="57" r="26" fill="#FFF3D6"/><circle cx="38" cy="55" r="3.8" fill="#2D2A4A"/><circle cx="58" cy="55" r="3.8" fill="#2D2A4A"/><path d="M43 64 q5 5 10 0" stroke="#2D2A4A" stroke-width="2.8" fill="none" stroke-linecap="round"/></svg><div class="boot-title">暂时无法保存数据</div><div class="boot-text">当前浏览器无法保存数据，请关闭无痕浏览并使用主屏幕应用重试；如果仍无法打开，请检查是否允许本地存储。</div><div class="boot-error">${esc(err && err.message ? err.message : String(err || '未知错误'))}</div><button class="btn btn-primary btn-md" id="boot-retry">重新尝试</button></div></div>`;
  const btn = document.getElementById('boot-retry');
  if (btn) btn.addEventListener('click', () => window.location.reload());
}

async function boot() {
  try {
    setClockProvider(() => new Date());
    initVoices();
    db = await openDB();
    try { if ('BroadcastChannel' in window) bc = new BroadcastChannel('xingya-data-changed'); } catch (_) { bc = null; }
    if (bc) {
      bc.onmessage = async () => {
        if (!db) return;
        if (UI.writeLock) return;
        if (UI.modal || UI.pin || UI.evo) { UI.todayStale = true; return; }
        const ok = await reloadFactsAndRender();
        if (ok) renderAll();
      };
    }
    const facts = await loadFacts(db);
    const root = document.getElementById('boot-root');
    if (root) root.remove();
    if (!facts.settings || !facts.settings.onboardingDone) {
      startGuide();
    } else {
      applyFactsView(facts);
      const d = now();
      UI.page = 'today';
      UI.shopTab = 'rewards'; UI.parentSection = 'checkin';
      UI.filters = { checkin: 'active', task: 'active', reward: 'active' };
      UI.records = { month: d.getMonth() + 1, selected: d.getDate() };
      UI.guide = resetGuideState();
      UI.lastUndo = null;
      initSettingsDrafts();
      renderAll();
    }
    startDayWatcher(onDayChanged);
    initSW(() => {
      // 有新版本时给出不打扰提示；用户可在家长中心检查更新
      if (!(UI.modal || UI.pin || UI.evo)) {
        UI.updateReady = true;
      }
    });
    // 启动后与 SW 就绪后刷新离线缓存状态（设置页可见）
    refreshOfflineStatus();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(() => {
        fillCache();
        refreshOfflineStatus().then(() => renderAll());
      }).catch(() => {});
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        fillCache();
        refreshOfflineStatus().then(() => renderAll());
      });
    }
    setInterval(() => {
      if (UI.page === 'parent' && UI.parentSection === 'settings') refreshOfflineStatus();
    }, 15000);
    const params = new URLSearchParams(location.search);
    if (params.get('page') === 'pet' && state.onboardingDone) { UI.page = 'pet'; renderApp(); }
  } catch (err) {
    console.error(err);
    showBlockedError(err);
  }
}

boot();
