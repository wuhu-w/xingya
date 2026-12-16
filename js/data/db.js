/* IndexedDB 封装：仅负责打开与结构定义 */
import { DB_NAME, SCHEMA_VERSION } from '../domain/constants.js';

export function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前浏览器无法使用 IndexedDB'));
      return;
    }
    let req;
    try {
      req = indexedDB.open(DB_NAME, SCHEMA_VERSION);
    } catch (e) {
      reject(e);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      const mk = (name, opts, indexes = []) => {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, opts);
          indexes.forEach((ix) => store.createIndex(ix.name, ix.keyPath, ix.options || {}));
        }
      };
      mk('settings', { keyPath: 'id' });
      mk('meta', { keyPath: 'id' });
      mk('checkinItems', { keyPath: 'id' });
      mk('pets', { keyPath: 'id' });
      mk('tasks', { keyPath: 'id' });
      mk('rewards', { keyPath: 'id' });
      mk('completions', { keyPath: 'id' }, [
        { name: 'date', keyPath: 'date' }, { name: 'sourceId', keyPath: 'sourceId' }
      ]);
      mk('redemptions', { keyPath: 'id' }, [
        { name: 'status', keyPath: 'status' }, { name: 'createdAt', keyPath: 'createdAt' }
      ]);
      mk('feedings', { keyPath: 'id' }, [
        { name: 'createdAt', keyPath: 'createdAt' }, { name: 'petId', keyPath: 'petId' }
      ]);
      mk('adjustments', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('打开本地数据库失败'));
    req.onblocked = () => reject(new Error('本地数据库被其他窗口占用，请关闭其他标签页后重试'));
  });
}

export function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('数据库事务失败'));
    tx.onabort = () => reject(tx.error || new Error('数据库事务已中止'));
  });
}

export function reqResult(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('数据库请求失败'));
  });
}
