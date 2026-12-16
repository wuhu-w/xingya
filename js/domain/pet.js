/* 宠物、阶段、喂养撤销资格（纯函数） */
import { PET_IDS, PET_META, STAGES, UNLOCK_COPY, PET_LINES, PET_HAPPY, UNDO_MS } from './constants.js';

export function stageForXp(xp) {
  return xp < 30 ? 1 : xp < 80 ? 2 : xp < 150 ? 3 : 4;
}
export function stageLabel(stage) {
  const s = STAGES[stage] || STAGES[1];
  return `Lv.${s.lv} ${s.name}`;
}
export function progressOfPetXp(xp) {
  const stage = stageForXp(xp);
  const info = STAGES[stage];
  if (stage === 4) return { stage, pct: 100, remain: 0 };
  const span = info.next - info.min;
  const pct = Math.max(0, Math.min(100, ((xp - info.min) / span) * 100));
  return { stage, pct, remain: info.next - xp };
}
export function petXp(feedings, petId) {
  return (feedings || []).reduce((sum, f) => (f.status === 'active' && f.petId === petId ? sum + f.count : sum), 0);
}
export function petForm(petId, stage) {
  const meta = PET_META[petId] || PET_META[PET_IDS[0]];
  return meta.forms[Math.max(1, Math.min(4, stage)) - 1];
}
export function canUndoFeeding(feeding, nowMs) {
  if (!feeding || feeding.status !== 'active') return false;
  if (feeding.stageBefore !== feeding.stageAfter) return false;
  const t = Date.parse(feeding.createdAt);
  if (!Number.isFinite(t)) return false;
  const diff = nowMs - t;
  return diff >= 0 && diff <= UNDO_MS;
}
export function derivePets(facts) {
  const map = {};
  const feedings = facts.feedings || [];
  const pets = facts.pets || [];
  PET_IDS.forEach((id) => {
    const p = pets.find((x) => x.id === id);
    const xp = petXp(feedings, id);
    map[id] = {
      id,
      name: p ? p.name : PET_META[id].name,
      sortOrder: p ? p.sortOrder : 0,
      celebratedStage: p ? p.celebratedStage : 1,
      xp,
      stage: stageForXp(xp),
      progress: progressOfPetXp(xp),
      meta: PET_META[id]
    };
  });
  return map;
}
export { PET_IDS, PET_META, STAGES, UNLOCK_COPY, PET_LINES, PET_HAPPY };
