/**
 * @OnlyCurrentDoc
 *
 * French Market calendar: recovery codes and vendors' sales details.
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
 * It reads "Form Responses 1" to bring a vendor's answers back when they enter their code on a new phone.
 *
 * Requests ({"action": ...}):
 *   check   {code, vendorId}    → {ok, taken, mine}      is the code free (or already this vendor's)?
 *   claim   {code, vendorId}    → {ok} or {ok:false, taken:true}
 *   restore {code}              → {ok, found, vendorId, answers, details}
 *   details {vendorId, details} → {ok}
 *   ping                        → {ok}
 */
const RESPONSES = 'Form Responses 1';
const CODES = 'Codes';
const DETAILS = 'Details';
const SALT = 'french-market-calendar';
const MAX_MISSES = 60; // wrong codes allowed within ten minutes, from everyone together, before restores pause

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
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    switch (String(p.action || '')) {
      case 'check': return check_(p);
      case 'claim': return claim_(p);
      case 'restore': return restore_(p);
      case 'details': return details_(p);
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

function check_(p) {
  if (!norm_(p.code)) return { ok: false, error: 'empty code' };
  const hit = findCode_(fingerprint_(p.code));
  const mine = !!hit && hit.vendorId === String(p.vendorId || '');
  return { ok: true, taken: !!hit && !mine, mine: mine };
}

function claim_(p) {
  const vid = String(p.vendorId || '');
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
  const vid = String(p.vendorId || '');
  if (!vid || p.details == null) return { ok: false, error: 'missing details' };
  const json = typeof p.details === 'string' ? p.details : JSON.stringify(p.details);
  if (json.length > 4000) return { ok: false, error: 'too long' };
  JSON.parse(json); // must be valid JSON
  tab_(DETAILS, ['Saved', 'Vendor ID', 'Details']).appendRow([new Date(), vid, json]);
  return { ok: true };
}

function detailsFor_(vid) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(DETAILS);
  if (!sh) return null;
  const rows = rows_(sh);
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][1]) !== vid) continue;
    try { return JSON.parse(rows[i][2]); } catch (err) { return null; }
  }
  return null;
}
