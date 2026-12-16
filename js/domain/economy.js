/* 账本、分流、操作计划与不变量校验（纯函数层，无 DOM / 存储依赖） */
import {
  CAP, UNDO_MS, LIMITS, PET_IDS, ICON_CHOICES, BG_LIB,
  CHECKIN_REWARD_RANGE, TASK_REWARD_RANGE, REWARD_COST_RANGE, ADJUST_RANGE
} from './constants.js';
import { stageForXp } from './pet.js';
import { isTaskOnDate } from './schedule.js';
import { validateText, validateRange, validateAdjustForm, charLen, trimStr } from './validation.js';

const pad2 = (n) => String(n).padStart(2, '0');
export function toDate(now) {
  const d = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(d.getTime())) throw new Error('Invalid date');
  return d;
}
export function localDateKey(now) {
  const d = toDate(now);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
export function isoNow(now) { return toDate(now).toISOString(); }

export function splitDay(earned) {
  const e = Math.max(0, Number(earned) || 0);
  return { stars: Math.min(e, CAP), growth: Math.max(e - CAP, 0) };
}
export function previewReward(earned, r) {
  const a = splitDay(earned), b = splitDay(earned + r);
  return { dStar: b.stars - a.stars, dGrowth: b.growth - a.growth };
}
export function earnedOn(completions, date) {
  return (completions || []).reduce((sum, c) => (
    c.status === 'active' && c.date === date ? sum + (Number(c.rewardStars) || 0) : sum
  ), 0);
}

export function deriveState(facts) {
  const completions = facts.completions || [];
  const eByDate = new Map();
  completions.forEach((c) => {
    if (c.status !== 'active') return;
    eByDate.set(c.date, (eByDate.get(c.date) || 0) + (Number(c.rewardStars) || 0));
  });
  const daily = {};
  let totalStars = 0, totalGrowth = 0;
  eByDate.forEach((e, date) => {
    const sp = splitDay(e);
    daily[date] = { earned: e, ...sp };
    totalStars += sp.stars;
    totalGrowth += sp.growth;
  });
  const adjustments = facts.adjustments || [];
  const adjS = adjustments.filter((a) => a.account === 'stars').reduce((s, a) => s + a.delta, 0);
  const adjG = adjustments.filter((a) => a.account === 'growth').reduce((s, a) => s + a.delta, 0);
  const redemptions = facts.redemptions || [];
  const spendS = redemptions.filter((r) => r.status === 'pending' || r.status === 'fulfilled').reduce((s, r) => s + r.costStars, 0);
  const feedings = facts.feedings || [];
  const fedG = feedings.filter((f) => f.status === 'active').reduce((s, f) => s + f.count, 0);
  const xp = {};
  PET_IDS.forEach((id) => { xp[id] = 0; });
  feedings.forEach((f) => {
    if (f.status === 'active' && xp[f.petId] !== undefined) xp[f.petId] += f.count;
  });
  const stages = {};
  PET_IDS.forEach((id) => { stages[id] = stageForXp(xp[id]); });
  const S = totalStars + adjS - spendS;
  const G = totalGrowth + adjG - fedG;
  const pendingCount = redemptions.filter((r) => r.status === 'pending').length;
  return {
    S, G, xp, stages, daily,
    totalStars, totalGrowth, adjS, adjG, spendS, fedG, pendingCount,
    earnedToday: (date) => earnedOn(completions, date)
  };
}

export function cloneFacts(facts) {
  return JSON.parse(JSON.stringify(facts || {}));
}
export function applyChanges(facts, changes) {
  const next = cloneFacts(facts);
  ['checkinItems', 'pets', 'tasks', 'rewards', 'completions', 'redemptions', 'feedings', 'adjustments'].forEach((k) => {
    if (!Array.isArray(next[k])) next[k] = [];
  });
  if (!next.settings) next.settings = {};
  (changes || []).forEach((ch) => {
    const store = ch.store;
    if (store === 'settings' || store === 'meta') {
      if (ch.type === 'put') next[store] = { ...(next[store] || {}), ...ch.value };
      return;
    }
    if (!Array.isArray(next[store])) next[store] = [];
    const arr = next[store];
    if (ch.type === 'put') {
      const idx = arr.findIndex((x) => x.id === ch.value.id);
      if (idx >= 0) arr[idx] = { ...arr[idx], ...ch.value }; else arr.push(ch.value);
    } else if (ch.type === 'delete') {
      const idx = arr.findIndex((x) => x.id === ch.key);
      if (idx >= 0) arr.splice(idx, 1);
    }
  });
  return next;
}

export function checkInvariants(facts) {
  const errors = [];
  if (!facts || typeof facts !== 'object') return { ok: false, errors: ['facts 不存在'] };
  ['checkinItems', 'pets', 'tasks', 'rewards', 'completions', 'redemptions', 'feedings', 'adjustments'].forEach((k) => {
    if (!Array.isArray(facts[k])) errors.push(`缺少数组 ${k}`);
  });
  if (!facts.settings || typeof facts.settings !== 'object') errors.push('缺少 settings');
  if (errors.length) return { ok: false, errors };
  const pets = facts.pets || [];
  const petIds = pets.map((p) => p.id);
  if (petIds.length !== PET_IDS.length || new Set(petIds).size !== petIds.length || PET_IDS.some((id) => !petIds.includes(id))) {
    errors.push('pets 必须恰含全部预置宠物');
  }
  if (!PET_IDS.includes(facts.settings.activePetId)) errors.push('activePetId 非法');
  if (!['body'].includes('body')) { /* noop */ }
  if (facts.settings.cardBg !== undefined && !BG_LIB.some((b) => b.key === facts.settings.cardBg)) errors.push('cardBg 非法');
  if (facts.settings.voiceOn !== undefined && typeof facts.settings.voiceOn !== 'boolean') errors.push('voiceOn 非法');
  if (facts.settings.petSoundOn !== undefined && typeof facts.settings.petSoundOn !== 'boolean') errors.push('petSoundOn 非法');
  const activeKeys = new Set();
  (facts.completions || []).forEach((c) => {
    if (c.status === 'active') {
      const k = `${c.date}|${c.sourceId}`;
      if (activeKeys.has(k)) errors.push(`重复 active 完成记录：${k}`);
      activeKeys.add(k);
    }
  });
  const d = deriveState(facts);
  if (!Number.isInteger(d.S) || d.S < 0) errors.push('S 必须为非负整数');
  if (!Number.isInteger(d.G) || d.G < 0) errors.push('G 必须为非负整数');
  PET_IDS.forEach((id) => {
    if (!Number.isInteger(d.xp[id]) || d.xp[id] < 0) errors.push(`XP_${id} 必须为非负整数`);
  });
  return { ok: errors.length === 0, errors };
}

function fail(errorCode, message, extra = {}) { return { ok: false, errorCode, message, ...extra }; }
function finish(facts, changes, extra = {}, negMsg = {}) {
  const next = applyChanges(facts, changes);
  const derived = deriveState(next);
  if (derived.S < 0) return fail('NEGATIVE_BALANCE', negMsg.stars || '操作后星星余额会变成负数，无法完成。', { account: 'stars' });
  if (derived.G < 0) return fail('NEGATIVE_BALANCE', negMsg.growth || '操作后成长星余额会变成负数，无法完成。', { account: 'growth' });
  const inv = checkInvariants(next);
  if (!inv.ok) return fail('INVARIANT', inv.errors[0] || '数据校验失败', { errors: inv.errors });
  return { ok: true, changes, next, derived, ...extra };
}

function addCompletion(facts, kind, sourceId, now, id) {
  return null;
}

export function planCompleteCheckin(facts, params) {
  const { sourceId, now, id } = params || {};
  if (!id) return fail('MISSING_ID', '缺少记录 ID');
  const item = (facts.checkinItems || []).find((c) => c.id === sourceId);
  if (!item || !item.active) return fail('NOT_FOUND', '打卡项目不存在或已归档');
  const date = localDateKey(now);
  const dup = (facts.completions || []).some((c) => c.status === 'active' && c.kind === 'checkin' && c.sourceId === sourceId && c.date === date);
  if (dup) return fail('DUPLICATE', '这个打卡项目今天已经完成过啦');
  const eBefore = earnedOn(facts.completions, date);
  const delta = previewReward(eBefore, item.rewardStars);
  const completion = {
    id, kind: 'checkin', sourceId, nameSnapshot: item.name, iconSnapshot: item.icon,
    rewardStars: item.rewardStars, date, createdAt: isoNow(now), status: 'active', revokedAt: null, revokedBy: null
  };
  return finish(facts, [{ store: 'completions', type: 'put', value: completion }], { completion, date, delta });
}

export function planCompleteTask(facts, params) {
  const { sourceId, now, id } = params || {};
  if (!id) return fail('MISSING_ID', '缺少记录 ID');
  const task = (facts.tasks || []).find((t) => t.id === sourceId);
  if (!task || !task.active) return fail('NOT_FOUND', '任务不存在或已归档');
  const date = localDateKey(now);
  if (!isTaskOnDate(task, date)) return fail('TASK_NOT_TODAY', '今天不需要完成这个任务');
  const dup = (facts.completions || []).some((c) => c.status === 'active' && c.kind === 'task' && c.sourceId === sourceId && c.date === date);
  if (dup) return fail('DUPLICATE', '这个任务今天已经完成过啦');
  const eBefore = earnedOn(facts.completions, date);
  const delta = previewReward(eBefore, task.rewardStars);
  const completion = {
    id, kind: 'task', sourceId, nameSnapshot: task.name, iconSnapshot: task.icon,
    rewardStars: task.rewardStars, date, createdAt: isoNow(now), status: 'active', revokedAt: null, revokedBy: null
  };
  return finish(facts, [{ store: 'completions', type: 'put', value: completion }], { completion, date, delta });
}

export function planUndoCompletion(facts, params) {
  const { completionId, now, by = 'undo' } = params || {};
  const c = (facts.completions || []).find((x) => x.id === completionId);
  if (!c) return fail('NOT_FOUND', '完成记录不存在');
  if (c.status !== 'active') return fail('ALREADY_REVOKED', '这条记录已经撤销过了');
  const nowMs = toDate(now).getTime();
  if (by === 'undo') {
    const diff = nowMs - Date.parse(c.createdAt);
    if (!(diff >= 0 && diff <= UNDO_MS) || localDateKey(c.createdAt) !== localDateKey(now)) {
      return fail('UNDO_WINDOW_EXPIRED', '已超过 5 秒或跨过零点，旧撤销已失效');
    }
  }
  const eBefore = earnedOn(facts.completions, c.date);
  const splitBefore = splitDay(eBefore);
  const splitAfter = splitDay(Math.max(0, eBefore - c.rewardStars));
  const delta = { dStar: splitAfter.stars - splitBefore.stars, dGrowth: splitAfter.growth - splitBefore.growth };
  const revoked = { ...c, status: 'revoked', revokedAt: isoNow(now), revokedBy: by === 'parent' ? 'parent' : 'undo' };
  return finish(facts, [{ store: 'completions', type: 'put', value: revoked }], { completion: revoked, delta },
    { stars: '撤销后星星会变成负数（可能已经兑换奖励），请先调整余额。', growth: '撤销后成长星会变成负数（可能已经喂养宠物），请先调整成长星。' });
}
export function planRevokeCompletion(facts, params) {
  return planUndoCompletion(facts, { ...params, by: 'parent' });
}

export function planRedeem(facts, params) {
  const { rewardId, now, id } = params || {};
  if (!id) return fail('MISSING_ID', '缺少记录 ID');
  const reward = (facts.rewards || []).find((r) => r.id === rewardId);
  if (!reward || !reward.active) return fail('NOT_FOUND', '奖励不存在或已下架');
  const d = deriveState(facts);
  if (d.S < reward.costStars) return fail('INSUFFICIENT_STARS', `还差 ${reward.costStars - d.S} 颗星星`, { shortfall: reward.costStars - d.S });
  const redemption = {
    id, rewardId, nameSnapshot: reward.name, iconSnapshot: reward.icon, costStars: reward.costStars,
    createdAt: isoNow(now), status: 'pending', fulfilledAt: null, cancelledAt: null
  };
  return finish(facts, [{ store: 'redemptions', type: 'put', value: redemption }], { redemption });
}
export function planFulfill(facts, params) {
  const { redemptionId, now } = params || {};
  const r = (facts.redemptions || []).find((x) => x.id === redemptionId);
  if (!r) return fail('NOT_FOUND', '兑换记录不存在');
  if (r.status !== 'pending') return fail('INVALID_STATUS', '只有待兑现的兑换可以确认兑现');
  const next = { ...r, status: 'fulfilled', fulfilledAt: isoNow(now) };
  return finish(facts, [{ store: 'redemptions', type: 'put', value: next }], { redemption: next });
}
export function planCancelRedemption(facts, params) {
  const { redemptionId, now } = params || {};
  const r = (facts.redemptions || []).find((x) => x.id === redemptionId);
  if (!r) return fail('NOT_FOUND', '兑换记录不存在');
  if (r.status !== 'pending') return fail('INVALID_STATUS', '只有待兑现的兑换可以取消退星');
  const next = { ...r, status: 'cancelled', cancelledAt: isoNow(now) };
  return finish(facts, [{ store: 'redemptions', type: 'put', value: next }], { redemption: next });
}

export function planFeed(facts, params) {
  const { petId, count, now, id } = params || {};
  if (!id) return fail('MISSING_ID', '缺少记录 ID');
  if (!PET_IDS.includes(petId)) return fail('NOT_FOUND', '宠物不存在');
  if (![1, 5].includes(count)) return fail('INVALID_COUNT', '喂养数量只能是 1 或 5 颗');
  const pet = (facts.pets || []).find((p) => p.id === petId);
  if (!pet) return fail('NOT_FOUND', '宠物档案不存在');
  const d = deriveState(facts);
  if (d.G < count) return fail('INSUFFICIENT_GROWTH', `成长星还差 ${count - d.G} 颗`, { shortfall: count - d.G });
  const xpBefore = d.xp[petId];
  const xpAfter = xpBefore + count;
  const stageBefore = stageForXp(xpBefore);
  const stageAfter = stageForXp(xpAfter);
  const feeding = {
    id, petId, petNameSnapshot: pet.name, count, xpBefore, xpAfter, stageBefore, stageAfter,
    createdAt: isoNow(now), status: 'active', revokedAt: null
  };
  const changes = [{ store: 'feedings', type: 'put', value: feeding }];
  const evolved = stageAfter > stageBefore;
  if (evolved) {
    changes.push({ store: 'pets', type: 'put', value: { ...pet, celebratedStage: Math.max(pet.celebratedStage || 1, stageAfter), updatedAt: isoNow(now) } });
  }
  return finish(facts, changes, { feeding, evolved, stageBefore, stageAfter, xpBefore, xpAfter, pet });
}

export function planUndoFeeding(facts, params) {
  const { feedingId, now } = params || {};
  const f = (facts.feedings || []).find((x) => x.id === feedingId);
  if (!f) return fail('NOT_FOUND', '喂养记录不存在');
  if (f.status !== 'active') return fail('ALREADY_REVOKED', '这次喂养已经撤销过了');
  if (f.stageBefore !== f.stageAfter) return fail('EVOLVED_CANNOT_UNDO', '已经进化啦，不能撤销这次喂养');
  const diff = toDate(now).getTime() - Date.parse(f.createdAt);
  if (!(diff >= 0 && diff <= UNDO_MS) || localDateKey(f.createdAt) !== localDateKey(now)) {
    return fail('UNDO_WINDOW_EXPIRED', '已超过 5 秒或跨过零点，撤销已失效');
  }
  const next = { ...f, status: 'revoked', revokedAt: isoNow(now) };
  return finish(facts, [{ store: 'feedings', type: 'put', value: next }], { feeding: next },
    { stars: '撤销后星星会变成负数，无法完成。', growth: '撤销后成长星会变成负数，可能已经喂养宠物。' });
}

export function planAdjust(facts, params) {
  const { account, reason, now, id } = params || {};
  let delta = Number(params && params.delta);
  if (params && params.direction) {
    if (!['inc', 'dec'].includes(params.direction)) return fail('VALIDATION', '请选择方向');
    delta = Math.abs(delta) * (params.direction === 'dec' ? -1 : 1);
  }
  if (!id) return fail('MISSING_ID', '缺少记录 ID');
  if (!['stars', 'growth'].includes(account)) return fail('VALIDATION', '请选择账户');
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) < ADJUST_RANGE[0] || Math.abs(delta) > ADJUST_RANGE[1]) {
    return fail('VALIDATION', '数量需为 1–99 的整数');
  }
  const reasonErr = validateText(reason, LIMITS.adjustReason, '原因');
  if (reasonErr) return fail('VALIDATION', reasonErr);
  const adj = { id, account, delta, reason: trimStr(reason), createdAt: isoNow(now) };
  const negMsg = account === 'stars'
    ? '调整后星星余额会变成负数，请减少数量。'
    : '调整后成长星余额会变成负数，请减少数量。';
  return finish(facts, [{ store: 'adjustments', type: 'put', value: adj }], { adjustment: adj },
    { stars: account === 'stars' ? negMsg : '操作后星星余额会变成负数。', growth: account === 'growth' ? negMsg : '操作后成长星余额会变成负数。' });
}

export function planSetActivePet(facts, params) {
  const { petId, now } = params || {};
  if (!PET_IDS.includes(petId)) return fail('NOT_FOUND', '宠物不存在');
  const settings = { ...(facts.settings || {}), activePetId: petId, updatedAt: isoNow(now || new Date()) };
  return finish(facts, [{ store: 'settings', type: 'put', value: settings }]);
}

export function planRenamePet(facts, params) {
  const { petId, name, now } = params || {};
  const pet = (facts.pets || []).find((p) => p.id === petId);
  if (!pet) return fail('NOT_FOUND', '宠物不存在');
  const err = validateText(name, LIMITS.petName, '宠物名字');
  if (err) return fail('VALIDATION', err);
  const next = { ...pet, name: trimStr(name), updatedAt: isoNow(now || new Date()) };
  return finish(facts, [{ store: 'pets', type: 'put', value: next }], { pet: next });
}

export function planUpdateSettings(facts, patch, now) {
  const p = { ...(patch || {}) };
  const s = { ...(facts.settings || {}) };
  if (p.childName !== undefined) {
    const err = validateText(p.childName, LIMITS.childName, '孩子昵称');
    if (err) return fail('VALIDATION', err);
    p.childName = trimStr(p.childName);
  }
  if (p.voiceOn !== undefined && typeof p.voiceOn !== 'boolean') return fail('VALIDATION', 'voiceOn 非法');
  if (p.petSoundOn !== undefined && typeof p.petSoundOn !== 'boolean') return fail('VALIDATION', 'petSoundOn 非法');
  if (p.cardBg !== undefined && !BG_LIB.some((b) => b.key === p.cardBg)) return fail('VALIDATION', '底色非法');
  if (p.activePetId !== undefined && !PET_IDS.includes(p.activePetId)) return fail('VALIDATION', '宠物非法');
  Object.assign(s, p, { updatedAt: isoNow(now || new Date()) });
  return finish(facts, [{ store: 'settings', type: 'put', value: s }]);
}

export function planAddOrUpdateCheckin(facts, params) {
  const { mode, id, now } = params || {};
  const nameErr = validateText(params.name, LIMITS.itemName, '名称');
  if (nameErr) return fail('VALIDATION', nameErr);
  const rangeErr = validateRange(Number(params.rewardStars), CHECKIN_REWARD_RANGE, '奖励');
  if (rangeErr) return fail('VALIDATION', rangeErr);
  if (!ICON_CHOICES.includes(params.icon)) return fail('VALIDATION', '请选择图标');
  const items = facts.checkinItems || [];
  const stamp = isoNow(now || new Date());
  let value;
  if (mode === 'edit') {
    const old = items.find((x) => x.id === id);
    if (!old) return fail('NOT_FOUND', '打卡项目不存在');
    value = { ...old, name: trimStr(params.name), rewardStars: Number(params.rewardStars), icon: params.icon, updatedAt: stamp };
  } else {
    const maxSort = items.reduce((m, x) => Math.max(m, x.sortOrder || 0), 0);
    value = {
      id, name: trimStr(params.name), icon: params.icon, rewardStars: Number(params.rewardStars),
      active: true, archivedAt: null, sortOrder: maxSort + 1, createdAt: stamp, updatedAt: stamp
    };
  }
  return finish(facts, [{ store: 'checkinItems', type: 'put', value }], { item: value });
}
export function planAddOrUpdateTask(facts, params) {
  const { mode, id, now } = params || {};
  const nameErr = validateText(params.name, LIMITS.itemName, '名称');
  if (nameErr) return fail('VALIDATION', nameErr);
  const rangeErr = validateRange(Number(params.rewardStars), TASK_REWARD_RANGE, '奖励');
  if (rangeErr) return fail('VALIDATION', rangeErr);
  if (!ICON_CHOICES.includes(params.icon)) return fail('VALIDATION', '请选择图标');
  if (!['daily', 'weekly', 'once'].includes(params.scheduleType)) return fail('VALIDATION', '请选择重复方式');
  const weekdays = params.scheduleType === 'weekly' ? [...new Set((params.weekdays || []).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b) : [];
  if (params.scheduleType === 'weekly' && !weekdays.length) return fail('VALIDATION', '请至少选择一天');
  if (params.scheduleType === 'once' && !/^\d{4}-\d{2}-\d{2}$/.test(String(params.date || ''))) return fail('VALIDATION', '请选择日期');
  const tasks = facts.tasks || [];
  const stamp = isoNow(now || new Date());
  const base = {
    name: trimStr(params.name), icon: params.icon, rewardStars: Number(params.rewardStars),
    scheduleType: params.scheduleType,
    weekdays: params.scheduleType === 'weekly' ? weekdays : [],
    date: params.scheduleType === 'once' ? params.date : null,
    updatedAt: stamp
  };
  let value;
  if (mode === 'edit') {
    const old = tasks.find((x) => x.id === id);
    if (!old) return fail('NOT_FOUND', '任务不存在');
    value = { ...old, ...base };
  } else {
    const maxSort = tasks.reduce((m, x) => Math.max(m, x.sortOrder || 0), 0);
    value = { ...base, id, active: true, archivedAt: null, sortOrder: maxSort + 1, createdAt: stamp };
  }
  return finish(facts, [{ store: 'tasks', type: 'put', value }], { task: value });
}
export function planAddOrUpdateReward(facts, params) {
  const { mode, id, now } = params || {};
  const nameErr = validateText(params.name, LIMITS.itemName, '名称');
  if (nameErr) return fail('VALIDATION', nameErr);
  const descErr = validateText(params.description || '', LIMITS.rewardDesc, '说明');
  if (descErr) return fail('VALIDATION', descErr);
  const rangeErr = validateRange(Number(params.costStars), REWARD_COST_RANGE, '所需星星');
  if (rangeErr) return fail('VALIDATION', rangeErr);
  if (!ICON_CHOICES.includes(params.icon)) return fail('VALIDATION', '请选择图标');
  const rewards = facts.rewards || [];
  const stamp = isoNow(now || new Date());
  const base = { name: trimStr(params.name), description: trimStr(params.description || ''), icon: params.icon, costStars: Number(params.costStars), updatedAt: stamp };
  let value;
  if (mode === 'edit') {
    const old = rewards.find((x) => x.id === id);
    if (!old) return fail('NOT_FOUND', '奖励不存在');
    value = { ...old, ...base };
  } else {
    const maxSort = rewards.reduce((m, x) => Math.max(m, x.sortOrder || 0), 0);
    value = { ...base, id, active: true, archivedAt: null, sortOrder: maxSort + 1, createdAt: stamp };
  }
  return finish(facts, [{ store: 'rewards', type: 'put', value }], { reward: value });
}
