'use strict';

/* ============ storage ============ */
var LS_R = 'receipts_v1';
var LS_S = 'receipt_settings_v1';
var receipts = [];
var settings = { shopName: '', shopPhone: '', footer: '', counter: 0 };
var currentId = null;

function $(id) { return document.getElementById(id); }
function load() {
  try { var r = JSON.parse(localStorage.getItem(LS_R) || '[]'); if (Array.isArray(r)) receipts = r; } catch (e) { receipts = []; }
  try {
    var s = JSON.parse(localStorage.getItem(LS_S) || '{}');
    if (s && typeof s === 'object') settings = Object.assign(settings, s);
  } catch (e) {}
  if (typeof settings.counter !== 'number' || settings.counter < 0) settings.counter = 0;
}
function saveAll() {
  try { localStorage.setItem(LS_R, JSON.stringify(receipts)); } catch (e) { toast('مساحة التخزين على الجهاز اتملّت'); }
}
function saveSettings() {
  try { localStorage.setItem(LS_S, JSON.stringify(settings)); } catch (e) {}
}

/* ============ helpers ============ */
var nf = new Intl.NumberFormat('ar-EG-u-nu-latn');
function money(n) { return (n === null || n === undefined || n === '') ? '—' : nf.format(Number(n)) + ' جنيه'; }
function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function fmtDate(iso) {
  var d = new Date(iso);
  return d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
}
function fmtTime(iso) {
  var d = new Date(iso);
  return d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
}
function fmtStamp(iso) { return fmtDate(iso) + ' — ' + fmtTime(iso); }
function pad4(n) { var s = String(n); while (s.length < 4) s = '0' + s; return s; }
function receiptNo(r) { return 'R-' + pad4(r.seq); }
function toast(msg) {
  var t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(function () { t.classList.remove('show'); }, 2400);
}
function confirmBox(title, text, yesLabel, onYes) {
  var m = $('modal');
  $('modalTitle').textContent = title;
  $('modalText').textContent = text;
  $('modalYes').textContent = yesLabel || 'تأكيد';
  m.hidden = false;
  $('modalYes').onclick = function () { m.hidden = true; onYes(); };
  $('modalNo').onclick = function () { m.hidden = true; };
}
function downloadBlob(blob, name) {
  var a = document.createElement('a');
  var url = URL.createObjectURL(blob);
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
}

/* ============ navigation ============ */
function showView(name) {
  ['list', 'form', 'receipt', 'settings'].forEach(function (v) {
    $('view-' + v).hidden = (v !== name);
  });
  $('fabNew').hidden = (name !== 'list');
  window.scrollTo(0, 0);
  if (name === 'list') renderList();
  if (name === 'settings') fillSettings();
}

/* ============ list ============ */
function renderList() {
  var q = ($('search').value || '').trim().toLowerCase();
  var all = receipts.slice().sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
  var out = all.filter(function (r) {
    if (!q) return true;
    return [r.name, r.phone, r.imei, r.brand, r.model, r.nationalId, receiptNo(r)]
      .filter(Boolean).join(' ').toLowerCase().indexOf(q) >= 0;
  });
  var delivered = all.filter(function (r) { return r.status === 'out'; }).length;
  $('listStats').textContent = all.length
    ? (nf.format(all.length) + ' إيصال · تم تسليم ' + nf.format(delivered))
    : '';
  $('emptyState').hidden = all.length > 0;
  var html = out.map(function (r) {
    var dev = [r.brand, r.model].filter(Boolean).join(' ');
    var isOut = r.status === 'out';
    return '<button class="item" type="button" data-id="' + esc(r.id) + '">' +
      '<div class="item-top"><div><div class="item-name">' + esc(r.name) + '</div>' +
      '<div class="item-dev">' + esc(dev || 'جهاز بدون موديل') + '</div></div>' +
      '<span class="chip-status' + (isOut ? ' out' : '') + '">' + (isOut ? 'تم التسليم' : 'معانا') + '</span></div>' +
      '<div class="item-meta">' +
      '<span>' + esc(receiptNo(r)) + '</span>' +
      '<span>' + esc(fmtDate(r.createdAt)) + '</span>' +
      (r.phone ? '<span>موبايل: <b>' + esc(r.phone) + '</b></span>' : '') +
      (r.imei ? '<span>IMEI: <b>' + esc(r.imei) + '</b></span>' : '') +
      '</div>' +
      (r.price !== null && r.price !== '' && r.price !== undefined
        ? '<div class="item-price">' + esc(money(r.price)) + ' <span>— ' + esc(r.serviceType || 'خدمة') + '</span></div>'
        : (r.serviceType ? '<div class="item-price"><span>' + esc(r.serviceType) + '</span></div>' : '')) +
      '</button>';
  }).join('');
  $('receiptList').innerHTML = html;
  Array.prototype.forEach.call(document.querySelectorAll('.item'), function (el) {
    el.addEventListener('click', function () { openReceipt(el.getAttribute('data-id')); });
  });
  if (out.length === 0 && all.length > 0) {
    $('receiptList').innerHTML = '<div class="empty" style="padding:32px 12px"><p>مفيش نتائج مطابقة للبحث.</p></div>';
  }
}

/* ============ form ============ */
var ACCESSORIES = ['كفر', 'سماعة', 'شريحة SIM', 'كارت ميموري', 'بطارية', 'قلم', 'شاشة حماية', 'شاحن إضافي'];
var SERVICES = ['صيانة', 'استبدال', 'بيع', 'برمجة / سوفت وير', 'فحص وتقدير', 'أخرى'];
var formState = { accessories: [], serviceType: '' };

function buildChips() {
  $('accChips').innerHTML = ACCESSORIES.map(function (a) {
    return '<button type="button" class="chip" data-acc="' + esc(a) + '">' + esc(a) + '</button>';
  }).join('');
  $('svcChips').innerHTML = SERVICES.map(function (s) {
    return '<button type="button" class="chip" data-svc="' + esc(s) + '">' + esc(s) + '</button>';
  }).join('');
  Array.prototype.forEach.call(document.querySelectorAll('[data-acc]'), function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-acc');
      var i = formState.accessories.indexOf(v);
      if (i >= 0) { formState.accessories.splice(i, 1); b.classList.remove('on'); }
      else { formState.accessories.push(v); b.classList.add('on'); }
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-svc]'), function (b) {
    b.addEventListener('click', function () {
      formState.serviceType = b.getAttribute('data-svc');
      Array.prototype.forEach.call(document.querySelectorAll('[data-svc]'), function (x) { x.classList.remove('on'); });
      b.classList.add('on');
    });
  });
}

function bindSegments() {
  ['seg-box', 'seg-charger'].forEach(function (id) {
    $(id).addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      setSeg(id, b.getAttribute('data-val'));
    });
  });
}

function segValue(id) {
  var on = $(id).querySelector('button.on');
  return on ? Number(on.getAttribute('data-val')) : 0;
}
function setSeg(id, val) {
  Array.prototype.forEach.call($(id).querySelectorAll('button'), function (b) {
    b.classList.toggle('on', Number(b.getAttribute('data-val')) === Number(val));
  });
}

/* ---------- signature ---------- */
var sig = { hasInk: false, ctx: null, drawing: false, last: null };
function initSig() {
  var c = $('sigCanvas');
  var rect = c.getBoundingClientRect();
  var dpr = Math.min(window.devicePixelRatio || 1, 3);
  c.width = Math.max(300, Math.round(rect.width * dpr));
  c.height = Math.max(120, Math.round(rect.height * dpr));
  var ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#15201e';
  sig.ctx = ctx; sig.hasInk = false; sig.drawing = false; sig.last = null;
  $('sigState').textContent = 'لا يوجد توقيع';
  $('sigHint').textContent = 'وقّع بإصبعك هنا';
  c.parentElement.classList.remove('signed');
}
function pos(e, c) {
  var r = c.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
function bindSig() {
  var c = $('sigCanvas');
  c.addEventListener('pointerdown', function (e) {
    if (!sig.ctx) initSig();
    e.preventDefault();
    c.setPointerCapture(e.pointerId);
    sig.drawing = true;
    sig.last = pos(e, c);
    sig.ctx.beginPath();
    sig.ctx.moveTo(sig.last.x, sig.last.y);
    sig.ctx.lineTo(sig.last.x + 0.1, sig.last.y + 0.1);
    sig.ctx.stroke();
    sig.hasInk = true;
    $('sigState').textContent = 'تم التوقيع';
  });
  c.addEventListener('pointermove', function (e) {
    if (!sig.drawing || !sig.ctx) return;
    e.preventDefault();
    var p = pos(e, c);
    sig.ctx.beginPath();
    sig.ctx.moveTo(sig.last.x, sig.last.y);
    sig.ctx.lineTo(p.x, p.y);
    sig.ctx.stroke();
    sig.last = p;
  });
  function end(e) {
    if (!sig.drawing) return;
    sig.drawing = false; sig.last = null;
    c.parentElement.classList.toggle('signed', sig.hasInk);
  }
  c.addEventListener('pointerup', end);
  c.addEventListener('pointercancel', end);
  c.addEventListener('pointerleave', end);
}

function resetForm() {
  ['f-name', 'f-nid', 'f-phone', 'f-brand', 'f-model', 'f-imei', 'f-accOther', 'f-desc', 'f-price', 'f-notes'].forEach(function (id) {
    $(id).value = '';
    var f = $(id).closest('.field'); if (f) f.classList.remove('invalid');
  });
  formState.accessories = []; formState.serviceType = '';
  Array.prototype.forEach.call(document.querySelectorAll('[data-acc],[data-svc]'), function (b) { b.classList.remove('on'); });
  setSeg('seg-box', 0); setSeg('seg-charger', 0);
  initSig();
  $('formStamp').textContent = 'التاريخ: ' + fmtStamp(new Date().toISOString()) + ' (بيتسجل تلقائياً)';
}

function newReceipt() {
  resetForm();
  showView('form');
  requestAnimationFrame(function () { initSig(); });
}

function collect() {
  var priceRaw = $('f-price').value.trim();
  var rec = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    seq: settings.counter + 1,
    createdAt: new Date().toISOString(),
    name: $('f-name').value.trim(),
    nationalId: $('f-nid').value.trim(),
    phone: $('f-phone').value.trim(),
    brand: $('f-brand').value.trim(),
    model: $('f-model').value.trim(),
    imei: $('f-imei').value.trim(),
    box: segValue('seg-box') === 1,
    charger: segValue('seg-charger') === 1,
    accessories: formState.accessories.slice(),
    accOther: $('f-accOther').value.trim(),
    serviceType: formState.serviceType,
    serviceDesc: $('f-desc').value.trim(),
    price: priceRaw === '' ? null : Number(priceRaw),
    notes: $('f-notes').value.trim(),
    signature: sig.hasInk ? $('sigCanvas').toDataURL('image/png') : null,
    status: 'in',
    deliveredAt: null
  };
  return rec;
}

function validate(rec) {
  var problems = [];
  if (!rec.name) { problems.push($('f-name')); }
  if (!rec.model) { problems.push($('f-model')); }
  if (!rec.phone && !rec.nationalId) { problems.push($('f-phone')); problems.push($('f-nid')); }
  if (rec.nationalId && !/^\d{14}$/.test(rec.nationalId)) { problems.push($('f-nid')); }
  Array.prototype.forEach.call(document.querySelectorAll('.field'), function (f) { f.classList.remove('invalid'); });
  if (problems.length) {
    problems.forEach(function (el) { var f = el.closest('.field'); if (f) f.classList.add('invalid'); });
    problems[0].focus();
    if (!rec.name) toast('اكتب اسم العميل');
    else if (!rec.model) toast('اكتب موديل الجهاز');
    else if (!rec.phone && !rec.nationalId) toast('سجّل رقم الموبايل أو رقم البطاقة');
    else toast('رقم البطاقة لازم يكون 14 رقم');
    return false;
  }
  return true;
}

function onSubmit(e) {
  e.preventDefault();
  var rec = collect();
  if (!validate(rec)) return;
  settings.counter = rec.seq;
  receipts.push(rec);
  saveAll(); saveSettings();
  toast('تم حفظ الإيصال ' + receiptNo(rec));
  openReceipt(rec.id);
}

/* ============ receipt view ============ */
function getReceipt(id) {
  for (var i = 0; i < receipts.length; i++) if (receipts[i].id === id) return receipts[i];
  return null;
}

function paperRows(r) {
  var acc = (r.accessories || []).slice();
  if (r.accOther) acc.push(r.accOther);
  var rows = [];
  rows.push({ k: 'العميل', v: r.name });
  if (r.phone) rows.push({ k: 'الموبايل', v: r.phone, ltr: true });
  if (r.nationalId) rows.push({ k: 'رقم البطاقة', v: r.nationalId, ltr: true });
  rows.push({ k: 'الجهاز', v: [r.brand, r.model].filter(Boolean).join(' ') });
  if (r.imei) rows.push({ k: 'IMEI / السيريال', v: r.imei, ltr: true });
  rows.push({ k: 'الكرتونة', v: r.box ? 'معاه' : 'مش معاه' });
  rows.push({ k: 'الشاحن', v: r.charger ? 'معاه' : 'مش معاه' });
  rows.push({ k: 'الإكسسوارات', v: acc.length ? acc.join(' — ') : 'لا يوجد' });
  if (r.serviceType) rows.push({ k: 'الخدمة', v: r.serviceType });
  if (r.serviceDesc) rows.push({ k: 'تفاصيل الخدمة', v: r.serviceDesc, wrap: true });
  rows.push({ k: 'السعر المتفق عليه', v: money(r.price), big: true });
  if (r.notes) rows.push({ k: 'ملاحظات', v: r.notes, wrap: true });
  rows.push({ k: 'تاريخ الاستلام', v: fmtStamp(r.createdAt) });
  if (r.status === 'out' && r.deliveredAt) rows.push({ k: 'تاريخ التسليم', v: fmtStamp(r.deliveredAt) });
  return rows;
}

function renderPaper(r) {
  var rows = paperRows(r).map(function (x) {
    var cls = 'v' + (x.ltr ? ' ltr' : '') + (x.big ? ' big' : '') + (x.wrap ? ' wrap' : '');
    return '<div class="row"><div class="k">' + esc(x.k) + '</div><div class="' + cls + '">' + esc(x.v) + '</div></div>';
  }).join('');
  var shop = settings.shopName || '';
  var isOut = r.status === 'out';
  var html = '<div class="paper-inner">' +
    '<div class="paper-top"><div>' +
      (shop ? '<div class="paper-shop">' + esc(shop) + '</div>' : '') +
      (settings.shopPhone ? '<div class="paper-shop-sub">' + esc(settings.shopPhone) + '</div>' : '') +
    '</div><div class="paper-title">' + (shop ? 'إيصال استلام' : '') +
      '<div class="paper-no">' + esc(receiptNo(r)) + '</div>' +
      '<div class="paper-date">' + esc(fmtDate(r.createdAt)) + '<br>' + esc(fmtTime(r.createdAt)) + '</div>' +
      '<span class="paper-badge' + (isOut ? '' : ' in') + '">' + (isOut ? 'تم التسليم' : 'الجهاز معانا') + '</span>' +
    '</div></div>' +
    '<div class="rows">' + rows + '</div>' +
    '<div class="paper-note">أقر أنا الموقّع أدناه باستلام الجهاز الموصوف أعلاه بكامل ملحقاته المذكورة، وبموافقتي على الخدمة والسعر المتفق عليه.</div>' +
    '<div class="paper-sign">' +
      '<div class="sign-box"><div class="lbl">توقيع العميل</div><div class="sign-img">' +
        (r.signature ? '<img src="' + r.signature + '" alt="توقيع العميل">' : '<span class="muted small">بدون توقيع</span>') +
      '</div><div class="sign-line">' + esc(r.name) + '</div></div>' +
      '<div class="sign-box"><div class="lbl">توقيع المحل</div><div class="sign-img"></div>' +
      '<div class="sign-line">' + (esc(shop) || '&nbsp;') + '</div></div>' +
    '</div></div>' +
    (settings.footer ? '<div class="paper-foot">' + esc(settings.footer) + '</div>' : '');
  $('paper').innerHTML = html;
  $('btnDeliver').textContent = isOut ? 'إلغاء التسليم (رجّعه معانا)' : 'تم تسليم الجهاز للعميل';
  $('btnDeliver').classList.toggle('ok-btn', !isOut);
  $('btnDeliver').classList.toggle('ghost-btn', isOut);
}

function openReceipt(id) {
  var r = getReceipt(id);
  if (!r) return;
  currentId = id;
  renderPaper(r);
  showView('receipt');
}

/* ============ receipt image ============ */
function wrapLines(ctx, text, maxW) {
  var words = String(text).replace(/\s+/g, ' ').split(' ');
  var lines = [], line = '';
  for (var i = 0; i < words.length; i++) {
    var test = line ? line + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = words[i]; }
    else line = test;
  }
  lines.push(line);
  return lines;
}

function drawReceipt(r, sigImg) {
  var W = 1080, PAD = 64, COL = 300;
  var rows = paperRows(r);
  var c = document.createElement('canvas');
  var ctx = c.getContext('2d');
  var FONT = '"Segoe UI", Tahoma, Arial, sans-serif';

  function font(weight, size) { return weight + ' ' + size + 'px ' + FONT; }

  // measure
  ctx.font = font('600', 30);
  var rowLines = rows.map(function (x) {
    ctx.font = font(x.big ? '800' : '600', x.big ? 36 : 30);
    return wrapLines(ctx, x.v, W - PAD * 2 - COL - 24);
  });
  var bodyH = 0;
  rowLines.forEach(function (lines) { bodyH += Math.max(1, lines.length) * 42 + 26; });

  var H = PAD + 120 + 40 + bodyH + 150 + 210 + (settings.footer ? 130 : 40) + PAD;
  c.width = W; c.height = H;
  ctx = c.getContext('2d');
  ctx.direction = 'rtl';

  // background
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0f5b50'; ctx.fillRect(0, 0, W, 10);

  var y = PAD + 26;
  ctx.textAlign = 'right'; ctx.fillStyle = '#15201e';
  ctx.font = font('800', 40);
  if (settings.shopName) { ctx.fillText(settings.shopName, W - PAD, y); y += 36; }
  if (settings.shopPhone) {
    ctx.font = font('500', 26); ctx.fillStyle = '#6f7a75';
    ctx.fillText(settings.shopPhone, W - PAD, y); y += 30;
  }

  // left header block
  ctx.textAlign = 'left';
  ctx.font = font('600', 24); ctx.fillStyle = '#6f7a75';
  ctx.fillText('إيصال استلام', PAD, PAD + 26);
  ctx.font = font('800', 34); ctx.fillStyle = '#0f5b50';
  ctx.fillText(receiptNo(r), PAD, PAD + 68);
  ctx.font = font('500', 24); ctx.fillStyle = '#33403c';
  ctx.fillText(fmtDate(r.createdAt) + ' — ' + fmtTime(r.createdAt), PAD, PAD + 104);

  y = Math.max(y, PAD + 120) + 24;
  ctx.strokeStyle = '#e3e1d9'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke();
  y += 34;

  rows.forEach(function (x, i) {
    var lines = rowLines[i];
    ctx.textAlign = 'right'; ctx.font = font('500', 26); ctx.fillStyle = '#6f7a75';
    ctx.fillText(x.k, W - PAD, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = x.big ? '#0f5b50' : '#15201e';
    ctx.font = font(x.big ? '800' : '600', x.big ? 36 : 30);
    var dir = ctx.direction;
    if (x.ltr) ctx.direction = 'ltr';
    lines.forEach(function (ln, j) { ctx.fillText(ln, PAD, y + j * 42); });
    ctx.direction = dir;
    y += lines.length * 42 + 26;
    ctx.strokeStyle = '#efece2'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(PAD, y - 12); ctx.lineTo(W - PAD, y - 12); ctx.stroke();
  });

  // note
  y += 16;
  ctx.textAlign = 'right'; ctx.font = font('500', 24); ctx.fillStyle = '#5c6663';
  var noteLines = wrapLines(ctx, 'أقر أنا الموقّع أدناه باستلام الجهاز الموصوف أعلاه بكامل ملحقاته المذكورة، وبموافقتي على الخدمة والسعر المتفق عليه.', W - PAD * 2 - 40);
  ctx.fillStyle = '#faf9f4';
  ctx.fillRect(PAD, y - 6, W - PAD * 2, noteLines.length * 36 + 30);
  ctx.fillStyle = '#5c6663';
  noteLines.forEach(function (ln, j) { ctx.fillText(ln, W - PAD - 16, y + 28 + j * 36); });
  y += noteLines.length * 36 + 40;

  // signature
  var sigBoxW = (W - PAD * 2 - 40) / 2;
  function sigBlock(xRight, label, name, img) {
    ctx.textAlign = 'right'; ctx.font = font('500', 22); ctx.fillStyle = '#6f7a75';
    ctx.fillText(label, xRight, y + 10);
    if (img) {
      var iw = img.width, ih = img.height;
      var maxW = sigBoxW, maxH = 118;
      var sc = Math.min(maxW / iw, maxH / ih);
      ctx.drawImage(img, xRight - iw * sc, y + 24, iw * sc, ih * sc);
    }
    ctx.strokeStyle = '#d5d2c8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(xRight - sigBoxW, y + 140); ctx.lineTo(xRight, y + 140); ctx.stroke();
    ctx.font = font('500', 22); ctx.fillStyle = '#6f7a75'; ctx.textAlign = 'center';
    ctx.fillText(name, xRight - sigBoxW / 2, y + 170);
  }
  sigBlock(W - PAD, 'توقيع العميل', r.name, sigImg || null);
  sigBlock(PAD + sigBoxW, 'توقيع المحل', settings.shopName || '', null);

  // footer
  if (settings.footer) {
    ctx.textAlign = 'center'; ctx.font = font('500', 22); ctx.fillStyle = '#6f7a75';
    var fl = wrapLines(ctx, settings.footer, W - PAD * 2);
    fl.forEach(function (ln, j) { ctx.fillText(ln, W / 2, H - PAD - (fl.length - 1 - j) * 32); });
  }
  return c;
}

function receiptCanvas(r) {
  return new Promise(function (res) {
    if (!r.signature) { res(drawReceipt(r, null)); return; }
    var img = new Image();
    img.onload = function () { res(drawReceipt(r, img)); };
    img.onerror = function () { res(drawReceipt(r, null)); };
    img.src = r.signature;
  });
}

function canvasBlob(canvas) {
  return new Promise(function (res) { canvas.toBlob(function (b) { res(b); }, 'image/png'); });
}

function saveImage(r) {
  receiptCanvas(r).then(canvasBlob).then(function (blob) {
    downloadBlob(blob, 'receipt-' + receiptNo(r) + '.png');
    toast('تم حفظ صورة الإيصال');
  });
}

/* ============ whatsapp / share ============ */
function waText(r) {
  var lines = ['*إيصال استلام ' + receiptNo(r) + '*'];
  if (settings.shopName) lines.push(settings.shopName);
  lines.push('');
  var dev = [r.brand, r.model].filter(Boolean).join(' ');
  if (dev) lines.push('الجهاز: ' + dev);
  if (r.imei) lines.push('IMEI: ****' + String(r.imei).slice(-4));
  if (r.serviceType) lines.push('الخدمة: ' + r.serviceType);
  lines.push('السعر المتفق عليه: ' + money(r.price));
  lines.push('التاريخ: ' + fmtStamp(r.createdAt));
  lines.push('');
  lines.push('الإيصال الكامل الموقّع محفوظ عندنا في المحل.');
  if (settings.shopPhone) lines.push('للاستفسار: ' + settings.shopPhone);
  return lines.join('\n');
}
function intlPhone(p) {
  var d = String(p || '').replace(/[^\d+]/g, '');
  if (d.indexOf('+') === 0) return d.slice(1);
  if (d.indexOf('00') === 0) return d.slice(2);
  if (d.indexOf('0') === 0) return '20' + d.slice(1);
  return d;
}
function sendWhatsApp(r) {
  var text = encodeURIComponent(waText(r));
  var phone = r.phone ? intlPhone(r.phone) : '';
  var url = phone ? ('https://wa.me/' + phone + '?text=' + text) : ('https://wa.me/?text=' + text);
  window.open(url, '_blank');
}
function shareReceipt(r) {
  receiptCanvas(r).then(canvasBlob).then(function (blob) {
    var file = new File([blob], 'receipt-' + receiptNo(r) + '.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'إيصال استلام ' + receiptNo(r), text: waText(r) }).catch(function () {});
    } else if (navigator.share) {
      navigator.share({ title: 'إيصال استلام ' + receiptNo(r), text: waText(r) }).catch(function () {});
    } else {
      downloadBlob(blob, 'receipt-' + receiptNo(r) + '.png');
      toast('المشاركة مش مدعومة هنا — اتحفظت صورة');
    }
  });
}

/* ============ deliver / delete ============ */
function toggleDelivered() {
  var r = getReceipt(currentId);
  if (!r) return;
  if (r.status === 'out') {
    confirmBox('إلغاء التسليم', 'هيرجع الإيصال «معانا» تاني. متأكد؟', 'إلغاء التسليم', function () {
      r.status = 'in'; r.deliveredAt = null;
      saveAll(); renderPaper(r); toast('اتلغى التسليم');
    });
  } else {
    r.status = 'out'; r.deliveredAt = new Date().toISOString();
    saveAll(); renderPaper(r); toast('تم تسجيل تسليم الجهاز للعميل');
  }
}

function deleteReceipt() {
  var r = getReceipt(currentId);
  if (!r) return;
  confirmBox('حذف الإيصال', 'هيتحذف الإيصال ' + receiptNo(r) + ' نهائياً من الجهاز. متأكد؟', 'حذف', function () {
    receipts = receipts.filter(function (x) { return x.id !== r.id; });
    saveAll(); showView('list'); toast('اتحذف الإيصال');
  });
}

/* ============ csv export ============ */
function csvCell(v) {
  var s = (v === null || v === undefined) ? '' : String(v);
  return '"' + s.replace(/"/g, '""') + '"';
}
function exportCsv() {
  if (!receipts.length) { toast('مفيش إيصالات للتصدير'); return; }
  var head = ['رقم الإيصال', 'التاريخ', 'الوقت', 'العميل', 'رقم البطاقة', 'الموبايل', 'الماركة', 'الموديل',
    'IMEI', 'الكرتونة', 'الشاحن', 'الإكسسوارات', 'الخدمة', 'تفاصيل الخدمة', 'السعر', 'الحالة', 'تاريخ التسليم', 'ملاحظات'];
  var rows = receipts.slice().sort(function (a, b) { return a.seq - b.seq; }).map(function (r) {
    var acc = (r.accessories || []).slice();
    if (r.accOther) acc.push(r.accOther);
    return [receiptNo(r), fmtDate(r.createdAt), fmtTime(r.createdAt), r.name, r.nationalId, r.phone,
      r.brand, r.model, r.imei, r.box ? 'معاه' : 'مش معاه', r.charger ? 'معاه' : 'مش معاه',
      acc.join(' / '), r.serviceType, r.serviceDesc, r.price === null ? '' : r.price,
      r.status === 'out' ? 'تم التسليم' : 'معانا', r.deliveredAt ? fmtStamp(r.deliveredAt) : '', r.notes];
  });
  var csv = '\ufeff' + [head].concat(rows).map(function (line) { return line.map(csvCell).join(','); }).join('\r\n');
  var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  var d = new Date();
  downloadBlob(blob, 'receipts-' + d.toISOString().slice(0, 10) + '.csv');
  toast('تم تصدير ' + nf.format(receipts.length) + ' إيصال');
}

/* ============ settings ============ */
function fillSettings() {
  $('s-name').value = settings.shopName || '';
  $('s-phone').value = settings.shopPhone || '';
  $('s-footer').value = settings.footer || '';
}
function applyShopHeader() {
  $('shopName').textContent = settings.shopName || 'إيصالات الاستلام';
  $('shopSub').textContent = settings.shopPhone || 'سجل استلام الأجهزة';
}
function saveSettingsForm() {
  settings.shopName = $('s-name').value.trim();
  settings.shopPhone = $('s-phone').value.trim();
  settings.footer = $('s-footer').value.trim();
  saveSettings(); applyShopHeader();
  toast('تم حفظ الإعدادات');
  showView('list');
}

/* ============ backup ============ */
function backup() {
  var payload = { app: 'receipts', version: 1, exportedAt: new Date().toISOString(), settings: settings, receipts: receipts };
  var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  downloadBlob(blob, 'receipts-backup-' + new Date().toISOString().slice(0, 10) + '.json');
  toast('تم تنزيل النسخة الاحتياطية');
}
function restoreFile(file) {
  var reader = new FileReader();
  reader.onload = function () {
    try {
      var data = JSON.parse(reader.result);
      var incoming = Array.isArray(data) ? data : (data.receipts || []);
      if (!Array.isArray(incoming)) throw new Error('bad');
      confirmBox('استرجاع نسخة', 'هيتم دمج ' + nf.format(incoming.length) + ' إيصال من النسخة مع الموجود. متأكد؟', 'استرجاع', function () {
        var byId = {};
        receipts.forEach(function (r) { byId[r.id] = r; });
        var added = 0;
        incoming.forEach(function (r) {
          if (!r || !r.id) return;
          if (!byId[r.id]) { receipts.push(r); byId[r.id] = r; added++; }
        });
        var maxSeq = receipts.reduce(function (m, r) { return Math.max(m, Number(r.seq) || 0); }, 0);
        settings.counter = Math.max(settings.counter, maxSeq);
        if (data.settings) {
          ['shopName', 'shopPhone', 'footer'].forEach(function (k) {
            if (!settings[k] && data.settings[k]) settings[k] = data.settings[k];
          });
        }
        saveAll(); saveSettings(); applyShopHeader(); renderList();
        toast('اتضاف ' + nf.format(added) + ' إيصال');
        showView('list');
      });
    } catch (e) {
      toast('الملف مش نسخة احتياطية صحيحة');
    }
  };
  reader.readAsText(file);
}

/* ============ init ============ */
function init() {
  load();
  applyShopHeader();
  buildChips();
  bindSegments();
  bindSig();
  $('formStamp').textContent = 'التاريخ: ' + fmtStamp(new Date().toISOString()) + ' (بيتسجل تلقائياً)';

  $('fabNew').addEventListener('click', newReceipt);
  $('btnSettings').addEventListener('click', function () { showView('settings'); });
  $('btnCancelForm').addEventListener('click', function () { showView('list'); });
  $('receiptForm').addEventListener('submit', onSubmit);
  $('btnClearSig').addEventListener('click', initSig);
  $('btnBack').addEventListener('click', function () { showView('list'); });
  $('btnPrint').addEventListener('click', function () { window.print(); });
  $('btnImage').addEventListener('click', function () { var r = getReceipt(currentId); if (r) saveImage(r); });
  $('btnWa').addEventListener('click', function () { var r = getReceipt(currentId); if (r) sendWhatsApp(r); });
  $('btnShare').addEventListener('click', function () { var r = getReceipt(currentId); if (r) shareReceipt(r); });
  $('btnDeliver').addEventListener('click', toggleDelivered);
  $('btnDelete').addEventListener('click', deleteReceipt);
  $('btnExport').addEventListener('click', exportCsv);
  $('search').addEventListener('input', renderList);
  $('btnSaveSettings').addEventListener('click', saveSettingsForm);
  $('btnCloseSettings').addEventListener('click', function () { showView('list'); });
  $('btnBackup').addEventListener('click', backup);
  $('btnRestore').addEventListener('click', function () { $('fileRestore').click(); });
  $('fileRestore').addEventListener('change', function (e) {
    if (e.target.files && e.target.files[0]) restoreFile(e.target.files[0]);
    e.target.value = '';
  });
  window.addEventListener('beforeprint', function () { document.body.classList.add('printing'); });
  window.addEventListener('afterprint', function () { document.body.classList.remove('printing'); });

  showView('list');
  if (!receipts.length) setTimeout(function () { toast('أول مرة؟ اضبط اسم المحل من الإعدادات'); }, 900);
}

document.addEventListener('DOMContentLoaded', init);
