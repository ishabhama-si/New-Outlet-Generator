(function () {
  'use strict';
  var E = window.Engine, $ = function (id) { return document.getElementById(id); };
  var S = { exp: null, raw: null, x: null, map: [], choices: {}, edits: {}, checked: {}, res: null, filter: 'all', q: '', page: 0, paste: false, text: '', touched: false };
  var PAGE = 100, STATUS = { new: 'New', update: 'Duplicate update', exact: 'Duplicate exact' };

  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v === false || v === null || v === undefined) return;
      if (k === 'on') Object.keys(v).forEach(function (n) { e.addEventListener(n, v[n]); });
      else if (k === 'value') e.value = v; else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v);
    });
    [].concat(kids === undefined ? [] : kids).forEach(function (c) { if (c !== null && c !== undefined && c !== false) e.append(c); });
    return e;
  }
  function fill(el, kids) { el.replaceChildren.apply(el, [].concat(kids).filter(Boolean)); }
  function toast(t) { var e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 2600); }
  function select(opts, value, onchange, label) { var s = h('select', { 'aria-label': label, on: { change: function () { onchange(s.value); } } }, opts.map(function (o) { return h('option', { value: o[0] }, o[1]); })); s.value = value; return s; }

  /* ---------- reading files ---------- */
  function cellText(c) {
    if (!c || c.t === 'z' || c.v === undefined || c.v === null) return '';
    if (c.t === 'n') {
      if (c.w && (/^0\d+$/.test(c.w) || (c.z && XLSX.SSF.is_date(c.z)))) return c.w;
      var s = String(c.v); return /e\+/i.test(s) ? c.v.toLocaleString('en-US', { useGrouping: false }) : s;
    }
    if (c.t === 'b') return c.v ? 'TRUE' : 'FALSE';
    if (c.t === 'e') return '';
    return String(c.v);
  }
  function sheetRows(ws) {
    if (!ws || !ws['!ref']) return [];
    var r = XLSX.utils.decode_range(ws['!ref']), out = [];
    for (var i = 0; i <= Math.min(r.e.r, 100000); i++) { var row = []; for (var c = 0; c <= Math.min(r.e.c, 1000); c++) row.push(cellText(ws[XLSX.utils.encode_cell({ r: i, c: c })])); out.push(row); }
    return out;
  }
  async function readFile(file) {
    var buf = new Uint8Array(await file.arrayBuffer()), zip = buf[0] === 0x50 && buf[1] === 0x4b, ole = buf[0] === 0xd0 && buf[1] === 0xcf;
    if (!zip && !ole) {
      if (/\.(xlsx|xlsm|pdf|docx?|png|jpe?g)$/i.test(file.name)) throw new Error('This isn\'t a readable Excel or CSV file. Save it again as .xlsx or .csv.');
      var t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder('windows-1252').decode(buf); }
      return [{ name: file.name, rows: E.parseCSV(t) }];
    }
    var wb; try { wb = XLSX.read(buf, { type: 'array', cellNF: true, cellText: true }); } catch (e) { throw new Error(/password|encrypt/i.test(e.message) ? 'This file is password protected. Remove the password and add it again.' : 'This Excel file couldn\'t be opened. Save it again as .xlsx and add it.'); }
    return wb.SheetNames.map(function (n) { return { name: n, rows: sheetRows(wb.Sheets[n]) }; });
  }
  function load(kind, name, sheets, pick) {
    var score = kind === 'exp' ? E.exportScore : E.rawScore;
    var tables = sheets.map(function (s) { return E.toTable(s.rows, score); }), i = pick;
    if (i === undefined) { i = 0; tables.forEach(function (t, j) { if (t.rows.length && (!tables[i].rows.length || t.score > tables[i].score)) i = j; }); }
    var t = tables[i];
    S[kind] = { name: name, sheets: sheets, i: i, table: t };
    S.edits = {}; S.checked = {}; S.page = 0; S.filter = 'all'; S.touched = false;
    if (!t.rows.length) S[kind].error = 'No rows found under the header. Choose another sheet or file.';
    else if (kind === 'exp' && t.score < 6) S[kind].error = 'This doesn\'t look like an SI Outlet export: only ' + Math.floor(t.score) + ' expected columns were found.';
    if (kind === 'exp') { S.x = S[kind].error ? null : E.buildExport(t); S.choices = {}; }
    else S.map = E.guessMapping(t.headers);
    drawFiles(); run();
  }
  async function take(kind, file) {
    if (!file) return; if (kind === 'raw') S.paste = false;
    try { load(kind, file.name, await readFile(file)); } catch (e) { S[kind] = { name: file.name, error: e.message, sheets: [], i: 0 }; if (kind === 'exp') S.x = null; drawFiles(); run(); }
  }

  function drawFiles() {
    [['exp', 'SI Outlet export', 'The client\'s current export. Its header, constants and codes are used.'], ['raw', 'Raw client sheet', 'The new locations as the client sent them.']].forEach(function (d) {
      var k = d[0], f = S[k], box = $('drop-' + k), input = h('input', { type: 'file', accept: '.xlsx,.xls,.xlsm,.csv,.tsv,.txt', hidden: true, 'aria-label': d[1], on: { change: function () { take(k, input.files[0]); } } });
      var pick = h('button', { class: 'btn' + (f ? '' : ' main'), on: { click: function () { input.click(); } } }, f ? 'Replace file' : 'Choose file');
      box.className = 'drop' + (f && !f.error ? ' done' : '');
      var kids = [h('h3', {}, d[1])];
      if (f) {
        kids.push(h('p', { class: 'name' }, f.name));
        if (f.table) kids.push(h('p', {}, f.table.rows.length + ' rows, ' + f.table.headers.length + ' columns'));
        if (f.ignored && f.ignored.length) kids.push(h('p', { class: 'f-review' }, 'Not used: ' + f.ignored.join(' / ').slice(0, 300)));
        if (f.error) kids.push(h('p', { class: 'err', role: 'alert' }, f.error));
        if (f.sheets.length > 1) kids.push(select(f.sheets.map(function (s, i) { return [String(i), 'Sheet: ' + s.name]; }), String(f.i), function (v) { load(k, f.name, f.sheets, +v); }, 'Sheet'));
      } else kids.push(h('p', {}, d[2]));
      if (k === 'raw' && S.paste) {
        var ta = h('textarea', { 'aria-label': 'Store details', value: S.text, placeholder: 'Store Code: LUM008\nAddress: Shop No 5, MG Road, Baner, Pune 411045\nPhone: 98123 00009\n\nLeave a blank line between stores.', on: { input: function () { S.text = ta.value; say.textContent = ''; } } });
        var say = h('p', { class: 'err', role: 'alert' });
        kids.push(h('p', {}, 'Type or paste details with labels, plain addresses, or rows copied from Excel.'), ta, say, h('div', { class: 'acts' }, [
          h('button', { class: 'btn main', on: { click: function () {
            if (!ta.value.trim()) { say.textContent = 'Enter at least one store.'; return ta.focus(); }
            var t = E.textToRows(ta.value); if (!t.rows.length) { say.textContent = 'No store found in this text. Add an address with a pincode, or use labels such as Store Code and Address.'; return; }
            S.paste = false; load('raw', 'Entered text', [{ name: 'Entered text', rows: t.rows }]); S.raw.ignored = t.ignored; S.raw.text = true; drawFiles(); S.touched = true;
          } } }, 'Convert text'),
          h('button', { class: 'link', on: { click: function () { S.paste = false; drawFiles(); } } }, 'Cancel')]));
      } else kids.push(h('div', { class: 'acts' }, [pick, k === 'raw' ? h('button', { class: 'btn', on: { click: function () { S.paste = true; drawFiles(); box.querySelector('textarea').focus(); } } }, f && f.text ? 'Edit text' : 'Enter text') : null, f ? null : h('span', { class: 'by' }, 'or drop a file here')]));
      kids.push(input); fill(box, kids);
    });
    $('reset').hidden = !(S.exp || S.raw);
    $('sample').hidden = !!(S.exp || S.raw);
  }
  ['exp', 'raw'].forEach(function (k) {
    var b = $('drop-' + k);
    b.addEventListener('dragover', function (e) { e.preventDefault(); b.classList.add('over'); });
    b.addEventListener('dragleave', function () { b.classList.remove('over'); });
    b.addEventListener('drop', function (e) { e.preventDefault(); b.classList.remove('over'); take(k, e.dataTransfer.files[0]); });
  });
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) { e.preventDefault(); });

  /* ---------- convert ---------- */
  function run() {
    var ready = S.x && S.raw && S.raw.table && !S.raw.error;
    ['settings', 'review', 'bar'].forEach(function (i) { $(i).hidden = !ready; });
    S.res = null; if (!ready) return;
    S.res = E.convert(S.x, S.raw.table, S.map, { choices: S.choices });
    S.res.rows.forEach(function (r) { var ed = S.edits[r.n]; if (ed) Object.keys(ed).forEach(function (c) { r.values[c] = ed[c]; }); check(r); });
    if (!S.res.rows.some(function (r) { return inFilter(r, S.filter); })) S.filter = 'all';
    drawSettings(); drawReview();
  }
  function check(r) {
    r.issues = E.validate(S.x, r);
    var ed = S.edits[r.n] || {}, R = S.x.roles;
    r.live = r.notes.filter(function (n) { return !(n.field && ed[R[n.field]] !== undefined); }).concat(r.issues);
    r.level = r.live.some(function (n) { return n.level === 'error'; }) ? 'error' : S.checked[r.n] ? 'ok' : r.live.some(function (n) { return n.level === 'review'; }) ? 'review' : 'ok';
  }

  function drawSettings() {
    var x = S.x, need = E.choicesNeeded(x);
    var items = [['Sort Order', '99999'], ['ISO Alpha 2', 'IN']];
    [['primaryCategory', 'Primary Category'], ['vmn', 'Virtual number (VMN)']].forEach(function (p) {
      var i = x.roles[p[0]];
      if (i === undefined) items.push([p[1], h('span', { class: 'err' }, 'Column not found. Pick it under Export columns')]);
      else if (need.indexOf(p[0]) >= 0) {
        var opts = x.cols[i].distinct.map(function (d) { return [d.value, d.value + ' (' + d.count + ' rows)']; });
        items.push([p[1], select([['', 'Choose one…']].concat(opts), S.choices[p[0]] || '', function (v) { S.choices[p[0]] = v; run(); }, p[1]), !S.choices[p[0]], 'The export has ' + opts.length + ' values']);
      } else items.push([p[1], x.cols[i].distinct.length ? x.cols[i].distinct[0].value : 'Blank in the export']);
    });
    var bi = x.roles.brand; if (bi !== undefined) items.push([x.headers[bi].trim(), x.cols[bi].distinct.length === 1 ? x.cols[bi].distinct[0].value : 'Varies in the export']);
    fill($('fixed'), items.map(function (it) { return h('div', { class: it[2] ? 'need' : '' }, [h('dt', {}, it[0] + (it[3] ? '. ' + it[3] : '')), h('dd', {}, it[1])]); }));

    var t = S.raw.table, used = S.map.filter(Boolean).length;
    $('raw-sum').textContent = used + ' of ' + t.headers.length + ' matched';
    if (S.map.indexOf('code') < 0 || S.map.indexOf('address') < 0) { $('raw-sum').textContent += '. ' + (S.map.indexOf('code') < 0 ? 'Choose the store code column' : 'Choose the address column'); $('raw-cols').open = true; }
    fill($('raw-map'), h('table', {}, [h('thead', {}, h('tr', {}, ['Column in the raw sheet', 'Example', 'Used as'].map(function (c) { return h('th', {}, c); }))), h('tbody', {}, t.headers.map(function (hd, i) {
      var ex = (t.rows.find(function (r) { return r[i].trim(); }) || [])[i] || '';
      return h('tr', {}, [h('td', {}, hd || '(no header)'), h('td', {}, ex.slice(0, 90)), h('td', {}, select(E.FIELDS, S.map[i], function (v) { S.map[i] = v; keepEdits(); }, 'Use ' + hd + ' as'))]);
    }))]));

    var roleOpts = [['', 'Other column']].concat(Object.keys(E.ROLES).map(function (r) { return [r, E.ROLES[r].label]; }));
    var found = Object.keys(x.roles).length, lost = Object.keys(E.ROLES).filter(function (r) { return E.ROLES[r].need && x.roles[r] === undefined; });
    $('exp-sum').textContent = x.headers.length + ' columns, ' + found + ' recognised' + (lost.length ? '. Not found: ' + lost.map(function (r) { return E.ROLES[r].label; }).join(', ') : '');
    if (lost.length) $('exp-cols').open = true;
    fill($('exp-map'), h('table', {}, [h('thead', {}, h('tr', {}, ['Column in the export', 'Example', 'Recognised as', 'For new stores'].map(function (c) { return h('th', {}, c); }))), h('tbody', {}, x.headers.map(function (hd, i) {
      var a = x.actions[i], c = x.cols[i], role = E.roleOf(x, i);
      return h('tr', {}, [h('td', {}, hd), h('td', {}, c.distinct.length ? c.distinct[0].value.slice(0, 80) + (c.distinct.length > 1 ? ' (' + c.distinct.length + ' values)' : '') : ''),
        h('td', {}, select(roleOpts, role, function (v) { if (role) delete x.roles[role]; if (v) x.roles[v] = i; x.actions = E.defaultActions(x); keepEdits(); }, hd + ' is')),
        h('td', {}, a === 'source' ? 'From the raw sheet' : a === 'fixed' ? 'Always the fixed value' : select([['copy', 'Copy from the export'], ['blank', 'Leave blank']], a === 'copy' ? 'copy' : 'blank', function (v) { x.actions[i] = v; keepEdits(); }, hd + ' for new stores'))]);
    }))]));
  }
  function keepEdits() { var w = [$('raw-map').scrollTop, $('exp-map').scrollTop]; run(); $('raw-map').scrollTop = w[0]; $('exp-map').scrollTop = w[1]; }

  /* ---------- review table ---------- */
  var FILTERS = [['all', 'All'], ['new', 'New'], ['update', 'Duplicate update'], ['exact', 'Duplicate exact'], ['repeated', 'Repeated in raw sheet'], ['error', 'Must fix'], ['review', 'To check']];
  function inFilter(r, f) { return f === 'all' || r.status === f || r.level === f || (f === 'repeated' && r.repeated); }
  function visible() {
    var q = S.q.toLowerCase();
    return S.res.rows.filter(function (r) { return inFilter(r, S.filter) && (!q || (r.code + ' ' + r.values.join(' ')).toLowerCase().indexOf(q) >= 0); });
  }
  var SHOW = ['address1', 'address2', 'locality', 'landmark', 'city', 'state', 'pincode', 'lat', 'lng', 'mainPhone', 'storeEmail', 'primaryCategory', 'vmn'];
  function drawReview() {
    var rows = S.res.rows, x = S.x;
    fill($('filters'), FILTERS.map(function (f) {
      var n = rows.filter(function (r) { return inFilter(r, f[0]); }).length; if (!n && f[0] === 'repeated') return null;
      return h('button', { 'aria-pressed': String(S.filter === f[0]), on: { click: function () { S.filter = f[0]; S.page = 0; drawReview(); } } }, [STATUS[f[0]] ? h('i', { class: 's-' + f[0] }) : null, f[1], h('b', {}, String(n))]);
    }));
    fill($('general'), S.res.general.filter(function (g) { return g.level !== 'info' || /No store code/.test(g.msg); }).map(function (g) { return h('li', { class: g.level }, g.msg); }).concat(h('li', {}, 'Codes checked against: ' + S.res.checked.join(', '))));
    var cols = SHOW.filter(function (r) { return x.roles[r] !== undefined; }), list = visible(), pages = Math.max(1, Math.ceil(list.length / PAGE)); S.page = Math.min(S.page, pages - 1);
    fill($('table'), [h('thead', {}, h('tr', {}, ['Store code', 'Flags'].concat(cols.map(function (c) { return x.headers[x.roles[c]]; })).map(function (c) { return h('th', {}, c); }))),
      h('tbody', {}, list.length ? list.slice(S.page * PAGE, S.page * PAGE + PAGE).map(function (r) {
        var bad = {}; r.live.forEach(function (n) { if (n.level === 'error') bad[n.field] = 1; }); var chg = {}; r.diffs.forEach(function (d) { chg[d.role] = d; });
        var top = r.live.filter(function (n) { return n.level === 'error'; }).concat(S.checked[r.n] ? [] : r.live.filter(function (n) { return n.level === 'review'; }));
        return h('tr', { on: { click: function () { openEditor(r.n); } } }, [
          h('td', { class: r.status === 'new' ? '' : 's-' + r.status }, [h('button', { class: 'code', 'aria-label': 'Open ' + (r.code || 'row ' + r.srcRow) }, r.code || '(no code)'), h('span', { class: 'tag' }, STATUS[r.status]), r.repeated ? h('span', { class: 'tag rep' }, 'Repeated in raw sheet') : null]),
          h('td', { class: 'wrap' }, top.length ? top.slice(0, 2).map(function (n) { return h('div', { class: 'f-' + n.level }, n.msg); }).concat(top.length > 2 ? h('span', { class: 'tag' }, (top.length - 2) + ' more') : []) : r.diffs.length ? 'Changed: ' + r.diffs.map(function (d) { return E.ROLES[d.role].label; }).join(', ') : h('span', { class: 'f-ok' }, S.checked[r.n] ? 'Checked' : r.status === 'exact' ? 'Same as export row ' + r.exportRow : 'Ready'))
        ].concat(cols.map(function (c) { return h('td', { class: bad[c] ? 'bad' : chg[c] ? 'chg' : '', title: chg[c] ? 'Was: ' + (chg[c].from || 'blank') : null }, r.values[x.roles[c]]); })));
      }) : h('tr', {}, h('td', { colspan: cols.length + 2 }, 'No rows match. Choose All or clear the search.')))]);
    fill($('pager'), pages > 1 ? [h('button', { class: 'btn', disabled: !S.page, on: { click: function () { S.page--; drawReview(); } } }, 'Previous'), h('span', {}, 'Page ' + (S.page + 1) + ' of ' + pages), h('button', { class: 'btn', disabled: S.page >= pages - 1, on: { click: function () { S.page++; drawReview(); } } }, 'Next')] : []);
    var m = S.res.missing, md = $('missing'); md.hidden = !m.length || !S.res.overlap;
    if (!md.hidden) {
      md.querySelector('summary').textContent = m.length + ' export store' + (m.length === 1 ? '' : 's') + ' not in the raw sheet';
      var mc = ['clientStoreId', 'address1', 'locality', 'city'].filter(function (r) { return x.roles[r] !== undefined; });
      fill(md.querySelector('div'), h('table', {}, h('tbody', {}, m.slice(0, 1000).map(function (i) { return h('tr', {}, mc.map(function (r) { return h('td', {}, x.rows[i][x.roles[r]]); })); }))));
    }
    drawBar();
  }
  function drawBar() {
    var n = S.res.rows.filter(function (r) { return r.status === 'new'; }), d = S.res.rows.filter(function (r) { return r.status !== 'new'; }), e = S.res.rows.filter(function (r) { return r.level === 'error'; }).length, c = S.res.rows.filter(function (r) { return r.level === 'review'; }).length;
    fill($('bar'), [h('p', {}, [h('span', { class: e ? 'f-error' : 'f-ok' }, e ? e + ' row' + (e > 1 ? 's' : '') + ' must be fixed' : 'Nothing left to fix'), c ? h('span', { class: 'f-review' }, ', ' + c + ' to check') : null]),
      h('button', { class: 'btn', on: { click: notes } }, 'Conversion notes'),
      h('button', { class: 'btn', on: { click: function () { give(S.res.rows, 'All-Rows'); } } }, 'All rows CSV (' + S.res.rows.length + ')'),
      h('button', { class: 'btn', disabled: !d.length, on: { click: function () { give(d, 'Duplicates'); } } }, 'Duplicates CSV (' + d.length + ')'),
      h('button', { class: 'btn main', disabled: !n.length, on: { click: function () { give(n, 'New-Locations'); } } }, 'New stores CSV (' + n.length + ')')]);
  }

  /* ---------- downloads ---------- */
  function client() { var i = S.x.roles.brand, b = i !== undefined && S.x.cols[i].distinct[0] ? S.x.cols[i].distinct[0].value : 'Client'; return b.split(':')[0].replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'Client'; }
  function save(name, text) { var u = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); toast('Downloaded ' + name); S.touched = false; }
  function give(rows, label) {
    var bad = rows.filter(function (r) { return r.level === 'error'; }), go = function () { save(client() + '-' + rows.length + '-' + label + '-SI-Outlet.csv', E.toCSV(S.x.headers, rows.map(function (r) { return r.values; }))); };
    if (!bad.length) return go();
    var d = $('ask'), open = E.choicesNeeded(S.x).some(function (k) { return !S.choices[k]; });
    fill(d, [h('h2', {}, bad.length + ' row' + (bad.length > 1 ? 's' : '') + ' in this file must be fixed'), h('p', {}, 'For example, ' + (bad[0].code || 'row ' + bad[0].srcRow) + ': ' + bad[0].live.find(function (n) { return n.level === 'error'; }).msg + '. The upload may be rejected.'),
      h('div', { class: 'acts' }, [h('button', { class: 'btn', on: { click: function () { d.close(); go(); } } }, 'Download anyway'), h('button', { class: 'btn main', on: { click: function () { d.close(); if (open) return $('settings').scrollIntoView(); S.filter = 'error'; S.page = 0; drawReview(); $('review').scrollIntoView(); } } }, open ? 'Choose the value' : 'Show the rows')])]);
    d.showModal();
  }
  function safe(v) { return /^[=@\t\r]/.test(v) ? "'" + v : v; }
  function notes() {
    var x = S.x, out = [];
    S.res.general.forEach(function (g) { out.push(['General', '', '', g.level, '', g.msg]); });
    var c = function (s) { return S.res.rows.filter(function (r) { return r.status === s; }).length; };
    out.unshift(['General', '', '', 'info', '', c('new') + ' new, ' + c('update') + ' duplicate update, ' + c('exact') + ' duplicate exact']);
    S.res.rows.forEach(function (r) {
      var put = function (l, f, m) { out.push([String(r.srcRow), r.code, STATUS[r.status], l, f, m]); };
      r.diffs.forEach(function (d) { put('changed', x.headers[d.col], 'Was "' + d.from + '", now "' + d.to + '"'); });
      r.notes.concat(r.issues).forEach(function (n) { put(n.level === 'error' ? 'must fix' : n.level === 'review' ? 'to check' : 'info', n.field && x.roles[n.field] !== undefined ? x.headers[x.roles[n.field]] : '', n.msg); });
      var ed = S.edits[r.n] || {}; Object.keys(ed).forEach(function (i) { put('edited', x.headers[i], 'Edited by hand to "' + ed[i] + '"'); });
    });
    if (S.res.overlap) S.res.missing.forEach(function (i) { out.push(['', x.roles.clientStoreId !== undefined ? x.rows[i][x.roles.clientStoreId] : '', 'In export only', 'info', '', 'Export row ' + x.rowNums[i] + ' is not in the raw sheet']); });
    save(client() + '-Conversion-Notes.csv', '\ufeff' + E.toCSV(['Raw sheet row', 'Store code', 'Status', 'Level', 'Field', 'Note'], out.map(function (r) { return r.map(safe); })));
  }

  /* ---------- row editor ---------- */
  function openEditor(n) {
    var r = S.res.rows.find(function (q) { return q.n === n; }), x = S.x, d = $('editor'); if (!r) return;
    var list = visible(), at = list.findIndex(function (q) { return q.n === n; });
    var main = Object.keys(E.ROLES).filter(function (k) { return x.roles[k] !== undefined; }), mainCols = main.map(function (k) { return x.roles[k]; });
    var flags = h('ul', { class: 'flags' }), holders = {};
    function setVal(i, v) {
      r.values[i] = v; (S.edits[n] = S.edits[n] || {})[i] = v; S.touched = true; check(r); paint();
    }
    function field(i, label, wide) {
      var role = E.roleOf(x, i), diff = r.diffs.find(function (q) { return q.col === i; }), c = x.cols[i], el;
      var change = function (v) {
        if (role === 'clientStoreId' && S.map.indexOf('code') >= 0) { // a new code has to be checked for duplicates again
          S.raw.table.rows[n][S.map.indexOf('code')] = v; S.touched = true; run(); openEditor(n); return;
        }
        setVal(i, v); if (role === 'clientStoreId' && !r.original && x.roles.actualClientStoreId !== undefined) setVal(x.roles.actualClientStoreId, v);
      };
      if ((role === 'primaryCategory' || role === 'vmn') && c.distinct.length) {
        var o = c.distinct.map(function (q) { return [q.value, q.value]; }); if (!r.values[i]) o.unshift(['', 'Choose one…']); el = select(o, r.values[i], change, label);
      } else el = h('input', { value: r.values[i], readonly: role === 'sortOrder' || role === 'iso' || (role === 'clientStoreId' && !!r.original), on: { change: function () { change(el.value); } } });
      var msg = h('small'), box = h('label', { class: (wide ? 'wide ' : '') + (diff ? 'chg' : '') }, [label, el, diff ? h('small', {}, 'Was: ' + (diff.from || 'blank')) : null, msg]);
      holders[i] = { box: box, msg: msg, role: role, el: el }; return box;
    }
    function paint() {
      fill(flags, r.live.length ? r.live.map(function (q) { return h('li', { class: 'f-' + q.level }, q.msg); }) : h('li', { class: 'f-ok' }, 'No flags'));
      Object.keys(holders).forEach(function (i) { var o = holders[i], e = r.issues.find(function (q) { return q.level === 'error' && q.field === o.role && o.role; }); o.box.classList.toggle('bad', !!e); o.msg.textContent = e ? e.msg : ''; o.msg.className = 'f-error'; if (o.el.value !== r.values[i]) o.el.value = r.values[i]; });
    }
    var mapIn = h('input', { placeholder: 'Paste the full Google Maps link', on: { change: function () {
      var m = E.readMap(mapIn.value); if (!m || !m.lat) return toast(m ? 'That is a short link. Open it and copy the full address' : 'No coordinates found in that link');
      setVal(x.roles.lat, E.fx(m.lat)); setVal(x.roles.lng, E.fx(m.lng)); toast('Coordinates updated');
    } } });
    var src = []; S.raw.table.headers.forEach(function (hd, i) { if (r.src[i].trim()) src.push(h('dt', {}, hd), h('dd', {}, r.src[i])); });
    var ck = h('button', { class: 'btn', on: { click: function () { S.checked[n] = !S.checked[n]; check(r); ck.textContent = S.checked[n] ? 'Checked. Undo' : 'Mark as checked'; } } }, S.checked[n] ? 'Checked. Undo' : 'Mark as checked');
    fill(d, [h('div', { class: 'ed-head' }, [h('h2', { id: 'ed-title' }, [h('span', { class: 's-' + r.status }, r.code || '(no code)'), ' ' + STATUS[r.status]]),
      h('button', { class: 'btn', disabled: at < 1, on: { click: function () { openEditor(list[at - 1].n); } } }, 'Previous'), h('button', { class: 'btn', disabled: at < 0 || at >= list.length - 1, on: { click: function () { openEditor(list[at + 1].n); } } }, 'Next'), h('button', { class: 'btn main', on: { click: function () { d.close(); } } }, 'Done')]),
    h('div', { class: 'ed-body' }, [
      h('div', {}, [h('h3', {}, 'Flags'), flags, ck]),
      h('div', {}, [h('h3', {}, 'From the client, row ' + r.srcRow), h('dl', { class: 'src' }, src)]),
      h('div', {}, [h('h3', {}, 'Outlet file'), h('div', { class: 'fields' }, main.map(function (k) { return field(x.roles[k], E.ROLES[k].label, k === 'hours' || k === 'brand'); }).concat(x.roles.lat !== undefined && x.roles.lng !== undefined ? h('label', { class: 'wide' }, ['Set coordinates from a map link', mapIn]) : []))]),
      h('details', {}, [h('summary', {}, 'All other columns'), h('div', { class: 'fields' }, x.headers.map(function (hd, i) { return mainCols.indexOf(i) < 0 ? field(i, hd) : null; }))])
    ])]);
    paint(); if (!d.open) d.showModal(); d.scrollTop = 0;
  }
  $('editor').addEventListener('close', function () { drawReview(); });

  /* ---------- page ---------- */
  $('search').addEventListener('input', function () { S.q = this.value; S.page = 0; drawReview(); });
  $('sample').addEventListener('click', function () { load('exp', 'sample-export.csv', [{ name: 'Sample', rows: E.parseCSV(SAMPLES.exp) }]); load('raw', 'sample-raw-sheet.csv', [{ name: 'Sample', rows: E.parseCSV(SAMPLES.raw) }]); });
  $('reset').addEventListener('click', function () {
    var go = function () { S.exp = S.raw = S.x = S.res = null; S.edits = {}; S.checked = {}; S.choices = {}; S.q = ''; S.text = ''; S.paste = false; $('search').value = ''; S.touched = false; $('raw-cols').open = $('exp-cols').open = false; drawFiles(); run(); window.scrollTo(0, 0); };
    if (!S.touched) return go(); var d = $('ask');
    fill(d, [h('h2', {}, 'Start over?'), h('p', {}, 'Your edits will be lost.'), h('div', { class: 'acts' }, [h('button', { class: 'btn', on: { click: function () { d.close(); } } }, 'Keep working'), h('button', { class: 'btn main', on: { click: function () { d.close(); go(); } } }, 'Start over')])]); d.showModal();
  });
  window.addEventListener('beforeunload', function (e) { if (S.touched) e.preventDefault(); });
  drawFiles();
})();
