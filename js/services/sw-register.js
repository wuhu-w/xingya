/* Service Worker 注册、更新检测 */
let waitingWorker = null;
let onUpdateCb = null;

export function initSW(cb) {
  onUpdateCb = cb || null;
  if (!('serviceWorker' in navigator)) return { supported: false };
  const register = () => {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      if (reg.waiting) { waitingWorker = reg.waiting; notify(); }
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorker = nw;
            notify();
          }
        });
      });
      setInterval(() => { reg.update().catch(() => {}); }, 60 * 60 * 1000);
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloading) return;
        reloading = true;
        window.location.reload();
      });
    }).catch(() => { /* file:// or unsupported */ });
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
  return { supported: true };
}
let reloading = false;
function notify() { if (onUpdateCb) onUpdateCb(); }

export function hasUpdate() { return !!waitingWorker; }
export function applyUpdate() {
  if (waitingWorker) {
    try { waitingWorker.postMessage({ type: 'SKIP_WAITING' }); } catch (_) { /* noop */ }
  } else {
    window.location.reload();
  }
}
export function checkForUpdate() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(false);
  return navigator.serviceWorker.getRegistration().then((reg) => {
    if (!reg) return false;
    return reg.update().then(() => {
      if (reg.waiting) { waitingWorker = reg.waiting; notify(); return true; }
      return false;
    }).catch(() => false);
  });
}

/* 让 Service Worker 补齐后台预缓存（页面加载后调用一次即可） */
export function fillCache() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(false);
  return navigator.serviceWorker.getRegistration().then((reg) => {
    const active = reg && (reg.active || reg.waiting);
    if (!active) return false;
    try { active.postMessage({ type: 'FILL_CACHE' }); return true; } catch (_) { return false; }
  }).catch(() => false);
}

/* 查询离线就绪状态：应用外壳是否已全部缓存、已缓存多少文件。
   返回 Promise<{ supported, controlled, ready, cached, total, version }> */
export function getOfflineStatus() {
  if (!('serviceWorker' in navigator)) return Promise.resolve({ supported: false, controlled: false, ready: false, cached: 0, total: 0, version: '' });
  return navigator.serviceWorker.getRegistration().then((reg) => {
    const active = reg && (reg.active || reg.waiting);
    if (!active) return { supported: true, controlled: false, ready: false, cached: 0, total: 0, version: '' };
    return new Promise((resolve) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => resolve({ supported: true, controlled: !!navigator.serviceWorker.controller, ready: false, cached: 0, total: 0, version: '' }), 1500);
      channel.port1.onmessage = (event) => {
        clearTimeout(timer);
        const d = event.data || {};
        resolve({ supported: true, controlled: !!navigator.serviceWorker.controller, ready: !!d.ready, cached: d.cached || 0, total: d.total || 0, version: d.version || '' });
      };
      try { active.postMessage({ type: 'OFFLINE_STATUS' }, [channel.port2]); }
      catch (_) { clearTimeout(timer); resolve({ supported: true, controlled: false, ready: false, cached: 0, total: 0, version: '' }); }
    });
  }).catch(() => ({ supported: true, controlled: false, ready: false, cached: 0, total: 0, version: '' }));
}
