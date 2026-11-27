import { hostOf, matchPage, parseAnswers, questionsPrompt } from './helpers.js';
// The Resume maker: tasks from romva.space's make engine, asked on the AI sites (maker.js, ai-ask.js).
import './maker.js';

/**
 * Romva Apply (Alt+V) — background worker.
 *
 * 1. **Apply** (romva.space Applications table, a row's Actions): opens the
 *    job's application page in a new tab. Once the form shows, it is filled
 *    from the Profile with the Resume and cover letter attached
 *    (`apply-fill.js`), and every question still open (text boxes,
 *    drop-downs, radios, tick boxes, Yes/No buttons) is answered by ChatGPT,
 *    your own signed-in chatgpt.com in a small window, from the job post and
 *    the Resume.
 * 2. **Sign-in / sign-up pages are not touched.** A page with a password box,
 *    or with no form that says "Sign in", is left alone: the tab stays open,
 *    and its banner says to sign in yourself and go to the form.
 * 3. **Alt+V** on the form fills it in for that job, as in 1. The job is the
 *    one this tab (or the tab that opened it) was opened for, else the one
 *    on the same site, else the one the page names (company in the address
 *    or on the page). When that is not clear, the banner asks which job it
 *    is and nothing is touched until you choose.
 *
 * It never submits: you check the form and click Submit. When the page says
 * the application was sent, the tab closes. Nothing is changed on
 * romva.space; the status stays as it is.
 *
 * Service workers are stopped when idle, so the tabs being filled are kept
 * in chrome.storage.session and the jobs waiting for a sign-in in
 * chrome.storage.local. While any tab is being filled, a loop looks at it
 * every few seconds (which keeps the worker awake).
 */

const DEFAULTS = { apiUrl: 'https://www.romva.space' };
const CHAT_URL = 'https://chatgpt.com/?temporary-chat=true';
const KEY = 'Alt+V';
/** The stop / start key, as set at chrome://extensions/shortcuts ('' when not set). */
let stopKey = 'Alt+S';
async function readStopKey() {
  try {
    const list = await chrome.commands.getAll();
    stopKey = list.find((c) => c.name === 'stop-start')?.shortcut || '';
  } catch {
    // kept as it was
  }
}
void readStopKey();
/** Jobs waiting for a sign-in are remembered this long. */
const KEEP_DAYS = 14;
/** After each page load the form is filled again for this long, as it renders more fields. */
const FILL_FOR_MS = 40_000;
/** How long after a page loads its open questions are read (the form renders first). */
const QUESTIONS_AFTER_MS = 6_000;
/** How long a page may take to show its form before "Sign in" on it means it wants a sign-in. */
const SIGN_IN_AFTER_MS = 10_000;
/** At most this many questions in one ChatGPT message; the rest go in the next. */
const QUESTIONS_PER_ASK = 40;
const ASK_TIMEOUT_MS = 8 * 60_000;
/** Reading a page's questions that has not finished in this long (the worker was stopped) is started again. */
const READ_STALE_MS = 90_000;
const TICK_MS = 2500;

/** Frames that never hold the form: captchas, trackers, videos, payments. */
const SKIP_FRAME = /recaptcha|hcaptcha|challenges\.cloudflare|turnstile|doubleclick|googletagmanager|google-analytics|facebook\.com|youtube\.com|vimeo\.com|stripe\.com/i;
/** Pages the key never fills. */
const NOT_A_FORM = /chatgpt\.com|chat\.openai\.com|romva\.space|chromewebstore\.google\.com/i;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The promise, or a rejection after `ms` (a page with a dialog open never answers). */
function within(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('The page did not answer in time.')), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

// ---------------------------------------------------------------------------
// Settings and the popup's event list

async function settings() {
  const { settings: saved } = await chrome.storage.local.get('settings');
  return { ...DEFAULTS, ...(saved ?? {}) };
}

/** What the popup shows: the last few events, newest first. */
async function note(text, kind = 'info') {
  const { events = [] } = await chrome.storage.local.get('events');
  events.unshift({ at: Date.now(), text, kind });
  await chrome.storage.local.set({ events: events.slice(0, 40) });
}

// ---------------------------------------------------------------------------
// romva.space API, with the Romva token pasted in the popup (no sign-in): it acts
// as one Profile, made by the Super Admin on romva.space → Tokens.

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const NO_TOKEN = 'No Romva token: open the extension (its icon) and paste the token for your Profile.';

async function rawCall(path, { method = 'GET', body } = {}) {
  const { apiUrl, token } = await settings();
  if (!token) throw new ApiError(401, NO_TOKEN);
  let response;
  try {
    response = await fetch(`${apiUrl.replace(/\/+$/, '')}${path}`, {
      method,
      credentials: 'omit', // the token alone: whoever is signed in to romva.space in this Chrome does not matter
      headers: {
        authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    throw new ApiError(0, `Could not reach romva.space (${error.message}).`);
  }
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const message =
      response.status === 401
        ? `The Romva token was refused (${data?.error?.message || 'revoked?'}). Paste a new one in the extension.`
        : data?.error?.message || `${response.status} ${response.statusText}`;
    throw new ApiError(response.status, message);
  }
  return data;
}

/** A call as the token's Profile. A token never expires, so there is nothing to refresh. */
function api(path, options) {
  return rawCall(path, options);
}

// ---------------------------------------------------------------------------
// State

/** Tabs being filled: tabId → job (see newJob). */
const jobs = new Map();
/** Skipped for a sign-in, waiting for the key: bidId → { bidId, company, role, jobUrl, tabId, at }. */
let parked = {};
/** Jobs offered in a banner's "which job is this?" list: bidId → summary. */
let offered = {};
/** What to fill in, per application (also kept in chrome.storage.session). */
const dataCache = new Map();

const loaded = (async () => {
  const session = await chrome.storage.session.get(['jobs', 'offered']);
  for (const job of Object.values(session.jobs ?? {})) jobs.set(job.tabId, job);
  offered = session.offered ?? {};
  const local = await chrome.storage.local.get('parked');
  const cutoff = Date.now() - KEEP_DAYS * 24 * 60 * 60_000;
  parked = Object.fromEntries(Object.entries(local.parked ?? {}).filter(([, job]) => job?.at >= cutoff));
})();

async function save() {
  await chrome.storage.session.set({ jobs: Object.fromEntries(jobs), offered });
  await chrome.storage.local.set({ parked });
  // The badge: how many jobs wait for you to sign in and press the key.
  const waiting = Object.keys(parked).length;
  await chrome.action.setBadgeText({ text: waiting ? String(waiting) : '' }).catch(() => undefined);
  await chrome.action.setBadgeBackgroundColor({ color: '#d97706' }).catch(() => undefined);
}

const summary = ({ bidId, company, role, jobUrl, tabId, at }) => ({ bidId, company, role, jobUrl, tabId, at: at ?? Date.now() });

/** `manual`: started by the key (or a banner choice), so the page is filled even before it looks like a form. */
function newJob(job, tabId, manual) {
  const now = Date.now();
  return {
    ...summary(job),
    tabId,
    at: now,
    manual,
    formSeen: manual, // the application form has shown (not a sign-in page)
    loadedAt: manual ? now - QUESTIONS_AFTER_MS + 1500 : now, // the key: questions right after the first fill
    fillUntil: now + FILL_FOR_MS,
    asked: [], // questions sent to ChatGPT and not yet answered: "kind|question"
    tries: {}, // "kind|question" → times ChatGPT answered it (a box still empty after 2 is left for the person)
    askAfter: 0,
    readingSince: 0,
    ask: null, // the ChatGPT chat in progress: { requestId, keys, frameIds, count, startedAt, windowId }
    signInNoted: null,
    stopped: false, // the banner's Stop or the stop key: nothing is filled or asked until started again
    ...freshStatus(),
  };
}

/** The banner's status for a page just loaded: Romva fills, ChatGPT has not looked yet. */
function freshStatus() {
  return {
    romva: 'working', // 'working' | 'reading' (the site reads the Resume) | 'done'
    quietPasses: 0, // fill passes in a row that typed nothing
    questionsChecked: 0, // when the page's open questions were last read and none needed ChatGPT
    lastAnswer: null, // { answered, count } from ChatGPT's last answer
    askError: '',
    leftForYou: 0, // questions ChatGPT answered twice that are still empty
    shownStatus: null,
  };
}

/** What Romva and ChatGPT are doing on this tab, for the banner. */
function statusOf(job) {
  if (job.stopped) return { stopped: true, key: stopKey };
  const now = Date.now();
  const romva = now >= job.fillUntil ? 'done' : job.romva ?? 'working';
  let chatgpt;
  if (job.ask) chatgpt = { stage: 'working', count: job.ask.count, since: job.ask.startedAt };
  else if (now < job.askAfter) chatgpt = { stage: 'retry', at: job.askAfter, reason: job.askError || '' };
  else if (job.lastAnswer) chatgpt = { stage: 'done', ...job.lastAnswer };
  else if (job.questionsChecked) chatgpt = { stage: 'none' };
  else chatgpt = { stage: 'waiting' };
  chatgpt.left = job.leftForYou ?? 0;
  return { romva, chatgpt, finished: romva === 'done' && (chatgpt.stage === 'done' || chatgpt.stage === 'none'), key: stopKey };
}

/** The status rows in the tab's banner, sent again only when they change. */
async function showStatus(job) {
  const status = statusOf(job);
  const key = JSON.stringify(status);
  if (key === job.shownStatus) return;
  job.shownStatus = key;
  try {
    await run(job.tabId, 0, (st) => window.__romvaApply.status?.(st), [status], 4000);
  } catch {
    job.shownStatus = null; // navigating: sent again on the next look
  }
}

async function dataFor(bidId, options) {
  return withPhoto(await loadData(bidId, options));
}

async function loadData(bidId, { fresh = false } = {}) {
  const key = `data:${bidId}`;
  if (!fresh) {
    if (dataCache.has(bidId)) return dataCache.get(bidId);
    const stored = await chrome.storage.session.get(key);
    if (stored[key]) {
      dataCache.set(bidId, stored[key]);
      return stored[key];
    }
  }
  const data = await api(`/api/auto-make/apply/${bidId}`);
  dataCache.set(bidId, data);
  await chrome.storage.session.set({ [key]: data }).catch(() => undefined); // too big: kept in memory only
  return data;
}

/** The applicant's photo (photo.jpg in the extension, 800×600, ~70 KB) as base64, read once. */
let photoBase64 = null;
async function photoData() {
  if (photoBase64) return photoBase64;
  try {
    const bytes = new Uint8Array(await (await fetch(chrome.runtime.getURL('photo.jpg'))).arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    photoBase64 = btoa(binary);
  } catch {
    photoBase64 = null;
  }
  return photoBase64;
}

/** The application's data with the photo beside the Resume, for a form that asks for a photo / headshot. */
async function withPhoto(data) {
  if (!data || data.photo) return data;
  const base64 = await photoData();
  if (!base64) return data;
  const stem = String(data.applicant?.fullName || 'Photo').trim().replace(/[^\w-]+/g, '_') || 'Photo';
  data.photo = { name: `${stem}_photo.jpg`, type: 'image/jpeg', base64 };
  return data;
}

async function dropData(bidId) {
  if (parked[bidId] || [...jobs.values()].some((job) => job.bidId === bidId)) return;
  dataCache.delete(bidId);
  await chrome.storage.session.remove(`data:${bidId}`);
}

async function tabAlive(tabId) {
  if (!tabId) return null;
  try {
    return await chrome.tabs.get(tabId);
  } catch {
    return null;
  }
}

/** Done with a tab (sent, or closed): it is no longer filled. */
async function forget(job) {
  if (jobs.get(job.tabId) === job) jobs.delete(job.tabId);
  if (job.ask?.windowId) await chrome.windows.remove(job.ask.windowId).catch(() => undefined);
  job.ask = null;
  await dropData(job.bidId);
  await save();
}

// ---------------------------------------------------------------------------
// Running apply-fill.js in a tab's frames

/** Runs `func` in one frame, with apply-fill.js put there first. */
async function run(tabId, frameId, func, args = [], ms = 10_000) {
  const target = { tabId, frameIds: [frameId] };
  // Not there, or an older copy (the page was open when the extension was reloaded): this version is put in.
  const [ready] = await within(chrome.scripting.executeScript({ target, func: () => window.__romvaApply?.version ?? null }), 3000);
  if (ready?.result !== chrome.runtime.getManifest().version) {
    await within(chrome.scripting.executeScript({ target, files: ['apply-fill.js'] }), 5000);
  }
  const [out] = await within(chrome.scripting.executeScript({ target, func, args }), ms);
  return out?.result;
}

/**
 * The frames of a tab that may hold the form, each with what is on it: the
 * page itself, and any frame with an application form, a sign-in box or a
 * "sent" message (Greenhouse and others embed the form in a frame).
 */
async function formFrames(tabId) {
  const all = (await chrome.webNavigation.getAllFrames({ tabId }).catch(() => null)) ?? [];
  const main = all.find((f) => f.frameId === 0);
  if (!main || !/^https?:/i.test(main.url) || NOT_A_FORM.test(main.url)) return [];
  const found = await Promise.all(
    all.map(async (frame) => {
      const isMain = frame.frameId === 0;
      if (!/^https?:/i.test(frame.url) || (!isMain && SKIP_FRAME.test(frame.url))) return null;
      try {
        const state = await run(tabId, frame.frameId, () => window.__romvaApply.state(), [], 4000);
        if (!state || (!isMain && !(state.application || state.password || state.sent))) return null;
        return { frameId: frame.frameId, main: isMain, state };
      } catch {
        return null; // navigating, or gone
      }
    }),
  );
  return found.filter(Boolean);
}

/** Where to fill: the frames with an application form, else (a short form) any frame with fields. */
function fillTargets(frames) {
  const forms = frames.filter((f) => f.state.application);
  return forms.length ? forms : frames.filter((f) => f.state.fields > 0);
}

/** A note in the tab's banner (and buttons to choose from). */
async function notice(tabId, text, choices = []) {
  try {
    await run(tabId, 0, (t, c) => window.__romvaApply.notice(t, c), [text, choices], 4000);
  } catch {
    // The page is navigating; the note is not needed there.
  }
}

/** After a banner offers jobs to choose from: reports the one clicked. */
async function watchPick(tabId) {
  await chrome.scripting
    .executeScript({
      target: { tabId, frameIds: [0] },
      func: () => {
        if (window.__romvaPickWatch) return;
        window.__romvaPickWatch = setInterval(() => {
          // The extension reloaded since: this page's watcher is stale.
          if (!chrome.runtime?.id) return clearInterval(window.__romvaPickWatch);
          const picked = window.__romvaApply?.takePick();
          if (!picked) return;
          try {
            chrome.runtime.sendMessage({ type: 'picked', bidId: picked }).catch(() => undefined);
          } catch {
            clearInterval(window.__romvaPickWatch);
          }
        }, 500);
      },
    })
    .catch(() => undefined);
}

// ---------------------------------------------------------------------------
// ChatGPT: one chat per batch of questions, in a small window of its own

function waitForTabLoaded(tabId, timeoutMs = 60_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error('chatgpt.com did not load.'));
    }, timeoutMs);
    function listener(id, info) {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.get(tabId).then((tab) => {
      if (tab.status === 'complete') listener(tabId, { status: 'complete' });
    }, () => undefined);
  });
}

/**
 * Opens a new temporary ChatGPT chat and hands it the message; the answer
 * comes back later as a runtime message (`chatgpt-answer`). A visible,
 * unfocused window rather than a background tab: a hidden page may be slowed.
 */
async function startChat(message, requestId) {
  const win = await chrome.windows.create({ url: CHAT_URL, type: 'popup', focused: false, width: 520, height: 720, left: 40, top: 40 });
  const tabId = win.tabs[0].id;
  try {
    await waitForTabLoaded(tabId);
    await chrome.scripting.executeScript({ target: { tabId }, files: ['chatgpt.js'] });
    await chrome.scripting.executeScript({ target: { tabId }, func: (text, id) => window.__romvaAsk(text, id), args: [message, requestId] });
  } catch (error) {
    await chrome.windows.remove(win.id).catch(() => undefined);
    throw error;
  }
  return win.id;
}

const askKey = (q) => `${q.kind}|${q.question}`;

/** ChatGPT could not answer: those questions are asked again in a minute. */
async function askFailed(job, error, keys = job.ask?.keys ?? []) {
  const windowId = job.ask?.windowId;
  job.ask = null;
  if (windowId) await chrome.windows.remove(windowId).catch(() => undefined);
  job.asked = job.asked.filter((k) => !keys.includes(k));
  job.askAfter = Date.now() + 60_000;
  await save();
  const reason = String(error).replace(/\.\s*$/, '');
  job.askError = reason;
  await note(`ChatGPT: ${reason} — ${job.company}`, 'error');
  await showStatus(job);
}

/** The page's open questions not yet sent to ChatGPT: answered by it in the background. */
function answerQuestions(job, frames) {
  const now = Date.now();
  if (job.ask || (job.readingSince && now - job.readingSince < READ_STALE_MS)) return;
  if (now - job.loadedAt < QUESTIONS_AFTER_MS || now < job.askAfter) return;
  const targets = fillTargets(frames);
  if (!targets.length) return;
  job.readingSince = now;
  void (async () => {
    let keys = [];
    try {
      const data = await dataFor(job.bidId);
      const lists = await Promise.all(
        targets.map((f) =>
          run(job.tabId, f.frameId, (applicant) => window.__romvaApply.questions({ applicant }), [data.applicant ?? {}], 45_000).then(
            (list) => (Array.isArray(list) ? list : []).map((q) => ({ ...q, frameId: f.frameId })),
            () => [],
          ),
        ),
      );
      if (jobs.get(job.tabId) !== job || job.stopped) return; // closed, stopped, or started again meanwhile
      job.tries ??= {};
      // questions() lists only boxes still empty: one ChatGPT answered but that is empty again (the page
      // redrew it, or the answer did not fit) is asked once more.
      const fresh = lists
        .flat()
        .filter((q) => !job.asked.includes(askKey(q)) && (job.tries[askKey(q)] ?? 0) < 2)
        .slice(0, QUESTIONS_PER_ASK);
      job.leftForYou = lists.flat().filter((q) => (job.tries[askKey(q)] ?? 0) >= 2).length;
      // While the site reads the Resume, questions() lists nothing yet: that is not "no questions".
      if (!fresh.length) {
        if (job.romva !== 'reading') job.questionsChecked = Date.now();
        return;
      }
      keys = fresh.map(askKey);
      job.asked.push(...keys);

      const pageText = await within(
        chrome.scripting.executeScript({ target: { tabId: job.tabId, frameIds: [0] }, func: () => (document.body?.innerText || '').slice(0, 12_000) }),
        5000,
      ).then((r) => r[0]?.result ?? '', () => '');
      const requestId = crypto.randomUUID();
      job.ask = { requestId, keys, frameIds: [...new Set(fresh.map((q) => q.frameId))], count: fresh.length, startedAt: Date.now(), windowId: null };
      await save();
      job.askError = '';
      await showStatus(job);
      await note(`Asking ChatGPT ${fresh.length} question(s) — ${job.company}`);

      const questions = fresh.map(({ frameId, ...q }) => q);
      const windowId = await startChat(questionsPrompt(data, questions, pageText), requestId);
      if (job.ask?.requestId === requestId && !job.stopped) {
        job.ask.windowId = windowId;
        await save();
      } else {
        await chrome.windows.remove(windowId).catch(() => undefined); // answered or given up already
      }
    } catch (error) {
      if (keys.length) await askFailed(job, error.message, keys);
    } finally {
      job.readingSince = 0;
    }
  })();
}

/** The ChatGPT page answered (or could not). */
async function onAnswer(message, sender) {
  await loaded;
  if (await onSingleAnswer(message, sender)) return;
  const job = [...jobs.values()].find((j) => j.ask?.requestId === message.requestId);
  if (!job) {
    // The job's tab was closed meanwhile: just close the chat.
    if (sender.tab?.windowId) await chrome.windows.remove(sender.tab.windowId).catch(() => undefined);
    return;
  }
  if (message.type === 'chatgpt-error') {
    // ChatGPT itself (signed out, a "verify you are human" check): the popup shows it by its Sign in button.
    if (message.unavailable) await chrome.storage.local.set({ chatgptProblem: message.error });
    await askFailed(job, message.error);
    return;
  }
  await chrome.storage.local.remove('chatgptProblem');
  let answers;
  try {
    answers = parseAnswers(message.answer);
  } catch (error) {
    await askFailed(job, error.message);
    return;
  }
  const { frameIds, count, windowId, keys } = job.ask;
  job.ask = null;
  await chrome.windows.remove(windowId ?? sender.tab?.windowId).catch(() => undefined);

  const typed = (
    await Promise.all(
      frameIds.map((frameId) => run(job.tabId, frameId, (list) => window.__romvaApply.answer(list), [answers], 60_000).catch(() => 0)),
    )
  ).reduce((sum, n) => sum + (Number(n) || 0), 0);
  // Answered: no longer waiting. A box that is still empty shows up in the next questions() and is
  // asked once more (tries), then left for the person.
  job.tries ??= {};
  for (const key of keys) job.tries[key] = (job.tries[key] ?? 0) + 1;
  job.asked = job.asked.filter((k) => !keys.includes(k));
  await save();
  job.lastAnswer = { answered: Math.min(typed, count), count };
  job.askError = '';
  await note(`ChatGPT answered ${typed} of ${count} question(s) — ${job.company}`);
  await showStatus(job);
}

// ---------------------------------------------------------------------------
// Filling the tabs

async function fillPage(job, frames) {
  const data = await dataFor(job.bidId).catch(() => null);
  if (!data) return [];
  return Promise.all(
    fillTargets(frames).map((f) => run(job.tabId, f.frameId, (d) => window.__romvaApply.fill(d), [data], 15_000).catch(() => null)),
  );
}

/** A sign-in or sign-up page: nothing is typed; the tab stays open for the key. */
async function park(job) {
  if (jobs.get(job.tabId) === job) jobs.delete(job.tabId);
  parked[job.bidId] = summary({ ...job, at: Date.now() });
  await save();
  await notice(
    job.tabId,
    `This job needs you to sign in or create an account, so Romva left this page alone. Sign in, go to the application form, then press ${KEY} and Romva fills it in.`,
  );
  await note(`Sign-in needed — ${job.company}: sign in, open the form, press ${KEY}`, 'warn');
}

/**
 * The site said the application was sent: its status on romva.space becomes Applied, as the
 * Applications page's status change does. Only from Draft: a status you set yourself is kept.
 */
async function markApplied(job) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const bid = await api(`/api/bids/${job.bidId}`);
      if (bid?.status === 'Applied') return 'Already Applied on romva.space.';
      if (bid?.status !== 'Draft') return `Left as ${bid?.status ?? 'it was'} on romva.space.`;
      await api('/api/bids/bulk/status', { method: 'POST', body: { ids: [job.bidId], status: 'Applied' } });
      return 'Marked Applied on romva.space.';
    } catch (error) {
      if (attempt) return `Could not mark it Applied on romva.space (${String(error.message).replace(/\.\s*$/, '')}): change it there yourself.`;
      await sleep(2000);
    }
  }
  return '';
}

/** One look at a tab: closed, sent, a sign-in page, or a form to fill and answer. */
async function tickJob(job) {
  if (!(await tabAlive(job.tabId))) {
    await forget(job);
    await note(`Tab closed — ${job.company}`);
    return;
  }
  if (job.ask && Date.now() - job.ask.startedAt > ASK_TIMEOUT_MS) await askFailed(job, 'ChatGPT took too long to answer.');

  const frames = await formFrames(job.tabId);
  if (!frames.length || jobs.get(job.tabId) !== job) return; // navigating, or not a page to fill
  if (frames.some((f) => f.state.sent)) {
    await forget(job);
    const marked = await markApplied(job);
    const failed = marked.startsWith('Could not');
    // Not marked: the tab stays open, so the person sees it and changes the status themselves.
    await notice(job.tabId, `Sent. ${marked}${failed ? ' This tab stays open.' : ' This tab closes in a moment.'}`);
    await note(`Sent — ${job.company} — ${job.role}. ${marked}`, failed ? 'warn' : 'ok');
    if (!failed) setTimeout(() => chrome.tabs.remove(job.tabId).catch(() => undefined), 2500);
    return;
  }

  const password = frames.some((f) => f.state.password);
  const form = frames.some((f) => f.state.application);
  if (!job.manual && !job.formSeen) {
    const main = frames.find((f) => f.main);
    const waited = Date.now() - job.loadedAt >= SIGN_IN_AFTER_MS;
    if (password || (!form && waited && main?.state.signIn)) {
      await park(job);
      return;
    }
    if (!form) return; // not the form yet: nothing is typed
    job.formSeen = true;
  }
  if (job.stopped) {
    await showStatus(job);
    return;
  }
  if (password) {
    // The key was pressed on a sign-in page: it is never filled.
    if (job.signInNoted !== job.loadedAt) {
      job.signInNoted = job.loadedAt;
      await notice(job.tabId, `This is a sign-in page, so Romva left it alone. Sign in, go to the application form, then press ${KEY}.`);
    }
    return;
  }
  if (Date.now() < job.fillUntil) {
    const passes = (await fillPage(job, frames)).filter(Boolean);
    if (passes.some((r) => r.waiting)) {
      job.romva = 'reading';
      job.quietPasses = 0;
    } else if (passes.some((r) => r.filled > 0 || r.files > 0)) {
      job.romva = 'working';
      job.quietPasses = 0;
    } else if (passes.length) {
      // Two quiet passes in a row (5 s): the location and date pickers typing in the background are done too.
      job.quietPasses = (job.quietPasses ?? 0) + 1;
      if (job.quietPasses >= 2) job.romva = 'done';
    }
  }
  answerQuestions(job, frames);
  await showStatus(job);
}

let pumping = false;

/** Looks at every tab being filled, every few seconds, while there are any. */
async function pump() {
  await loaded;
  if (pumping) return;
  pumping = true;
  try {
    while (jobs.size) {
      await Promise.all([...jobs.values()].map((job) => tickJob(job).catch(() => undefined)));
      await save();
      await sleep(TICK_MS);
    }
  } finally {
    pumping = false;
  }
}

/** Every frame of the tab: stopped, or allowed to type again (a frame without apply-fill.js has nothing to stop). */
async function haltFrames(tabId, on) {
  await within(
    chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: (v) => window.__romvaApply?.halt?.(v), args: [on] }),
    4000,
  ).catch(() => undefined);
}

/** The banner's Stop, or the stop key: this tab is left as it is; its ChatGPT chat is closed. */
async function stopJob(job) {
  job.stopped = true;
  const windowId = job.ask?.windowId;
  const keys = job.ask?.keys ?? [];
  job.ask = null; // first, so closing its window is not taken for a failed answer
  job.asked = job.asked.filter((k) => !keys.includes(k));
  job.askAfter = 0;
  job.askError = '';
  if (windowId) await chrome.windows.remove(windowId).catch(() => undefined);
  await haltFrames(job.tabId, true);
  await save();
  job.shownStatus = null;
  await showStatus(job);
  await note(`Stopped — ${job.company}`);
}

// ---------------------------------------------------------------------------
// Alt+R (upload the files here) and Alt+A (answer the question you are in)

const NO_JOB = `Romva does not know which job this page is for. Press ${KEY} here first (or open the job with its Apply button), then try again.`;

/**
 * The job this tab is for, without asking: the one filled here, the waiting
 * one opened in this tab (or the tab that opened it), the only waiting one on
 * this site, else the only one the page names. null when that is not clear.
 */
async function jobForTab(tab) {
  const active = jobs.get(tab.id);
  if (active) return active;
  const waiting = Object.values(parked);
  const host = hostOf(tab.url);
  const sameSite = waiting.filter((job) => host && hostOf(job.jobUrl) === host);
  const opener = tab.openerTabId;
  const quick =
    waiting.find((j) => j.tabId === tab.id) ??
    (opener ? waiting.find((j) => j.tabId === opener) ?? jobs.get(opener) : undefined) ??
    (sameSite.length === 1 ? sameSite[0] : undefined);
  if (quick) return quick;
  const info = await within(
    chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [0] },
      func: () => ({ title: document.title, text: (document.body?.innerText || '').slice(0, 20_000) }),
    }),
    4000,
  ).then((r) => r[0]?.result ?? { title: '', text: '' }, () => ({ title: '', text: '' }));
  const candidates = new Map();
  for (const j of [...waiting, ...jobs.values(), ...Object.values(offered)]) candidates.set(j.bidId, j);
  const matches = matchPage([...candidates.values()], tab.url, info);
  return matches.length === 1 ? matches[0] : null;
}

/** The frames of a tab worth looking in: the page, and its frames that are not ads or captchas. */
async function pageFrames(tabId) {
  const all = (await chrome.webNavigation.getAllFrames({ tabId }).catch(() => null)) ?? [];
  return all.filter((f) => /^https?:/i.test(f.url) && (f.frameId === 0 || !SKIP_FRAME.test(f.url)));
}

/**
 * Runs in the page's own world: presses the "My Computer" / "Upload" button
 * marked for `kind`, and when the site asks for a file (input.click(),
 * showPicker(), showOpenFilePicker()) hands it `file` instead of opening the
 * file picker. A drop area that opens nothing from script ("Choose a file or
 * drop it here") gets the file dropped on it instead. True once the site took it.
 */
function pressUploadButton(kind, file) {
  return new Promise((resolve) => {
    const button = document.querySelector(`[data-romva-upload="${kind}"]`);
    if (!button) return resolve(false);
    const bytes = Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0));
    const picked = new File([bytes], file.name, { type: file.type || 'application/pdf' });
    const proto = HTMLInputElement.prototype;
    const original = { click: proto.click, showPicker: proto.showPicker, open: window.showOpenFilePicker };
    let done = false;
    const restore = () => {
      proto.click = original.click;
      if (original.showPicker) proto.showPicker = original.showPicker;
      if (original.open) window.showOpenFilePicker = original.open;
      else delete window.showOpenFilePicker;
    };
    const finish = (ok) => {
      if (done) return;
      done = true;
      restore();
      button.removeAttribute('data-romva-upload');
      resolve(ok);
    };
    const give = (input) => {
      const transfer = new DataTransfer();
      transfer.items.add(picked);
      input.files = transfer.files;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      finish(true);
    };
    proto.click = function () {
      if (this.type === 'file' && !done) return give(this);
      return original.click.call(this);
    };
    if (original.showPicker) {
      proto.showPicker = function () {
        if (this.type === 'file' && !done) return give(this);
        return original.showPicker.call(this);
      };
    }
    window.showOpenFilePicker = async () => {
      setTimeout(() => finish(true), 0);
      return [{ kind: 'file', name: picked.name, getFile: async () => picked }];
    };
    const before = new Set(document.querySelectorAll('input[type=file]'));
    const wordsBefore = button.innerText;
    button.click();
    setTimeout(() => {
      if (done) return;
      // A file box the button only shows (not opened from script): given the file as it appears.
      const shown = Array.from(document.querySelectorAll('input[type=file]')).find((i) => !before.has(i) && !i.disabled);
      if (shown) return give(shown);
      // A drop area that opened nothing ("Choose a file or drop it here"): the file dropped on it, as a drag
      // from the desktop does. The drop bubbles up to the area's own handlers.
      const transfer = new DataTransfer();
      transfer.items.add(picked);
      for (const type of ['dragenter', 'dragover', 'drop']) {
        button.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: transfer }));
      }
      // Taken when the page now names the file, or the area changed (replaced, or showing the upload).
      setTimeout(() => {
        if (done) return;
        const stem = file.name.replace(/\.[a-z0-9]+$/i, '').toLowerCase().slice(0, 12);
        const named = (document.body.innerText || '').toLowerCase().includes(stem);
        finish(named || !button.isConnected || button.innerText !== wordsBefore);
      }, 1500);
    }, 1500);
  });
}

/** Alt+R: this application's Resume and cover letter put in this page's upload boxes, now. */
async function onUploadKey(tab) {
  await loaded;
  if (!tab?.id || !/^https?:/i.test(tab.url || '') || NOT_A_FORM.test(tab.url)) return;
  const job = await jobForTab(tab);
  if (!job) return notice(tab.id, NO_JOB);
  let data;
  try {
    data = await dataFor(job.bidId);
  } catch (error) {
    return notice(tab.id, `Romva could not load ${job.company} from romva.space (${error.message})`);
  }
  // The PDFs, and the text for a box that wants the Resume pasted ("Résumé" under a toolbar).
  const files = {
    resume: data.resume ?? null,
    coverLetter: data.coverLetter ?? null,
    resumeText: data.resumeText ?? '',
    coverLetterText: data.coverLetterText ?? '',
    photo: data.photo ?? null, // a "Photo" / "Headshot" upload gets it
    applicant: data.applicant ?? {},
  };
  if (!files.resume && !files.coverLetter && !files.resumeText) return notice(tab.id, `romva.space has no Resume or cover letter for ${job.company} yet.`);
  const results = await Promise.all(
    (await pageFrames(tab.id)).map((f) =>
      run(tab.id, f.frameId, (d) => window.__romvaApply.uploadFiles(d), [files], 8000).then(
        (r) => ({ frameId: f.frameId, r }),
        () => null,
      ),
    ),
  );
  const done = { resume: false, coverLetter: false, photo: false };
  const pasted = new Set();
  for (const x of results) {
    done.resume ||= !!x?.r?.resume;
    done.coverLetter ||= !!x?.r?.coverLetter;
    done.photo ||= !!x?.r?.photo;
    for (const kind of x?.r?.pasted ?? []) pasted.add(kind);
  }
  // No file box for it yet: its "My Computer" / "Upload" button pressed, and the file handed over.
  for (const kind of ['resume', 'coverLetter', 'photo']) {
    if (done[kind] || !files[kind]) continue;
    for (const x of results) {
      if (!x?.r?.buttons?.includes(kind)) continue;
      const [out] = await within(
        chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [x.frameId] }, world: 'MAIN', func: pressUploadButton, args: [kind, files[kind]] }),
        8000,
      ).catch(() => [null]);
      if (out?.result) {
        done[kind] = true;
        break;
      }
    }
  }
  const name = (kind) => ({ resume: 'Resume', coverLetter: 'cover letter', photo: 'photo' })[kind];
  const attachedKinds = ['resume', 'coverLetter', 'photo'].filter((k) => done[k] && !pasted.has(k)).map(name);
  const pastedKinds = [...pasted].map(name);
  const put = [...attachedKinds, ...pastedKinds];
  const missed = [files.resume && !done.resume && 'Resume', files.coverLetter && !done.coverLetter && 'cover letter'].filter(Boolean);
  const text = put.length
    ? [
        attachedKinds.length ? `Attached the ${attachedKinds.join(' and ')}.` : '',
        pastedKinds.length ? `Pasted the ${pastedKinds.join(' and ')} as text.` : '',
        missed.length ? `No place for the ${missed.join(' or ')} on this page.` : '',
      ]
        .filter(Boolean)
        .join(' ')
    : 'Romva found no place to upload the Resume on this page (no file box and no "My Computer" / "Upload" button). Click into the page where it goes, or attach it yourself.';
  await notice(tab.id, text);
  await note(`Alt+R — ${job.company}: ${text}`, put.length ? 'ok' : 'warn');
}

/** Alt+A questions sent to ChatGPT: requestId → { tabId, frameId, id, question, windowId, at }. Kept across worker restarts. */
async function singleAsks() {
  return (await chrome.storage.session.get('singleAsks')).singleAsks ?? {};
}
async function setSingleAsk(requestId, value) {
  const all = await singleAsks();
  if (value) all[requestId] = value;
  else delete all[requestId];
  await chrome.storage.session.set({ singleAsks: all });
}

/** Alt+A: the question the person is in, answered now (by the rules, else by ChatGPT). */
async function onAnswerKey(tab) {
  await loaded;
  if (!tab?.id || !/^https?:/i.test(tab.url || '') || NOT_A_FORM.test(tab.url)) return;
  const job = await jobForTab(tab);
  if (!job) return notice(tab.id, NO_JOB);
  let data;
  try {
    data = await dataFor(job.bidId);
  } catch (error) {
    return notice(tab.id, `Romva could not load ${job.company} from romva.space (${error.message})`);
  }
  // Only the frame with the focus answers: the others find no focused question.
  const found = (
    await Promise.all(
      (await pageFrames(tab.id)).map((f) =>
        run(tab.id, f.frameId, (d) => window.__romvaApply.focusedQuestion(d), [{ applicant: data.applicant ?? {} }], 30_000).then(
          (r) => (r ? { frameId: f.frameId, ...r } : null),
          () => null,
        ),
      ),
    )
  ).find(Boolean);
  if (!found) return notice(tab.id, 'Click into the question you want answered (its box, list or one of its options), then press Alt+A.');
  if (found.done) return notice(tab.id, `Answered “${found.question}”: ${found.answer}`);

  const requestId = crypto.randomUUID();
  await setSingleAsk(requestId, { tabId: tab.id, frameId: found.frameId, id: found.item.id, question: found.item.question, windowId: null, at: Date.now() });
  await notice(tab.id, `Asking ChatGPT: “${found.item.question}”…`);
  try {
    const pageText = await within(
      chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] }, func: () => (document.body?.innerText || '').slice(0, 12_000) }),
      5000,
    ).then((r) => r[0]?.result ?? '', () => '');
    const windowId = await startChat(questionsPrompt(data, [found.item], pageText), requestId);
    const ask = (await singleAsks())[requestId];
    if (ask) await setSingleAsk(requestId, { ...ask, windowId });
    else await chrome.windows.remove(windowId).catch(() => undefined); // answered already
  } catch (error) {
    await setSingleAsk(requestId, null);
    await notice(tab.id, `ChatGPT could not answer (${String(error.message).replace(/\.\s*$/, '')}). Press Alt+A to try again.`);
  }
}

/** ChatGPT answered an Alt+A question: put in the box it was asked about. False: not an Alt+A question. */
async function onSingleAnswer(message, sender) {
  const ask = (await singleAsks())[message.requestId];
  if (!ask) return false;
  await setSingleAsk(message.requestId, null);
  await chrome.windows.remove(ask.windowId ?? sender.tab?.windowId).catch(() => undefined);
  if (message.type === 'chatgpt-error') {
    if (message.unavailable) await chrome.storage.local.set({ chatgptProblem: message.error });
    await notice(ask.tabId, `ChatGPT could not answer (${String(message.error).replace(/\.\s*$/, '')}). Press Alt+A to try again.`);
    return true;
  }
  await chrome.storage.local.remove('chatgptProblem');
  let reply;
  try {
    reply = parseAnswers(message.answer).find((x) => String(x?.id) === ask.id) ?? parseAnswers(message.answer)[0];
  } catch (error) {
    await notice(ask.tabId, `ChatGPT's answer could not be read (${error.message}). Press Alt+A to try again.`);
    return true;
  }
  const text = Array.isArray(reply?.answer) ? reply.answer.join(', ') : String(reply?.answer ?? '').trim();
  if (!text) {
    await notice(ask.tabId, `ChatGPT had no answer for “${ask.question}”: it needs a fact only you know.`);
    return true;
  }
  const typed = await run(ask.tabId, ask.frameId, (list) => window.__romvaApply.answer(list), [[{ id: ask.id, answer: reply.answer }]], 60_000).catch(() => 0);
  await notice(
    ask.tabId,
    typed ? `Answered “${ask.question}”: ${text}` : `ChatGPT answered “${text}”, but it did not fit the box (the page changed?). Type it yourself, or press Alt+A again.`,
  );
  return true;
}

/** The stop key: stops a tab being filled; on a tab that is stopped, finished or not filled, starts (as Alt+V). */
async function onStopKey(tab) {
  await loaded;
  if (!tab?.id) return;
  const job = jobs.get(tab.id);
  if (job && !job.stopped && !statusOf(job).finished) await stopJob(job);
  else await onHotkey(tab);
}

/** Fills `tab` in for this job from now on: the key was pressed there (or the job chosen in its banner). */
async function start(job, tab) {
  try {
    await dataFor(job.bidId, { fresh: true }); // the latest Profile, Resume and current company
  } catch (error) {
    await notice(tab.id, `Romva could not load ${job.company} from romva.space (${error.message}) Nothing was touched; press ${KEY} to try again.`);
    return;
  }
  delete parked[job.bidId];
  delete offered[job.bidId];
  // This job in another tab, or another job in this tab, is no longer filled.
  const chats = [];
  for (const [tabId, other] of jobs) {
    if (other.bidId === job.bidId || tabId === tab.id) {
      if (other.ask?.windowId) chats.push(other.ask.windowId);
      other.ask = null;
      jobs.delete(tabId);
    }
  }
  jobs.set(tab.id, newJob(job, tab.id, true));
  await haltFrames(tab.id, false); // stopped before: may type again
  await save();
  for (const windowId of chats) await chrome.windows.remove(windowId).catch(() => undefined);
  await notice(tab.id, `For ${job.company} — ${job.role}.`);
  await note(`${KEY}: filling ${job.company} — ${job.role}`);
  void pump();
}

// ---------------------------------------------------------------------------
// The Apply button on romva.space

async function applyOne(bidId, fromTab) {
  await loaded;
  const open = [...jobs.values()].find((j) => j.bidId === bidId) ?? parked[bidId];
  if (open && (await tabAlive(open.tabId))) {
    const tab = await chrome.tabs.update(open.tabId, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true }).catch(() => undefined);
    return { ok: true, alreadyOpen: true };
  }

  let data;
  try {
    data = await dataFor(bidId, { fresh: true }); // the latest Profile and files
  } catch (error) {
    return { ok: false, error: error.message };
  }
  if (!data.jobUrl) return { ok: false, error: 'This application has no job link.' };
  const tab = await chrome.tabs.create({
    url: data.jobUrl,
    active: true,
    ...(fromTab?.id ? { openerTabId: fromTab.id, windowId: fromTab.windowId } : {}),
  });
  delete parked[bidId];
  jobs.set(tab.id, newJob(data, tab.id, false));
  await save();
  await note(`Opened ${data.company} — ${data.role}`);
  void pump();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// The key

const busyTabs = new Set();

/** How long the list of every application is reused before it is loaded again. */
const EVERY_JOB_TTL = 5 * 60_000;
let everyJobCache = null; // { at, promise }

/**
 * Every application on romva.space, any status, newest first: the picker's search list. Kept for a
 * few minutes, so pressing the key again (or on another tab) does not load hundreds of rows again.
 */
function everyApplication() {
  if (everyJobCache && Date.now() - everyJobCache.at < EVERY_JOB_TTL) return everyJobCache.promise;
  const promise = (async () => {
    try {
      return (await api('/api/auto-make/apply/all?limit=1000'))?.jobs ?? [];
    } catch {
      // a romva.space without /apply/all yet: its plain Applications list, same Profile scope
      const bids = await api('/api/bids');
      return (Array.isArray(bids) ? bids : bids?.items ?? []).map((b) => ({
        bidId: b.id,
        number: b.number,
        company: b.company,
        role: b.role,
        jobUrl: b.jobUrl ?? '',
        status: b.status,
        createdAt: b.bidDate,
      }));
    }
  })();
  everyJobCache = { at: Date.now(), promise };
  promise.catch(() => {
    if (everyJobCache?.promise === promise) everyJobCache = null; // a failure is not kept
  });
  return promise;
}

/** The key, pressed in `tab`: fill it for its job, or ask which job it is. */
async function onHotkey(tab) {
  await loaded;
  if (!tab?.id || !/^https?:/i.test(tab.url || '') || NOT_A_FORM.test(tab.url)) return;
  if (busyTabs.has(tab.id)) return;
  busyTabs.add(tab.id);
  try {
    const active = jobs.get(tab.id);
    if (active) return await start(active, tab);

    const waiting = Object.values(parked);
    const host = hostOf(tab.url);
    const sameSite = waiting.filter((job) => host && hostOf(job.jobUrl) === host);
    const opener = tab.openerTabId;
    const job =
      waiting.find((j) => j.tabId === tab.id) ??
      (opener ? waiting.find((j) => j.tabId === opener) ?? jobs.get(opener) : undefined) ??
      (sameSite.length === 1 ? sameSite[0] : undefined);
    if (job) return await start(job, tab);

    // A tab Romva did not open: read the page and find its job by company (and role) among the
    // waiting jobs, the open ones and the ones ready on romva.space.
    // Every application, for the picker: loaded meanwhile (or kept from a few minutes ago).
    const everyJobLoading = everyApplication();
    everyJobLoading.catch(() => undefined); // awaited below; never an unhandled rejection
    await notice(tab.id, 'Reading this page to find its job…');
    const info = await within(
      chrome.scripting.executeScript({
        target: { tabId: tab.id, frameIds: [0] },
        func: () => ({ title: document.title, text: (document.body?.innerText || '').slice(0, 20_000) }),
      }),
      4000,
    ).then((r) => r[0]?.result ?? { title: '', text: '' }, () => ({ title: '', text: '' }));
    const candidates = new Map();
    for (const j of [...waiting, ...jobs.values()]) candidates.set(j.bidId, j);
    try {
      const ready = await api('/api/auto-make/apply/next?limit=20&skip=');
      for (const r of ready?.jobs ?? []) if (!candidates.has(r.bidId)) candidates.set(r.bidId, { ...r, at: 0 });
    } catch (error) {
      if (!candidates.size) {
        await notice(tab.id, `${error.message} Nothing was touched.`);
        return;
      }
    }
    const matches = matchPage([...candidates.values()], tab.url, info);
    if (matches.length === 1) return await start(matches[0], tab);

    // Not sure: ask, and touch nothing until a job is chosen. Every application on romva.space is
    // offered, whatever its status (Draft, Applied, Interview…), so the banner's search finds any
    // company: the likely ones first, then the waiting and open ones, then the rest, newest first.
    const all = new Map(candidates);
    let everyJob = null;
    try {
      everyJob = await everyJobLoading;
    } catch (error) {
      await note(`Could not load every application from romva.space (${error.message}): only the ready ones are offered.`, 'warn');
    }
    for (const r of everyJob ?? []) {
      const known = all.get(r.bidId);
      all.set(r.bidId, known ? { ...known, status: r.status } : { ...r, at: Date.parse(r.createdAt) || 0 });
    }
    const likely = matchPage([...all.values()], tab.url, info);
    const first = new Set([...likely, ...matches].map((j) => j.bidId));
    const newest = (x, y) => (y.at ?? 0) - (x.at ?? 0);
    const list = [
      ...[...all.values()].filter((j) => first.has(j.bidId)).sort(newest),
      ...[...candidates.values()].filter((j) => !first.has(j.bidId)).sort(newest),
      ...[...all.values()].filter((j) => !first.has(j.bidId) && !candidates.has(j.bidId)).sort(newest),
    ];
    if (!list.length) {
      await notice(tab.id, 'Romva found no job on romva.space for this page (a Draft with its Resume and cover letter made), so it left the page alone.');
      return;
    }
    for (const j of list) offered[j.bidId] = summary(j);
    await save();
    await notice(
      tab.id,
      'Which job is this form for? Nothing has been touched; Romva fills it in once you choose.',
      list.map((j) => ({ value: j.bidId, label: `${j.company} — ${j.role}`, tag: j.status || '' })),
    );
    await watchPick(tab.id);
  } catch (error) {
    await note(`Could not start filling this tab: ${error.message}`, 'error');
  } finally {
    busyTabs.delete(tab.id);
  }
}

async function onPicked(tab, bidId) {
  await loaded;
  const job = parked[bidId] ?? [...jobs.values()].find((j) => j.bidId === bidId) ?? offered[bidId];
  if (!job) {
    await notice(tab.id, 'That job is no longer waiting. Nothing was touched.');
    return;
  }
  await start(job, tab);
}

// ---------------------------------------------------------------------------
// Events

chrome.commands.onCommand.addListener((command, tab) => {
  const handler = { 'fill-form': onHotkey, 'stop-start': onStopKey, 'upload-files': onUploadKey, 'answer-question': onAnswerKey }[command];
  if (!handler) return;
  void readStopKey(); // changed at chrome://extensions/shortcuts: the banner shows the new one
  if (tab) void handler(tab);
  else void chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([active]) => handler(active));
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // The Resume maker's messages are maker.js's to answer.
  if (String(message?.type ?? '').startsWith('maker-')) return false;
  switch (message?.type) {
    case 'apply-one':
      applyOne(message.bidId, sender.tab).then(sendResponse, (error) => sendResponse({ ok: false, error: error.message }));
      return true; // answered later
    case 'apply-from-app': // the romva hub desktop app's Apply / "Apply to all" (site-bridge.js)
      void (async () => {
        for (const bidId of message.bidIds ?? []) {
          const result = await applyOne(bidId, sender.tab).catch((error) => ({ ok: false, error: error.message }));
          if (!result?.ok) await note(`Could not open an application from the desktop app: ${result?.error ?? 'unknown error'}`);
        }
        if (sender.tab?.id) await chrome.tabs.remove(sender.tab.id).catch(() => undefined);
      })();
      break;
    case 'chatgpt-answer':
    case 'chatgpt-error':
      void onAnswer(message, sender);
      break;
    case 'control': // the banner's Stop / Start button
      if (sender.tab && message.action === 'stop')
        void loaded.then(() => {
          const job = jobs.get(sender.tab.id);
          return job && !job.stopped ? stopJob(job) : undefined;
        });
      else if (sender.tab && message.action === 'start') void onHotkey(sender.tab);
      break;
    case 'picked':
      if (sender.tab) void onPicked(sender.tab, message.bidId);
      break;
    case 'fill-tab': // the popup's "Fill this tab" button: the same as the key
      void chrome.tabs.get(message.tabId).then(onHotkey, () => undefined);
      break;
    case 'forget-waiting':
      void loaded.then(async () => {
        delete parked[message.bidId];
        await dropData(message.bidId);
        await save();
      });
      break;
    case 'forget-all-waiting': // the dashboard's "Forget all"
      void loaded.then(async () => {
        for (const bidId of Object.keys(parked)) {
          delete parked[bidId];
          await dropData(bidId);
        }
        await save();
      });
      break;
  }
  // Every message is answered, so the sender's promise never fails with "the message port closed".
  sendResponse({ ok: true });
  return false;
});

/** Every page a tab loads (a multi-step form) is filled again, and its questions read again. */
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status !== 'complete' && !info.url) return;
  void loaded.then(() => {
    const job = jobs.get(tabId);
    if (!job) return;
    job.loadedAt = Date.now();
    job.fillUntil = Date.now() + FILL_FOR_MS;
    Object.assign(job, freshStatus(), { askError: job.askError });
    void pump();
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void loaded.then(async () => {
    const job = jobs.get(tabId);
    if (job) {
      await forget(job);
      await note(`Tab closed — ${job.company}`);
    }
  });
});

/** The ChatGPT window closed by hand: those questions are asked again in a minute. */
chrome.windows.onRemoved.addListener((windowId) => {
  void loaded.then(async () => {
    const job = [...jobs.values()].find((j) => j.ask?.windowId === windowId);
    if (job) await askFailed(job, 'The ChatGPT window was closed.');
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'pump') void pump();
});

function schedule() {
  chrome.alarms.create('pump', { periodInMinutes: 0.5 });
}
chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
schedule();
void loaded.then(save).then(pump);
