/* Web Audio 宠物互动音：9 种宠物各配一段音序；无音频文件；失败静默 */
import { PET_IDS, PET_META } from '../domain/constants.js';

let audioCtx = null;
function getCtx() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch (e) { return null; }
}
function playTone(ctx, freq, when, dur, type = 'sine', gain = 0.05, slideTo = null) {
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.linearRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.05, dur));
  osc.connect(g); g.connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.06);
}

const SEQS = {
  fire:   { greet: [[523, 0, 0.09, 'sawtooth', 0.035, 784], [659, 0.1, 0.14, 'triangle', 0.045, 880]], feed: [[523, 0, 0.07, 'triangle', 0.045], [659, 0.08, 0.07, 'triangle', 0.045], [880, 0.16, 0.12, 'sawtooth', 0.035]], evolve: [[523, 0, 0.14, 'triangle', 0.05], [659, 0.14, 0.14, 'triangle', 0.05], [784, 0.28, 0.14, 'sawtooth', 0.04], [1047, 0.42, 0.4, 'sine', 0.04]] },
  leaf:   { greet: [[880, 0, 0.12, 'triangle', 0.05, 1175], [1175, 0.1, 0.18, 'triangle', 0.05, 1320]], feed: [[784, 0, 0.09, 'triangle', 0.045], [880, 0.08, 0.09, 'triangle', 0.045], [1047, 0.16, 0.14, 'triangle', 0.05, 1175]], evolve: [[523, 0, 0.16, 'triangle', 0.05], [659, 0.13, 0.16, 'triangle', 0.05], [784, 0.26, 0.16, 'triangle', 0.05], [1047, 0.39, 0.18, 'triangle', 0.055], [1319, 0.53, 0.34, 'sine', 0.045]] },
  bolt:   { greet: [[1047, 0, 0.05, 'square', 0.03, 1568], [1319, 0.06, 0.1, 'triangle', 0.04]], feed: [[880, 0, 0.05, 'square', 0.03], [1175, 0.06, 0.05, 'square', 0.03], [1568, 0.13, 0.1, 'triangle', 0.04]], evolve: [[659, 0, 0.07, 'square', 0.03], [880, 0.08, 0.07, 'square', 0.03], [1175, 0.16, 0.07, 'triangle', 0.045], [1568, 0.24, 0.32, 'sine', 0.04]] },
  aqua:   { greet: [[1047, 0, 0.24, 'sine', 0.05, 1175], [784, 0.2, 0.34, 'sine', 0.05, 880]], feed: [[1175, 0, 0.12, 'sine', 0.045, 1319], [1319, 0.1, 0.13, 'sine', 0.045], [1568, 0.21, 0.22, 'sine', 0.05, 1760]], evolve: [[880, 0, 0.2, 'sine', 0.045], [1047, 0.14, 0.2, 'sine', 0.045], [1319, 0.28, 0.22, 'sine', 0.045], [1568, 0.42, 0.26, 'sine', 0.05], [2093, 0.62, 0.42, 'sine', 0.04]] },
  star:   { greet: [[1319, 0, 0.16, 'sine', 0.04, 1760], [1568, 0.16, 0.26, 'sine', 0.04]], feed: [[1047, 0, 0.1, 'sine', 0.045], [1319, 0.1, 0.1, 'sine', 0.045], [1760, 0.2, 0.16, 'sine', 0.04]], evolve: [[784, 0, 0.16, 'sine', 0.045], [1047, 0.16, 0.16, 'sine', 0.045], [1319, 0.32, 0.16, 'sine', 0.045], [1760, 0.48, 0.42, 'sine', 0.04]] },
  tiger:  { greet: [[294, 0, 0.18, 'sawtooth', 0.035, 220], [330, 0.16, 0.24, 'triangle', 0.05, 392]], feed: [[220, 0, 0.12, 'triangle', 0.05], [262, 0.13, 0.12, 'triangle', 0.05], [196, 0.26, 0.18, 'sawtooth', 0.035]], evolve: [[196, 0, 0.2, 'triangle', 0.05], [262, 0.2, 0.2, 'triangle', 0.05], [330, 0.4, 0.22, 'triangle', 0.05], [523, 0.62, 0.42, 'sine', 0.045]] },
  chick:  { greet: [[1047, 0, 0.06, 'triangle', 0.05, 1319], [1175, 0.09, 0.12, 'triangle', 0.045]], feed: [[784, 0, 0.06, 'triangle', 0.045], [988, 0.07, 0.06, 'triangle', 0.045], [1175, 0.14, 0.1, 'triangle', 0.045]], evolve: [[659, 0, 0.08, 'triangle', 0.05], [784, 0.09, 0.08, 'triangle', 0.05], [988, 0.18, 0.08, 'triangle', 0.05], [1319, 0.27, 0.3, 'sine', 0.04]] },
  monkey: { greet: [[659, 0, 0.07, 'triangle', 0.05], [784, 0.09, 0.1, 'triangle', 0.05]], feed: [[659, 0, 0.06, 'triangle', 0.045], [784, 0.07, 0.06, 'triangle', 0.045], [880, 0.14, 0.06, 'triangle', 0.045], [1047, 0.21, 0.12, 'triangle', 0.05]], evolve: [[523, 0, 0.09, 'triangle', 0.045], [659, 0.08, 0.09, 'triangle', 0.045], [784, 0.16, 0.09, 'triangle', 0.045], [880, 0.24, 0.09, 'triangle', 0.045], [1319, 0.42, 0.42, 'sine', 0.04]] },
  snake:  { greet: [[330, 0, 0.18, 'sine', 0.055, 392], [294, 0.16, 0.22, 'sine', 0.05, 349]], feed: [[220, 0, 0.12, 'sine', 0.05], [247, 0.12, 0.12, 'sine', 0.05], [196, 0.24, 0.16, 'sine', 0.045]], evolve: [[262, 0, 0.22, 'sine', 0.05], [330, 0.16, 0.22, 'sine', 0.05], [392, 0.32, 0.24, 'sine', 0.05], [523, 0.48, 0.42, 'triangle', 0.045]] }
};

export function playPetSound(kind, petId) {
  const id = PET_IDS.includes(petId) ? petId : PET_IDS[0];
  const ctx = getCtx();
  if (!ctx) return false;
  try {
    const seq = (SEQS[id] && SEQS[id][kind]) || SEQS[PET_IDS[0]][kind] || [];
    seq.forEach((n) => playTone(ctx, n[0], n[1], n[2], n[3], n[4], n[5] || null));
    return true;
  } catch (e) {
    return false;
  }
}
export function petSoundLabel(petId, kind) {
  const meta = PET_META[petId] || PET_META[PET_IDS[0]];
  const label = kind === 'greet' ? '招呼回应' : kind === 'feed' ? '喂食回应' : '进化庆祝';
  return `${meta.name} · ${label}（${meta.soundName}）`;
}
