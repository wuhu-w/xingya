/* 备份序列化、解析、校验与摘要（纯函数） */
import { APP_VERSION, SCHEMA_VERSION, PET_IDS, BG_DEFAULT } from './constants.js';
import { validateBackupStructure } from './validation.js';
import { deriveState, checkInvariants, cloneFacts } from './economy.js';

const ARRAYS = ['checkinItems', 'pets', 'tasks', 'rewards', 'completions', 'redemptions', 'feedings', 'adjustments'];

export function serializeBackup(facts, now = new Date()) {
  const data = {};
  data.settings = cloneFacts(facts.settings || {});
  ARRAYS.forEach((k) => { data[k] = cloneFacts(facts[k] || []); });
  data.meta = cloneFacts(facts.meta || {});
  return {
    format: 'xingya-backup',
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date(now).toISOString(),
    data
  };
}

export function validateBackupObject(obj) {
  if (!obj || typeof obj !== 'object') return { ok: false, error: '备份文件内容不是有效的 JSON 对象' };
  if (obj.format !== 'xingya-backup') return { ok: false, error: 'format 不正确，这不是星芽备份文件' };
  if (!Number.isInteger(obj.schemaVersion)) return { ok: false, error: 'schemaVersion 必须为整数' };
  if (obj.schemaVersion > SCHEMA_VERSION) return { ok: false, error: '备份版本高于当前应用版本，请先更新应用' };
  if (obj.schemaVersion < 1) return { ok: false, error: 'schemaVersion 非法' };
  const errors = validateBackupStructure(obj.data);
  if (errors.length) return { ok: false, error: errors[0], errors };
  const facts = cloneFacts(obj.data);
  const s = facts.settings;
  if (s.voiceOn === undefined) s.voiceOn = true;
  if (s.petSoundOn === undefined) s.petSoundOn = true;
  if (s.cardBg === undefined) s.cardBg = BG_DEFAULT;
  if (s.childName === undefined) s.childName = '';
  if (s.onboardingDone === undefined) s.onboardingDone = true;
  s.schemaVersion = SCHEMA_VERSION;
  if (!facts.meta) facts.meta = {};
  facts.pets = PET_IDS.map((id) => facts.pets.find((p) => p.id === id));
  facts.pets.forEach((p, i) => {
    if (p.sortOrder === undefined) p.sortOrder = i + 1;
    if (p.celebratedStage === undefined) p.celebratedStage = 1;
    if (!p.createdAt) p.createdAt = s.createdAt || new Date(0).toISOString();
    if (!p.updatedAt) p.updatedAt = s.updatedAt || new Date(0).toISOString();
  });
  const derived = deriveState(facts);
  if (derived.S < 0) return { ok: false, error: `备份数据推导后星星余额为 ${derived.S}（不能为负），已拒绝导入` };
  if (derived.G < 0) return { ok: false, error: `备份数据推导后成长星余额为 ${derived.G}（不能为负），已拒绝导入` };
  const badXp = PET_IDS.find((id) => derived.xp[id] < 0);
  if (badXp) return { ok: false, error: `备份数据推导后宠物 ${badXp} 的成长值为负，已拒绝导入` };
  const inv = checkInvariants(facts);
  if (!inv.ok) return { ok: false, error: inv.errors[0] || '备份数据未通过不变量校验', errors: inv.errors };
  return { ok: true, backup: obj, facts, derived };
}

export function parseBackupJson(text) {
  let obj;
  try {
    obj = JSON.parse(String(text));
  } catch (e) {
    return { ok: false, error: '文件不是合法的 JSON，无法解析' };
  }
  return validateBackupObject(obj);
}

export function summarizeBackup(parsed) {
  const d = parsed.derived;
  const facts = parsed.facts;
  const dates = [
    ...(facts.completions || []).map((c) => c.date),
    ...(facts.redemptions || []).map((r) => String(r.createdAt || '').slice(0, 10)),
    ...(facts.adjustments || []).map((a) => String(a.createdAt || '').slice(0, 10))
  ].filter(Boolean).sort();
  return {
    checkinItems: (facts.checkinItems || []).filter((c) => c.active).length,
    tasks: (facts.tasks || []).filter((t) => t.active).length,
    rewards: (facts.rewards || []).filter((r) => r.active).length,
    pets: (facts.pets || []).length,
    completions: (facts.completions || []).length,
    redemptions: (facts.redemptions || []).length,
    feedings: (facts.feedings || []).length,
    adjustments: (facts.adjustments || []).length,
    dateRange: dates.length ? `${dates[0]} ~ ${dates[dates.length - 1]}` : '暂无记录',
    S: d.S, G: d.G
  };
}

export function exportFilename(now = new Date()) {
  const d = new Date(now);
  const p = (n) => String(n).padStart(2, '0');
  return `xingya-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
}
