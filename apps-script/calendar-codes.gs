/**
 * @OnlyCurrentDoc
 *
 * French Market calendar: recovery codes, vendors' sales details, and Ask AI.
 *
 * Lives inside the Google Sheet "French Market vendor check-ins (Responses)" (Extensions → Apps Script),
 * deployed as a web app: Deploy → New deployment → Web app, Execute as: Me, Who has access: Anyone.
 * The calendar sends it small requests (POST, JSON in the body) and gets JSON back.
 *
 * What it keeps, in two tabs it makes the first time they're needed (neither is published):
 *   "Codes"   – a fingerprint of each recovery code (never the code itself), the vendor's anonymous ID,
 *               when the code was made and last used. A vendor has one code; a new one replaces the old.
 *   "Details" – each vendor's sales details (busy and slow bands, the week compared with Saturday, who
 *               buys), one row each time they save, so the latest row is current and earlier rows show
 *               what applied to earlier answers.
 *   "Questions" – Ask AI: each question, its answer, the model, the tokens it used, and whether it was answered. Its last
 *               column: the FAQ it turned out to be, or an idea for a new one.
 *   "FAQs"    – how often each of the FAQ's has been asked, by its code. An x in the last column takes one off the list.
 * It reads "Form Responses 1" to bring a vendor's answers back when they enter their code on a new phone.
 *
 * Requests ({"action": ...}):
 *   claim   {code, vendorId}    → {ok} or {ok:false, taken:true}
 *   restore {code}              → {ok, found, vendorId, answers, details}
 *   details {vendorId, details} → {ok}
 *   ask     {vendorId, question, context} → {ok, day, answer}, or {ok:false, limit:true, question, answer} (already
 *           asked today), {ok:false, busy:true} (the day's total is used up), {ok:false, off:true} (no API key yet).
 *           With faq: 1, a question that is one of the FAQ's in other words comes back as {ok, faq: its code} instead, for
 *           the calendar to answer by itself (assets/faq.js), and doesn't count as the vendor's question of the day
 *   faq     {}                  → {ok, asked: {code: times}, hide: [codes]}
 *   asked   {code, question}    → {ok}: one of the FAQ's was asked (each phone sends it once a day per question, with no ID)
 *   ping                        → {ok}
 *
 * Security (2026-12-24): a vendor ID must look like the calendar's own (letters, digits, - and _), so nothing sent here can
 * start a formula in the Sheet, and sales details keep only the numbers and choices the calendar itself saves.
 *
 * Ask AI (Adam, 2026-11-30): one question per vendor per day (Central time), answered by Claude through Anthropic's
 * API with Adam's key. Script properties (Project Settings → Script properties):
 *   ANTHROPIC_API_KEY  the key from the Claude Console (required; never put it in the calendar's own files)
 *   ASK_MODEL          optional; claude-haiku-5-5 unless set (claude-sonnet-5-5 gives fuller answers, at about 20× the cost)
 *   ASK_DAILY_CENTS    optional; what all vendors' questions may cost in a day, 50 cents unless set (ASK_DAILY_CAP isn't used any more)
 *   ANTHROPIC_WORKSPACE_ID  only if the Console says the key needs one
 * A failed answer (the service busy, the credit used up) isn't counted, so the vendor can try again.
 *
 * The FAQ's (Adam, 2026-12-28): before a question goes to Claude with the vendor's calendar, a much smaller request, with the
 * question and the list of FAQ's only (ask/faq.md on the site), asks whether it's one of them: about a hundredth of a cent.
 *
 * After adding the key, run checkAskSetup once from the editor (it asks Google's permission to reach the API).
 */
const RESPONSES = 'Form Responses 1';
const CODES = 'Codes';
const DETAILS = 'Details';
const SALT = 'french-market-calendar';
const MAX_MISSES = 60; // wrong codes allowed within ten minutes, from everyone together, before restores pause
const QUESTIONS = 'Questions';
const FAQS = 'FAQs';
const FAQ_CODE = /^[a-z]{3,10}:[a-z]{3,8}(-[a-z]{4,8})?(:[a-z0-9]{1,12})?$/; // busiest:next-month:1
const ASK = {
  model: 'claude-haiku-5-5',
  dailyCents: 50, // what a day may cost, worked out from the tokens in the Questions tab (Adam: 20 on 2026-11-30, 50 since 2026-12-30)
  dailyMost: 400, // questions a day in any case
  cents: [0.00001, 0.00005], // Claude Haiku 5.5: cents for each token read and each token written ($0.10 and $0.50 a million)
  apiVersion: '2026-10-21',
  briefingUrl: 'https://namebracelets.github.io/Calendar-/ask/briefing.md', // what Claude is told about the app and market
  testBriefingUrl: 'https://namebracelets.github.io/Calendar-/test-files/briefing.md', // the same for the test copy (/Calendar-/test), whose questions come under IDs starting with "test-" (2026-12-26)
  sortingUrl: 'https://namebracelets.github.io/Calendar-/ask/faq.md', // the FAQ's codes, and how to tell which one a question is
  testSortingUrl: 'https://namebracelets.github.io/Calendar-/test-files/faq.md',
  sortModel: 'claude-haiku-5-5',
  maxSorted: 10, // questions a day per vendor that may turn out to be FAQ's; after that, they're answered as any other
  maxQuestion: 300, // characters
  maxContext: 60000, // characters of the vendor's calendar sent with the question: their next two weeks, estimates to the end of next month, the events, and the past the question is about (28,000 until 2026-12-26, before the past came along)
};

function doPost(e) {
  let p = {};
  try { p = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { p = {}; }
  return reply_(route_(p));
}

function doGet(e) {
  return reply_(route_({ action: 'ping' })); // requests carrying a code must use POST
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function route_(p) {
  // Ask AI waits on Claude for a few seconds, so it takes the lock only briefly, and codes aren't held up meanwhile
  if (String(p.action || '') === 'ask') {
    try { return ask_(p); } catch (err) { return { ok: false, error: String((err && err.message) || err) }; }
  }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    switch (String(p.action || '')) {
      case 'claim': return claim_(p);
      case 'restore': return restore_(p);
      case 'details': return details_(p);
      case 'faq': return faq_();
      case 'asked': return asked_(p);
      case 'ping': return { ok: true };
      default: return { ok: false, error: 'unknown action' };
    }
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  } finally {
    try { lock.releaseLock(); } catch (err) { /* not held */ }
  }
}

// ---------------------------------------------------------------- codes

function norm_(code) { return String(code == null ? '' : code).trim().toLowerCase().replace(/\s+/g, ' '); }

function fingerprint_(code) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, SALT + '|' + norm_(code), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function tab_(name, header) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sh = book.getSheetByName(name);
  if (!sh) { sh = book.insertSheet(name); sh.appendRow(header); sh.setFrozenRows(1); }
  return sh;
}

function codesTab_() { return tab_(CODES, ['Code fingerprint', 'Vendor ID', 'Created', 'Last used']); }

function rows_(sh) {
  const n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, sh.getLastColumn()).getValues();
}

function findCode_(fp) {
  const rows = rows_(codesTab_());
  for (let i = 0; i < rows.length; i++) if (rows[i][0] === fp) return { row: i + 2, vendorId: String(rows[i][1]) };
  return null;
}

// The calendar's own anonymous IDs: letters, digits, - and _ only (a cell starting with = would be read as a formula)
function vendor_(p) { const v = String(p.vendorId || ''); return /^[\w-]{6,80}$/.test(v) && !/^[-+=@]/.test(v) ? v : ''; }

function claim_(p) {
  const vid = vendor_(p);
  if (!norm_(p.code) || !vid) return { ok: false, error: 'missing code or vendor' };
  const fp = fingerprint_(p.code);
  const hit = findCode_(fp);
  const sh = codesTab_();
  if (hit && hit.vendorId !== vid) return { ok: false, taken: true };
  if (hit) { sh.getRange(hit.row, 4).setValue(new Date()); return { ok: true }; }
  const rows = rows_(sh);
  for (let i = rows.length - 1; i >= 0; i--) if (String(rows[i][1]) === vid) sh.deleteRow(i + 2); // one code per vendor
  sh.appendRow([fp, vid, new Date(), new Date()]);
  return { ok: true };
}

function restore_(p) {
  if (!norm_(p.code)) return { ok: false, error: 'empty code' };
  const cache = CacheService.getScriptCache();
  const misses = Number(cache.get('misses') || 0);
  if (misses >= MAX_MISSES) return { ok: false, busy: true };
  const hit = findCode_(fingerprint_(p.code));
  if (!hit) { cache.put('misses', String(misses + 1), 600); return { ok: true, found: false }; }
  codesTab_().getRange(hit.row, 4).setValue(new Date());
  return { ok: true, found: true, vendorId: hit.vendorId, answers: answersFor_(hit.vendorId), details: detailsFor_(hit.vendorId) };
}

// ---------------------------------------------------------------- answers and details

function answersFor_(vid) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(RESPONSES);
  if (!sh) return [];
  const latest = {};
  rows_(sh).forEach(function (r) {
    if (String(r[1]) !== vid) return;
    const at = r[0] instanceof Date ? r[0] : new Date(r[0]);
    const date = dateText_(r[2]);
    if (!date || isNaN(at.getTime())) return;
    if (latest[date] && latest[date].t >= at.getTime()) return; // the latest answer for a day wins
    latest[date] = { t: at.getTime(), a: {
      vendorId: vid, date: date, answer: String(r[3]), weekday: String(r[4]), month: String(r[5]),
      timing: String(r[6]), version: versionText_(r[7]), at: at.toISOString() } };
  });
  return Object.keys(latest).sort().map(function (k) { return latest[k].a; });
}

function dateText_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'America/Chicago', 'yyyy-MM-dd');
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(v == null ? '' : v).trim());
  return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : '';
}

// The Sheet turns "2026.10" into the number 2026.1; give it back as written
function versionText_(v) { return typeof v === 'number' ? v.toFixed(2) : String(v == null ? '' : v); }

function details_(p) {
  const vid = vendor_(p);
  if (!vid || p.details == null) return { ok: false, error: 'missing details' };
  const raw = typeof p.details === 'string' ? p.details : JSON.stringify(p.details);
  if (raw.length > 4000) return { ok: false, error: 'too long' };
  const clean = cleanDetails_(JSON.parse(raw)); // only what the calendar itself saves (the app checks again when it restores)
  if (!clean) return { ok: false, error: 'not sales details' };
  tab_(DETAILS, ['Saved', 'Vendor ID', 'Details']).appendRow([new Date(), vid, JSON.stringify(clean)]);
  return { ok: true };
}

// The same rules as the calendar's setup: numbers within its limits, the groups it knows, yes/no boxes
const BUYERS = { gender: ['women', 'men'], reach: ['out', 'regional', 'local'], age: ['adults', 'retirees', 'young', 'families', 'teens'] };
function numIn_(v, lo, hi) { const n = Number(v); return (typeof v === 'number' || (typeof v === 'string' && /^\d{1,3}(\.\d+)?$/.test(v))) && n >= lo && n <= hi ? n : null; }
function cleanDetails_(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const out = { given: {} }, b = d.bands || {};
  const normal = numIn_(b.normal, 1, 50), busy = numIn_(b.busy, 2, 300), slow = numIn_(b.slow, 2, 99);
  if (normal !== null && busy !== null && slow !== null && busy > normal && slow > normal) out.bands = { normal: normal, busy: busy, slow: slow };
  if (Array.isArray(d.week) && d.week.length === 7 && d.week.every(function (v) { return numIn_(v, 0, 500) !== null; })) out.week = d.week.map(Number);
  if (Array.isArray(d.off) && d.off.length === 7) out.off = d.off.map(function (v) { return v === true; });
  Object.keys(BUYERS).forEach(function (g) {
    const v = d.buyers && d.buyers[g], known = BUYERS[g];
    const fits = v === 'equal' || (Array.isArray(v) && v.length === known.length && known.every(function (k) { return v.indexOf(k) >= 0; }));
    if (fits) { out.buyers = out.buyers || {}; out.buyers[g] = v; }
  });
  ['bands', 'week', 'buyers'].forEach(function (k) { if (d.given && d.given[k] === true) out.given[k] = true; });
  if (typeof d.saved === 'string' && !isNaN(Date.parse(d.saved))) out.saved = new Date(d.saved).toISOString();
  return out;
}

function detailsFor_(vid) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(DETAILS);
  if (!sh) return null;
  const rows = rows_(sh);
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][1]) !== vid) continue;
    try { return cleanDetails_(JSON.parse(rows[i][2])); } catch (err) { return null; }
  }
  return null;
}

// ---------------------------------------------------------------- Ask AI

function prop_(name, fallback) {
  const v = PropertiesService.getScriptProperties().getProperty(name);
  return v == null || v === '' ? fallback : v;
}

function today_() { return Utilities.formatDate(new Date(), 'America/Chicago', 'yyyy-MM-dd'); }

// Text a vendor or Claude wrote, kept as text: a leading = + - @ would otherwise make the Sheet read it as a formula
function cellText_(s) { s = String(s == null ? '' : s); return /^[=+\-@']/.test(s) ? "'" + s : s; }

function questionsTab_() {
  return tab_(QUESTIONS, ['Asked', 'Vendor ID', 'Day', 'Question', 'Answer', 'Model', 'Input tokens', 'Output tokens', 'Status', 'FAQ']);
}

// The last n questions (enough to hold all of today's), oldest first
function recentQuestions_(sh, n) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const count = Math.min(n, last - 1), start = last - count + 1;
  return sh.getRange(start, 1, count, 9).getValues().map(function (r, i) {
    return { row: start + i, at: r[0], vendorId: String(r[1]), day: dateText_(r[2]), question: String(r[3]), answer: String(r[4]), status: String(r[8]),
      cents: (Number(r[6]) || 0) * ASK.cents[0] + (Number(r[7]) || 0) * ASK.cents[1] };
  });
}

function ask_(p) {
  const key = prop_('ANTHROPIC_API_KEY', '');
  if (!key) return { ok: false, off: true };
  const vid = String(p.vendorId || '');
  if (!/^[\w-]{6,80}$/.test(vid)) return { ok: false, error: 'vendor' };
  const q = String(p.question || '').replace(/\s+/g, ' ').trim();
  if (q.length < 3) return { ok: false, error: 'short' };
  if (q.length > ASK.maxQuestion) return { ok: false, error: 'long' };
  let context = String(p.context || '');
  if (context.length > ASK.maxContext) context = context.slice(0, Math.max(context.lastIndexOf('\n', ASK.maxContext), 0) || ASK.maxContext); // cut at a line
  const day = today_();
  const cap = ASK.dailyMost, budget = Number(prop_('ASK_DAILY_CENTS', ASK.dailyCents)) || ASK.dailyCents;
  const sh = questionsTab_(), test = /^test-/.test(vid); // from the test copy: its own instructions
  const thinks = test || p.faq === 1; // the calendar as of January 2027: Claude checks its figures before it answers
  // One question per vendor per day, and the day's total: checked, then the question is held while Claude answers.
  // A question still "pending" after two minutes failed somewhere along the way and doesn't count.
  let row, sorted = 0;
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const now = Date.now();
    const recent = recentQuestions_(sh, cap * 3 + 200), faqs = recent.filter(function (r) { return r.day === day && r.status === 'faq'; });
    sorted = Math.max(faqs.filter(function (r) { return r.vendorId === vid; }).length / ASK.maxSorted, faqs.length / (cap * 2)); // 1: no more sorting today
    const live = recent.filter(function (r) {
      return r.day === day && (r.status === 'answered' || (r.status === 'pending' && now - new Date(r.at).getTime() < 120000));
    });
    const mine = live.filter(function (r) { return r.vendorId === vid; });
    if (mine.length) {
      const done = mine.filter(function (r) { return r.status === 'answered'; })[0];
      return { ok: false, limit: true, day: day, question: done ? done.question : '', answer: done ? done.answer : '' };
    }
    const spent = recent.reduce(function (n, r) { return r.day === day ? n + r.cents : n; }, 0);
    if (live.length >= cap || spent >= budget) { // noted once a day, so it shows how often this happens
      if (!recent.some(function (r) { return r.day === day && r.status === 'limit'; })) sh.appendRow([new Date(), '', "'" + day, "(the day's limit was reached)", '', '', '', '', 'limit']);
      return { ok: false, busy: true };
    }
    sh.appendRow([new Date(), vid, "'" + day, cellText_(q), '', '', '', '', 'pending']);
    row = sh.getLastRow();
  } finally {
    lock.releaseLock();
  }
  // One of the FAQ's in other words? The calendar answers those by itself, so it's no longer the day's question
  let idea = '';
  if (p.faq === 1 && sorted < 1) {
    const s = sort_(key, q, day, test);
    if (s.code) {
      sh.getRange(row, 5, 1, 6).setValues([["(one of the FAQ's: answered by the calendar)", ASK.sortModel, s.inTokens, s.outTokens, 'faq', s.code]]);
      return { ok: true, faq: s.code };
    }
    idea = s.idea;
  }
  const model = prop_('ASK_MODEL', ASK.model);
  let r;
  try { r = callClaude_(key, model, briefing_(test), userText_(q, context), thinks); }
  catch (err) { r = { error: 'fetch: ' + String((err && err.message) || err) }; }
  if (!r.text) {
    sh.getRange(row, 6, 1, 4).setValues([[model, '', '', cellText_('failed: ' + String(r.error).slice(0, 300))]]);
    return { ok: false, error: 'service' };
  }
  sh.getRange(row, 5, 1, 6).setValues([[cellText_(r.text), model, r.inTokens, r.outTokens, 'answered', idea ? 'new: ' + idea : '']]);
  return { ok: true, day: day, answer: r.text };
}

function userText_(q, context) {
  return (context ? '<calendar>\n' + context + '\n</calendar>\n\n' : '') + '<question>\n' + q + '\n</question>';
}

// Which of the FAQ's is it? {code}, or {idea}: a new one that others might ask too, in general words, for Claude to look at
// later; nobody is shown it. Only a code of the right shape counts, and the calendar takes only the ones it knows.
function sort_(key, q, day, test) {
  const none = { code: '', idea: '' };
  try {
    const how = page_(test ? 'sorting-test' : 'sorting', test ? ASK.testSortingUrl : ASK.sortingUrl, test);
    if (!how) return none;
    const when = Utilities.formatDate(new Date(day + 'T12:00:00Z'), 'UTC', 'EEEE, MMMM d, yyyy');
    const r = callClaude_(key, ASK.sortModel, how, 'Today is ' + when + '.\n<question>\n' + q + '\n</question>', false, 60);
    const line = String(r.text || '').split('\n')[0].replace(/[`"]/g, '').trim(), more = line.match(/^none\s*:\s*(.{10,140})$/i);
    if (FAQ_CODE.test(line)) return { code: line, idea: '', inTokens: r.inTokens, outTokens: r.outTokens };
    return { code: '', idea: more ? more[1] : '' };
  } catch (err) { return none; } // then it's answered as any other question
}

// How often each of the FAQ's was asked, and the ones taken off the list, kept five minutes
function faq_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('faq');
  if (hit) return JSON.parse(hit);
  const asked = {}, hide = [];
  rows_(faqTab_()).forEach(function (r) {
    const code = String(r[0]), n = Number(r[2]);
    if (!FAQ_CODE.test(code)) return;
    if (n > 0) asked[code] = n;
    if (String(r[4]).trim()) hide.push(code);
  });
  const out = { ok: true, asked: asked, hide: hide };
  cache.put('faq', JSON.stringify(out), 300);
  return out;
}
function faqTab_() { return tab_(FAQS, ['Code', 'Question', 'Times asked', 'Last asked', 'Leave out (x)']); }
function asked_(p) {
  const code = String(p.code || '');
  if (!FAQ_CODE.test(code)) return { ok: false, error: 'code' };
  const sh = faqTab_(), rows = rows_(sh);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) !== code) continue;
    sh.getRange(i + 2, 3, 1, 2).setValues([[(Number(rows[i][2]) || 0) + 1, new Date()]]);
    return { ok: true };
  }
  if (rows.length >= 300) return { ok: false, error: 'full' }; // the calendar has about 130
  sh.appendRow([code, cellText_(String(p.question || '').replace(/\s+/g, ' ').slice(0, 120)), 1, new Date(), '']);
  return { ok: true };
}

function callClaude_(key, model, system, user, think, most) {
  const haiku5 = /^claude-haiku-5/.test(model), quick = haiku5 && !think;
  const body = { model: model, max_tokens: most || (quick ? 1200 : 4000), system: system, messages: [{ role: 'user', content: user }] };
  if (quick) body.thinking = { type: 'disabled' }; // short, quick answers; other models keep their own thinking
  else if (haiku5) body.output_config = { effort: 'medium' }; // it checks its figures first (tried on the test copy from 2026-12-26)
  const headers = { Authorization: 'Bearer ' + key, 'anthropic-version': ASK.apiVersion };
  const ws = prop_('ANTHROPIC_WORKSPACE_ID', '');
  if (ws) headers['anthropic-workspace-id'] = ws;
  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', headers: headers, payload: JSON.stringify(body), muteHttpExceptions: true });
  const code = res.getResponseCode();
  let json = null;
  try { json = JSON.parse(res.getContentText()); } catch (err) { /* not JSON */ }
  if (code !== 200 || !json) {
    const e = (json && json.error) || {};
    return { error: [code, e.type, e.details && e.details.error_code, e.message].filter(Boolean).join(' ') };
  }
  const text = (json.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('\n').trim();
  if (!text) return { error: 'no answer (' + json.stop_reason + ')' };
  const u = json.usage || {};
  return { text: text.slice(0, 4000), inTokens: u.input_tokens || '', outTokens: u.output_tokens || '' };
}

// What Claude is told about the app and the market: ask/briefing.md on the calendar's site, read at most every six
// hours, so it can be improved without touching this script. The test copy has its own (at most every five minutes).
const FALLBACK_BRIEFING = 'You answer questions from vendors at the French Market in New Orleans who use a free calendar app of ' +
  'expected market visitors and estimated sales. Answer briefly and plainly, for a phone screen. If you are not sure, say so.';
function briefing_(test) {
  const text = page_(test ? 'briefing-test' : 'briefing', test ? ASK.testBriefingUrl : prop_('ASK_BRIEFING_URL', ASK.briefingUrl), test);
  return text || (test ? briefing_() : FALLBACK_BRIEFING); // no test copy just now: the usual one
}
// A page of instructions from the calendar's site, or '' when it can't be read
function page_(name, url, test) {
  const cache = CacheService.getScriptCache(), hit = cache.get(name);
  if (hit) return hit;
  let text = '';
  try {
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (res.getResponseCode() === 200) text = res.getContentText();
  } catch (err) { /* '' */ }
  if (text.length < 200) return '';
  text = text.slice(0, 90000);
  cache.put(name, text, test ? 300 : 6 * 3600); // the test copy's changes show within five minutes
  return text;
}

// Run once from the editor after adding the key: Google asks permission to reach the API, and the log says whether
// Claude answers (one short question, well under a tenth of a cent)
function checkAskSetup() {
  const key = prop_('ANTHROPIC_API_KEY', '');
  if (!key) { Logger.log('No API key yet: add ANTHROPIC_API_KEY under Project Settings → Script properties.'); return; }
  const b = briefing_();
  Logger.log('Briefing: ' + b.length + ' characters' + (b === FALLBACK_BRIEFING ? " (the short built-in one: the site's briefing couldn't be read)" : ''));
  const r = callClaude_(key, prop_('ASK_MODEL', ASK.model), b, userText_('In one sentence, what is this app for?', ''));
  Logger.log(r.text ? 'Ask AI works. Claude answered: ' + r.text : 'Claude could not answer: ' + r.error);
}
