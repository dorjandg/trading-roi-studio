const translations = {
  "Në pritje": "Queued",
  "Në shqyrtim": "Under review",
  "Me përgjigje": "Answered",
  "Miratuar": "Approved",
  "Refuzuar": "Rejected",
  "Zgjidhur": "Resolved",
  "Problem teknik": "Technical issue",
  "Funksion i ri": "New feature",
  "Sugjerim": "Suggestion",
  "Pyetje pune": "Work question",
  "Kërkesa u regjistrua": "Request received",
  "Propozim i AI": "AI proposal",
  "Shqyrtim automatik": "Automatic review",
  "Dega dhe kërkesa e bashkimit": "Branch and pull request",
  "Kontrollet e GitHub": "GitHub checks",
  "Publikimi kërkon shqyrtim": "Release requires review",
  "Versioni i verifikuar": "Verified release",
  "Rikthimi u kërkua": "Rollback requested",
  "Versioni u rikthye": "Version restored",
  "Gabim përpunimi": "Processing error",
  "Konfigurimi u ndryshua": "Settings changed",
  "Miratuar nga pronari": "Approved by owner",
  "Refuzuar nga pronari": "Rejected by owner",
  "Rishikuar nga pronari": "Revised by owner",
  "Zgjidhur nga pronari": "Resolved by owner",
  "Hyr përsëri me llogarinë e stafit.": "Sign in again with your staff account.",
  "Shërbimi është përkohësisht i padisponueshëm.": "Service temporarily unavailable.",
  "Kontrollo lidhjen ose hyr përsëri te portali i stafit.": "Check your connection or sign in again.",
  "Zgjidh një imazh PNG, JPEG ose WebP deri në 20 MB.": "Choose a PNG, JPEG or WebP image up to 20 MB.",
  "Pamja e ekranit nuk mund të lexohet.": "Cannot read screenshot.",
  "Pamja e ekranit është shumë e madhe.": "Screenshot is too large.",
  "Ende nuk ka veprime.": "No activity yet.",
  "Duke ngarkuar…": "Loading…",
  "Veprimet": "Activity",
  "Shënimi ose propozimi i rishikuar": "Note or revised proposal",
  "Mirato propozimin": "Approve proposal",
  "Refuzo": "Reject",
  "Ndrysho propozimin": "Revise proposal",
  "Mbylle me përgjigje": "Resolve with reply",
  "Vendimi u ruajt.": "Decision saved.",
  "Hap pamjen e ekranit": "Open screenshot",
  "Ende nuk ka kërkesa.": "No requests yet.",
  "Rifillo përpunimin": "Resume processing",
  "Ndalo përpunimin": "Pause processing",
  "Sot (UTC) · ": "Today (UTC) · ",
  " thirrje · ": " calls · ",
  " USD të rezervuara · ": " USD reserved · ",
  " USD kosto e vlerësuar": " USD estimated cost",
  "Konfigurimi u ruajt.": "Settings saved.",
  "Të ndalet përpunimi dhe të rikthehet versioni ": "Pause processing and restore version ",
  "Rikthimi u kërkua. Kontrollo rezultatin te veprimet.": "Rollback requested. Check activity for the result.",
  "Paneli i pronarit": "Owner dashboard",
  "Të gjitha kërkesat": "All requests",
  "Udhëzimet nuk u ngarkuan. Mund ta raportosh si problem teknik.": "Help could not load. You can report a technical issue.",
  "Mbështetja · GLAM Staff": "Support · GLAM Staff",
  "GLAM, katalogu i stafit": "GLAM, staff catalog",
  "Portali i stafit": "Staff portal",
  "Katalogu": "Catalog",
  "Kërkesat e mia": "My requests",
  "Mbështetja e stafit": "Staff support",
  "Kërkesë e re": "New request",
  "Lloji": "Type",
  "Tema": "Topic",
  "Tjetër": "Other",
  "Udhëzimet e shpejta": "Quick help",
  "Ngarkimi i fotove": "Photo uploads",
  "Publikimi i produkteve": "Product publishing",
  "Koleksionet dhe sfondi": "Collections and wallpaper",
  "Titulli": "Title",
  "Përshkrimi": "Description",
  "Pamje ekrani (opsionale)": "Screenshot (optional)",
  "Fshih të dhënat personale dhe fjalëkalimet para dërgimit.": "Hide personal information and passwords before submitting.",
  "Dërgo kërkesën": "Submit request",
  "Kontrollet e pronarit": "Owner controls",
  "Kufiri ditor i rezervuar (USD)": "Daily reserved limit (USD)",
  "Kufiri 0 USD çaktivizon thirrjet me pagesë. Aktivizimi kërkon gjithashtu konfigurimin e ofruesit në Cloudflare.": "A USD 0 limit disables paid calls. Enabling also requires provider configuration in Cloudflare.",
  "Ruaj kufirin": "Save limit",
  "Veprimet dhe gabimet": "Activity and errors",
  "Rikthimi i versionit": "Release rollback",
  "Ndalo dhe rikthe versionin e mëparshëm": "Pause and restore previous release",
  "Hap versionet në Cloudflare": "Open Cloudflare deployments",
  "Rifresko": "Refresh",
  "Më parë": "Previous",
  "Më pas": "Next"
};
let language = 'sq';
try { if (localStorage.getItem('glam-support-language') === 'en') language = 'en'; } catch {}
const tr = value => language === 'en' && Object.hasOwn(translations, value) ? translations[value] : value;
const reverseTranslations = new Map(Object.entries(translations).map(([sq,en]) => [en,sq]));
function localize(value) {
  const trimmed = value.trim();
  const source = reverseTranslations.get(trimmed) || trimmed;
  return Object.hasOwn(translations, source) ? value.replace(trimmed, tr(source)) : value;
}
function applyLanguage() {
  document.documentElement.lang = language;
  document.title = localize(document.title);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement?.closest('.request-text,.reply,textarea,script,style,#requests summary,#global-events,#quick-help ul')) continue;
    const next = localize(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
  }
  for (const node of document.querySelectorAll('[aria-label]')) node.setAttribute('aria-label', localize(node.getAttribute('aria-label')));
}
const picker = document.getElementById('support-language');
picker.value = language;
applyLanguage();
picker.addEventListener('change', () => {
  if (!['en','sq'].includes(picker.value)) return;
  language = picker.value;
  try { localStorage.setItem('glam-support-language', language); } catch {}
  applyLanguage();
  for (const key of Object.keys(labels)) labels[key] = localize(labels[key]);
  formatter = new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'sq-AL', { dateStyle: 'medium', timeStyle: 'short' });
  for (const meta of document.querySelectorAll('#requests .meta')) {
    const parts = meta.textContent.split(' · ');
    for (let i = 0; i < Math.min(2, parts.length); i++) parts[i] = localize(parts[i]);
    meta.textContent = parts.join(' · ');
  }
  if (settings) byID('pause').textContent = settings.paused ? tr("Rifillo përpunimin") : tr("Ndalo përpunimin");
  const quick = byID('quick-help');
  if (quick.open) quick.dispatchEvent(new Event('toggle'));
});
const owner = new URL(location.href).searchParams.get('owner') === '1';
const endpoint = '/staff/api/support' + (owner ? '-owner' : '');
const byID = id => document.getElementById(id);
const notice = byID('notice');
const labels = {
  queued: tr("Në pritje"), review: tr("Në shqyrtim"), answered: tr("Me përgjigje"), approved: tr("Miratuar"),
  rejected: tr("Refuzuar"), resolved: tr("Zgjidhur"),
  issue: tr("Problem teknik"), feature: tr("Funksion i ri"), suggestion: tr("Sugjerim"), question: tr("Pyetje pune"),
  received: tr("Kërkesa u regjistrua"), ai_proposal: tr("Propozim i AI"), automatic_triage: tr("Shqyrtim automatik"),
  release_pr: tr("Dega dhe kërkesa e bashkimit"), release_tests: tr("Kontrollet e GitHub"),
  release_error: tr("Publikimi kërkon shqyrtim"), deployed: tr("Versioni i verifikuar"),
  rollback_queued: tr("Rikthimi u kërkua"), rolled_back: tr("Versioni u rikthye"),
  processor_error: tr("Gabim përpunimi"), settings: tr("Konfigurimi u ndryshua"),
  owner_approve: tr("Miratuar nga pronari"), owner_reject: tr("Refuzuar nga pronari"),
  owner_revise: tr("Rishikuar nga pronari"), owner_resolve: tr("Zgjidhur nga pronari")
};
let page = 0;
let settings;
let pending;
let rollback;
let followUpdates = false;
let refreshVersion = 0;
let formatter = new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'sq-AL', { dateStyle: 'medium', timeStyle: 'short' });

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
    throw Error(tr("Hyr përsëri me llogarinë e stafit."));
  }
  const result = await response.json();
  if (!response.ok) throw Error(result.error || tr("Shërbimi është përkohësisht i padisponueshëm."));
  return result;
}

function errorMessage(error) {
  return error instanceof TypeError ? tr("Kontrollo lidhjen ose hyr përsëri te portali i stafit.") : error.message;
}

async function encode(file) {
  if (!file?.size) return null;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
    throw Error(tr("Zgjidh një imazh PNG, JPEG ose WebP deri në 20 MB."));
  }
  const image = await createImageBitmap(file).catch(() => { throw Error(tr("Pamja e ekranit nuk mund të lexohet.")); });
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
    throw Error(tr("Pamja e ekranit është shumë e madhe."));
  } finally {
    image.close();
  }
}

function events(list, target) {
  target.replaceChildren(...list.map(event => element('li',
    formatter.format(event.created) + ' · ' + (labels[event.kind] || event.kind) + (event.detail ? ' · ' + event.detail : ''))));
  if (!list.length) target.append(element('li', tr("Ende nuk ka veprime.")));
}

function ownerActions(ticket, details) {
  const timeline = document.createElement('ol');
  timeline.append(element('li', tr("Duke ngarkuar…")));
  details.append(element('h3', tr("Veprimet")), timeline);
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
  const label = element('label', tr("Shënimi ose propozimi i rishikuar"));
  const input = document.createElement('textarea');
  input.required = true;
  input.maxLength = 2500;
  input.defaultValue = ticket.proposal ?? '';
  label.append(input);
  form.append(label);
  const buttons = element('div', '', 'actions');
  for (const [value, text] of Object.entries({ approve: tr("Mirato propozimin"), reject: tr("Refuzo"), revise: tr("Ndrysho propozimin"), resolve: tr("Mbylle me përgjigje") })) {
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
      await load(tr("Vendimi u ruajt."));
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
    const link = element('a', tr("Hap pamjen e ekranit"));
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
  if (!data.requests.length) container.append(element('p', tr("Ende nuk ka kërkesa."), 'hint'));
  byID('pagination').hidden = page === 0 && !data.hasMore;
  byID('previous').disabled = page === 0;
  byID('next').disabled = !data.hasMore;
  if (owner) {
    settings = data.settings;
    rollback = data.rollback;
    byID('rollback').hidden = !rollback;
    const budget = byID('settings').elements.budget;
    budget.defaultValue = settings.daily_micros / 1_000_000;
    budget.value = budget.defaultValue;
    byID('pause').textContent = settings.paused ? tr("Rifillo përpunimin") : tr("Ndalo përpunimin");
    byID('usage').textContent = tr("Sot (UTC) · ") + data.usage.calls + tr(" thirrje · ") +
      (data.usage.reserved_micros / 1_000_000).toFixed(2) + tr(" USD të rezervuara · ") +
      (data.usage.estimated_micros / 1_000_000).toFixed(4) + tr(" USD kosto e vlerësuar");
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
    await load(tr("Konfigurimi u ruajt."));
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
  if (!rollback || !window.confirm(tr("Të ndalet përpunimi dhe të rikthehet versioni ") + rollback.previous_id + '?')) return;
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await api(endpoint, { action: 'rollback', id: rollback.request_id, revision: settings.revision });
    await load(tr("Rikthimi u kërkua. Kontrollo rezultatin te veprimet."));
  } catch (error) {
    notice.textContent = errorMessage(error);
  } finally {
    button.disabled = false;
  }
};

if (owner) {
  byID('title').textContent = tr("Paneli i pronarit");
  byID('history-title').textContent = tr("Të gjitha kërkesat");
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
      target.replaceChildren(...Object.entries(entries).map(([key, value]) => element('li', language === 'en' ? ({
      upload: 'Open the product in the catalog, select photos and save. If upload fails, keep the page open and submit a request with the approximate time and a screenshot.',
      publication: 'Open the product, check its details and photos, then use Publish to display it on the public website.',
      pos: 'Check sizes and POS Plus codes before saving. Report missing codes with the product name and size.',
      collection: 'Open Collections, select a collection, upload the Collection wallpaper and press Save & Publish.',
      help: 'Reopen the support page and try opening Quick help again.'
    }[key] || value) : value)));
    } catch {
      target.replaceChildren(element('li', tr("Udhëzimet nuk u ngarkuan. Mund ta raportosh si problem teknik.")));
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
