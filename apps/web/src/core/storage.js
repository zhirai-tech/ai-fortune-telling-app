const HISTORY_KEY = 'yj_cast_history_v1';
const FAVORITES_KEY = 'yj_favorites_v1';
const CHAT_KEY = 'yj_chat_sessions_v1';
const CHAT_CURRENT_KEY = 'yj_chat_current_v1';
const DECISION_FAVORITES_KEY = 'yj_decision_favorites_v1';
const DECISION_LIKES_KEY = 'yj_decision_likes_v1';
const DECISION_RECORDS_KEY = 'yj_decision_records_v2';
const CURRENT_CAST_KEY = 'yj_current_cast_v1';
const TAROT_HISTORY_KEY = 'yj_tarot_history_v1';
const CURRENT_TAROT_KEY = 'yj_tarot_current_v1';
const BAZI_HISTORY_KEY = 'yj_bazi_history_v1';
const CURRENT_BAZI_KEY = 'yj_bazi_current_v1';

function readArray(key) {
  try {
    const raw = localStorage.getItem(key);
    const value = raw ? JSON.parse(raw) : [];
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeArray(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value.slice(0, 80)));
  } catch {
    /* storage unavailable */
  }
}

export function saveCastHistory(record) {
  const list = readArray(HISTORY_KEY);
  const next = [{ ...record, id: record.id || `cast-${Date.now()}` }, ...list].slice(0, 50);
  writeArray(HISTORY_KEY, next);
  return next;
}

export function listCastHistory() {
  return readArray(HISTORY_KEY);
}

export function getCastHistory(id) {
  return listCastHistory().find((item) => item.id === id) || null;
}

export function getCurrentCastId() {
  try {
    const value = localStorage.getItem(CURRENT_CAST_KEY);
    return typeof value === 'string' && value.trim() ? value : null;
  } catch {
    return null;
  }
}

export function setCurrentCastId(id) {
  try {
    if (id) localStorage.setItem(CURRENT_CAST_KEY, id);
    else localStorage.removeItem(CURRENT_CAST_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function clearCurrentCastId() {
  setCurrentCastId(null);
}

export function updateCastHistory(id, patch) {
  const list = readArray(HISTORY_KEY);
  let updated = null;
  writeArray(
    HISTORY_KEY,
    list.map((item) => {
      if (item.id !== id) return item;
      updated = { ...item, ...patch };
      return updated;
    }),
  );
  return updated;
}

export function clearCastHistory() {
  writeArray(HISTORY_KEY, []);
  clearCurrentCastId();
}

export function saveBaziRecord(record) {
  const list = readArray(BAZI_HISTORY_KEY);
  const id = record.id || `bazi-${Date.now()}`;
  const next = [
    { ...record, id, updatedAt: new Date().toISOString() },
    ...list.filter((item) => item.id !== id),
  ].slice(0, 50);
  writeArray(BAZI_HISTORY_KEY, next);
  return id;
}

export function listBaziRecords() {
  return readArray(BAZI_HISTORY_KEY);
}

export function getBaziRecord(id) {
  return listBaziRecords().find((item) => item.id === id) || null;
}

export function updateBaziRecord(id, patch) {
  const list = readArray(BAZI_HISTORY_KEY);
  let updated = null;
  writeArray(
    BAZI_HISTORY_KEY,
    list.map((item) => {
      if (item.id !== id) return item;
      updated = { ...item, ...patch, updatedAt: new Date().toISOString() };
      return updated;
    }),
  );
  return updated;
}

export function getCurrentBaziId() {
  try {
    const value = localStorage.getItem(CURRENT_BAZI_KEY);
    return typeof value === 'string' && value.trim() ? value : null;
  } catch {
    return null;
  }
}

export function setCurrentBaziId(id) {
  try {
    if (id) localStorage.setItem(CURRENT_BAZI_KEY, id);
    else localStorage.removeItem(CURRENT_BAZI_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function clearCurrentBaziId() {
  setCurrentBaziId(null);
}

export function clearBaziHistory() {
  writeArray(BAZI_HISTORY_KEY, []);
  clearCurrentBaziId();
}

export function saveTarotRecord(record) {
  const list = readArray(TAROT_HISTORY_KEY);
  const id = record.id || `tarot-${Date.now()}`;
  const next = [
    { ...record, id, updatedAt: new Date().toISOString() },
    ...list.filter((item) => item.id !== id),
  ].slice(0, 50);
  writeArray(TAROT_HISTORY_KEY, next);
  return id;
}

export function listTarotRecords() {
  return readArray(TAROT_HISTORY_KEY);
}

export function getTarotRecord(id) {
  return listTarotRecords().find((item) => item.id === id) || null;
}

export function updateTarotRecord(id, patch) {
  const list = readArray(TAROT_HISTORY_KEY);
  let updated = null;
  writeArray(
    TAROT_HISTORY_KEY,
    list.map((item) => {
      if (item.id !== id) return item;
      updated = { ...item, ...patch, updatedAt: new Date().toISOString() };
      return updated;
    }),
  );
  return updated;
}

export function getCurrentTarotId() {
  try {
    const value = localStorage.getItem(CURRENT_TAROT_KEY);
    return typeof value === 'string' && value.trim() ? value : null;
  } catch {
    return null;
  }
}

export function setCurrentTarotId(id) {
  try {
    if (id) localStorage.setItem(CURRENT_TAROT_KEY, id);
    else localStorage.removeItem(CURRENT_TAROT_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function clearCurrentTarotId() {
  setCurrentTarotId(null);
}

export function clearTarotHistory() {
  writeArray(TAROT_HISTORY_KEY, []);
  clearCurrentTarotId();
}

export const FAVORITE_TYPE_LABELS = {
  iching: '易经',
  bazi: '八字',
  tarot: '塔罗',
  decision: '决策',
};

function inferLegacyFavorite(record, type = 'iching') {
  if (!record || typeof record !== 'object' || !record.id) return null;
  if (record.type && record.id) return record;
  return {
    type,
    id: record.id,
    savedAt: record.savedAt || record.createdAt || record.updatedAt || new Date().toISOString(),
    title:
      record.question ||
      record.problem ||
      record.primaryName ||
      (type === 'decision' ? '决策分析' : '卦象'),
    data: record,
    legacy: true,
  };
}

function favoriteKey(favorite) {
  return `${favorite.type}:${favorite.id}`;
}

function sortFavorites(items) {
  return [...items].sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || '')));
}

export function listFavorites() {
  const main = readArray(FAVORITES_KEY)
    .map((item) => inferLegacyFavorite(item, item?.type || 'iching'))
    .filter(Boolean);
  const legacyDecisions = readArray(DECISION_FAVORITES_KEY)
    .map((item) => inferLegacyFavorite(item, 'decision'))
    .filter(Boolean);
  const seen = new Set(main.map(favoriteKey));
  const merged = [...main];
  for (const item of legacyDecisions) {
    if (!seen.has(favoriteKey(item))) merged.push(item);
  }
  return sortFavorites(merged);
}

export function isFavorite(id, type = 'iching') {
  return listFavorites().some((item) => item.id === id && item.type === type);
}

export function makeFavorite(record, type, meta = {}) {
  return {
    type,
    id: record.id,
    savedAt: new Date().toISOString(),
    title:
      meta.title || record.question || record.primaryName || FAVORITE_TYPE_LABELS[type] || '收藏',
    data: record,
  };
}

export function toggleFavorite(record, type = 'iching', meta = {}) {
  const candidate = record?.type && record?.id ? record : makeFavorite(record, type, meta);
  const existing = listFavorites().find((item) => favoriteKey(item) === favoriteKey(candidate));
  if (existing) {
    if (existing.legacy && existing.type === 'decision') {
      writeArray(
        DECISION_FAVORITES_KEY,
        readArray(DECISION_FAVORITES_KEY).filter((item) => item.id !== existing.id),
      );
    } else if (existing.legacy) {
      writeArray(
        FAVORITES_KEY,
        readArray(FAVORITES_KEY).filter((item) => item.id !== existing.id),
      );
    } else {
      writeArray(
        FAVORITES_KEY,
        readArray(FAVORITES_KEY).filter(
          (item) => !(item?.id === existing.id && (item?.type || 'iching') === existing.type),
        ),
      );
    }
    return false;
  }
  writeArray(FAVORITES_KEY, [candidate, ...readArray(FAVORITES_KEY)]);
  return true;
}

export function clearFavorites() {
  writeArray(FAVORITES_KEY, []);
  writeArray(DECISION_FAVORITES_KEY, []);
}

export function listDecisionFavorites() {
  return readArray(DECISION_FAVORITES_KEY);
}

export function isDecisionFavorite(id) {
  return readArray(DECISION_FAVORITES_KEY).some((item) => item.id === id);
}

export function toggleDecisionFavorite(record) {
  const list = readArray(DECISION_FAVORITES_KEY);
  const exists = list.some((item) => item.id === record.id);
  const next = exists ? list.filter((item) => item.id !== record.id) : [record, ...list];
  writeArray(DECISION_FAVORITES_KEY, next);
  return !exists;
}

export function clearDecisionFavorites() {
  writeArray(DECISION_FAVORITES_KEY, []);
}

export function isDecisionLiked(id) {
  return readArray(DECISION_LIKES_KEY).includes(id);
}

export function toggleDecisionLike(id) {
  const list = readArray(DECISION_LIKES_KEY);
  const exists = list.includes(id);
  const next = exists ? list.filter((item) => item !== id) : [id, ...list];
  writeArray(DECISION_LIKES_KEY, next);
  return !exists;
}

export function saveDecisionRecord(record) {
  const list = readArray(DECISION_RECORDS_KEY);
  const id = record.id || `decision-${Date.now()}`;
  const next = [
    { ...record, id, updatedAt: new Date().toISOString() },
    ...list.filter((item) => item.id !== id),
  ].slice(0, 50);
  writeArray(DECISION_RECORDS_KEY, next);
  return id;
}

export function listDecisionRecords() {
  return readArray(DECISION_RECORDS_KEY);
}
export function getDecisionRecord(id) {
  return listDecisionRecords().find((item) => item.id === id) || null;
}

export function updateDecisionRecord(id, patch) {
  const list = readArray(DECISION_RECORDS_KEY);
  writeArray(
    DECISION_RECORDS_KEY,
    list.map((item) =>
      item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item,
    ),
  );
}

export function clearDecisionRecords() {
  writeArray(DECISION_RECORDS_KEY, []);
}

export function saveChatSession(session) {
  const list = readArray(CHAT_KEY);
  const id = session.id || `chat-${Date.now()}`;
  const next = [
    { ...session, id, updatedAt: new Date().toISOString() },
    ...list.filter((item) => item.id !== id),
  ].slice(0, 30);
  writeArray(CHAT_KEY, next);
  return id;
}

export function listChatSessions() {
  return readArray(CHAT_KEY);
}

export function getChatSession(id) {
  return listChatSessions().find((item) => item.id === id) || null;
}

export function getCurrentChatId() {
  try {
    const value = localStorage.getItem(CHAT_CURRENT_KEY);
    return typeof value === 'string' && value.trim() ? value : null;
  } catch {
    return null;
  }
}

export function setCurrentChatId(id) {
  try {
    if (id) localStorage.setItem(CHAT_CURRENT_KEY, id);
    else localStorage.removeItem(CHAT_CURRENT_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function clearCurrentChatId() {
  setCurrentChatId(null);
}

export function removeChatSession(id) {
  writeArray(
    CHAT_KEY,
    readArray(CHAT_KEY).filter((item) => item.id !== id),
  );
  if (getCurrentChatId() === id) clearCurrentChatId();
}

export function clearChatSessions() {
  writeArray(CHAT_KEY, []);
  clearCurrentChatId();
}

export function clearAllLocalData() {
  writeArray(HISTORY_KEY, []);
  writeArray(FAVORITES_KEY, []);
  writeArray(DECISION_FAVORITES_KEY, []);
  writeArray(DECISION_LIKES_KEY, []);
  writeArray(DECISION_RECORDS_KEY, []);
  writeArray(CHAT_KEY, []);
  clearCurrentChatId();
  writeArray(TAROT_HISTORY_KEY, []);
  writeArray(BAZI_HISTORY_KEY, []);
  localStorage.removeItem('yj_personal_profile_v1');
  clearCurrentCastId();
  clearCurrentTarotId();
  clearCurrentBaziId();
}

export function formatRecordTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
