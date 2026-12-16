/* 表单、字段与基础校验（纯函数） */
import {
  LIMITS, CHECKIN_REWARD_RANGE, TASK_REWARD_RANGE, REWARD_COST_RANGE, ADJUST_RANGE,
  PET_IDS, ICON_CHOICES, BG_LIB
} from './constants.js';

export const charLen = (s) => Array.from(String(s ?? '')).length;
export const trimStr = (s) => String(s ?? '').trim();
export function validateText(value, [min, max], label) {
  const s = trimStr(value);
  const n = charLen(s);
  if (n < min) return min === 1 ? `${label}不能为空` : `${label}至少 ${min} 个字符`;
  if (n > max) return `${label}不能超过 ${max} 个字符`;
  return '';
}
export function validateRange(value, [min, max], label) {
  if (!Number.isInteger(value) || value < min || value > max) return `${label}需为 ${min}–${max} 的整数`;
  return '';
}
export function validatePin(pin) {
  return /^\d{4}$/.test(String(pin)) ? '' : '请输入 4 位数字密码';
}
export function validateIcon(icon) {
  return ICON_CHOICES.includes(icon) ? '' : '请选择图标';
}
export function validateBg(key) {
  return BG_LIB.some((b) => b.key === key) ? '' : '无效的底色';
}
export function validateCheckinForm(form) {
  const errs = {};
  const n = validateText(form.name, LIMITS.itemName, '名称'); if (n) errs.name = n;
  const r = validateRange(Number(form.rewardStars), CHECKIN_REWARD_RANGE, '奖励'); if (r) errs.reward = r;
  const i = validateIcon(form.icon); if (i) errs.icon = i;
  return errs;
}
export function validateTaskForm(form) {
  const errs = {};
  const n = validateText(form.name, LIMITS.itemName, '名称'); if (n) errs.name = n;
  const r = validateRange(Number(form.rewardStars), TASK_REWARD_RANGE, '奖励'); if (r) errs.reward = r;
  const i = validateIcon(form.icon); if (i) errs.icon = i;
  const type = form.scheduleType;
  if (!['daily', 'weekly', 'once'].includes(type)) errs.schedule = '请选择重复方式';
  if (type === 'weekly') {
    const wd = Array.isArray(form.weekdays) ? form.weekdays.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7) : [];
    if (!wd.length) errs.schedule = '请至少选择一天';
  }
  if (type === 'once' && !/^\d{4}-\d{2}-\d{2}$/.test(String(form.date || ''))) errs.schedule = '请选择日期';
  return errs;
}
export function validateRewardForm(form) {
  const errs = {};
  const n = validateText(form.name, LIMITS.itemName, '名称'); if (n) errs.name = n;
  const d = validateText(form.description || '', LIMITS.rewardDesc, '说明'); if (d) errs.desc = d;
  const c = validateRange(Number(form.costStars), REWARD_COST_RANGE, '所需星星'); if (c) errs.cost = c;
  const i = validateIcon(form.icon); if (i) errs.icon = i;
  return errs;
}
export function validateAdjustForm(form) {
  const errs = {};
  const acct = form.account;
  if (!['stars', 'growth'].includes(acct)) errs.account = '请选择账户';
  const abs = Math.abs(Number(form.delta));
  const r = validateRange(abs, ADJUST_RANGE, '数量'); if (r) errs.amount = r;
  if (form.direction != null && !['inc', 'dec'].includes(form.direction)) errs.direction = '请选择方向';
  const reason = validateText(form.reason, LIMITS.adjustReason, '原因'); if (reason) errs.reason = reason;
  return errs;
}
export function validateBackupStructure(data) {
  const errors = [];
  const reqArr = ['checkinItems', 'pets', 'tasks', 'rewards', 'completions', 'redemptions', 'feedings', 'adjustments'];
  if (!data || typeof data !== 'object') return ['缺少 data 对象'];
  if (!data.settings || typeof data.settings !== 'object') errors.push('缺少 settings');
  reqArr.forEach((k) => { if (!Array.isArray(data[k])) errors.push(`缺少或非法数组：${k}`); });
  if (errors.length) return errors;
  const s = data.settings;
  if (s.voiceOn !== undefined && typeof s.voiceOn !== 'boolean') errors.push('voiceOn 必须为布尔值');
  if (s.petSoundOn !== undefined && typeof s.petSoundOn !== 'boolean') errors.push('petSoundOn 必须为布尔值');
  if (!PET_IDS.includes(s.activePetId)) errors.push('activePetId 非法');
  if (s.childName !== undefined) {
    const n = charLen(trimStr(s.childName));
    if (n < 1 || n > 8) errors.push('childName 长度需为 1–8');
  }
  if (data.pets.length !== PET_IDS.length) errors.push(`pets 必须包含 ${PET_IDS.length} 只预置宠物`);
  const petIds = data.pets.map((p) => p && p.id);
  if (new Set(petIds).size !== petIds.length || PET_IDS.some((id) => !petIds.includes(id))) errors.push('pets 必须恰含全部预置宠物 ID');
  data.pets.forEach((p) => {
    const n = charLen(trimStr(p.name));
    if (n < 1 || n > 6) errors.push(`宠物 ${p.id} 名字长度需为 1–6`);
    if (![1, 2, 3, 4].includes(p.celebratedStage)) errors.push(`宠物 ${p.id} celebratedStage 非法`);
  });
  const ids = (list, label) => {
    const seen = new Set();
    list.forEach((x) => {
      if (!x || typeof x.id !== 'string' || !x.id) errors.push(`${label} 存在缺少 id 的记录`);
      else if (seen.has(x.id)) errors.push(`${label} 主键重复：${x.id}`);
      seen.add(x && x.id);
    });
  };
  ids(data.checkinItems, 'checkinItems'); ids(data.tasks, 'tasks'); ids(data.rewards, 'rewards');
  ids(data.completions, 'completions'); ids(data.redemptions, 'redemptions'); ids(data.feedings, 'feedings'); ids(data.adjustments, 'adjustments');
  data.checkinItems.forEach((c) => {
    const n = validateText(c.name, LIMITS.itemName, '打卡项目名称'); if (n) errors.push(`${c.id}：${n}`);
    const r = validateRange(c.rewardStars, CHECKIN_REWARD_RANGE, '打卡奖励'); if (r) errors.push(`${c.id}：${r}`);
    if (!ICON_CHOICES.includes(c.icon)) errors.push(`${c.id}：图标非法`);
    if (typeof c.active !== 'boolean') errors.push(`${c.id}：active 非法`);
  });
  data.tasks.forEach((t) => {
    const n = validateText(t.name, LIMITS.itemName, '任务名称'); if (n) errors.push(`${t.id}：${n}`);
    const r = validateRange(t.rewardStars, TASK_REWARD_RANGE, '任务奖励'); if (r) errors.push(`${t.id}：${r}`);
    if (!ICON_CHOICES.includes(t.icon)) errors.push(`${t.id}：图标非法`);
    if (!['daily', 'weekly', 'once'].includes(t.scheduleType)) errors.push(`${t.id}：scheduleType 非法`);
    if (t.scheduleType === 'weekly' && (!Array.isArray(t.weekdays) || !t.weekdays.length || t.weekdays.some((d) => !Number.isInteger(d) || d < 1 || d > 7))) errors.push(`${t.id}：weekdays 非法`);
    if (t.scheduleType === 'once' && !/^\d{4}-\d{2}-\d{2}$/.test(String(t.date || ''))) errors.push(`${t.id}：date 非法`);
    if (typeof t.active !== 'boolean') errors.push(`${t.id}：active 非法`);
  });
  data.rewards.forEach((r) => {
    const n = validateText(r.name, LIMITS.itemName, '奖励名称'); if (n) errors.push(`${r.id}：${n}`);
    const d = validateText(r.description || '', LIMITS.rewardDesc, '奖励说明'); if (d) errors.push(`${r.id}：${d}`);
    const c = validateRange(r.costStars, REWARD_COST_RANGE, '所需星星'); if (c) errors.push(`${r.id}：${c}`);
    if (!ICON_CHOICES.includes(r.icon)) errors.push(`${r.id}：图标非法`);
    if (typeof r.active !== 'boolean') errors.push(`${r.id}：active 非法`);
  });
  data.completions.forEach((c) => {
    if (!['checkin', 'task'].includes(c.kind)) errors.push(`${c.id}：kind 非法`);
    if (typeof c.sourceId !== 'string' || !c.sourceId) errors.push(`${c.id}：sourceId 非法`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(c.date || ''))) errors.push(`${c.id}：date 非法`);
    if (!['active', 'revoked'].includes(c.status)) errors.push(`${c.id}：status 非法`);
    if (!Number.isInteger(c.rewardStars) || c.rewardStars < 0) errors.push(`${c.id}：rewardStars 非法`);
    if (c.status === 'active' && !['undo', 'parent', null, undefined].includes(c.revokedBy)) errors.push(`${c.id}：revokedBy 非法`);
  });
  const activeKeys = new Set();
  data.completions.filter((c) => c.status === 'active').forEach((c) => {
    const k = `${c.date}|${c.sourceId}`;
    if (activeKeys.has(k)) errors.push(`重复 active 完成记录：${k}`);
    activeKeys.add(k);
  });
  data.redemptions.forEach((r) => {
    if (!/^\d{4}-\d{2}-\d{2}/.test(String(r.createdAt || ''))) errors.push(`${r.id}：createdAt 非法`);
    if (!['pending', 'fulfilled', 'cancelled'].includes(r.status)) errors.push(`${r.id}：status 非法`);
    if (!Number.isInteger(r.costStars) || r.costStars < 1) errors.push(`${r.id}：costStars 非法`);
  });
  data.feedings.forEach((f) => {
    if (!PET_IDS.includes(f.petId)) errors.push(`${f.id}：petId 非法`);
    if (![1, 5].includes(f.count)) errors.push(`${f.id}：count 非法`);
    if (!['active', 'revoked'].includes(f.status)) errors.push(`${f.id}：status 非法`);
    if (![1, 2, 3, 4].includes(f.stageBefore) || !Number.isInteger(f.xpBefore)) errors.push(`${f.id}：stage/xp 非法`);
  });
  data.adjustments.forEach((a) => {
    if (!['stars', 'growth'].includes(a.account)) errors.push(`${a.id}：account 非法`);
    if (!Number.isInteger(a.delta) || a.delta === 0 || Math.abs(a.delta) > 99) errors.push(`${a.id}：delta 非法`);
    const n = validateText(a.reason, LIMITS.adjustReason, '调整原因'); if (n) errors.push(`${a.id}：${n}`);
  });
  return errors;
}
