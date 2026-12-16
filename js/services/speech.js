/* 激励版语音：确定性短句选择 + 设备本地中文语音合成（失败静默） */
import { VOICE_POOLS, ALL_DONE_VOICE, GROWTH_VOICE } from '../domain/constants.js';

export function pickEncouragement({ allDone, dGrowth, kind, index }) {
  if (allDone) return ALL_DONE_VOICE;
  if (dGrowth > 0) return GROWTH_VOICE;
  const pool = VOICE_POOLS[kind] || VOICE_POOLS.checkin;
  const i = Math.max(0, Number(index) || 0) % pool.length;
  return pool[i];
}

let cachedVoice = null;
function pickVoice() {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return null;
    const voices = synth.getVoices ? synth.getVoices() : [];
    if (!voices || !voices.length) return null;
    cachedVoice = voices.find((v) => /^zh(-|_)?CN/i.test(v.lang)) || voices.find((v) => /^zh/i.test(v.lang)) || null;
    return cachedVoice;
  } catch (e) { return null; }
}

export function speakLine(text, enabled = true) {
  if (!enabled || !text) return false;
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return false;
    const synth = window.speechSynthesis;
    const voice = pickVoice();
    if (!voice) return false;
    try { synth.cancel(); } catch (_) { /* noop */ }
    const u = new SpeechSynthesisUtterance(String(text));
    u.lang = 'zh-CN';
    u.voice = voice;
    u.rate = 1;
    u.pitch = 1.05;
    u.volume = 1;
    synth.speak(u);
    return true;
  } catch (e) {
    return false;
  }
}

export function initVoices() {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.addEventListener) {
      window.speechSynthesis.addEventListener('voiceschanged', () => { cachedVoice = null; });
    }
  } catch (_) { /* noop */ }
}
export function stopSpeech() {
  try { if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (_) { /* noop */ }
}
