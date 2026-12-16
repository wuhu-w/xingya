/* 可注入时钟与本地日期辅助 */
import { toDate, localDateKey } from '../domain/economy.js';

let provider = () => new Date();
export function setClockProvider(fn) { provider = typeof fn === 'function' ? fn : () => new Date(); }
export function now() { return provider(); }
export function todayKey(d = now()) { return localDateKey(d); }
export function isoNow(d = now()) { return toDate(d).toISOString(); }
export function startDayWatcher(onDayChange) {
  let lastDate = todayKey();
  const check = () => {
    const cur = todayKey();
    if (cur !== lastDate) {
      lastDate = cur;
      try { onDayChange(cur); } catch (e) { console.error(e); }
    }
  };
  const timer = setInterval(check, 30000);
  const onVis = () => { if (document.visibilityState === 'visible') check(); };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('focus', check);
  window.addEventListener('pageshow', check);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('focus', check);
    window.removeEventListener('pageshow', check);
  };
}
export { localDateKey };
