import { mountTabbar } from '../core/tabbar.js';
import {
  clearCurrentChatId,
  getChatSession,
  getCurrentChatId,
  removeChatSession,
  saveChatSession,
  saveTarotRecord,
  setCurrentChatId,
  setCurrentTarotId,
  saveBaziRecord,
  setCurrentBaziId,
} from '../core/storage.js';

mountTabbar('chat');

const strip = document.getElementById('chat-methods');
const originalChips = [...strip.querySelectorAll('.chip')];
const messagesHost = document.getElementById('chat-messages');
const form = document.getElementById('chat-form');
const input = document.getElementById('chat-input');
const send = document.getElementById('chat-send');
const voice = document.getElementById('chat-voice');
const chatNew = document.getElementById('chat-new');

let activeMethod = '';
const history = [];
let sessionId = '';
const WELCOME = '你好，我是灵语。想聊什么都可以，比如最近的工作、关系，或者一个难做的选择。';

// Duplicate one full set so the strip can loop without a visible jump.
for (const chip of originalChips) {
  const clone = chip.cloneNode(true);
  clone.setAttribute('aria-hidden', 'true');
  clone.tabIndex = -1;
  strip.append(clone);
}

const allChips = [...strip.querySelectorAll('.chip')];

async function applyAlgorithmCapabilities() {
  try {
    const response = await fetch('/api/algorithms', { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json();
    const algorithms = body?.data?.algorithms;
    if (!Array.isArray(algorithms)) throw new Error('invalid registry');
    const byId = new Map(algorithms.map((item) => [item.id, item]));
    for (const chip of allChips) {
      const definition = byId.get(chip.dataset.method);
      if (!definition) continue;
      chip.hidden = !definition.available;
      chip.disabled = !definition.available;
      chip.setAttribute('aria-disabled', String(!definition.available));
      chip.title = definition.available
        ? definition.id === 'iching'
          ? '聊天内为一般性文字分析；真实起卦请到测算页'
          : definition.id === 'tarot'
            ? '聊天内会先真实抽三张牌，再解读'
            : definition.id === 'bazi'
              ? '聊天内需提供公历出生日期，真实排四柱'
              : '已开放'
        : `${definition.limitations?.[0] || '尚未开放'}`;
    }
  } catch {
    // The chat still works without the optional method strip.
  }
}

applyAlgorithmCapabilities();

function setActiveChip(chip) {
  const method = chip.dataset.method || '';
  for (const item of allChips) {
    item.classList.toggle('active', item.dataset.method === method);
  }
}

// One continuous leftward loop. Pointer/touch pauses it so a chip can be tapped.
function autoScrollChips() {
  const first = originalChips[0];
  const firstClone = strip.children[originalChips.length];
  if (!first || !firstClone) return;

  const loopDistance = firstClone.offsetLeft - first.offsetLeft;
  let offset = 0;
  let paused = false;
  let resumeTimer = 0;

  const pause = () => {
    paused = true;
    window.clearTimeout(resumeTimer);
  };
  const resumeSoon = () => {
    window.clearTimeout(resumeTimer);
    resumeTimer = window.setTimeout(() => {
      offset = loopDistance > 0 ? strip.scrollLeft % loopDistance : 0;
      paused = false;
    }, 700);
  };

  strip.addEventListener('pointerenter', pause);
  strip.addEventListener('pointerleave', resumeSoon);
  strip.addEventListener('pointerdown', pause);
  strip.addEventListener('pointerup', resumeSoon);

  const tick = () => {
    if (!paused && loopDistance > 1) {
      offset += 0.5;
      if (offset >= loopDistance) offset -= loopDistance;
      strip.scrollLeft = offset;
    }
    window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
}

autoScrollChips();

for (const chip of allChips) {
  chip.addEventListener('click', () => {
    activeMethod = chip.dataset.method || '';
    setActiveChip(chip);
  });
}

function addMessage(role, text, extraClass = '', agentName = '') {
  const node = document.createElement('div');
  node.className = `msg ${role}${extraClass ? ` ${extraClass}` : ''}`;
  if (agentName) {
    const meta = document.createElement('span');
    meta.className = 'msg-agent';
    meta.textContent = agentName;
    node.append(meta);
  }
  const body = document.createElement('span');
  body.className = 'msg-body';
  body.textContent = text;
  node.append(body);
  messagesHost.append(node);
  messagesHost.scrollTop = messagesHost.scrollHeight;
  return node;
}

function sessionTitle() {
  return history.find((item) => item.role === 'user')?.content.slice(0, 28) || '一次对话';
}

function persistCurrentSession() {
  if (!sessionId) return;
  saveChatSession({ id: sessionId, title: sessionTitle(), messages: history });
  setCurrentChatId(sessionId);
}

function welcome() {
  addMessage('assistant', WELCOME, '', '灵语');
}

function startNewChat({ focus = true } = {}) {
  history.length = 0;
  sessionId = '';
  clearCurrentChatId();
  messagesHost.replaceChildren();
  welcome();
  input.value = '';
  activeMethod = '';
  for (const chip of allChips) chip.classList.remove('active');
  if (window.location.search) window.history.replaceState({}, '', '/pages/chat.html');
  if (focus) input.focus();
}

function restoreSession(id) {
  const session = getChatSession(id);
  if (!session || !Array.isArray(session.messages) || !session.messages.length) return false;
  const messages = session.messages.filter(
    (message) =>
      message &&
      (message.role === 'user' || message.role === 'assistant') &&
      typeof message.content === 'string' &&
      message.content.trim(),
  );
  if (!messages.length) return false;
  history.length = 0;
  history.push(...messages.map((message) => ({ role: message.role, content: message.content })));
  sessionId = session.id;
  setCurrentChatId(session.id);
  messagesHost.replaceChildren();
  for (const message of history) addMessage(message.role, message.content);
  activeMethod = '';
  for (const chip of allChips) chip.classList.remove('active');
  return true;
}

let sending = false;

async function sendMessage() {
  if (sending) return;
  const text = input.value.trim();
  if (!text) return;
  sending = true;
  input.value = '';
  const userNode = addMessage('user', text);
  history.push({ role: 'user', content: text });
  if (!sessionId) sessionId = `chat-${Date.now()}`;
  persistCurrentSession();
  send.disabled = true;
  chatNew.disabled = true;
  const pending = addMessage('assistant', '正在回复…', 'pending');
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        messages: history.slice(-12),
        ...(activeMethod ? { method: activeMethod } : {}),
      }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(body?.error?.message || `HTTP ${response.status}`);
    }
    pending.remove();
    const reply = body?.data?.content || '';
    const agentName =
      { iching: '易经', tarot: '塔罗', bazi: '八字', system: '灵语' }[body?.data?.agent?.key] || '';
    const replyNode = addMessage('assistant', reply, '', agentName);
    if (body?.data?.tarot?.draw) {
      const tarot = body.data.tarot;
      saveTarotRecord({
        ...tarot.draw,
        ...(tarot.interpretation ? { interpretation: tarot.interpretation } : {}),
      });
      setCurrentTarotId(tarot.draw.id);
      const link = document.createElement('a');
      link.className = 'msg-link';
      link.href = `/pages/tarot.html?draw=${encodeURIComponent(tarot.draw.id)}`;
      link.textContent = '查看本次塔罗记录 →';
      replyNode.append(link);
    }
    if (body?.data?.bazi?.chart) {
      const bazi = body.data.bazi;
      saveBaziRecord({
        ...bazi.chart,
        question: bazi.chart.input?.date ? bazi.chart.question : '',
        ...(bazi.interpretation ? { interpretation: bazi.interpretation } : {}),
      });
      setCurrentBaziId(bazi.chart.id);
      const link = document.createElement('a');
      link.className = 'msg-link';
      link.href = `/pages/bazi.html?chart=${encodeURIComponent(bazi.chart.id)}`;
      link.textContent = '查看本次八字排盘 →';
      replyNode.append(link);
    }
    history.push({ role: 'assistant', content: reply });
    persistCurrentSession();
  } catch {
    // The send did not complete. Remove the optimistic bubble and context so a
    // retry does not duplicate the same user turn in the next request.
    pending.remove();
    userNode.remove();
    if (
      history[history.length - 1]?.role === 'user' &&
      history[history.length - 1]?.content === text
    ) {
      history.pop();
    }
    if (history.length) {
      persistCurrentSession();
    } else {
      removeChatSession(sessionId);
      clearCurrentChatId();
    }
    addMessage('error', '这次没接上，稍后再试一次。');
    if (!input.value.trim()) input.value = text;
  } finally {
    sending = false;
    send.disabled = false;
    chatNew.disabled = false;
    input.focus();
  }
}

chatNew.addEventListener('click', () => {
  if (sending) return;
  startNewChat();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  sendMessage();
});

input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

// Voice input where the browser supports it. The button stays visible as an
// icon; if unsupported, it is disabled rather than hidden.
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
  const recognition = new SpeechRecognition();
  recognition.lang = 'zh-CN';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.addEventListener('result', (event) => {
    const text = event.results?.[0]?.[0]?.transcript || '';
    if (text) {
      input.value = `${input.value}${input.value ? ' ' : ''}${text}`;
      input.dispatchEvent(new Event('input'));
      input.focus();
    }
  });
  voice.addEventListener('click', () => recognition.start());
} else {
  voice.disabled = true;
  voice.title = '当前浏览器不支持语音输入';
}

const requestedSession = new URLSearchParams(window.location.search).get('session');
let restored = requestedSession ? restoreSession(requestedSession) : false;
if (!restored) {
  const currentSession = getCurrentChatId();
  if (currentSession) restored = restoreSession(currentSession);
}
if (!restored) startNewChat({ focus: false });
if (requestedSession) window.history.replaceState({}, '', '/pages/chat.html');
input.focus();
