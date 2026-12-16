/* 事实数据读写：单事务提交与全量替换 */
import { txDone, reqResult } from './db.js';

export const ARRAY_STORES = ['checkinItems', 'pets', 'tasks', 'rewards', 'completions', 'redemptions', 'feedings', 'adjustments'];
export const ALL_STORES = [...ARRAY_STORES, 'settings', 'meta'];

export async function loadFacts(db) {
  const tx = db.transaction(ALL_STORES, 'readonly');
  const out = {};
  const jobs = [];
  ARRAY_STORES.forEach((name) => {
    jobs.push(reqResult(tx.objectStore(name).getAll()).then((v) => { out[name] = v || []; }));
  });
  const settingsReq = reqResult(tx.objectStore('settings').get('app'));
  const metaReq = reqResult(tx.objectStore('meta').get('app'));
  const [settings, meta] = await Promise.all([settingsReq, metaReq]);
  await Promise.all(jobs);
  await txDone(tx);
  out.settings = settings || null;
  out.meta = meta || null;
  return out;
}

function stripId(obj) {
  const c = { ...obj };
  delete c.id;
  return c;
}

export async function commitChanges(db, changes) {
  const stores = [...new Set((changes || []).map((c) => c.store))];
  if (!stores.length) return;
  const tx = db.transaction(stores, 'readwrite');
  try {
    (changes || []).forEach((ch) => {
      if (ch.store === 'settings' || ch.store === 'meta') {
        const store = tx.objectStore(ch.store);
        if (ch.type === 'put') store.put({ ...ch.value, id: 'app' });
        return;
      }
      const store = tx.objectStore(ch.store);
      if (ch.type === 'put') store.put(ch.value);
      else if (ch.type === 'delete') store.delete(ch.key);
    });
    await txDone(tx);
  } catch (e) {
    try { tx.abort(); } catch (_) { /* already aborted */ }
    throw e;
  }
}

function waitTx(tx) { return txDone(tx); }

export async function replaceAllFacts(db, facts) {
  const tx = db.transaction(ALL_STORES, 'readwrite');
  const done = waitTx(tx);
  try {
    ALL_STORES.forEach((name) => {
      const store = tx.objectStore(name);
      store.clear();
      if (name === 'settings') store.put({ ...(facts.settings || {}), id: 'app' });
      else if (name === 'meta') store.put({ ...(facts.meta || {}), id: 'app' });
      else (facts[name] || []).forEach((v) => store.put(v));
    });
    await done;
  } catch (e) {
    try { tx.abort(); } catch (_) { /* noop */ }
    throw e;
  }
}

export async function clearAllFacts(db) {
  const tx = db.transaction(ALL_STORES, 'readwrite');
  ALL_STORES.forEach((name) => tx.objectStore(name).clear());
  await txDone(tx);
}
