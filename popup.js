const DEFAULTS = { apiUrl: 'https://www.romva.space' };
const $ = (id) => document.getElementById(id);
/** A message to the background worker; a failed send is not an error to show (the worker restarts on the next one). */
const send = (message) => chrome.runtime.sendMessage(message).catch(() => undefined);

async function settings() {
  const { settings: saved } = await chrome.storage.local.get('settings');
  return { ...DEFAULTS, ...(saved ?? {}) };
}

async function saveSettings(patch) {
  await chrome.storage.local.set({ settings: { ...(await settings()), ...patch } });
}

/** A call with the Romva token (no sign-in, no cookies). */
async function call(path) {
  const { apiUrl, token } = await settings();
  if (!token) throw Object.assign(new Error('no token'), { status: 0, noToken: true });
  const response = await fetch(`${apiUrl.replace(/\/+$/, '')}${path}`, {
    credentials: 'omit',
    headers: { authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw Object.assign(new Error(data?.error?.message || `${response.status}`), { status: response.status });
  }
  return response.json();
}

const CHATGPT_LOGIN = 'https://chatgpt.com/auth/login';

/** Whether this Chrome is signed in to chatgpt.com: 'in' (with the email), 'out', or 'unknown'. */
async function chatgptStatus() {
  try {
    const response = await fetch('https://chatgpt.com/api/auth/session', { credentials: 'include', cache: 'no-store' });
    if (!response.ok) return { state: 'unknown' };
    const session = await response.json();
    return session?.user ? { state: 'in', email: session.user.email } : { state: 'out' };
  } catch {
    return { state: 'unknown' };
  }
}

async function renderChatgpt() {
  const [status, { chatgptProblem }] = await Promise.all([chatgptStatus(), chrome.storage.local.get('chatgptProblem')]);
  const label = $('chatgpt');
  const button = $('chatgptSignIn');
  $('chatgptRow').hidden = false;
  if (status.state === 'in') {
    label.textContent = status.email ? `Signed in · ${status.email}` : 'Signed in';
    label.className = 'ok';
    button.textContent = 'Open ChatGPT';
    button.className = '';
    $('chatgptHelp').textContent = '';
  } else if (status.state === 'out') {
    label.textContent = 'Not signed in';
    label.className = 'err';
    button.textContent = 'Sign in to ChatGPT';
    button.className = 'primary';
    $('chatgptHelp').textContent = 'needed to answer the questions';
  } else {
    // chatgpt.com did not say (a "verify you are human" check): what the last chat found.
    label.textContent = !chatgptProblem ? 'Could not check' : /signed in/i.test(chatgptProblem) ? 'Not signed in (last chat)' : 'Last chat failed';
    label.title = chatgptProblem ?? '';
    label.className = chatgptProblem ? 'err' : 'muted';
    button.textContent = 'Sign in to ChatGPT';
    button.className = chatgptProblem ? 'primary' : '';
    $('chatgptHelp').textContent = 'opens chatgpt.com';
  }
}

const time = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function item(text, button) {
  const li = document.createElement('li');
  const row = document.createElement('div');
  row.className = 'job';
  const label = document.createElement('span');
  label.textContent = text;
  label.title = text;
  row.append(label);
  if (button) row.append(button);
  li.append(row);
  return li;
}

function smallButton(text, onClick) {
  const button = document.createElement('button');
  button.className = 'link';
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
}

async function focusTab(tabId) {
  try {
    const tab = await chrome.tabs.update(tabId, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
    return true;
  } catch {
    return false;
  }
}

async function render() {
  const current = await settings();
  $('apiUrl').value = current.apiUrl;
  $('token').value = current.token ?? '';

  const [command] = (await chrome.commands.getAll()).filter((c) => c.name === 'fill-form');
  $('shortcut').textContent = command?.shortcut || 'not set';
  $('shortcutHelp').hidden = Boolean(command?.shortcut);

  const { jobs = {} } = await chrome.storage.session.get('jobs');
  const { parked = {}, events = [] } = await chrome.storage.local.get(['parked', 'events']);

  const open = Object.values(jobs);
  $('openCount').textContent = open.length ? `${open.length} tab(s)` : '';
  $('open').replaceChildren(
    ...(open.length
      ? open.map((job) =>
          item(`${job.company} — ${job.role}${job.ask ? ' · asking ChatGPT' : ''}`, smallButton('Show', () => focusTab(job.tabId))),
        )
      : [item('Nothing. Press Apply on romva.space.')]),
  );

  const waiting = Object.values(parked).sort((a, b) => b.at - a.at);
  $('waitCount').textContent = waiting.length ? String(waiting.length) : '';
  $('waiting').replaceChildren(
    ...(waiting.length
      ? waiting.map((job) => {
          const actions = document.createElement('span');
          actions.style.display = 'flex';
          actions.style.gap = '8px';
          actions.append(
            smallButton('Open', async () => {
              if (!(await focusTab(job.tabId))) await chrome.tabs.create({ url: job.jobUrl });
            }),
            smallButton('Forget', async () => {
              await send({ type: 'forget-waiting', bidId: job.bidId });
              setTimeout(render, 300);
            }),
          );
          return item(`${job.company} — ${job.role}`, actions);
        })
      : [item('None.')]),
  );

  $('events').replaceChildren(
    ...events.map((event) => {
      const li = document.createElement('li');
      li.textContent = `${time(event.at)} ${event.text}`;
      if (event.kind === 'error') li.className = 'err';
      if (event.kind === 'warn') li.className = 'warn';
      return li;
    }),
  );

  try {
    const me = await call('/api/auth/me');
    const profile = me?.token?.profile?.name;
    const expiresAt = me?.token?.expiresAt ? new Date(me.token.expiresAt) : null;
    const daysLeft = expiresAt ? Math.ceil((expiresAt.getTime() - Date.now()) / 86_400_000) : null;
    $('account').textContent = profile ? `${profile}${me.token.label ? ` · ${me.token.label}` : ''}` : 'token works';
    $('account').className = daysLeft !== null && daysLeft <= 7 ? 'warn' : 'ok';
    $('account').title = expiresAt
      ? `Token expires ${expiresAt.toLocaleDateString()}${daysLeft <= 7 ? ` (in ${daysLeft} day(s)): ask the Super Admin for a new one` : ''}`
      : '';
    $('tokenHelp').hidden = true;
  } catch (error) {
    $('account').textContent = error.noToken
      ? 'No token: paste it below'
      : error.status === 401
        ? /expired/i.test(error.message)
          ? 'Token expired: paste a new one'
          : 'Token refused: revoked? Paste a new one'
        : 'Cannot reach romva.space';
    $('account').className = 'err';
    $('tokenHelp').hidden = false;
  }
}

/** The two tiles: what the Resume maker and Apply are doing (the dashboard has the rest). */
async function renderTiles() {
  const { maker = {} } = await chrome.storage.session.get('maker');
  const step = maker.label || (maker.step === 'letter' ? 'cover letter' : maker.step === 'draft' ? 'Step 1' : 'Resume');
  const resume = $('resumeTileState');
  if (maker.taskId) {
    const more = Object.keys(maker.tasks ?? {}).length - 1;
    resume.textContent = `#${maker.number ?? '?'} ${maker.company ?? ''} — ${step}${more > 0 ? ` (+${more} more)` : ''}`;
    resume.className = 'ok';
  } else if (maker.waiting && (maker.pausedUntil ?? 0) > Date.now()) {
    resume.textContent = `Waiting: ${maker.waiting}`;
    resume.className = 'warn';
  } else {
    resume.textContent = maker.last ? `Last: #${maker.last.number ?? '?'} ${maker.last.ok ? 'done' : 'failed'}` : 'Not working now';
    resume.className = '';
  }
  resume.title = resume.textContent;
  const { jobs = {} } = await chrome.storage.session.get('jobs');
  const { parked = {} } = await chrome.storage.local.get('parked');
  const open = Object.keys(jobs).length;
  const waiting = Object.keys(parked).length;
  const apply = $('applyTileState');
  apply.textContent = open || waiting ? [open ? `${open} filling` : '', waiting ? `${waiting} waiting` : ''].filter(Boolean).join(' · ') : 'Ready';
  apply.className = waiting ? 'warn' : open ? 'ok' : '';
}

const openDashboard = () => {
  chrome.runtime.openOptionsPage();
  window.close();
};
$('resumeTile').addEventListener('click', openDashboard);
$('applyTile').addEventListener('click', openDashboard);
$('openDashboard').addEventListener('click', openDashboard);

$('fillTab').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) await send({ type: 'fill-tab', tabId: tab.id });
  window.close();
});
$('chatgptSignIn').addEventListener('click', async () => {
  await chrome.tabs.create({ url: $('chatgpt').className === 'ok' ? 'https://chatgpt.com/' : CHATGPT_LOGIN });
  window.close();
});
$('openShortcuts').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));
$('token').addEventListener('change', async (event) => {
  await saveSettings({ token: event.target.value.trim() });
  await render();
});
$('apiUrl').addEventListener('change', async (event) => {
  await saveSettings({ apiUrl: event.target.value.trim() || DEFAULTS.apiUrl });
  await render();
});

void render();
void renderChatgpt();
void renderTiles();
