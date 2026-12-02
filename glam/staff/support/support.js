const owner = new URL(location.href).searchParams.get('owner') === '1';
const endpoint = '/staff/api/support' + (owner ? '-owner' : '');
const byID = id => document.getElementById(id);
const notice = byID('notice');
const labels = {
  queued: 'Në pritje', review: 'Në shqyrtim', answered: 'Me përgjigje', approved: 'Miratuar',
  rejected: 'Refuzuar', resolved: 'Zgjidhur',
  issue: 'Problem teknik', feature: 'Funksion i ri', suggestion: 'Sugjerim', question: 'Pyetje pune',
  received: 'Kërkesa u regjistrua', ai_proposal: 'Propozim i AI', automatic_triage: 'Shqyrtim automatik',
  release_pr: 'Dega dhe kërkesa e bashkimit', release_tests: 'Kontrollet e GitHub',
  release_error: 'Publikimi kërkon shqyrtim', deployed: 'Versioni i verifikuar',
  rollback_queued: 'Rikthimi u kërkua', rolled_back: 'Versioni u rikthye',
  processor_error: 'Gabim përpunimi', settings: 'Konfigurimi u ndryshua',
  owner_approve: 'Miratuar nga pronari', owner_reject: 'Refuzuar nga pronari',
  owner_revise: 'Rishikuar nga pronari', owner_resolve: 'Zgjidhur nga pronari'
};
let page = 0;
let settings;
let pending;
let rollback;
let followUpdates = false;
let refreshVersion = 0;
const formatter = new Intl.DateTimeFormat('sq-AL', { dateStyle: 'medium', timeStyle: 'short' });

function element(tag, text, className) {
  const child = document.createElement(tag);
  child.textContent = text;
  if (className) child.className = className;
  return child;
}

async function api(url, body) {
  const options = { cache: 'no-store', redirect: 'error', credentials: 'same-origin' };
  if (body) Object.assign(options, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
  const response = await fetch(url, options);
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw Error('Hyr përsëri me llogarinë e stafit.');
  }
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Shërbimi është përkohësisht i padisponueshëm.');
  return result;
}

function errorMessage(error) {
  return error instanceof TypeError ? 'Kontrollo lidhjen ose hyr përsëri te portali i stafit.' : error.message;
}

async function encode(file) {
  if (!file?.size) return null;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
    throw Error('Zgjidh një imazh PNG, JPEG ose WebP deri në 20 MB.');
  }
  const image = await createImageBitmap(file).catch(() => { throw Error('Pamja e ekranit nuk mund të lexohet.'); });
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.84, 0.65, 0.42]) {
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.startsWith('data:image/jpeg;base64,') && url.length < 1_398_104) {
        return { mime: 'image/jpeg', encoded: url.slice(url.indexOf(',') + 1) };
      }
    }
    throw Error('Pamja e ekranit është shumë e madhe.');
  } finally {
    image.close();
  }
}

function events(list, target) {
  target.replaceChildren(...list.map(event => element('li',
    formatter.format(event.created) + ' · ' + (labels[event.kind] || event.kind) + (event.detail ? ' · ' + event.detail : ''))));
  if (!list.length) target.append(element('li', 'Ende nuk ka veprime.'));
}

function ownerActions(ticket, details) {
  const timeline = document.createElement('ol');
  timeline.append(element('li', 'Duke ngarkuar…'));
  details.append(element('h3', 'Veprimet'), timeline);
  details.addEventListener('toggle', async () => {
    if (!details.open) return;
    try {
      const info = await api(endpoint + '?id=' + ticket.id);
      events(info.events, timeline);
    } catch (error) {
      timeline.replaceChildren(element('li', errorMessage(error)));
    }
  });
  if (ticket.proposal) details.append(element('p', ticket.proposal, 'reply'));
  if (!['review', 'approved', 'answered'].includes(ticket.state)) return;
  const form = document.createElement('form');
  const label = element('label', 'Shënimi ose propozimi i rishikuar');
  const input = document.createElement('textarea');
  input.required = true;
  input.maxLength = 2500;
  input.value = ticket.proposal ?? '';
  label.append(input);
  form.append(label);
  const buttons = element('div', '', 'actions');
  for (const [value, text] of Object.entries({ approve: 'Mirato propozimin', reject: 'Refuzo', revise: 'Ndrysho propozimin', resolve: 'Mbylle me përgjigje' })) {
    const button = element('button', text);
    button.value = value;
    button.type = 'submit';
    buttons.append(button);
  }
  form.append(buttons);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const controls = [...buttons.children];
    controls.forEach(button => { button.disabled = true; });
    try {
      await api(endpoint, { action: event.submitter.value, id: ticket.id, revision: ticket.revision, text: input.value });
      await load('Vendimi u ruajt.');
    } catch (error) {
      notice.textContent = errorMessage(error);
    } finally {
      controls.forEach(button => { button.disabled = false; });
    }
  });
  details.append(form);
}

function card(ticket) {
  const details = document.createElement('details');
  details.dataset.id = ticket.id;
  const summary = element('summary', ticket.subject);
  summary.append(element('span', [labels[ticket.state], labels[ticket.kind], formatter.format(ticket.updated),
    ticket.actor].filter(Boolean).join(' · '), 'meta'));
  details.append(summary, element('p', ticket.message, 'request-text'), element('p', ticket.reply ?? '', 'reply'));
  if (ticket.screenshot) {
    const link = element('a', 'Hap pamjen e ekranit');
    link.href = endpoint + '?id=' + ticket.id + '&screenshot=1';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    details.append(link);
  }
  if (owner) ownerActions(ticket, details);
  return details;
}

async function load(message = '') {
  const version = ++refreshVersion;
  const data = await api(endpoint + '?page=' + page);
  if (version !== refreshVersion) return;
  followUpdates = data.requests.some(ticket => ['queued', 'review', 'approved'].includes(ticket.state));
  const container = byID('requests');
  const opened = new Set([...container.querySelectorAll('details[open]')].map(node => node.dataset.id));
  container.replaceChildren(...data.requests.map(ticket => {
    const view = card(ticket);
    view.open = opened.has(ticket.id);
    return view;
  }));
  if (!data.requests.length) container.append(element('p', 'Ende nuk ka kërkesa.', 'hint'));
  byID('pagination').hidden = page === 0 && !data.hasMore;
  byID('previous').disabled = page === 0;
  byID('next').disabled = !data.hasMore;
  if (owner) {
    settings = data.settings;
    rollback = data.rollback;
    byID('rollback').hidden = !rollback;
    byID('settings').elements.budget.value = settings.daily_micros / 1_000_000;
    byID('pause').textContent = settings.paused ? 'Rifillo përpunimin' : 'Ndalo përpunimin';
    byID('usage').textContent = 'Sot (UTC) · ' + data.usage.calls + ' thirrje · ' +
      (data.usage.reserved_micros / 1_000_000).toFixed(2) + ' USD të rezervuara · ' +
      (data.usage.estimated_micros / 1_000_000).toFixed(4) + ' USD kosto e vlerësuar';
    events(data.events, byID('global-events'));
  }
  notice.textContent = message;
  byID('workspace').hidden = false;
}

async function refresh(delta = 0) {
  const previous = page;
  page += delta;
  try { await load(); } catch (error) {
    page = previous;
    notice.textContent = errorMessage(error);
  }
}
byID('refresh').onclick = () => refresh();
byID('previous').onclick = () => refresh(-1);
byID('next').onclick = () => refresh(1);

const staffForm = byID('new-request');
staffForm.addEventListener('input', () => { pending = null; });
staffForm.addEventListener('submit', async event => {
  event.preventDefault();
  const values = new FormData(staffForm);
  const controls = [...staffForm.elements];
  controls.forEach(control => { control.disabled = true; });
  try {
    pending ??= {
      submission: crypto.randomUUID(), kind: values.get('kind'), topic: values.get('topic'),
      subject: values.get('subject'), message: values.get('message'), screenshot: await encode(values.get('screenshot'))
    };
    const result = await api(endpoint, pending);
    staffForm.reset();
    pending = null;
    page = 0;
    notice.textContent = result.reply;
    try { await load(result.reply); } catch { /* Confirmation survives a failed history refresh. */ }
  } catch (error) {
    notice.textContent = errorMessage(error);
  } finally {
    controls.forEach(control => { control.disabled = false; });
  }
});

const settingsForm = byID('settings');
async function saveSettings(paused, dailyMicros) {
  const controls = [...settingsForm.elements];
  controls.forEach(control => { control.disabled = true; });
  try {
    await api(endpoint, { action: 'settings', paused, dailyMicros, revision: settings.revision });
    await load('Konfigurimi u ruajt.');
  } catch (error) {
    notice.textContent = errorMessage(error);
  } finally {
    controls.forEach(control => { control.disabled = false; });
  }
}
settingsForm.onsubmit = event => {
  event.preventDefault();
  saveSettings(Boolean(settings.paused), Math.round(Number(settingsForm.elements.budget.value) * 1_000_000));
};
byID('pause').onclick = () => saveSettings(!settings.paused, settings.daily_micros);
byID('rollback').onclick = async event => {
  if (!rollback || !window.confirm('Të ndalet përpunimi dhe të rikthehet versioni ' + rollback.previous_id + '?')) return;
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await api(endpoint, { action: 'rollback', id: rollback.request_id, revision: settings.revision });
    await load('Rikthimi u kërkua. Kontrollo rezultatin te veprimet.');
  } catch (error) {
    notice.textContent = errorMessage(error);
  } finally {
    button.disabled = false;
  }
};

if (owner) {
  byID('title').textContent = 'Paneli i pronarit';
  byID('history-title').textContent = 'Të gjitha kërkesat';
  byID('staff-link').hidden = false;
  byID('owner-tools').hidden = false;
} else {
  staffForm.hidden = false;
  const quick = byID('quick-help');
  quick.addEventListener('toggle', async () => {
    if (!quick.open) return;
    const target = quick.querySelector('ul');
    try {
      const entries = await api('/staff/support/quick-help.json');
      target.replaceChildren(...Object.values(entries).map(value => element('li', value)));
    } catch {
      target.replaceChildren(element('li', 'Udhëzimet nuk u ngarkuan. Mund ta raportosh si problem teknik.'));
    }
  });
  api(endpoint + '?role=1').then(data => { byID('owner-link').hidden = !data.owner; }).catch(() => {});
}
refresh();
if (!owner) {
  const refreshUnread = () => {
    if (!followUpdates || document.hidden || byID('requests').contains(document.activeElement)) return;
    load(notice.textContent).catch(() => {});
  };
  setInterval(refreshUnread, 20_000);
  document.addEventListener('visibilitychange', refreshUnread);
}
