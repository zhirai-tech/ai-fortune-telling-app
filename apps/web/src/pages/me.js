import { mountTabbar } from '../core/tabbar.js';
import { listCastHistory, listFavorites, listChatSessions } from '../core/storage.js';

mountTabbar('me');

const history = listCastHistory();
const favorites = listFavorites();
document.getElementById('stat-history').textContent = String(history.length);
document.getElementById('stat-favorites').textContent = String(favorites.length);
document.getElementById('stat-chat').textContent = String(listChatSessions().length);
