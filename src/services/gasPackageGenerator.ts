import { STANDALONE_HTML_TEMPLATE } from './standaloneHtmlTemplate';

/**
 * Generates a complete, self-contained 2-file Google Apps Script package:
 * 1) code.gs (Google Apps Script Backend bound to Google Sheets & Drive)
 * 2) index.html (Complete single-file Frontend: HTML + CSS + JavaScript)
 */

export function generateCodeGs(spreadsheetId: string, schoolName?: string): string {
  const safeSheetId = (spreadsheetId || '').trim();
  const safeSchool = (schoolName || 'โรงเรียนบ้านคอนศรีบะสะแบง').replace(/'/g, "\\'");

  return `/**
 * ระบบบริหารการเงินสถานศึกษา (Google Apps Script Edition - Strict 2-File Package)
 * ไฟล์ที่ 1: code.gs (Backend Google Apps Script)
 * ไฟล์ที่ 2: index.html (Frontend HTML + CSS + JavaScript)
 * ห้ามสร้างไฟล์ CSS, JS, JSON หรือ HTML แยกเพิ่มเติม
 */

if (typeof CONFIG === 'undefined') {
  var CONFIG = {
    SHEET_ID: '${safeSheetId}',
    DEFAULT_SCHOOL_NAME: '${safeSchool}'
  };
}

const CORE_SHEETS = [
  { title: 'FIN_FundTypes', headers: ['id', 'name', 'group', 'color'] },
  { title: 'FIN_Transactions', headers: ['id', 'date', 'fy', 'fund', 'doc', 'desc', 'rec', 'pay', 'loc', 'kind', 'by', 'bank', 'refLink'] },
  { title: 'FIN_Settings', headers: ['key', 'value'] },
  { title: 'FIN_Assets', headers: ['key', 'dataUrl'] },
  { title: 'FIN_Alloc', headers: ['fy', 'json', 'by', 'date'] },
  { title: 'FIN_Loans', headers: ['id', 'no', 'date', 'fy', 'fund', 'borrower', 'purpose', 'amount', 'due', 'txId', 'by'] },
  { title: 'FIN_LoanRets', headers: ['id', 'loan', 'date', 'fy', 'fund', 'voucherNo', 'voucher', 'cashNo', 'cash', 'loc', 'bank', 'txId', 'by'] },
  { title: 'FIN_Reports', headers: ['id', 'fy', 'plan', 'project', 'dept', 'approved', 'spent', 'summary', 'issues', 'status', 'reporter', 'date', 'by', 'files'] },
  { title: 'FIN_Plans', headers: ['id', 'fy', 'fund', 'dept', 'project', 'amount', 'note'] },
  { title: 'FIN_Requests', headers: ['id', 'date', 'fy', 'plan', 'fund', 'dept', 'project', 'item', 'amount', 'person', 'status', 'refLink', 'txId', 'by'] },
  { title: 'FIN_Subsidy', headers: ['id', 'fy', 'level', 'count', 'small', 'total', 'by', 'date', 'grades', 'rates', 'amounts'] },
  { title: 'FIN_Banks', headers: ['id', 'bank', 'accountNo', 'accountName', 'note', 'active'] },
  { title: 'FIN_Users', headers: ['username', 'name', 'role', 'active', 'pw', 'permissionsJson'] },
  { title: 'FIN_Receipts', headers: ['id', 'fy', 'bookNo', 'receiptNo', 'date', 'desc', 'payer', 'amount', 'collector', 'cancelled'] },
  { title: 'FIN_ReceiptReq', headers: ['id', 'date', 'bookType', 'qtyRequested', 'qtyIssued', 'rangeNote', 'requester', 'approver'] },
  { title: 'FIN_DirectorEval', headers: ['id', 'aspect', 'indicator', 'target', 'result', 'score', 'weight', 'evidence'] },
  { title: 'FIN_ActionPlanBooks', headers: ['fy', 'json', 'by', 'date'] },
  { title: 'คลังเอกสาร_PDF', headers: ['รหัส', 'ปีงบประมาณ', 'รหัสรายงาน', 'ชื่อเอกสารรายงาน', 'ชื่อไฟล์ PDF', 'ลิงก์ Google Drive', 'วันที่สร้าง', 'ผู้จัดทำ'] }
];

const THAI_REPORT_TABS = [
  'รายงานส่วนที่_1', 'รายงานส่วนที่_2', 'รายงานส่วนที่_3', 'รายงานส่วนที่_4_รับ', 'รายงานส่วนที่_4_จ่าย',
  'รายงานส่วนที่_5', 'สมุดเงินสด', 'รายงานเงินคงเหลือประจำวัน',
  'ทะเบียนคุมเงินนอกงบประมาณ', 'ทะเบียนคุมเงินฝากธนาคาร', 'ทะเบียนคุมเงินอุดหนุนทั่วไป',
  'ทะเบียนเงินกิจกรรมพัฒนาผู้เรียน', 'ทะเบียนเงินลูกเสือ_เนตรนารี', 'ทะเบียนคุมเงินค่ายุวกาชาด',
  'ทะเบียนคุมเงินภาษีหัก_ณ_ที่จ่าย', 'ทะเบียนคุมปัจจัยพื้นฐานยากจน', 'ทะเบียนคุมเงินอุดหนุนอาหารกลางวัน',
  'บันทึกการเก็บรักษาเงิน', 'ใบส่งรายได้แผ่นดิน', 'รายงานใบเสร็จ', 'คลังเอกสาร_PDF'
];

const DEFAULT_FUNDS = [
  { id: 'F01', name: 'เงินโครงการอาหารกลางวันในโรงเรียน', group: 'เงินอุดหนุน', color: '#2563eb' },
  { id: 'F02', name: 'เงินอุดหนุนค่าใช้จ่ายรายหัวก่อนประถม', group: 'เงินอุดหนุน', color: '#7c3aed' },
  { id: 'F03', name: 'เงินอุดหนุนค่าใช้จ่ายรายหัวประถม', group: 'เงินอุดหนุน', color: '#9333ea' },
  { id: 'F04', name: 'เงินอุดหนุนทั่วไป', group: 'เงินอุดหนุน', color: '#98a978' },
  { id: 'F05', name: 'เงินปัจจัยพื้นฐานสำหรับนักเรียนยากจน', group: 'เงินอุดหนุน', color: '#8b5cf6' },
  { id: 'F07', name: 'เงินอุดหนุนค่าเครื่องแบบนักเรียน', group: 'เงินอุดหนุน', color: '#0891b2' },
  { id: 'F08', name: 'เงินอุดหนุนอุปกรณ์การเรียน', group: 'เงินอุดหนุน', color: '#059669' },
  { id: 'F09', name: 'เงินอุดหนุนค่าหนังสือแบบเรียน', group: 'เงินอุดหนุน', color: '#65a30d' },
  { id: 'F10', name: 'เงินค่ากิจกรรมพัฒนาผู้เรียน', group: 'เงินอุดหนุน', color: '#ea580c' },
  { id: 'F11', name: 'เงินอุดหนุนอื่น ๆ', group: 'เงินอุดหนุนอื่น', color: '#64748b' },
  { id: 'F12', name: 'เงินรายได้สถานศึกษา', group: 'เงินรายได้สถานศึกษา', color: '#dc2626' },
  { id: 'F13', name: 'เงินรายได้แผ่นดิน', group: 'เงินรายได้แผ่นดิน', color: '#e11d48' },
  { id: 'F14', name: 'เงินประกันสัญญา', group: 'เงินประกัน/ภาษี', color: '#475569' },
  { id: 'F15', name: 'เงินภาษีหัก ณ ที่จ่าย', group: 'เงินประกัน/ภาษี', color: '#78716c' },
  { id: 'F16', name: 'เงินกองทุนความเสมอภาคทางการศึกษา กสศ.', group: 'เงินอุดหนุน', color: '#da980a' },
  { id: 'F17', name: 'เงินดอกผลกองทุนโครงการอาหารกลางวัน', group: 'เงินอุดหนุน', color: '#987d16' },
  { id: 'F18', name: 'เงินงบประมาณ', group: 'เงินงบประมาณ', color: '#989569' },
  { id: 'F19', name: 'เงินอื่น ๆ', group: 'อื่น ๆ', color: '#94a3b8' }
];

function doGet() {
  var out;
  try {
    out = HtmlService.createHtmlOutputFromFile('Index');
  } catch (e) {
    out = HtmlService.createHtmlOutputFromFile('index');
  }
  return out
    .setTitle('ระบบบริหารการเงินสถานศึกษา - ' + CONFIG.DEFAULT_SCHOOL_NAME)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getSpreadsheet_() {
  if (CONFIG.SHEET_ID) {
    return SpreadsheetApp.openById(CONFIG.SHEET_ID);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function parseNum_(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : Math.round(val * 100) / 100;
  var cleaned = String(val === null || val === undefined ? '' : val).replace(/[,\\s฿บาท]/g, '').trim();
  if (!cleaned || cleaned === '-') return 0;
  var n = Number(cleaned);
  return isNaN(n) ? 0 : Math.round(n * 100) / 100;
}

function numRound_(n) {
  return parseNum_(n);
}

function sanitizeHex_(color, fallback) {
  var s = String(color || '').trim();
  var m6 = s.match(/^#([0-9a-fA-F]{6})/);
  if (m6) return '#' + m6[1].toLowerCase();
  var m3 = s.match(/^#([0-9a-fA-F]{3})$/);
  if (m3) return '#' + m3[1].toLowerCase();
  return fallback || '#64748b';
}

function todayISO_() {
  return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
}

function genId_(prefix) {
  return prefix + '_' + new Date().getTime() + '_' + Math.floor(Math.random() * 1000);
}

/**
 * Normalize transactions so payment vouchers (บค/บจ/บคล/บก) or negative receipts
 * always sit positively in pay instead of negative rec.
 */
function normalizeTx_(raw) {
  var doc = String(raw.doc || '').trim();
  var desc = String(raw.desc || '').trim();
  var rec = parseNum_(raw.rec);
  var pay = parseNum_(raw.pay);
  var kindRaw = String(raw.kind || 'normal').trim();
  var kind = (kindRaw === 'open' || kindRaw === 'loan' || kindRaw === 'loanret') ? kindRaw : 'normal';

  if (rec < 0 && pay === 0) {
    pay = Math.abs(rec);
    rec = 0;
  } else if (pay < 0 && rec === 0) {
    rec = Math.abs(pay);
    pay = 0;
  }

  if (kind === 'open' && pay > 0 && /^(บคล|บค|บจ|บก|บย)/i.test(doc)) {
    kind = 'normal';
  }
  if (kind === 'normal' && /^(บคล|บค|บจ|บก)/i.test(doc) && rec > 0 && pay === 0 && !/รับคืน|ยกมา/i.test(desc)) {
    pay = rec;
    rec = 0;
  }

  return {
    id: String(raw.id || genId_('TX')),
    date: String(raw.date || todayISO_()).slice(0, 10),
    fy: Number(raw.fy) || (new Date().getFullYear() + 543),
    fund: String(raw.fund || 'F01').trim(),
    doc: doc,
    desc: desc,
    rec: numRound_(rec > 0 ? rec : 0),
    pay: numRound_(pay > 0 ? pay : 0),
    loc: String(raw.loc || 'bank').trim() || 'bank',
    kind: kind,
    by: String(raw.by || 'system').trim(),
    bank: String(raw.bank || '').trim(),
    refLink: String(raw.refLink || '').trim()
  };
}

function setupSheetStructure() {
  var ss = getSpreadsheet_();
  var existing = {};
  ss.getSheets().forEach(function (sh) { existing[sh.getName()] = sh; });

  CORE_SHEETS.forEach(function (cfg) {
    var sh = existing[cfg.title];
    if (!sh) {
      sh = ss.insertSheet(cfg.title);
      existing[cfg.title] = sh;
    }
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, cfg.headers.length).setValues([cfg.headers]).setFontWeight('bold').setBackground('#e2e8f0');
      sh.setFrozenRows(1);
    }
  });

  THAI_REPORT_TABS.forEach(function (tabName) {
    if (!existing[tabName]) {
      ss.insertSheet(tabName);
    }
  });

  var fundSh = existing['FIN_FundTypes'];
  if (fundSh.getLastRow() <= 1) {
    var rows = DEFAULT_FUNDS.map(function (f) { return [f.id, f.name, f.group, f.color]; });
    fundSh.getRange(2, 1, rows.length, 4).setValues(rows);
  } else {
    var curRows = fundSh.getRange(2, 1, fundSh.getLastRow() - 1, 1).getValues();
    var seen = {};
    curRows.forEach(function (r) { var id = String(r[0] || '').trim(); if (id) seen[id] = true; });
    var missing = DEFAULT_FUNDS.filter(function (f) { return !seen[f.id]; })
      .map(function (f) { return [f.id, f.name, f.group, f.color]; });
    if (missing.length > 0) {
      fundSh.getRange(fundSh.getLastRow() + 1, 1, missing.length, 4).setValues(missing);
    }
  }
  return { ok: true, spreadsheetUrl: ss.getUrl() };
}

function readSheetObjects_(sheetName, headers) {
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() <= 1) return [];
  var values = sh.getDataRange().getValues();
  var cols = values[0].map(function (h) { return String(h).trim(); });
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (row.join('').trim() === '') continue;
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var idx = cols.indexOf(headers[j]);
      if (idx === -1) idx = j;
      var val = row[idx];
      if (val instanceof Date) {
        val = Utilities.formatDate(val, 'Asia/Bangkok', 'yyyy-MM-dd');
      }
      obj[headers[j]] = val === undefined || val === null ? '' : val;
    }
    out.push(obj);
  }
  return out;
}

function writeSheetObjects_(sheetName, headers, list) {
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(sheetName);
  if (!sh) {
    setupSheetStructure();
    sh = ss.getSheetByName(sheetName);
  }
  sh.clearContents();
  var matrix = [headers];
  list.forEach(function (item) {
    matrix.push(headers.map(function (h) {
      var v = item[h];
      return v === undefined || v === null ? '' : v;
    }));
  });
  sh.getRange(1, 1, matrix.length, headers.length).setValues(matrix);
  sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#e2e8f0');
}

function getInitialData() {
  setupSheetStructure();

  var funds = readSheetObjects_('FIN_FundTypes', ['id', 'name', 'group', 'color']);
  if (!funds.length) funds = DEFAULT_FUNDS;

  var rawTx = readSheetObjects_('FIN_Transactions', ['id', 'date', 'fy', 'fund', 'doc', 'desc', 'rec', 'pay', 'loc', 'kind', 'by', 'bank', 'refLink']);
  var transactions = rawTx.map(normalizeTx_);

  var settingsRows = readSheetObjects_('FIN_Settings', ['key', 'value']);
  var settings = {
    schoolName: CONFIG.DEFAULT_SCHOOL_NAME,
    affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาสกลนคร เขต 3',
    district: 'วานรนิวาส',
    province: 'สกลนคร',
    schoolCode: '',
    schoolSize: 'small',
    director: '',
    financeName: '',
    driveFolderId: ''
  };
  settingsRows.forEach(function (r) {
    if (r.key) settings[r.key] = String(r.value || '');
  });

  var assetsRows = readSheetObjects_('FIN_Assets', ['key', 'dataUrl']);
  var assets = { logo: '', sigDirector: '', sigFinance: '' };
  assetsRows.forEach(function (r) {
    if (r.key) assets[r.key] = String(r.dataUrl || '');
  });

  var allocRows = readSheetObjects_('FIN_Alloc', ['fy', 'json', 'by', 'date']);
  var allocDocs = {};
  allocRows.forEach(function (r) {
    try { allocDocs[String(r.fy)] = JSON.parse(r.json || '{}'); } catch (e) {}
  });

  var plans = readSheetObjects_('FIN_Plans', ['id', 'fy', 'fund', 'dept', 'project', 'amount', 'note']).map(function (p) {
    p.fy = Number(p.fy);
    p.amount = parseNum_(p.amount);
    return p;
  });

  var requests = readSheetObjects_('FIN_Requests', ['id', 'date', 'fy', 'plan', 'fund', 'dept', 'project', 'item', 'amount', 'person', 'status', 'refLink', 'txId', 'by']).map(function (r) {
    r.fy = Number(r.fy);
    r.amount = parseNum_(r.amount);
    return r;
  });

  var loans = readSheetObjects_('FIN_Loans', ['id', 'no', 'date', 'fy', 'fund', 'borrower', 'purpose', 'amount', 'due', 'txId', 'by']).map(function (l) {
    l.fy = Number(l.fy);
    l.amount = parseNum_(l.amount);
    return l;
  });

  var loanRets = readSheetObjects_('FIN_LoanRets', ['id', 'loan', 'date', 'fy', 'fund', 'voucherNo', 'voucher', 'cashNo', 'cash', 'loc', 'bank', 'txId', 'by']).map(function (lr) {
    lr.fy = Number(lr.fy);
    lr.voucher = parseNum_(lr.voucher);
    lr.cash = parseNum_(lr.cash);
    return lr;
  });

  var subsidies = readSheetObjects_('FIN_Subsidy', ['id', 'fy', 'level', 'count', 'small', 'total', 'by', 'date', 'grades', 'rates', 'amounts']).map(function (s) {
    s.fy = Number(s.fy);
    s.count = parseNum_(s.count);
    s.total = parseNum_(s.total);
    s.small = String(s.small) === 'true' || s.small === true;
    try { s.grades = JSON.parse(s.grades || '[]'); } catch (e) { s.grades = []; }
    try { s.rates = JSON.parse(s.rates || '{}'); } catch (e) { s.rates = {}; }
    try { s.amounts = JSON.parse(s.amounts || '{}'); } catch (e) { s.amounts = {}; }
    return s;
  });

  var banks = readSheetObjects_('FIN_Banks', ['id', 'bank', 'accountNo', 'accountName', 'note', 'active']).map(function (b) {
    b.active = String(b.active) !== 'false' && b.active !== false;
    return b;
  });

  var users = readSheetObjects_('FIN_Users', ['username', 'name', 'role', 'active', 'pw', 'permissionsJson']).map(function (u) {
    u.active = String(u.active) !== 'false' && u.active !== false;
    try { u.permissions = JSON.parse(u.permissionsJson || '{}'); } catch (e) { u.permissions = {}; }
    return u;
  });

  var receipts = readSheetObjects_('FIN_Receipts', ['id', 'fy', 'bookNo', 'receiptNo', 'date', 'desc', 'payer', 'amount', 'collector', 'cancelled']).map(function (r) {
    r.fy = Number(r.fy);
    r.amount = parseNum_(r.amount);
    r.cancelled = String(r.cancelled) === 'true' || r.cancelled === true;
    return r;
  });

  var receiptReqs = readSheetObjects_('FIN_ReceiptReq', ['id', 'date', 'bookType', 'qtyRequested', 'qtyIssued', 'rangeNote', 'requester', 'approver']);
  var directorEval = readSheetObjects_('FIN_DirectorEval', ['id', 'aspect', 'indicator', 'target', 'result', 'score', 'weight', 'evidence']).map(function (d) {
    d.score = parseNum_(d.score);
    d.weight = parseNum_(d.weight);
    return d;
  });

  var pdfArchive = readSheetObjects_('คลังเอกสาร_PDF', ['รหัส', 'ปีงบประมาณ', 'รหัสรายงาน', 'ชื่อเอกสารรายงาน', 'ชื่อไฟล์ PDF', 'ลิงก์ Google Drive', 'วันที่สร้าง', 'ผู้จัดทำ']);

  return {
    spreadsheetUrl: getSpreadsheet_().getUrl(),
    funds: funds,
    transactions: transactions,
    settings: settings,
    assets: assets,
    allocDocs: allocDocs,
    plans: plans,
    requests: requests,
    loans: loans,
    loanRets: loanRets,
    subsidies: subsidies,
    banks: banks,
    users: users,
    receipts: receipts,
    receiptReqs: receiptReqs,
    directorEval: directorEval,
    pdfArchive: pdfArchive
  };
}

function saveTransaction(tx) {
  var norm = normalizeTx_(tx);
  if (!norm.desc) throw new Error('กรุณาระบุรายการ');
  if (norm.kind === 'open' && norm.pay > 0) {
    throw new Error('รายการ "ยอดยกมา" ต้องบันทึกในช่อง รับ เท่านั้น');
  }
  if (/^(บค|บจ)/i.test(norm.doc) && parseNum_(tx.rec) > 0 && parseNum_(tx.pay) === 0 && !/รับคืน|ยกมา/i.test(norm.desc)) {
    norm.pay = parseNum_(tx.rec);
    norm.rec = 0;
  }
  if (norm.rec <= 0 && norm.pay <= 0) {
    throw new Error('กรุณาระบุจำนวนเงินรับหรือจ่ายมากกว่า 0');
  }

  var headers = ['id', 'date', 'fy', 'fund', 'doc', 'desc', 'rec', 'pay', 'loc', 'kind', 'by', 'bank'];
  var rows = readSheetObjects_('FIN_Transactions', headers);
  var idx = -1;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === norm.id) { idx = i; break; }
  }
  if (idx >= 0) rows[idx] = norm;
  else rows.push(norm);
  writeSheetObjects_('FIN_Transactions', headers, rows);
  return norm;
}

function deleteTransaction(id) {
  var headers = ['id', 'date', 'fy', 'fund', 'doc', 'desc', 'rec', 'pay', 'loc', 'kind', 'by', 'bank'];
  var rows = readSheetObjects_('FIN_Transactions', headers).filter(function (r) { return String(r.id) !== String(id); });
  writeSheetObjects_('FIN_Transactions', headers, rows);
  return { ok: true };
}

function savePlan(plan) {
  var headers = ['id', 'fy', 'fund', 'dept', 'project', 'amount', 'note'];
  var rows = readSheetObjects_('FIN_Plans', headers);
  var item = {
    id: plan.id || genId_('PL'),
    fy: Number(plan.fy),
    fund: plan.fund,
    dept: plan.dept,
    project: plan.project,
    amount: parseNum_(plan.amount),
    note: plan.note || ''
  };
  var idx = rows.findIndex(function (r) { return r.id === item.id; });
  if (idx >= 0) rows[idx] = item; else rows.push(item);
  writeSheetObjects_('FIN_Plans', headers, rows);
  return item;
}

function deletePlan(id) {
  var headers = ['id', 'fy', 'fund', 'dept', 'project', 'amount', 'note'];
  var rows = readSheetObjects_('FIN_Plans', headers).filter(function (r) { return r.id !== id; });
  writeSheetObjects_('FIN_Plans', headers, rows);
  return { ok: true };
}

function saveRequest(req) {
  var headers = ['id', 'date', 'fy', 'plan', 'fund', 'dept', 'project', 'item', 'amount', 'person', 'status', 'refLink', 'txId', 'by'];
  var rows = readSheetObjects_('FIN_Requests', headers);
  var item = {
    id: req.id || genId_('RQ'),
    date: req.date || todayISO_(),
    fy: Number(req.fy),
    plan: req.plan || '',
    fund: req.fund || 'F04',
    dept: req.dept || '',
    project: req.project || '',
    item: req.item,
    amount: parseNum_(req.amount),
    person: req.person || '',
    status: req.status || 'รออนุมัติ',
    refLink: req.refLink || '',
    txId: req.txId || '',
    by: req.by || 'staff'
  };
  var idx = rows.findIndex(function (r) { return r.id === item.id; });
  if (idx >= 0) rows[idx] = item; else rows.push(item);
  writeSheetObjects_('FIN_Requests', headers, rows);
  return item;
}

function payRequest(payload) {
  var headers = ['id', 'date', 'fy', 'plan', 'fund', 'dept', 'project', 'item', 'amount', 'person', 'status', 'refLink', 'txId', 'by'];
  var rows = readSheetObjects_('FIN_Requests', headers);
  var req = rows.find(function (r) { return r.id === payload.requestId; });
  if (!req) throw new Error('ไม่พบคำขอใช้เงิน');

  var tx = saveTransaction({
    id: genId_('TX'),
    date: payload.date || todayISO_(),
    fy: Number(req.fy),
    fund: req.fund,
    doc: payload.doc || ('บค ' + payload.requestId.slice(-4)),
    desc: 'จ่ายตามคำขอ: ' + req.item + ' (' + req.person + ')',
    rec: 0,
    pay: parseNum_(req.amount),
    loc: payload.loc || 'bank',
    kind: 'normal',
    by: payload.by || 'finance',
    bank: payload.bank || ''
  });

  req.status = 'จ่ายเงินแล้ว';
  req.txId = tx.id;
  writeSheetObjects_('FIN_Requests', headers, rows);
  return { req: req, tx: tx };
}

function createLoan(loan) {
  var headers = ['id', 'no', 'date', 'fy', 'fund', 'borrower', 'purpose', 'amount', 'due', 'txId', 'by'];
  var rows = readSheetObjects_('FIN_Loans', headers);
  var docNo = loan.no || ('บย ' + (rows.length + 1) + '/' + loan.fy);
  var tx = saveTransaction({
    id: genId_('TX'),
    date: loan.date || todayISO_(),
    fy: Number(loan.fy),
    fund: loan.fund,
    doc: docNo,
    desc: 'จ่ายเงินยืม: ' + loan.borrower + ' (' + loan.purpose + ')',
    rec: 0,
    pay: parseNum_(loan.amount),
    loc: loan.loc || 'bank',
    kind: 'normal',
    by: loan.by || 'finance',
    bank: loan.bank || ''
  });
  var item = {
    id: genId_('LN'),
    no: docNo,
    date: loan.date || todayISO_(),
    fy: Number(loan.fy),
    fund: loan.fund,
    borrower: loan.borrower,
    purpose: loan.purpose,
    amount: parseNum_(loan.amount),
    due: loan.due,
    txId: tx.id,
    by: loan.by || 'finance'
  };
  rows.push(item);
  writeSheetObjects_('FIN_Loans', headers, rows);
  return { loan: item, tx: tx };
}

function returnLoan(ret) {
  var headers = ['id', 'loan', 'date', 'fy', 'fund', 'voucherNo', 'voucher', 'cashNo', 'cash', 'loc', 'bank', 'txId', 'by'];
  var rows = readSheetObjects_('FIN_LoanRets', headers);
  var cashAmt = parseNum_(ret.cash);
  var voucherAmt = parseNum_(ret.voucher);
  var txId = '';
  if (cashAmt > 0) {
    var tx = saveTransaction({
      id: genId_('TX'),
      date: ret.date || todayISO_(),
      fy: Number(ret.fy),
      fund: ret.fund,
      doc: ret.cashNo || ('บร ' + (rows.length + 1) + '/' + ret.fy),
      desc: 'รับคืนเงินยืมเหลือจ่าย (' + (ret.borrower || '') + ')',
      rec: cashAmt,
      pay: 0,
      loc: ret.loc || 'bank',
      kind: 'normal',
      by: ret.by || 'finance',
      bank: ret.bank || ''
    });
    txId = tx.id;
  }
  var item = {
    id: genId_('LR'),
    loan: ret.loan,
    date: ret.date || todayISO_(),
    fy: Number(ret.fy),
    fund: ret.fund,
    voucherNo: ret.voucherNo || '',
    voucher: voucherAmt,
    cashNo: ret.cashNo || '',
    cash: cashAmt,
    loc: ret.loc || 'bank',
    bank: ret.bank || '',
    txId: txId,
    by: ret.by || 'finance'
  };
  rows.push(item);
  writeSheetObjects_('FIN_LoanRets', headers, rows);
  return item;
}

function saveSubsidy(sub) {
  var headers = ['id', 'fy', 'level', 'count', 'small', 'total', 'by', 'date', 'grades', 'rates', 'amounts'];
  var rows = readSheetObjects_('FIN_Subsidy', headers);
  var item = {
    id: sub.id || genId_('SB'),
    fy: Number(sub.fy),
    level: sub.level,
    count: parseNum_(sub.count),
    small: Boolean(sub.small),
    total: parseNum_(sub.total),
    by: sub.by || 'staff',
    date: todayISO_(),
    grades: JSON.stringify(sub.grades || []),
    rates: JSON.stringify(sub.rates || {}),
    amounts: JSON.stringify(sub.amounts || {})
  };
  var idx = rows.findIndex(function (r) { return Number(r.fy) === item.fy && r.level === item.level; });
  if (idx >= 0) rows[idx] = item; else rows.push(item);
  writeSheetObjects_('FIN_Subsidy', headers, rows);
  return item;
}

function saveAlloc(fy, docObj, byUser) {
  var headers = ['fy', 'json', 'by', 'date'];
  var rows = readSheetObjects_('FIN_Alloc', headers);
  var idx = rows.findIndex(function (r) { return Number(r.fy) === Number(fy); });
  var rec = { fy: Number(fy), json: JSON.stringify(docObj), by: byUser || 'staff', date: todayISO_() };
  if (idx >= 0) rows[idx] = rec; else rows.push(rec);
  writeSheetObjects_('FIN_Alloc', headers, rows);
  return { ok: true };
}

function saveDirectorEval(list) {
  var headers = ['id', 'aspect', 'indicator', 'target', 'result', 'score', 'weight', 'evidence'];
  writeSheetObjects_('FIN_DirectorEval', headers, list || []);
  return { ok: true };
}

function saveSettings(settings) {
  var headers = ['key', 'value'];
  var rows = Object.keys(settings).map(function (k) {
    return { key: k, value: String(settings[k] || '') };
  });
  writeSheetObjects_('FIN_Settings', headers, rows);
  return { ok: true };
}

function saveBank(bank) {
  var headers = ['id', 'bank', 'accountNo', 'accountName', 'note', 'active'];
  var rows = readSheetObjects_('FIN_Banks', headers);
  var item = {
    id: bank.id || genId_('BK'),
    bank: bank.bank,
    accountNo: bank.accountNo,
    accountName: bank.accountName,
    note: bank.note || '',
    active: bank.active !== false
  };
  var idx = rows.findIndex(function (r) { return r.id === item.id; });
  if (idx >= 0) rows[idx] = item; else rows.push(item);
  writeSheetObjects_('FIN_Banks', headers, rows);
  return item;
}

function saveReceipt(entry) {
  var headers = ['id', 'fy', 'bookNo', 'receiptNo', 'date', 'desc', 'payer', 'amount', 'collector', 'cancelled'];
  var rows = readSheetObjects_('FIN_Receipts', headers);
  var item = {
    id: entry.id || genId_('RC'),
    fy: Number(entry.fy),
    bookNo: entry.bookNo,
    receiptNo: entry.receiptNo,
    date: entry.date || todayISO_(),
    desc: entry.desc,
    payer: entry.payer,
    amount: parseNum_(entry.amount),
    collector: entry.collector || '',
    cancelled: Boolean(entry.cancelled)
  };
  rows.push(item);
  writeSheetObjects_('FIN_Receipts', headers, rows);
  return item;
}

function saveThaiReport(tabName, titleRows, tableHeaders, tableRows) {
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(tabName) || ss.insertSheet(tabName);
  sh.clear();

  var rowCursor = 1;
  if (titleRows && titleRows.length) {
    titleRows.forEach(function (t) {
      sh.getRange(rowCursor, 1).setValue(t).setFontWeight('bold').setFontSize(12);
      rowCursor++;
    });
    rowCursor++;
  }

  if (tableHeaders && tableHeaders.length) {
    sh.getRange(rowCursor, 1, 1, tableHeaders.length)
      .setValues([tableHeaders])
      .setFontWeight('bold')
      .setBackground('#14306b')
      .setFontColor('#ffffff');
    rowCursor++;
  }

  if (tableRows && tableRows.length) {
    sh.getRange(rowCursor, 1, tableRows.length, tableHeaders.length).setValues(tableRows);
  }
  sh.autoResizeColumns(1, Math.max(1, (tableHeaders || []).length));
  return { ok: true, tabName: tabName };
}

function savePdfToDrive(fileName, base64Data, folderId, fy, reportKey, reportTitle, byUser) {
  var decoded = Utilities.base64Decode(base64Data);
  var blob = Utilities.newBlob(decoded, 'application/pdf', fileName);
  var folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();
  var file = folder.createFile(blob);
  var url = file.getUrl();

  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName('คลังเอกสาร_PDF');
  if (sh) {
    sh.appendRow([genId_('PDF'), fy, reportKey, reportTitle, fileName, url, todayISO_(), byUser || 'staff']);
  }
  return { url: url, name: file.getName() };
}
`;
}

export function generateIndexHtml(schoolName?: string): string {
  const safeSchool = (schoolName || 'โรงเรียนบ้านคอนศรีบะสะแบง').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const closingScript = '</' + 'script>';

  return `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ระบบบริหารการเงินสถานศึกษา - ${safeSchool}</title>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=Sarabun:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11">${closingScript}
  <style>
    :root {
      --navy: #14306b;
      --navy-dark: #0f234f;
      --blue: #2563eb;
      --bg: #f8fafc;
      --card: #ffffff;
      --border: #cbd5e1;
      --text: #0f172a;
      --muted: #64748b;
      --green: #059669;
      --red: #dc2626;
      --amber: #d97706;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Sarabun', sans-serif;
      font-size: 14px;
      line-height: 1.5;
      color: var(--text);
      background: var(--bg);
    }
    .num { font-family: 'IBM Plex Mono', 'Sarabun', monospace; font-variant-numeric: tabular-nums; }
    .app-shell { display: flex; min-height: 100vh; }
    .sidebar {
      width: 248px;
      background: var(--navy);
      color: #e2e8f0;
      padding: 16px 12px;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .brand { padding: 8px 10px 14px; border-bottom: 1px solid rgba(255,255,255,0.14); margin-bottom: 6px; }
    .brand h1 { margin: 0; font-size: 15px; color: #ffffff; font-weight: 700; }
    .brand p { margin: 2px 0 0; font-size: 12px; color: #93c5fd; }
    .nav-btn {
      width: 100%; text-align: left; border: none; background: transparent;
      color: #cbd5e1; padding: 9px 12px; border-radius: 8px;
      font-family: inherit; font-size: 13.5px; font-weight: 500; cursor: pointer;
    }
    .nav-btn:hover { background: rgba(255,255,255,0.1); color: #ffffff; }
    .nav-btn.active { background: #ffffff; color: var(--navy); font-weight: 700; }

    .main-area { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .topbar {
      background: #ffffff; border-bottom: 1px solid var(--border);
      padding: 12px 20px; display: flex; flex-wrap: wrap; gap: 10px;
      align-items: center; justify-content: space-between;
    }
    .content { padding: 18px 20px; max-width: 1380px; width: 100%; }
    .card {
      background: var(--card); border: 1px solid var(--border);
      border-radius: 10px; padding: 16px; margin-bottom: 16px;
    }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .kpi { background: #ffffff; border: 1px solid var(--border); border-radius: 10px; padding: 14px; }
    .kpi-label { font-size: 12px; color: var(--muted); }
    .kpi-val { font-size: 22px; font-weight: 700; margin-top: 4px; color: var(--navy); }
    .subtabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
    .subtab {
      border: 1px solid var(--border); background: #ffffff; color: #334155;
      padding: 7px 12px; border-radius: 7px; font-family: inherit; font-size: 12.5px;
      font-weight: 600; cursor: pointer; white-space: nowrap;
    }
    .subtab.active { background: var(--navy); border-color: var(--navy); color: #ffffff; }

    .btn {
      display: inline-flex; align-items: center; gap: 6px;
      border-radius: 7px; padding: 7px 13px; font-family: inherit; font-size: 12.5px;
      font-weight: 600; cursor: pointer; border: 1px solid transparent; white-space: nowrap;
    }
    .btn-primary { background: var(--navy); color: #ffffff; }
    .btn-primary:hover { background: var(--navy-dark); }
    .btn-green { background: var(--green); color: #ffffff; }
    .btn-outline { background: #ffffff; border-color: var(--border); color: #1e293b; }
    .btn-outline:hover { background: #f1f5f9; }
    .btn-danger { background: #fee2e2; color: #b91c1c; border-color: #fecaca; }

    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 10px; }
    label.field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: #334155; }
    input, select, textarea {
      width: 100%; border: 1px solid var(--border); border-radius: 7px;
      padding: 7px 10px; font-family: inherit; font-size: 13px; background: #ffffff; color: var(--text);
    }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: middle; }
    th { background: #f1f5f9; font-weight: 700; color: #1e293b; text-align: left; }
    .tr { text-align: right; }
    .tc { text-align: center; }
    .text-green { color: var(--green); font-weight: 600; }
    .text-red { color: var(--red); font-weight: 600; }
    .doc-header { border-bottom: 2px solid var(--navy); padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
    .hint { font-size: 11.5px; color: var(--muted); }

    @media (max-width: 900px) {
      .app-shell { flex-direction: column; }
      .sidebar { width: 100%; flex-direction: row; overflow-x: auto; }
      .brand { display: none; }
      .nav-btn { width: auto; white-space: nowrap; }
    }
    @media print {
      .no-print, .sidebar, .topbar, .subtabs { display: none !important; }
      body, .main-area, .content, .card { background: #ffffff !important; border: none !important; padding: 0 !important; margin: 0 !important; }
      input, select, textarea { border: none !important; padding: 0 !important; background: transparent !important; appearance: none; }
      tr { page-break-inside: avoid; break-inside: avoid; }
      th { background: #f1f5f9 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
  <style id="gas-print-page-style">@media print { @page { size: A4 portrait; margin: 1.4cm 1.2cm; } }</style>
</head>
<body>
  <div class="app-shell">
    <aside class="sidebar no-print">
      <div class="brand">
        <h1 id="sb-school">${safeSchool}</h1>
        <p>ระบบบริหารการเงินสถานศึกษา</p>
      </div>
      <button class="nav-btn active" onclick="switchPage('dash', this)">แดชบอร์ดภาพรวม</button>
      <button class="nav-btn" onclick="switchPage('plan', this)">ระบบแผน / งบประมาณ</button>
      <button class="nav-btn" onclick="switchPage('fin', this)">ระบบควบคุมการเงิน</button>
      <button class="nav-btn" onclick="switchPage('docs', this)">เอกสารราชการ &amp; ส่งออก</button>
      <button class="nav-btn" onclick="switchPage('eval', this)">ประเมินสัมฤทธิผลฯ ผอ. (PA)</button>
      <button class="nav-btn" onclick="switchPage('set', this)">ตั้งค่าระบบ</button>
    </aside>

    <div class="main-area">
      <header class="topbar no-print">
        <div>
          <strong id="page-title" style="font-size:16px;color:var(--navy)">แดชบอร์ดภาพรวมการเงิน</strong>
          <div class="hint" id="page-sub">ปีงบประมาณ พ.ศ. 2570 · เชื่อมต่อ Google Apps Script</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <label style="font-size:12px;font-weight:600">ปีงบประมาณ:
            <select id="fy-select" style="width:92px;display:inline-block" onchange="changeFy(this.value)">
              <option value="2568">2568</option>
              <option value="2569">2569</option>
              <option value="2570" selected>2570</option>
              <option value="2571">2571</option>
            </select>
          </label>
          <button class="btn btn-outline" onclick="reloadAll()">รีเฟรช Google Sheets</button>
        </div>
      </header>

      <main class="content" id="view-container">
        <div class="card">กำลังโหลดข้อมูลจาก Google Sheets...</div>
      </main>
    </div>
  </div>

  <script>
    var DB = {
      funds: [], transactions: [], settings: {}, assets: {},
      allocDocs: {}, plans: [], requests: [], loans: [],
      loanRets: [], subsidies: [], banks: [], users: [],
      receipts: [], receiptReqs: [], directorEval: [], pdfArchive: []
    };
    var FY = 2570;
    var PAGE = 'dash';
    var FIN_TAB = 'ledger';
    var DOC_TAB = 'cashbook';
    var ORIENTATION = 'landscape';

    var TH_MONTHS = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];

    function esc(s) {
      return String(s === undefined || s === null ? '' : s)
        .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }
    function nRound(v) { return Math.round((Number(v) || 0) * 100) / 100; }
    function fmt(n) { return (Number(n) || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function todayISO() { return new Date().toISOString().slice(0, 10); }
    function thDate(iso) {
      if (!iso) return '-';
      var p = String(iso).slice(0, 10).split('-');
      if (p.length !== 3) return iso;
      return Number(p[2]) + ' ' + (TH_MONTHS[Number(p[1]) - 1] || p[1]) + ' ' + (Number(p[0]) + 543);
    }
    function locThai(loc) {
      if (loc === 'cash') return 'เงินสด';
      if (loc === 'bank') return 'เงินฝากธนาคาร';
      if (loc === 'depo') return 'ฝากส่วนราชการ';
      return loc || '-';
    }
    function fundName(id) {
      var f = DB.funds.find(function (x) { return x.id === id; });
      return f ? f.name : id;
    }

    /** Core Receive/Pay Guard matching Thai School Accounting Rules */
    function splitRecPay(tx) {
      var doc = String(tx.doc || '').trim();
      var desc = String(tx.desc || '').trim();
      var rec = Number(tx.rec) || 0;
      var pay = Number(tx.pay) || 0;
      if (rec < 0 && pay === 0) { pay = Math.abs(rec); rec = 0; }
      else if (pay < 0 && rec === 0) { rec = Math.abs(pay); pay = 0; }
      if (/^(บค|บจ)/i.test(doc) && rec > 0 && pay === 0 && !/รับคืน|ยกมา/i.test(desc)) {
        pay = rec; rec = 0;
      }
      return { rec: rec > 0 ? rec : 0, pay: pay > 0 ? pay : 0 };
    }

    function computeBalances() {
      var rows = DB.funds.map(function (f) {
        var txs = DB.transactions.filter(function (t) { return Number(t.fy) === Number(FY) && t.fund === f.id; });
        var open = 0, rec = 0, pay = 0, cash = 0, bank = 0, depo = 0;
        txs.forEach(function (t) {
          var rp = splitRecPay(t);
          if (t.kind === 'open' && rp.rec > 0) open += rp.rec;
          else { rec += rp.rec; pay += rp.pay; }
          var delta = rp.rec - rp.pay;
          if (t.loc === 'cash') cash += delta;
          else if (t.loc === 'depo') depo += delta;
          else bank += delta;
        });
        return {
          id: f.id, name: f.name, open: nRound(open), rec: nRound(rec), pay: nRound(pay),
          bal: nRound(open + rec - pay), cash: nRound(cash), bank: nRound(bank), depo: nRound(depo)
        };
      });
      return rows;
    }

    function setPrintOrientation(ori) {
      ORIENTATION = ori === 'landscape' ? 'landscape' : 'portrait';
      var st = document.getElementById('gas-print-page-style');
      if (st) {
        st.textContent = ORIENTATION === 'landscape'
          ? '@media print { @page { size: A4 landscape; margin: 1cm 1.1cm; } }'
          : '@media print { @page { size: A4 portrait; margin: 1.4cm 1.2cm; } }';
      }
    }

    function callGas(fnName) {
      var args = Array.prototype.slice.call(arguments, 1);
      return new Promise(function (resolve, reject) {
        if (typeof google === 'undefined' || !google.script || !google.script.run) {
          reject(new Error('กรุณาเปิดไฟล์นี้ผ่าน Google Apps Script Web App'));
          return;
        }
        var runner = google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler(function (err) { reject(new Error(err && err.message ? err.message : String(err))); });
        runner[fnName].apply(runner, args);
      });
    }

    function reloadAll() {
      Swal.fire({ title: 'กำลังโหลดข้อมูล...', allowOutsideClick: false, didOpen: function(){ Swal.showLoading(); } });
      callGas('getInitialData').then(function (data) {
        DB = data;
        document.getElementById('sb-school').textContent = DB.settings.schoolName || 'สถานศึกษา';
        Swal.close();
        renderPage();
      }).catch(function (err) {
        Swal.fire('ไม่สามารถโหลดข้อมูลได้', err.message, 'error');
      });
    }

    function switchPage(page, btn) {
      PAGE = page;
      document.querySelectorAll('.nav-btn').forEach(function (b) { b.classList.remove('active'); });
      if (btn) btn.classList.add('active');
      renderPage();
    }

    function changeFy(val) {
      FY = Number(val) || 2570;
      renderPage();
    }

    function docHeaderHtml(title) {
      var s = DB.settings || {};
      return '<div class="doc-header">' +
        '<div>' +
          '<div style="font-size:16px;font-weight:700">' + esc(s.schoolName || '${safeSchool}') + '</div>' +
          '<div class="hint">' + esc(s.affiliation || '') + ' อ.' + esc(s.district || '-') + ' จ.' + esc(s.province || '-') + '</div>' +
        '</div>' +
        '<div style="text-align:right">' +
          '<div style="font-weight:700">ปีงบประมาณ พ.ศ. ' + FY + '</div>' +
          '<div class="hint">' + esc(title) + '</div>' +
        '</div>' +
      '</div>';
    }

    function renderPage() {
      var c = document.getElementById('view-container');
      var titleEl = document.getElementById('page-title');
      var subEl = document.getElementById('page-sub');
      subEl.textContent = 'ปีงบประมาณ พ.ศ. ' + FY + ' · ' + (DB.settings.schoolName || '');

      if (PAGE === 'dash') {
        titleEl.textContent = 'แดชบอร์ดภาพรวมการเงิน';
        c.innerHTML = renderDashboard();
      } else if (PAGE === 'plan') {
        titleEl.textContent = 'ระบบแผนงาน / โครงการและงบประมาณ';
        c.innerHTML = renderPlans();
      } else if (PAGE === 'fin') {
        titleEl.textContent = 'ระบบควบคุมการเงิน (สมุดบัญชี / ทะเบียนคุม)';
        c.innerHTML = renderFinance();
      } else if (PAGE === 'docs') {
        titleEl.textContent = 'เอกสารราชการและส่งออก (Word / PDF / A4)';
        setPrintOrientation(DOC_TAB === 'cashbook' ? 'landscape' : ORIENTATION);
        c.innerHTML = renderDocs();
      } else if (PAGE === 'eval') {
        titleEl.textContent = 'ประเมินสัมฤทธิผลฯ ผู้อำนวยการสถานศึกษา (PA)';
        setPrintOrientation('portrait');
        c.innerHTML = renderEval();
      } else if (PAGE === 'set') {
        titleEl.textContent = 'ตั้งค่าระบบและฐานข้อมูล';
        c.innerHTML = renderSettings();
      }
    }

    function renderDashboard() {
      var rows = computeBalances();
      var tOpen = 0, tRec = 0, tPay = 0, tBal = 0, tCash = 0, tBank = 0;
      rows.forEach(function (r) { tOpen += r.open; tRec += r.rec; tPay += r.pay; tBal += r.bal; tCash += r.cash; tBank += r.bank; });
      return '<div class="kpi-grid">' +
        '<div class="kpi"><div class="kpi-label">ยอดยกมา + เงินรับรวม</div><div class="kpi-val num">' + fmt(tOpen + tRec) + ' ฿</div></div>' +
        '<div class="kpi"><div class="kpi-label">เบิกจ่ายสะสม</div><div class="kpi-val num" style="color:var(--red)">' + fmt(tPay) + ' ฿</div></div>' +
        '<div class="kpi"><div class="kpi-label">คงเหลือสุทธิ</div><div class="kpi-val num" style="color:var(--green)">' + fmt(tBal) + ' ฿</div></div>' +
        '<div class="kpi"><div class="kpi-label">เงินสดในมือ / เงินฝากธนาคาร</div><div class="kpi-val num" style="font-size:15px">' + fmt(tCash) + ' / ' + fmt(tBank) + ' ฿</div></div>' +
      '</div>' +
      '<div class="card"><h3 style="margin-top:0">สรุปสถานะการเงินแยกตามประเภทเงิน ปี ' + FY + '</h3>' +
      '<div class="table-wrap"><table><thead><tr><th>ประเภทเงิน</th><th class="tr">ยกมา</th><th class="tr">รับระหว่างปี</th><th class="tr">จ่ายระหว่างปี</th><th class="tr">เงินสด</th><th class="tr">ธนาคาร</th><th class="tr">คงเหลือ</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + esc(r.name) + '</td><td class="tr num">' + fmt(r.open) + '</td><td class="tr num text-green">' + fmt(r.rec) + '</td><td class="tr num text-red">' + fmt(r.pay) + '</td><td class="tr num">' + fmt(r.cash) + '</td><td class="tr num">' + fmt(r.bank) + '</td><td class="tr num"><strong>' + fmt(r.bal) + '</strong></td></tr>';
      }).join('') +
      '</tbody></table></div></div>';
    }

    function renderFinance() {
      var tabs = '<div class="subtabs">' +
        '<button class="subtab ' + (FIN_TAB==='ledger'?'active':'') + '" onclick="FIN_TAB=\\'ledger\\';renderPage()">1. บันทึกรับ-จ่าย (สมุดเงินสด)</button>' +
        '<button class="subtab ' + (FIN_TAB==='reg'?'active':'') + '" onclick="FIN_TAB=\\'reg\\';setPrintOrientation(\\'landscape\\');renderPage()">2. ทะเบียนคุมเงินนอกงบฯ</button>' +
        '<button class="subtab ' + (FIN_TAB==='daily'?'active':'') + '" onclick="FIN_TAB=\\'daily\\';setPrintOrientation(\\'portrait\\');renderPage()">3. รายงานคงเหลือประจำวัน</button>' +
      '</div>';

      if (FIN_TAB === 'ledger') {
        var txs = DB.transactions.filter(function (t) { return Number(t.fy) === Number(FY); }).slice().sort(function (a,b) { return a.date < b.date ? 1 : -1; });
        var form = '<div class="card"><h3 style="margin-top:0">ลงรายการรับ - จ่ายเงิน</h3>' +
          '<form onsubmit="submitTx(event)" class="form-grid">' +
            '<label class="field">วันที่<input id="tx-date" type="date" value="' + todayISO() + '" required /></label>' +
            '<label class="field">ประเภทเงิน<select id="tx-fund">' + DB.funds.map(function(f){ return '<option value="'+esc(f.id)+'">'+esc(f.name)+'</option>'; }).join('') + '</select></label>' +
            '<label class="field">ชนิดเอกสาร<select id="tx-pre" onchange="onPreChange(this.value)"><option value="บจ">บจ (จ่ายเงิน)</option><option value="บค">บค (ใบสำคัญจ่าย)</option><option value="บร">บร (รับเงิน)</option><option value="open">ยอดยกมา</option></select></label>' +
            '<label class="field">เลขที่เอกสาร<input id="tx-doc" placeholder="เช่น บค 1/2570" required /></label>' +
            '<label class="field">รายการ<input id="tx-desc" placeholder="รายละเอียด" required /></label>' +
            '<label class="field">รับ (บาท)<input id="tx-rec" type="number" step="0.01" min="0" value="0" /></label>' +
            '<label class="field">จ่าย (บาท)<input id="tx-pay" type="number" step="0.01" min="0" value="0" /></label>' +
            '<label class="field">แหล่งเก็บ<select id="tx-loc"><option value="bank">เงินฝากธนาคาร</option><option value="cash">เงินสดในมือ</option><option value="depo">ฝากส่วนราชการ</option></select></label>' +
            '<div style="display:flex;align-items:flex-end"><button type="submit" class="btn btn-primary">บันทึกลง Google Sheet</button></div>' +
          '</form>' +
          '<div class="hint" style="margin-top:6px">* ระบบบังคับให้เอกสาร บค / บจ ลงช่องจ่ายโดยอัตโนมัติ ป้องกันตัวเลขติดลบในช่องรับ</div>' +
        '</div>';

        var table = '<div class="card"><div class="table-wrap"><table><thead><tr><th>วันที่</th><th>ที่เอกสาร</th><th>ประเภทเงิน</th><th>รายการ</th><th class="tr">รับ</th><th class="tr">จ่าย</th><th>แหล่งเก็บ</th><th class="tc">ลบ</th></tr></thead><tbody>' +
          txs.map(function (t) {
            var rp = splitRecPay(t);
            return '<tr><td>' + thDate(t.date) + '</td><td>' + esc(t.doc || '-') + '</td><td>' + esc(fundName(t.fund)) + '</td><td>' + esc(t.desc) + '</td>' +
              '<td class="tr num text-green">' + (rp.rec > 0 ? fmt(rp.rec) : '-') + '</td>' +
              '<td class="tr num text-red">' + (rp.pay > 0 ? fmt(rp.pay) : '-') + '</td>' +
              '<td>' + esc(locThai(t.loc)) + '</td>' +
              '<td class="tc"><button class="btn btn-danger" onclick="removeTx(\\'' + esc(t.id) + '\\')">ลบ</button></td></tr>';
          }).join('') +
        '</tbody></table></div></div>';
        return tabs + form + table;
      }

      if (FIN_TAB === 'reg') {
        return tabs + '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
            '<strong>ทะเบียนคุมเงินนอกงบประมาณ (แนะนำ A4 แนวนอน)</strong>' +
            '<button class="btn btn-primary" onclick="printWithOrientation(\\'landscape\\')">พิมพ์ A4 แนวนอน</button>' +
          '</div>' +
          renderCashbookHtml() +
        '</div>';
      }

      return tabs + '<div class="card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
          '<strong>รายงานเงินคงเหลือประจำวัน (A4 แนวตั้ง)</strong>' +
          '<button class="btn btn-primary" onclick="printWithOrientation(\\'portrait\\')">พิมพ์ A4 แนวตั้ง</button>' +
        '</div>' +
        renderDailyBalanceHtml() +
      '</div>';
    }

    function onPreChange(val) {
      var recEl = document.getElementById('tx-rec');
      var payEl = document.getElementById('tx-pay');
      if (val === 'บค' || val === 'บจ') { if (recEl) recEl.value = '0'; }
      else if (val === 'บร' || val === 'open') { if (payEl) payEl.value = '0'; }
    }

    function submitTx(e) {
      e.preventDefault();
      var pre = document.getElementById('tx-pre').value;
      var rec = Number(document.getElementById('tx-rec').value) || 0;
      var pay = Number(document.getElementById('tx-pay').value) || 0;
      var doc = document.getElementById('tx-doc').value.trim();
      var desc = document.getElementById('tx-desc').value.trim();
      if ((pre === 'บค' || pre === 'บจ') && rec > 0 && pay === 0) {
        pay = rec; rec = 0;
      }
      var tx = {
        date: document.getElementById('tx-date').value,
        fy: FY,
        fund: document.getElementById('tx-fund').value,
        doc: doc,
        desc: desc,
        rec: rec,
        pay: pay,
        loc: document.getElementById('tx-loc').value,
        kind: pre === 'open' ? 'open' : 'normal',
        by: 'admin'
      };
      Swal.fire({ title: 'กำลังบันทึก...', allowOutsideClick: false, didOpen: function(){ Swal.showLoading(); } });
      callGas('saveTransaction', tx).then(function (saved) {
        DB.transactions.push(saved);
        Swal.fire('บันทึกสำเร็จ', 'แยกลงรับ/จ่ายเรียบร้อยแล้ว', 'success');
        renderPage();
      }).catch(function (err) { Swal.fire('ข้อผิดพลาด', err.message, 'error'); });
    }

    function removeTx(id) {
      Swal.fire({ title: 'ยืนยันการลบรายการ?', icon: 'warning', showCancelButton: true, confirmButtonText: 'ลบ' }).then(function (r) {
        if (!r.isConfirmed) return;
        callGas('deleteTransaction', id).then(function () {
          DB.transactions = DB.transactions.filter(function (x) { return x.id !== id; });
          renderPage();
        });
      });
    }

    function renderCashbookHtml() {
      var list = DB.transactions.filter(function (t) { return Number(t.fy) === Number(FY); }).slice().sort(function (a,b) { return a.date < b.date ? -1 : 1; });
      var tRec = 0, tPay = 0;
      var body = list.map(function (t) {
        var rp = splitRecPay(t);
        tRec += rp.rec; tPay += rp.pay;
        return '<tr><td>' + thDate(t.date) + '</td><td>' + esc(t.doc || '-') + '</td><td>' + esc(fundName(t.fund)) + '</td><td>' + esc(t.desc) + '</td>' +
          '<td class="tr num">' + (rp.rec > 0 ? fmt(rp.rec) : '-') + '</td><td class="tr num">' + (rp.pay > 0 ? fmt(rp.pay) : '-') + '</td><td>' + esc(locThai(t.loc)) + '</td></tr>';
      }).join('');
      return docHeaderHtml('สมุดเงินสดรับ - จ่าย (A4 แนวนอน)') +
        '<div class="table-wrap"><table><thead><tr><th>วันที่</th><th>ที่เอกสาร</th><th>ประเภทเงิน</th><th>รายการ</th><th class="tr">รับ (บาท)</th><th class="tr">จ่าย (บาท)</th><th>แหล่งเก็บ</th></tr></thead>' +
        '<tbody>' + body + '</tbody>' +
        '<tfoot><tr style="font-weight:700;background:#eef2ff"><td colspan="4" class="tr">รวมทั้งสิ้น</td><td class="tr num">' + fmt(tRec) + '</td><td class="tr num">' + fmt(tPay) + '</td><td>คงเหลือ ' + fmt(tRec - tPay) + '</td></tr></tfoot></table></div>';
    }

    function renderDailyBalanceHtml() {
      var rows = computeBalances();
      var sc = 0, sb = 0, sd = 0, st = 0;
      var body = rows.map(function (r) {
        sc += r.cash; sb += r.bank; sd += r.depo; st += r.bal;
        return '<tr><td>' + esc(r.name) + '</td><td class="tr num">' + fmt(r.cash) + '</td><td class="tr num">' + fmt(r.bank) + '</td><td class="tr num">' + fmt(r.depo) + '</td><td class="tr num"><strong>' + fmt(r.bal) + '</strong></td></tr>';
      }).join('');
      return docHeaderHtml('รายงานเงินคงเหลือประจำวัน (A4 แนวตั้ง)') +
        '<table><thead><tr><th>ประเภทเงิน</th><th class="tr">เงินสดในมือ</th><th class="tr">เงินฝากธนาคาร</th><th class="tr">เงินฝากส่วนราชการ</th><th class="tr">รวมคงเหลือ</th></tr></thead>' +
        '<tbody>' + body + '<tr style="font-weight:700;background:#eef2ff"><td>รวมทั้งสิ้น</td><td class="tr num">' + fmt(sc) + '</td><td class="tr num">' + fmt(sb) + '</td><td class="tr num">' + fmt(sd) + '</td><td class="tr num">' + fmt(st) + '</td></tr></tbody></table>';
    }

    function renderDocs() {
      var isLand = DOC_TAB === 'cashbook';
      var oriLabel = ORIENTATION === 'landscape' ? 'A4 แนวนอน' : 'A4 แนวตั้ง';
      var tabs = '<div class="subtabs">' +
        '<button class="subtab ' + (DOC_TAB==='cashbook'?'active':'') + '" onclick="DOC_TAB=\\'cashbook\\';setPrintOrientation(\\'landscape\\');renderPage()">สมุดเงินสด (แนวนอน)</button>' +
        '<button class="subtab ' + (DOC_TAB==='daily'?'active':'') + '" onclick="DOC_TAB=\\'daily\\';setPrintOrientation(\\'portrait\\');renderPage()">รายงานคงเหลือประจำวัน (แนวตั้ง)</button>' +
        '<button class="subtab ' + (DOC_TAB==='part3'?'active':'') + '" onclick="DOC_TAB=\\'part3\\';setPrintOrientation(\\'portrait\\');renderPage()">ส่วนที่ 3 เงินคงเหลือตามประเภท</button>' +
      '</div>';
      var bar = '<div class="card no-print" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
        '<div><strong>หน้ากระดาษ:</strong> ' + oriLabel + ' <button class="btn btn-outline" onclick="setPrintOrientation(ORIENTATION===\\'landscape\\'?\\'portrait\\':\\'landscape\\');renderPage()">สลับ แนวตั้ง/แนวนอน</button></div>' +
        '<div style="display:flex;gap:8px">' +
          '<button class="btn btn-outline" onclick="exportDocWord()">ส่งออก Word (.doc)</button>' +
          '<button class="btn btn-primary" onclick="printWithOrientation(ORIENTATION)">พิมพ์ / บันทึก PDF (' + oriLabel + ')</button>' +
        '</div>' +
      '</div>';

      var body = DOC_TAB === 'cashbook' ? renderCashbookHtml() : renderDailyBalanceHtml();
      return tabs + bar + '<div class="card" id="doc-print-box">' + body + '</div>';
    }

    function printWithOrientation(ori) {
      setPrintOrientation(ori);
      setTimeout(function () { window.print(); }, 100);
    }

    function exportDocWord() {
      var box = document.getElementById('doc-print-box');
      if (!box) return;
      var pageCss = ORIENTATION === 'landscape'
        ? 'size: 29.7cm 21cm; mso-page-orientation: landscape; margin: 1.2cm;'
        : 'size: 21cm 29.7cm; mso-page-orientation: portrait; margin: 1.4cm;';
      var html = '<!doctype html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="th"><head><meta charset="utf-8"><style>@page Section1 {' + pageCss + '} div.Section1 { page: Section1; } body { font-family: "TH SarabunPSK","Sarabun",sans-serif; font-size: 14pt; } table { width:100%; border-collapse:collapse; } th,td { border:1px solid #333; padding:4pt 6pt; } .tr{text-align:right}</style></head><body><div class="Section1">' + box.innerHTML + '</div></body></html>';
      var blob = new Blob(['\\ufeff', html], { type: 'application/msword;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'เอกสารการเงิน_' + DOC_TAB + '_' + FY + '.doc';
      a.click();
    }

    function renderPlans() {
      var list = DB.plans.filter(function (p) { return Number(p.fy) === Number(FY); });
      return '<div class="card"><h3 style="margin-top:0">โครงการตามแผนปฏิบัติการ ปีงบประมาณ ' + FY + '</h3>' +
        '<div class="table-wrap"><table><thead><tr><th>โครงการ</th><th>ฝ่ายงาน</th><th>ประเภทเงิน</th><th class="tr">งบตามแผน (บาท)</th></tr></thead><tbody>' +
        (list.length ? list.map(function (p) {
          return '<tr><td>' + esc(p.project) + '</td><td>' + esc(p.dept) + '</td><td>' + esc(fundName(p.fund)) + '</td><td class="tr num">' + fmt(p.amount) + '</td></tr>';
        }).join('') : '<tr><td colspan="4" class="tc hint">ยังไม่มีโครงการในปีงบประมาณนี้</td></tr>') +
        '</tbody></table></div></div>';
    }

    function renderEval() {
      var list = DB.directorEval || [];
      return '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
        '<strong>แบบประเมินสัมฤทธิผลการปฏิบัติงาน ผู้อำนวยการสถานศึกษา (PA)</strong>' +
        '<button class="btn btn-primary no-print" onclick="printWithOrientation(\\'portrait\\')">พิมพ์รายงาน (A4 แนวตั้ง)</button>' +
      '</div><table><thead><tr><th>ด้าน</th><th>ตัวชี้วัด</th><th class="tc">น้ำหนัก</th><th class="tc">คะแนน</th></tr></thead><tbody>' +
      (list.length ? list.map(function (d) {
        return '<tr><td>' + esc(d.aspect) + '</td><td>' + esc(d.indicator) + '</td><td class="tc num">' + d.weight + '%</td><td class="tc num">' + d.score + '</td></tr>';
      }).join('') : '<tr><td colspan="4" class="tc hint">ยังไม่มีรายการตัวชี้วัดใน Google Sheets</td></tr>') +
      '</tbody></table></div>';
    }

    function renderSettings() {
      var s = DB.settings || {};
      return '<div class="card"><h3 style="margin-top:0">ข้อมูลสถานศึกษา</h3>' +
        '<form onsubmit="saveSchoolForm(event)" class="form-grid">' +
          '<label class="field">ชื่อโรงเรียน<input id="s-name" value="' + esc(s.schoolName || '') + '" required /></label>' +
          '<label class="field">สังกัด<input id="s-aff" value="' + esc(s.affiliation || '') + '" /></label>' +
          '<label class="field">ผู้อำนวยการ<input id="s-dir" value="' + esc(s.director || '') + '" /></label>' +
          '<label class="field">เจ้าหน้าที่การเงิน<input id="s-fin" value="' + esc(s.financeName || '') + '" /></label>' +
          '<div style="display:flex;align-items:flex-end"><button type="submit" class="btn btn-primary">บันทึกข้อมูลลง Google Sheets</button></div>' +
        '</form></div>';
    }

    function saveSchoolForm(e) {
      e.preventDefault();
      var next = Object.assign({}, DB.settings, {
        schoolName: document.getElementById('s-name').value,
        affiliation: document.getElementById('s-aff').value,
        director: document.getElementById('s-dir').value,
        financeName: document.getElementById('s-fin').value
      });
      callGas('saveSettings', next).then(function () {
        DB.settings = next;
        Swal.fire('บันทึกสำเร็จ', '', 'success');
        renderPage();
      });
    }

    reloadAll();
  ${closingScript}
</body>
</html>
`;
}

export interface GasNetlifyOptions {
  schoolName: string;
  spreadsheetId: string;
  fy: number;
  gasUrl: string;
  autoUpdateOnLoad: boolean;
  refreshIntervalSec: number;
}

export function generateFullGasCodeGs(opts: GasNetlifyOptions): string {
  const safeSheetId = (opts.spreadsheetId || '').trim().replace(/'/g, "\\'");
  const safeSchool = (opts.schoolName || 'โรงเรียนบ้านคอนศรีบะสะแบง').trim().replace(/'/g, "\\'");
  const safeFy = Number(opts.fy) || 2570;

  return `/**
 * ระบบบริหารการเงินสถานศึกษา (Full Edition: Google Apps Script + Netlify Bridge)
 * หน่วยงาน: ${safeSchool}
 * ปีงบประมาณเริ่มต้น: ${safeFy}
 * โครงสร้าง:
 *   - ไฟล์ 1: Code.gs (Backend Google Apps Script + JSON REST API สำหรับ Netlify)
 *   - ไฟล์ 2: Index.html (GAS Web App ตั้งชื่อไฟล์ว่า Index ตัว I ใหญ่)
 *   - หรือดาวน์โหลด index.html (Netlify) เพื่อ Deploy ผ่าน Netlify Drop ได้ทันที
 */

if (typeof CONFIG === 'undefined') {
  var CONFIG = {
    SHEET_ID: '${safeSheetId}',
    DEFAULT_SCHOOL_NAME: '${safeSchool}',
    DEFAULT_FY: ${safeFy}
  };
}

const CORE_SHEETS = [
  { title: 'FIN_FundTypes', headers: ['id', 'name', 'group', 'color'] },
  { title: 'FIN_Transactions', headers: ['id', 'date', 'fy', 'fund', 'doc', 'desc', 'rec', 'pay', 'loc', 'kind', 'by', 'bank', 'refLink'] },
  { title: 'FIN_Settings', headers: ['key', 'value'] },
  { title: 'FIN_Assets', headers: ['key', 'dataUrl'] },
  { title: 'FIN_Alloc', headers: ['fy', 'json', 'by', 'date'] },
  { title: 'FIN_Loans', headers: ['id', 'no', 'date', 'fy', 'fund', 'borrower', 'purpose', 'amount', 'due', 'txId', 'by'] },
  { title: 'FIN_LoanRets', headers: ['id', 'loan', 'date', 'fy', 'fund', 'voucherNo', 'voucher', 'cashNo', 'cash', 'loc', 'bank', 'txId', 'by'] },
  { title: 'FIN_Reports', headers: ['id', 'fy', 'plan', 'project', 'dept', 'approved', 'spent', 'summary', 'issues', 'status', 'reporter', 'date', 'by', 'files'] },
  { title: 'FIN_Plans', headers: ['id', 'fy', 'fund', 'dept', 'project', 'amount', 'note'] },
  { title: 'FIN_Requests', headers: ['id', 'date', 'fy', 'plan', 'fund', 'dept', 'project', 'item', 'amount', 'person', 'status', 'refLink', 'txId', 'by'] },
  { title: 'FIN_Subsidy', headers: ['id', 'fy', 'level', 'count', 'small', 'total', 'by', 'date', 'grades', 'rates', 'amounts'] },
  { title: 'FIN_Banks', headers: ['id', 'bank', 'accountNo', 'accountName', 'note', 'active'] },
  { title: 'FIN_Users', headers: ['username', 'name', 'role', 'active', 'pw', 'permissionsJson'] },
  { title: 'FIN_Receipts', headers: ['id', 'fy', 'bookNo', 'receiptNo', 'date', 'desc', 'payer', 'amount', 'collector', 'cancelled'] },
  { title: 'FIN_ReceiptReq', headers: ['id', 'date', 'bookType', 'qtyRequested', 'qtyIssued', 'rangeNote', 'requester', 'approver'] },
  { title: 'FIN_DirectorEval', headers: ['id', 'aspect', 'indicator', 'target', 'result', 'score', 'weight', 'evidence'] },
  { title: 'คลังเอกสาร_PDF', headers: ['รหัส', 'ปีงบประมาณ', 'รหัสรายงาน', 'ชื่อเอกสารรายงาน', 'ชื่อไฟล์ PDF', 'ลิงก์ Google Drive', 'วันที่สร้าง', 'ผู้จัดทำ'] },
  { title: 'FIN_ActionPlanBooks', headers: ['fy', 'json', 'by', 'date'] }
];

const THAI_REPORT_TABS = [
  'รายงานส่วนที่_1', 'รายงานส่วนที่_2', 'รายงานส่วนที่_3', 'รายงานส่วนที่_4_รับ', 'รายงานส่วนที่_4_จ่าย',
  'รายงานส่วนที่_5', 'สมุดเงินสด', 'รายงานเงินคงเหลือประจำวัน',
  'ทะเบียนคุมเงินนอกงบประมาณ', 'ทะเบียนคุมเงินฝากธนาคาร', 'ทะเบียนคุมเงินอุดหนุนทั่วไป',
  'ทะเบียนเงินกิจกรรมพัฒนาผู้เรียน', 'ทะเบียนเงินลูกเสือ_เนตรนารี', 'ทะเบียนคุมเงินค่ายุวกาชาด',
  'ทะเบียนคุมเงินภาษีหัก_ณ_ที่จ่าย', 'ทะเบียนคุมปัจจัยพื้นฐานยากจน', 'ทะเบียนคุมเงินอุดหนุนอาหารกลางวัน',
  'บันทึกการเก็บรักษาเงิน', 'ใบส่งรายได้แผ่นดิน', 'รายงานใบเสร็จ', 'คลังเอกสาร_PDF'
];

const DEFAULT_FUNDS = [
  { id: 'F01', name: 'เงินโครงการอาหารกลางวันในโรงเรียน', group: 'เงินอุดหนุน', color: '#2563eb' },
  { id: 'F02', name: 'เงินอุดหนุนค่าใช้จ่ายรายหัวก่อนประถม', group: 'เงินอุดหนุน', color: '#7c3aed' },
  { id: 'F03', name: 'เงินอุดหนุนค่าใช้จ่ายรายหัวประถม', group: 'เงินอุดหนุน', color: '#9333ea' },
  { id: 'F04', name: 'เงินอุดหนุนทั่วไป', group: 'เงินอุดหนุน', color: '#98a978' },
  { id: 'F05', name: 'เงินปัจจัยพื้นฐานสำหรับนักเรียนยากจน', group: 'เงินอุดหนุน', color: '#8b5cf6' },
  { id: 'F07', name: 'เงินอุดหนุนค่าเครื่องแบบนักเรียน', group: 'เงินอุดหนุน', color: '#0891b2' },
  { id: 'F08', name: 'เงินอุดหนุนอุปกรณ์การเรียน', group: 'เงินอุดหนุน', color: '#059669' },
  { id: 'F09', name: 'เงินอุดหนุนค่าหนังสือแบบเรียน', group: 'เงินอุดหนุน', color: '#65a30d' },
  { id: 'F10', name: 'เงินค่ากิจกรรมพัฒนาผู้เรียน', group: 'เงินอุดหนุน', color: '#ea580c' },
  { id: 'F11', name: 'เงินอุดหนุนอื่น ๆ', group: 'เงินอุดหนุนอื่น', color: '#64748b' },
  { id: 'F12', name: 'เงินรายได้สถานศึกษา', group: 'เงินรายได้สถานศึกษา', color: '#dc2626' },
  { id: 'F13', name: 'เงินรายได้แผ่นดิน', group: 'เงินรายได้แผ่นดิน', color: '#e11d48' },
  { id: 'F14', name: 'เงินประกันสัญญา', group: 'เงินประกัน/ภาษี', color: '#475569' },
  { id: 'F15', name: 'เงินภาษีหัก ณ ที่จ่าย', group: 'เงินประกัน/ภาษี', color: '#78716c' },
  { id: 'F16', name: 'เงินกองทุนความเสมอภาคทางการศึกษา กสศ.', group: 'เงินอุดหนุน', color: '#da980a' },
  { id: 'F17', name: 'เงินดอกผลกองทุนโครงการอาหารกลางวัน', group: 'เงินอุดหนุน', color: '#987d16' },
  { id: 'F18', name: 'เงินงบประมาณ', group: 'เงินงบประมาณ', color: '#989569' },
  { id: 'F19', name: 'เงินอื่น ๆ', group: 'อื่น ๆ', color: '#94a3b8' }
];

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Web App Entry (GAS Web App + GET JSON API)
 */
function doGet(e) {
  if (e && e.parameter && (e.parameter.api === '1' || e.parameter.action)) {
    try {
      var act = e.parameter.action || 'getFullSnapshot';
      if (act === 'getFullSnapshot' || act === 'getInitialData') {
        return jsonOut_({ ok: true, data: getFullSnapshot(e.parameter.sheetId || '') });
      }
      return jsonOut_({ ok: false, error: 'Unknown GET action: ' + act });
    } catch (err) {
      return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
    }
  }

  var out;
  try {
    out = HtmlService.createHtmlOutputFromFile('Index');
  } catch (err1) {
    try {
      out = HtmlService.createHtmlOutputFromFile('index');
    } catch (err2) {
      var errMsg = (err2 && err2.message ? err2.message : String(err2))
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return HtmlService.createHtmlOutput(
        '<!doctype html><html lang="th"><head><meta charset="utf-8"></head>' +
        '<body style="font-family:sans-serif;padding:24px;background:#f8fafc;color:#0f172a">' +
        '<div style="max-width:600px;margin:24px auto;background:#fff;border:1px solid #fecaca;border-radius:12px;padding:20px">' +
        '<h2 style="margin:0 0 8px;color:#b91c1c">ไม่พบไฟล์ HTML ใน Google Apps Script</h2>' +
        '<p style="margin:0 0 12px;font-size:14px;color:#334155">กรุณาสร้างไฟล์ HTML ชื่อ <b>Index</b> (หรือ <b>index</b>) แล้ววางโค้ดฉบับเต็มจากแท็บ <b>Index.html (GAS Web App รุ่นเต็ม)</b> จากนั้นบันทึกและ Deploy เวอร์ชันใหม่</p>' +
        '<pre style="background:#fef2f2;padding:10px;border-radius:8px;font-size:12px;overflow:auto">' + errMsg + '</pre>' +
        '</div></body></html>'
      )
        .setTitle('ไม่พบไฟล์ Index.html - ' + CONFIG.DEFAULT_SCHOOL_NAME)
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    }
  }
  return out
    .setTitle('ระบบบริหารการเงินสถานศึกษา - ' + CONFIG.DEFAULT_SCHOOL_NAME)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * JSON POST RPC Bridge สำหรับหน้าเว็บ Netlify index.html เชื่อมข้อมูลตรงกับ Google Sheets & Drive
 */
function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    var action = body.action || '';
    var args = Array.isArray(body.args) ? body.args : (body.payload !== undefined ? [body.payload] : []);
    var handlers = {
      initializeSheets: function (sid) { return initializeSheets(sid); },
      getFullSnapshot: function (sid) { return getFullSnapshot(sid); },
      getInitialData: function (sid) { return getFullSnapshot(sid); },
      syncFullSnapshot: function (sid, snap) { return syncFullSnapshot(sid, snap); },
      getUsersFromSheet: function (sid) { return getUsersFromSheet(sid); },
      syncUsersToSheet: function (sid, users) { return syncUsersToSheet(sid, users); },
      saveThaiReport: function (sid, title, rows2D) { return saveThaiReport(sid, title, rows2D); },
      uploadFileToDrive: function (fid, fy, fn, b64, mime) { return uploadFileToDrive(fid, fy, fn, b64, mime); },
      savePdfToDrive: function (fid, fy, rk, rt, fn, b64, by, sid) { return savePdfToDrive(fid, fy, rk, rt, fn, b64, by, sid); }
    };
    if (!handlers[action]) {
      return jsonOut_({ ok: false, error: 'Unsupported action: ' + action });
    }
    var result = handlers[action].apply(null, args);
    return jsonOut_({ ok: true, data: result });
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function getSpreadsheet_(customSheetId) {
  var id = String(customSheetId || CONFIG.SHEET_ID || '').trim();
  if (id) {
    return SpreadsheetApp.openById(id);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function numRound_(n) {
  if (typeof n === 'number') return isNaN(n) ? 0 : Math.round(n * 100) / 100;
  var s = String(n === null || n === undefined ? '' : n).replace(/[,\\s฿บาท]/g, '').trim();
  if (!s || s === '-') return 0;
  var v = Number(s);
  return isNaN(v) ? 0 : Math.round(v * 100) / 100;
}

function sanitizeHex_(color, fallback) {
  var s = String(color || '').trim();
  var m6 = s.match(/^#([0-9a-fA-F]{6})/);
  if (m6) return '#' + m6[1].toLowerCase();
  var m3 = s.match(/^#([0-9a-fA-F]{3})$/);
  if (m3) return '#' + m3[1].toLowerCase();
  return fallback || '#64748b';
}

function todayISO_() {
  return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
}

function genId_(prefix) {
  return prefix + '_' + new Date().getTime() + '_' + Math.floor(Math.random() * 1000);
}

function jsonParseSafe_(str, fallback) {
  if (!str) return fallback;
  try { return JSON.parse(String(str)); } catch (e) { return fallback; }
}

function isTruthyFlag_(v) {
  var s = String(v === undefined || v === null ? '' : v).trim().toUpperCase();
  return s === 'Y' || s === 'TRUE' || s === '1';
}

function isFalsyFlag_(v) {
  var s = String(v === undefined || v === null ? '' : v).trim().toUpperCase();
  return s === 'N' || s === 'FALSE' || s === '0';
}

function normalizeTx_(raw) {
  var doc = String(raw.doc || '').trim();
  var desc = String(raw.desc || '').trim();
  var rec = numRound_(raw.rec);
  var pay = numRound_(raw.pay);
  var kindRaw = String(raw.kind || 'normal').trim();
  var kind = (kindRaw === 'open' || kindRaw === 'loan' || kindRaw === 'loanret') ? kindRaw : 'normal';

  if (rec < 0 && pay === 0) { pay = Math.abs(rec); rec = 0; }
  else if (pay < 0 && rec === 0) { rec = Math.abs(pay); pay = 0; }

  if (kind === 'open' && pay > 0 && /^(บคล|บค|บจ|บก|บย)/i.test(doc)) kind = 'normal';
  if (kind === 'normal' && /^(บคล|บค|บจ|บก)/i.test(doc) && rec > 0 && pay === 0 && !/รับคืน|ยกมา/i.test(desc)) {
    pay = rec; rec = 0;
  }

  return {
    id: String(raw.id || genId_('T')),
    date: String(raw.date || todayISO_()).slice(0, 10),
    fy: Number(raw.fy) || CONFIG.DEFAULT_FY,
    fund: String(raw.fund || 'F01').trim(),
    doc: doc,
    desc: desc,
    rec: numRound_(rec > 0 ? rec : 0),
    pay: numRound_(pay > 0 ? pay : 0),
    loc: String(raw.loc || 'bank').trim() || 'bank',
    kind: kind,
    by: String(raw.by || 'system').trim(),
    bank: String(raw.bank || '').trim(),
    refLink: String(raw.refLink || '').trim()
  };
}

/**
 * กดเรียกใช้ (Run) 1 ครั้งใน Apps Script Editor เพื่อสร้างแท็บฐานข้อมูลทั้งหมด
 */
function initializeSheets(customSheetId) {
  return setupSheetStructure_(customSheetId);
}

function setupSheetStructure_(customSheetId) {
  var ss = getSpreadsheet_(customSheetId);
  var existing = {};
  ss.getSheets().forEach(function (sh) { existing[sh.getName()] = sh; });

  CORE_SHEETS.forEach(function (cfg) {
    var sh = existing[cfg.title];
    if (!sh) {
      sh = ss.insertSheet(cfg.title);
      existing[cfg.title] = sh;
    }
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, cfg.headers.length).setValues([cfg.headers]).setFontWeight('bold').setBackground('#e2e8f0');
      sh.setFrozenRows(1);
    }
  });

  THAI_REPORT_TABS.forEach(function (tabName) {
    if (!existing[tabName]) ss.insertSheet(tabName);
  });

  var fundSh = existing['FIN_FundTypes'];
  if (fundSh.getLastRow() <= 1) {
    var rows = DEFAULT_FUNDS.map(function (f) { return [f.id, f.name, f.group, f.color]; });
    fundSh.getRange(2, 1, rows.length, 4).setValues(rows);
  } else {
    var curIds = fundSh.getRange(2, 1, fundSh.getLastRow() - 1, 1).getValues();
    var seen = {};
    curIds.forEach(function (r) { var id = String(r[0] || '').trim(); if (id) seen[id] = true; });
    var missing = DEFAULT_FUNDS.filter(function (f) { return !seen[f.id]; })
      .map(function (f) { return [f.id, f.name, f.group, f.color]; });
    if (missing.length > 0) {
      fundSh.getRange(fundSh.getLastRow() + 1, 1, missing.length, 4).setValues(missing);
    }
  }
  return { ok: true, spreadsheetUrl: ss.getUrl(), tabsCount: CORE_SHEETS.length + THAI_REPORT_TABS.length };
}

function readSheetRows_(ss, sheetName) {
  var sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() <= 1) return [];
  var values = sh.getDataRange().getValues();
  var tz = 'Asia/Bangkok';
  return values.slice(1).map(function (row) {
    return row.map(function (cell) {
      if (cell instanceof Date) return Utilities.formatDate(cell, tz, 'yyyy-MM-dd');
      return cell === undefined || cell === null ? '' : cell;
    });
  }).filter(function (row) {
    return row.join('').trim() !== '';
  });
}

function writeSheetMatrix_(ss, sheetName, matrix) {
  var sh = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);
  sh.clearContents();
  if (matrix.length > 0 && matrix[0].length > 0) {
    sh.getRange(1, 1, matrix.length, matrix[0].length).setValues(matrix);
  }
}

function getFullSnapshot(customSheetId) {
  var ss = getSpreadsheet_(customSheetId);
  setupSheetStructure_(customSheetId);

  var fundsRows = readSheetRows_(ss, 'FIN_FundTypes');
  var funds = fundsRows.length ? fundsRows.map(function (r) {
    return {
      id: String(r[0]).trim(),
      name: String(r[1] || '').trim(),
      group: String(r[2] || '').trim(),
      color: sanitizeHex_(r[3], '#64748b')
    };
  }) : DEFAULT_FUNDS;

  var transactions = readSheetRows_(ss, 'FIN_Transactions').map(function (r) {
    return normalizeTx_({
      id: r[0], date: r[1], fy: r[2], fund: r[3], doc: r[4], desc: r[5],
      rec: r[6], pay: r[7], loc: r[8], kind: r[9], by: r[10], bank: r[11], refLink: r[12]
    });
  });

  var settingsMap = {};
  var sentMarkers = {};
  readSheetRows_(ss, 'FIN_Settings').forEach(function (r) {
    var k = String(r[0] || '').trim();
    var v = String(r[1] || '');
    if (!k) return;
    if (k.indexOf('sent_') === 0) sentMarkers[k.slice(5)] = v;
    else settingsMap[k] = v;
  });

  var settings = {
    schoolName: settingsMap.schoolName || CONFIG.DEFAULT_SCHOOL_NAME,
    affiliation: settingsMap.affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษา',
    district: settingsMap.district || '',
    province: settingsMap.province || '',
    schoolCode: settingsMap.schoolCode || '',
    schoolSize: settingsMap.schoolSize === 'large' ? 'large' : 'small',
    director: settingsMap.director || '',
    financeName: settingsMap.financeName || '',
    driveFolderId: settingsMap.driveFolderId || '',
    sentMarkers: sentMarkers
  };

  var assets = {};
  readSheetRows_(ss, 'FIN_Assets').forEach(function (r) {
    if (r[0] === 'logo' || r[0] === 'sigDirector' || r[0] === 'sigFinance') {
      assets[r[0]] = String(r[1] || '');
    }
  });

  var allocDocs = {};
  readSheetRows_(ss, 'FIN_Alloc').forEach(function (r) {
    var f = Number(r[0]);
    if (f) allocDocs[f] = jsonParseSafe_(r[1], {});
  });

  var loans = readSheetRows_(ss, 'FIN_Loans').map(function (r) {
    return {
      id: String(r[0]), no: String(r[1] || ''), date: String(r[2] || '').slice(0, 10),
      fy: Number(r[3]) || CONFIG.DEFAULT_FY, fund: String(r[4] || ''), borrower: String(r[5] || ''),
      purpose: String(r[6] || ''), amount: numRound_(r[7]), due: String(r[8] || '').slice(0, 10),
      txId: String(r[9] || ''), by: String(r[10] || '')
    };
  });

  var loanRets = readSheetRows_(ss, 'FIN_LoanRets').map(function (r) {
    return {
      id: String(r[0]), loan: String(r[1] || ''), date: String(r[2] || '').slice(0, 10),
      fy: Number(r[3]) || CONFIG.DEFAULT_FY, fund: String(r[4] || ''), voucherNo: String(r[5] || ''),
      voucher: numRound_(r[6]), cashNo: String(r[7] || ''), cash: numRound_(r[8]),
      loc: String(r[9] || ''), bank: String(r[10] || ''), txId: String(r[11] || ''), by: String(r[12] || '')
    };
  });

  var reports = readSheetRows_(ss, 'FIN_Reports').map(function (r) {
    return {
      id: String(r[0]), fy: Number(r[1]) || CONFIG.DEFAULT_FY, plan: String(r[2] || ''),
      project: String(r[3] || ''), dept: String(r[4] || ''), approved: numRound_(r[5]),
      spent: numRound_(r[6]), summary: String(r[7] || ''), issues: String(r[8] || ''),
      status: String(r[9] || 'เสร็จสิ้นตามแผน'), reporter: String(r[10] || ''),
      date: String(r[11] || '').slice(0, 10), by: String(r[12] || ''),
      files: jsonParseSafe_(r[13], [])
    };
  });

  var plans = readSheetRows_(ss, 'FIN_Plans').map(function (r) {
    return {
      id: String(r[0]), fy: Number(r[1]) || CONFIG.DEFAULT_FY, fund: String(r[2] || ''),
      dept: String(r[3] || ''), project: String(r[4] || ''), amount: numRound_(r[5]), note: String(r[6] || '')
    };
  });

  var requests = readSheetRows_(ss, 'FIN_Requests').map(function (r) {
    return {
      id: String(r[0]), date: String(r[1] || '').slice(0, 10), fy: Number(r[2]) || CONFIG.DEFAULT_FY,
      plan: String(r[3] || ''), fund: String(r[4] || ''), dept: String(r[5] || ''),
      project: String(r[6] || ''), item: String(r[7] || ''), amount: numRound_(r[8]),
      person: String(r[9] || ''), status: String(r[10] || 'รออนุมัติ'),
      refLink: String(r[11] || ''), txId: String(r[12] || ''), by: String(r[13] || '')
    };
  });

  var subsidies = readSheetRows_(ss, 'FIN_Subsidy').map(function (r) {
    return {
      id: String(r[0]), fy: Number(r[1]) || CONFIG.DEFAULT_FY, level: String(r[2] || ''),
      count: Number(r[3]) || 0, small: isTruthyFlag_(r[4]), total: numRound_(r[5]),
      by: String(r[6] || ''), date: String(r[7] || '').slice(0, 10),
      grades: jsonParseSafe_(r[8], []), rates: jsonParseSafe_(r[9], {}), amounts: jsonParseSafe_(r[10], {})
    };
  });

  var banks = readSheetRows_(ss, 'FIN_Banks').map(function (r) {
    return {
      id: String(r[0]), bank: String(r[1] || ''), accountNo: String(r[2] || ''),
      accountName: String(r[3] || ''), note: String(r[4] || ''), active: !isFalsyFlag_(r[5])
    };
  });

  var users = getUsersFromSheet(customSheetId);

  var receipts = readSheetRows_(ss, 'FIN_Receipts').map(function (r) {
    return {
      id: String(r[0]), fy: Number(r[1]) || CONFIG.DEFAULT_FY, bookNo: String(r[2] || ''),
      receiptNo: String(r[3] || ''), date: String(r[4] || ''), desc: String(r[5] || ''),
      payer: String(r[6] || ''), amount: numRound_(r[7]), collector: String(r[8] || ''),
      cancelled: isTruthyFlag_(r[9])
    };
  });

  var receiptReqs = readSheetRows_(ss, 'FIN_ReceiptReq').map(function (r) {
    return {
      id: String(r[0]), date: String(r[1] || ''), bookType: String(r[2] || '50 แผ่น'),
      qtyRequested: Number(r[3]) || 1, qtyIssued: Number(r[4]) || 1,
      rangeNote: String(r[5] || ''), requester: String(r[6] || ''), approver: String(r[7] || '')
    };
  });

  var directorEval = readSheetRows_(ss, 'FIN_DirectorEval').map(function (r) {
    return {
      id: String(r[0]), aspect: String(r[1] || ''), indicator: String(r[2] || ''),
      target: String(r[3] || ''), result: String(r[4] || ''),
      score: Number(r[5]) || 5, weight: Number(r[6]) || 25, evidence: String(r[7] || '')
    };
  });

  var pdfArchive = readSheetRows_(ss, 'คลังเอกสาร_PDF').map(function (r) {
    return {
      id: String(r[0]), fy: Number(r[1]) || CONFIG.DEFAULT_FY, reportKey: String(r[2] || ''),
      reportTitle: String(r[3] || ''), fileName: String(r[4] || ''),
      driveUrl: String(r[5] || ''), createdAt: String(r[6] || ''), createdBy: String(r[7] || '')
    };
  });

  var part1Survey = settingsMap.part1Survey ? jsonParseSafe_(settingsMap.part1Survey, undefined) : undefined;

  var actionPlanBooks = {};
  readSheetRows_(ss, 'FIN_ActionPlanBooks').forEach(function (r) {
    var bfy = Number(r[0]);
    if (bfy) {
      var parsed = jsonParseSafe_(r[1], null);
      if (parsed) actionPlanBooks[bfy] = parsed;
    }
  });

  return {
    funds: funds, transactions: transactions, settings: settings, assets: assets,
    allocDocs: allocDocs, loans: loans, loanRets: loanRets, reports: reports,
    plans: plans, requests: requests, subsidies: subsidies, banks: banks, users: users,
    receipts: receipts, receiptReqs: receiptReqs, directorEval: directorEval,
    pdfArchive: pdfArchive, part1Survey: part1Survey, actionPlanBooks: actionPlanBooks
  };
}

function getInitialData() {
  return getFullSnapshot('');
}

function getUsersFromSheet(customSheetId) {
  var ss = getSpreadsheet_(customSheetId);
  var rows = readSheetRows_(ss, 'FIN_Users');
  if (!rows.length) {
    return [{
      username: 'admin', name: 'ผู้ดูแลระบบ', role: 'admin', active: true, pw: '1939',
      permissions: {
        createReq: true, approveReq: true, payReq: true, editTx: true, delTx: true,
        editPlan: true, approveLoan: true, manageUsers: true,
        menus: ['dash', 'plan', 'fin', 'docs', 'eval', 'book', 'set']
      }
    }];
  }
  return rows.map(function (r) {
    var role = r[2] === 'admin' ? 'admin' : 'staff';
    var defPerms = role === 'admin'
      ? { createReq: true, approveReq: true, payReq: true, editTx: true, delTx: true, editPlan: true, approveLoan: true, manageUsers: true, menus: ['dash', 'plan', 'fin', 'docs', 'eval', 'book', 'set'] }
      : { createReq: true, approveReq: false, payReq: false, editTx: false, delTx: false, editPlan: true, approveLoan: false, manageUsers: false, menus: ['dash', 'plan', 'fin', 'docs', 'eval', 'book'] };
    return {
      username: String(r[0]), name: String(r[1] || r[0]), role: role,
      active: !isFalsyFlag_(r[3]), pw: String(r[4] || ''),
      permissions: jsonParseSafe_(r[5], defPerms)
    };
  });
}

function syncUsersToSheet(customSheetId, users) {
  var ss = getSpreadsheet_(customSheetId);
  setupSheetStructure_(customSheetId);
  var matrix = [['username', 'name', 'role', 'active', 'pw', 'permissionsJson']].concat(
    (users || []).map(function (u) {
      return [u.username, u.name, u.role, u.active ? 'TRUE' : 'FALSE', u.pw, JSON.stringify(u.permissions || {})];
    })
  );
  writeSheetMatrix_(ss, 'FIN_Users', matrix);
  return { ok: true };
}

function syncFullSnapshot(customSheetId, snap) {
  var ss = getSpreadsheet_(customSheetId);
  setupSheetStructure_(customSheetId);

  var s = snap.settings || {};
  var settingsRows = [
    ['key', 'value'],
    ['schoolName', s.schoolName || CONFIG.DEFAULT_SCHOOL_NAME],
    ['affiliation', s.affiliation || ''],
    ['district', s.district || ''],
    ['province', s.province || ''],
    ['schoolCode', s.schoolCode || ''],
    ['schoolSize', s.schoolSize || 'small'],
    ['director', s.director || ''],
    ['financeName', s.financeName || ''],
    ['driveFolderId', s.driveFolderId || '']
  ];
  if (s.sentMarkers) {
    Object.keys(s.sentMarkers).forEach(function (k) {
      if (s.sentMarkers[k]) settingsRows.push(['sent_' + k, s.sentMarkers[k]]);
    });
  }
  if (snap.part1Survey) settingsRows.push(['part1Survey', JSON.stringify(snap.part1Survey)]);

  writeSheetMatrix_(ss, 'FIN_FundTypes', [['id', 'name', 'group', 'color']].concat((snap.funds || []).map(function (f) { return [f.id, f.name, f.group, f.color]; })));
  writeSheetMatrix_(ss, 'FIN_Transactions', [['id', 'date', 'fy', 'fund', 'doc', 'desc', 'rec', 'pay', 'loc', 'kind', 'by', 'bank', 'refLink']].concat(
    (snap.transactions || []).map(function (t) { return [t.id, t.date, t.fy, t.fund, t.doc, t.desc, t.rec, t.pay, t.loc, t.kind, t.by, t.bank, t.refLink || '']; })
  ));
  writeSheetMatrix_(ss, 'FIN_Settings', settingsRows);

  var assetRows = [['key', 'dataUrl']];
  if (snap.assets && snap.assets.logo) assetRows.push(['logo', snap.assets.logo]);
  if (snap.assets && snap.assets.sigDirector) assetRows.push(['sigDirector', snap.assets.sigDirector]);
  if (snap.assets && snap.assets.sigFinance) assetRows.push(['sigFinance', snap.assets.sigFinance]);
  writeSheetMatrix_(ss, 'FIN_Assets', assetRows);

  var allocRows = [['fy', 'json', 'by', 'date']];
  Object.keys(snap.allocDocs || {}).forEach(function (fyKey) {
    allocRows.push([Number(fyKey), JSON.stringify(snap.allocDocs[fyKey]), 'system', todayISO_()]);
  });
  writeSheetMatrix_(ss, 'FIN_Alloc', allocRows);

  writeSheetMatrix_(ss, 'FIN_Loans', [['id', 'no', 'date', 'fy', 'fund', 'borrower', 'purpose', 'amount', 'due', 'txId', 'by']].concat(
    (snap.loans || []).map(function (l) { return [l.id, l.no, l.date, l.fy, l.fund, l.borrower, l.purpose, l.amount, l.due, l.txId, l.by]; })
  ));
  writeSheetMatrix_(ss, 'FIN_LoanRets', [['id', 'loan', 'date', 'fy', 'fund', 'voucherNo', 'voucher', 'cashNo', 'cash', 'loc', 'bank', 'txId', 'by']].concat(
    (snap.loanRets || []).map(function (r) { return [r.id, r.loan, r.date, r.fy, r.fund, r.voucherNo, r.voucher, r.cashNo, r.cash, r.loc, r.bank, r.txId, r.by]; })
  ));
  writeSheetMatrix_(ss, 'FIN_Reports', [['id', 'fy', 'plan', 'project', 'dept', 'approved', 'spent', 'summary', 'issues', 'status', 'reporter', 'date', 'by', 'files']].concat(
    (snap.reports || []).map(function (r) { return [r.id, r.fy, r.plan, r.project, r.dept, r.approved, r.spent, r.summary, r.issues, r.status, r.reporter, r.date, r.by, JSON.stringify(r.files || [])]; })
  ));
  writeSheetMatrix_(ss, 'FIN_Plans', [['id', 'fy', 'fund', 'dept', 'project', 'amount', 'note']].concat(
    (snap.plans || []).map(function (p) { return [p.id, p.fy, p.fund, p.dept, p.project, p.amount, p.note]; })
  ));
  writeSheetMatrix_(ss, 'FIN_Requests', [['id', 'date', 'fy', 'plan', 'fund', 'dept', 'project', 'item', 'amount', 'person', 'status', 'refLink', 'txId', 'by']].concat(
    (snap.requests || []).map(function (r) { return [r.id, r.date, r.fy, r.plan, r.fund, r.dept, r.project, r.item, r.amount, r.person, r.status, r.refLink, r.txId, r.by]; })
  ));
  writeSheetMatrix_(ss, 'FIN_Subsidy', [['id', 'fy', 'level', 'count', 'small', 'total', 'by', 'date', 'grades', 'rates', 'amounts']].concat(
    (snap.subsidies || []).map(function (sb) { return [sb.id, sb.fy, sb.level, sb.count, sb.small ? 'TRUE' : 'FALSE', sb.total, sb.by, sb.date, JSON.stringify(sb.grades || []), JSON.stringify(sb.rates || {}), JSON.stringify(sb.amounts || {})]; })
  ));
  writeSheetMatrix_(ss, 'FIN_Banks', [['id', 'bank', 'accountNo', 'accountName', 'note', 'active']].concat(
    (snap.banks || []).map(function (b) { return [b.id, b.bank, b.accountNo, b.accountName, b.note, b.active ? 'TRUE' : 'FALSE']; })
  ));
  syncUsersToSheet(customSheetId, snap.users || []);
  writeSheetMatrix_(ss, 'FIN_Receipts', [['id', 'fy', 'bookNo', 'receiptNo', 'date', 'desc', 'payer', 'amount', 'collector', 'cancelled']].concat(
    (snap.receipts || []).map(function (rc) { return [rc.id, rc.fy, rc.bookNo, rc.receiptNo, rc.date, rc.desc, rc.payer, rc.amount, rc.collector, rc.cancelled ? 'TRUE' : 'FALSE']; })
  ));
  writeSheetMatrix_(ss, 'FIN_ReceiptReq', [['id', 'date', 'bookType', 'qtyRequested', 'qtyIssued', 'rangeNote', 'requester', 'approver']].concat(
    (snap.receiptReqs || []).map(function (rq) { return [rq.id, rq.date, rq.bookType, rq.qtyRequested, rq.qtyIssued, rq.rangeNote, rq.requester, rq.approver]; })
  ));
  writeSheetMatrix_(ss, 'FIN_DirectorEval', [['id', 'aspect', 'indicator', 'target', 'result', 'score', 'weight', 'evidence']].concat(
    (snap.directorEval || []).map(function (d) { return [d.id, d.aspect, d.indicator, d.target, d.result, d.score, d.weight, d.evidence]; })
  ));
  writeSheetMatrix_(ss, 'คลังเอกสาร_PDF', [['รหัส', 'ปีงบประมาณ', 'รหัสรายงาน', 'ชื่อเอกสารรายงาน', 'ชื่อไฟล์ PDF', 'ลิงก์ Google Drive', 'วันที่สร้าง', 'ผู้จัดทำ']].concat(
    (snap.pdfArchive || []).map(function (p) { return [p.id, p.fy, p.reportKey, p.reportTitle, p.fileName, p.driveUrl, p.createdAt, p.createdBy]; })
  ));
  var bookRows = [['fy', 'json', 'by', 'date']];
  Object.keys(snap.actionPlanBooks || {}).forEach(function (fyKey) {
    var bk = snap.actionPlanBooks[fyKey];
    bookRows.push([Number(fyKey), JSON.stringify(bk), (bk && bk.updatedBy) || 'system', (bk && bk.updatedAt) || todayISO_()]);
  });
  writeSheetMatrix_(ss, 'FIN_ActionPlanBooks', bookRows);
  return { ok: true };
}

function saveThaiReport(customSheetId, sheetTitle, rows2D) {
  var ss = getSpreadsheet_(customSheetId);
  var sh = ss.getSheetByName(sheetTitle) || ss.insertSheet(sheetTitle);
  sh.clearContents();
  if (rows2D && rows2D.length > 0) {
    var maxCols = rows2D.reduce(function (m, r) { return Math.max(m, r.length); }, 1);
    var norm = rows2D.map(function (r) {
      var copy = r.slice();
      while (copy.length < maxCols) copy.push('');
      return copy;
    });
    sh.getRange(1, 1, norm.length, maxCols).setValues(norm);
  }
  return { ok: true, sheetTitle: sheetTitle };
}

function ensureYearFolder_(rootFolderId, fy) {
  var root = rootFolderId ? DriveApp.getFolderById(rootFolderId) : DriveApp.getRootFolder();
  var subName = 'ปีงบประมาณ ' + fy;
  var it = root.getFoldersByName(subName);
  if (it.hasNext()) return it.next();
  return root.createFolder(subName);
}

function uploadFileToDrive(folderId, fy, fileName, base64Data, mimeType) {
  var decoded = Utilities.base64Decode(base64Data);
  var blob = Utilities.newBlob(decoded, mimeType || 'application/octet-stream', fileName);
  var folder = ensureYearFolder_(folderId, fy);
  var file = folder.createFile(blob);
  return { id: file.getId(), name: file.getName(), url: file.getUrl() };
}

function savePdfToDrive(folderId, fy, reportKey, reportTitle, fileName, base64Data, byUser, customSheetId) {
  var uploaded = uploadFileToDrive(folderId, fy, fileName, base64Data, 'application/pdf');
  var ss = getSpreadsheet_(customSheetId);
  var sh = ss.getSheetByName('คลังเอกสาร_PDF');
  if (sh) sh.appendRow([genId_('PDF'), fy, reportKey, reportTitle, fileName, uploaded.url, todayISO_(), byUser || 'staff']);
  return uploaded;
}
`;
}

export function injectRuntimeIntoStandaloneHtml(
  templateHtml: string,
  mode: 'gas' | 'netlify',
  opts: GasNetlifyOptions
): string {
  const payload = {
    mode,
    schoolName: (opts.schoolName || 'โรงเรียนบ้านคอนศรีบะสะแบง').trim(),
    spreadsheetId: (opts.spreadsheetId || '').trim(),
    fy: Number(opts.fy) || 2570,
    gasUrl: (opts.gasUrl || '').trim(),
    autoUpdateOnLoad: Boolean(opts.autoUpdateOnLoad),
    refreshIntervalSec: Math.max(0, Number(opts.refreshIntervalSec) || 0),
  };

  const safeJson = JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');

  const safeTitleSchool = payload.schoolName.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const scriptTag = `<script id="gas-runtime-config">window.__GAS_NETLIFY_RUNTIME__ = ${safeJson};</script>`;

  let out = templateHtml;
  const markerRe = /<script\s+id=["']gas-runtime-config["'][^>]*>[\s\S]*?<\/script>/i;
  if (markerRe.test(out)) {
    out = out.replace(markerRe, () => scriptTag);
  } else {
    out = out.replace(/<\/head>/i, () => `  ${scriptTag}\n</head>`);
  }

  out = out.replace(
    /<title>[\s\S]*?<\/title>/i,
    () => `<title>ระบบบริหารการเงินสถานศึกษา - ${safeTitleSchool} (${mode === 'gas' ? 'GAS Web App' : 'Netlify'})</title>`
  );
  return out;
}

export function generateFullWebAppHtml(
  mode: 'gas' | 'netlify',
  opts: GasNetlifyOptions
): string {
  const safeSchool = opts.schoolName || 'โรงเรียนบ้านคอนศรีบะสะแบง';
  const runtimeCfg = {
    mode,
    schoolName: safeSchool,
    spreadsheetId: (opts.spreadsheetId || '').trim(),
    fy: Number(opts.fy) || 2570,
    gasUrl: (opts.gasUrl || '').trim(),
    autoUpdateOnLoad: opts.autoUpdateOnLoad !== false,
    refreshIntervalSec: Math.max(0, Number(opts.refreshIntervalSec) || 0),
  };

  const runtimeScript = `<script id="gas-runtime-config">window.__GAS_NETLIFY_RUNTIME__ = ${JSON.stringify(runtimeCfg)};</script>`;

  let html = STANDALONE_HTML_TEMPLATE || '';
  if (html) {
    if (html.includes('window.__GAS_NETLIFY_RUNTIME__')) {
      html = html.replace(
        /<script\s+id=["']gas-runtime-config["'][^>]*>[\s\S]*?<\/script>/i,
        runtimeScript
      );
    } else {
      html = html.replace(/<\/head>/i, `${runtimeScript}\n</head>`);
    }
    return html;
  }

  return `<!doctype html><html lang="th"><head><meta charset="utf-8"/><title>ระบบบริหารการเงินสถานศึกษา - ${safeSchool}</title></head><body><script>window.__GAS_NETLIFY_RUNTIME__ = ${JSON.stringify(runtimeCfg)};</script></body></html>`;
}

