/**
 * OCR 逐页结果本地缓存（IndexedDB）
 * 几百页的扫描教材 OCR 需要数分钟；逐页落盘后，中途刷新、重新导入或二次分析可直接复用，不必重新识图。
 * 无 IndexedDB（单元测试 / 隐私模式）时自动降级为内存缓存。
 */

const DB_NAME = 'SmartStudyOcrCache';
const STORE = 'pages';
const memory = new Map();
let dbPromise = null;

function openCacheDB() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    let req;
    try {
      req = indexedDB.open(DB_NAME, 1);
    } catch {
      resolve(null);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return dbPromise;
}

/**
 * 由文件名、大小与修改时间生成稳定缓存键（同一文件再次导入命中缓存）
 * @param {{ name?: string, size?: number, lastModified?: number }} file
 */
export function buildOcrCacheKey(file) {
  if (!file) return '';
  return `${file.name || 'pdf'}|${file.size || 0}|${file.lastModified || 0}`;
}

/** @returns {Promise<string|null>} */
export async function getCachedOcrPage(fileKey, pageNum) {
  if (!fileKey) return null;
  const key = `${fileKey}#${pageNum}`;
  if (memory.has(key)) return memory.get(key);
  const db = await openCacheDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result ? req.result.text : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putCachedOcrPage(fileKey, pageNum, text) {
  if (!fileKey || typeof text !== 'string') return;
  const key = `${fileKey}#${pageNum}`;
  memory.set(key, text);
  const db = await openCacheDB();
  if (!db) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ key, text, savedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
