/**
 * 本地多文档知识库持久化层（IndexedDB 封装 + 无 IndexedDB 环境内存降级）
 */

const DB_NAME = 'SmartStudyAssistantDB';
const DB_VERSION = 1;

const STORES = {
  DOCUMENTS: 'documents',
  NODE_DETAILS: 'nodeDetails',
  STUDY_PROGRESS: 'studyProgress',
  TUTOR_CHATS: 'tutorChats',
  WRONG_ITEMS: 'wrongItems',
  EXAMS: 'exams'
};

// 内存降级存储（用于单元测试或受限沙箱）
const memoryFallback = {
  [STORES.DOCUMENTS]: new Map(),
  [STORES.NODE_DETAILS]: new Map(),
  [STORES.STUDY_PROGRESS]: new Map(),
  [STORES.TUTOR_CHATS]: new Map(),
  [STORES.WRONG_ITEMS]: new Map(),
  [STORES.EXAMS]: new Map()
};

function hasIndexedDB() {
  return typeof indexedDB !== 'undefined';
}

let dbPromise = null;

function openDB() {
  if (!hasIndexedDB()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }

    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORES.DOCUMENTS)) {
        db.createObjectStore(STORES.DOCUMENTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.NODE_DETAILS)) {
        const store = db.createObjectStore(STORES.NODE_DETAILS, { keyPath: 'key' });
        store.createIndex('byDocId', 'docId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.STUDY_PROGRESS)) {
        const store = db.createObjectStore(STORES.STUDY_PROGRESS, { keyPath: 'key' });
        store.createIndex('byDocId', 'docId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.TUTOR_CHATS)) {
        const store = db.createObjectStore(STORES.TUTOR_CHATS, { keyPath: 'key' });
        store.createIndex('byDocId', 'docId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.WRONG_ITEMS)) {
        const store = db.createObjectStore(STORES.WRONG_ITEMS, { keyPath: 'id' });
        store.createIndex('byDocId', 'docId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.EXAMS)) {
        const store = db.createObjectStore(STORES.EXAMS, { keyPath: 'id' });
        store.createIndex('byDocId', 'docId', { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });

  return dbPromise;
}

async function runTx(storeName, mode, operation) {
  const db = await openDB();
  if (!db) {
    return operation(null, memoryFallback[storeName]);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const result = operation(store, null);

    if (result && typeof result.onsuccess !== 'undefined') {
      result.onsuccess = () => resolve(result.result);
      result.onerror = () => reject(result.error);
    } else {
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
    }
  });
}

async function getAllByDocId(storeName, docId) {
  const db = await openDB();
  if (!db) {
    return Array.from(memoryFallback[storeName].values()).filter((item) => item.docId === docId);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const idx = tx.objectStore(storeName).index('byDocId');
    const req = idx.getAll(docId);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function deleteAllByDocId(storeName, docId) {
  const db = await openDB();
  if (!db) {
    for (const [k, v] of memoryFallback[storeName].entries()) {
      if (v.docId === docId) memoryFallback[storeName].delete(k);
    }
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const idx = store.index('byDocId');
    const req = idx.openCursor(IDBKeyRange.only(docId));
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function makeCompositeKey(docId, nodeId) {
  return `${docId}::${nodeId}`;
}

export const studyDB = {
  // === 文档 CRUD ===
  async listDocuments() {
    const docs = await runTx(STORES.DOCUMENTS, 'readonly', (store, mem) =>
      store ? store.getAll() : Array.from(mem.values())
    );
    return (docs || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  },

  async getDocument(docId) {
    return runTx(STORES.DOCUMENTS, 'readonly', (store, mem) =>
      store ? store.get(docId) : mem.get(docId) || null
    );
  },

  async saveDocument(doc) {
    const record = { ...doc, updatedAt: Date.now() };
    await runTx(STORES.DOCUMENTS, 'readwrite', (store, mem) =>
      store ? store.put(record) : mem.set(record.id, record)
    );
    return record;
  },

  async deleteDocument(docId) {
    await runTx(STORES.DOCUMENTS, 'readwrite', (store, mem) =>
      store ? store.delete(docId) : mem.delete(docId)
    );
    await Promise.all([
      deleteAllByDocId(STORES.NODE_DETAILS, docId),
      deleteAllByDocId(STORES.STUDY_PROGRESS, docId),
      deleteAllByDocId(STORES.TUTOR_CHATS, docId),
      deleteAllByDocId(STORES.WRONG_ITEMS, docId),
      deleteAllByDocId(STORES.EXAMS, docId)
    ]);
  },

  // === 批量加载单个文档的全部关联数据 ===
  async getDocumentBundle(docId) {
    const [doc, detailRows, progressRows, chatRows, wrongItems, exams] = await Promise.all([
      this.getDocument(docId),
      getAllByDocId(STORES.NODE_DETAILS, docId),
      getAllByDocId(STORES.STUDY_PROGRESS, docId),
      getAllByDocId(STORES.TUTOR_CHATS, docId),
      getAllByDocId(STORES.WRONG_ITEMS, docId),
      getAllByDocId(STORES.EXAMS, docId)
    ]);

    const detailsMap = {};
    for (const row of detailRows) {
      detailsMap[row.nodeId] = {
        ...row.detail,
        sourceChunkIds: row.sourceChunkIds || [],
        matchedTerms: row.matchedTerms || []
      };
    }

    const progressMap = {};
    for (const row of progressRows) {
      progressMap[row.nodeId] = {
        mastered: !!row.mastered,
        quizState: row.quizState || {
          mcqAnswers: {},
          mcqSubmitted: false,
          shortText: '',
          shortSubmitted: false
        },
        aiGrade: row.aiGrade || null
      };
    }

    const tutorChatsMap = {};
    for (const row of chatRows) {
      tutorChatsMap[row.nodeId] = row.messages || [];
    }

    wrongItems.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    exams.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    return { doc, detailsMap, progressMap, tutorChatsMap, wrongItems, exams };
  },

  // === 单节点与整书单事务批量讲解持久化 ===
  async saveNodeDetail(docId, nodeId, detail, sourceChunkIds = [], matchedTerms = []) {
    const record = {
      key: makeCompositeKey(docId, nodeId),
      docId,
      nodeId,
      detail,
      sourceChunkIds,
      matchedTerms,
      updatedAt: Date.now()
    };
    await runTx(STORES.NODE_DETAILS, 'readwrite', (store, mem) =>
      store ? store.put(record) : mem.set(record.key, record)
    );
    return record;
  },

  async saveNodeDetailsBatch(docId, detailsWithEvidence = {}) {
    const entries = Object.entries(detailsWithEvidence || {});
    if (entries.length === 0) return;
    const now = Date.now();
    await runTx(STORES.NODE_DETAILS, 'readwrite', (store, mem) => {
      for (const [nodeId, entry] of entries) {
        const record = {
          key: makeCompositeKey(docId, nodeId),
          docId,
          nodeId,
          detail: entry.detail,
          sourceChunkIds: entry.sourceChunkIds || [],
          matchedTerms: entry.matchedTerms || [],
          updatedAt: now
        };
        if (store) store.put(record);
        else mem.set(record.key, record);
      }
    });
  },

  // === 学习进度 / 刷题 / AI 批改 ===
  async saveStudyProgress(docId, nodeId, progress) {
    const record = {
      key: makeCompositeKey(docId, nodeId),
      docId,
      nodeId,
      mastered: !!progress.mastered,
      quizState: progress.quizState || {
        mcqAnswers: {},
        mcqSubmitted: false,
        shortText: '',
        shortSubmitted: false
      },
      aiGrade: progress.aiGrade || null,
      updatedAt: Date.now()
    };
    await runTx(STORES.STUDY_PROGRESS, 'readwrite', (store, mem) =>
      store ? store.put(record) : mem.set(record.key, record)
    );
    return record;
  },

  // === 随堂追问对话历史 ===
  async saveTutorChat(docId, nodeId, messages) {
    const record = {
      key: makeCompositeKey(docId, nodeId),
      docId,
      nodeId,
      messages,
      updatedAt: Date.now()
    };
    await runTx(STORES.TUTOR_CHATS, 'readwrite', (store, mem) =>
      store ? store.put(record) : mem.set(record.key, record)
    );
    return record;
  },

  // === 智能错题本 ===
  async saveWrongItem(item) {
    const record = { ...item, updatedAt: Date.now() };
    await runTx(STORES.WRONG_ITEMS, 'readwrite', (store, mem) =>
      store ? store.put(record) : mem.set(record.id, record)
    );
    return record;
  },

  async deleteWrongItem(id) {
    await runTx(STORES.WRONG_ITEMS, 'readwrite', (store, mem) =>
      store ? store.delete(id) : mem.delete(id)
    );
  },

  // === 综合模拟卷 ===
  async saveExam(exam) {
    const record = { ...exam, updatedAt: Date.now() };
    await runTx(STORES.EXAMS, 'readwrite', (store, mem) =>
      store ? store.put(record) : mem.set(record.id, record)
    );
    return record;
  },

  async deleteExam(id) {
    await runTx(STORES.EXAMS, 'readwrite', (store, mem) =>
      store ? store.delete(id) : mem.delete(id)
    );
  },

  // === 文档统计摘要（用于文档库列表展示掌握进度）===
  async getAllDocumentStats() {
    const [docs, allProgress, allWrong] = await Promise.all([
      this.listDocuments(),
      runTx(STORES.STUDY_PROGRESS, 'readonly', (store, mem) =>
        store ? store.getAll() : Array.from(mem.values())
      ),
      runTx(STORES.WRONG_ITEMS, 'readonly', (store, mem) =>
        store ? store.getAll() : Array.from(mem.values())
      )
    ]);

    const masteredByDoc = {};
    for (const p of allProgress || []) {
      if (p.mastered) {
        masteredByDoc[p.docId] = (masteredByDoc[p.docId] || 0) + 1;
      }
    }

    const unresolvedWrongByDoc = {};
    for (const w of allWrong || []) {
      if (w.status !== 'mastered') {
        unresolvedWrongByDoc[w.docId] = (unresolvedWrongByDoc[w.docId] || 0) + 1;
      }
    }

    return docs.map((doc) => {
      const totalNodes = (doc.outline?.chapters || []).reduce(
        (sum, ch) => sum + (ch.nodes?.length || 0),
        0
      );
      return {
        id: doc.id,
        title: doc.outline?.docTitle || doc.title || '未命名文档',
        summary: doc.outline?.summary || '',
        discipline: doc.discipline || 'general_engineering',
        isDemo: !!doc.isDemo,
        aiPolished: !!doc.aiPolished,
        totalNodes,
        chunkCount: doc.chunks?.length || 0,
        keynotesCount: doc.keynotes?.length || 0,
        practiceCount: doc.practiceQuestions?.length || 0,
        masteredCount: masteredByDoc[doc.id] || 0,
        unresolvedWrongCount: unresolvedWrongByDoc[doc.id] || 0,
        updatedAt: doc.updatedAt
      };
    });
  }
};
