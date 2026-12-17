/* Run with: node --test */
const test = require('node:test'), A = require('node:assert'), E = require('../js/engine.js');
const H = ['Business Profile ID','Client Store ID','Actual Client Store ID','Business Name','Alternative Name','Circle','Address 1','Address 2','Locality','Landmark','City','State','Postcode','ISO Alpha 2','Latitude','Longitude','Main Phone','Is Virtual Number','Store Email','Manager Name','Manager Phone','Manager Email','Primary Category','Business Hours','Weekly Off','Sort Order'];
const W = '2:10:00:19:30, 3:10:00:19:30, 4:10:00:19:30, 5:10:00:19:30, 6:10:00:19:30, 7:10:00:19:30';
const base = (o = {}) => { const d = { 'Business Profile ID':'9001','Client Store ID':'A1','Actual Client Store ID':'A1','Business Name':'Brand','Circle':'West','Address 1':'Shop No 4, Sai Arcade','Address 2':'Karve Road','Locality':'Kothrud','City':'Pune','State':'Maharashtra','Postcode':'411038','ISO Alpha 2':'IN','Latitude':'18.5074120','Longitude':'73.8077310','Main Phone':'+919812300001','Is Virtual Number':'Yes','Store Email':'a@b.com','Manager Name':'Rohan Kulkarni','Manager Phone':'+919812300001','Manager Email':'a@b.com','Primary Category':'Optician','Business Hours':W,'Weekly Off':'sunday','Sort Order':'99999', ...o }; return H.map(h => d[h] || ''); };
const run = (exp, raw, opts) => { const x = E.buildExport(E.toTable([H, ...exp], E.exportScore)), keys = [...new Set(raw.flatMap(Object.keys))], t = E.toTable([keys, ...raw.map(r => keys.map(k => r[k] || ''))], E.rawScore); const r = E.convert(x, t, E.guessMapping(t.headers), opts); r.rows.forEach(o => { o.g = k => o.values[H.indexOf(k)]; o.err = E.validate(x, o).filter(i => i.level === 'error'); o.msgs = o.notes.map(n => n.msg).join(' | '); }); r.x = x; return r; };
const R = (o) => ({ 'Store Code':'N1','Address':'Shop 5, MG Road, Baner, Pune','City':'Pune','State':'MH','Pincode':'411045','Mobile':'9812300009','Email':'x@y.com', ...o });

test('fixed values override the export', () => { const r = run([base({ 'Sort Order':'5','ISO Alpha 2':'' })], [R(), R({ 'Store Code':'A1' })]); r.rows.forEach(o => { A.equal(o.g('Sort Order'), '99999'); A.equal(o.g('ISO Alpha 2'), 'IN'); }); });
test('primary category is copied character for character', () => { const r = run([base({ 'Primary Category':'Optical store / SUNGLASSES ' })], [R()]); A.equal(r.rows[0].g('Primary Category'), 'Optical store / SUNGLASSES '); });
test('mixed primary category or VMN must be chosen', () => {
  const ex = [base(), base({ 'Client Store ID':'A2','Actual Client Store ID':'A2','Primary Category':'Clinic','Is Virtual Number':'No' })];
  let r = run(ex, [R()]); A.ok(r.rows[0].err.some(e => e.field === 'primaryCategory')); A.ok(r.rows[0].err.some(e => e.field === 'vmn'));
  r = run(ex, [R()], { choices: { primaryCategory:'Clinic', vmn:'Yes' } }); A.equal(r.rows[0].g('Primary Category'), 'Clinic'); A.equal(r.rows[0].err.length, 0);
});
test('VMN Yes carries over, also when some export rows are blank', () => { const r = run([base(), base({ 'Client Store ID':'A2','Is Virtual Number':'' })], [R()]); A.equal(r.rows[0].g('Is Virtual Number'), 'Yes'); });
test('codes are found in either of the first two columns', () => {
  const r = run([base()], [R({ 'Store Code':'9001' }), R({ 'Store Code':' a1 ' }), R({ 'Store Code':'ZZ' })]);
  A.deepEqual(r.rows.map(o => o.status), ['update','update','new']); A.equal(r.rows[0].g('Client Store ID'), 'A1'); A.equal(r.rows.length, 3);
});
test('second unique code column is checked too', () => { const r = run([base()], [R({ 'Unique Code':'9001' })]); A.notEqual(r.rows[0].status, 'new'); });
test('exact and update duplicates', () => {
  const same = { 'Store Code':'A1','Address':'SHOP NO.4, SAI ARCADE, KARVE RD, KOTHRUD, PUNE - 411038','City':'Pune','State':'MH','Pincode':'411038','Mobile':'09812300001','Email':'A@B.com' };
  const r = run([base()], [same, { ...same, 'Mobile':'9812300077' }, { ...same, 'Address':'Shop No 9, Sai Arcade, Karve Road, Kothrud' }]);
  A.deepEqual(r.rows.map(o => o.status), ['exact','update','update']); A.ok(r.rows.every(o => o.repeated)); A.ok(r.rows[2].diffs.some(d => d.role === 'address1'));
});
test('agent brand pattern', () => { const r = run([base({ 'Business Name':'HDFC Agent: Asha Rao' }), base({ 'Client Store ID':'A2','Business Name':'HDFC Agent: Vivek Nair' })], [R({ 'Agent Name':'SUNIL MEHTA' })]); A.equal(r.rows[0].g('Business Name'), 'HDFC Agent: Sunil Mehta'); });
test('alternative name used when the export uses it', () => { const r = run([base({ 'Alternative Name':'Star Telecom' })], [R({ 'Dealer Name':'S.K. TELE-COM + SERVICES' })]); A.equal(r.rows[0].g('Alternative Name'), 'SK Tele Com Services'); });
test('coordinates', () => {
  A.equal(E.fx('18.5'), '18.5000001'); A.equal(E.fx('18.50741234567'), '18.5074123'); A.equal(E.fx('19'), '19.0000001');
  A.deepEqual(E.readMap('https://www.google.com/maps/place/X/@18.1,73.1,17z/data=!3m1!4b1!8m2!3d18.559%21!3d18.5590123!4d73.7868456'), { lat:'18.5590123', lng:'73.7868456' });
  A.equal(E.readMap('https://maps.google.com/?q=18.55%2C73.78').lat, '18.55'); A.ok(E.readMap('https://maps.app.goo.gl/abc').link);
  let r = run([base()], [R({ 'Latitude':'73.7868','Longitude':'18.5590' })]); A.equal(r.rows[0].g('Latitude'), '18.5590001'); A.match(r.rows[0].msgs, /swapped/);
  r = run([base()], [R()]); A.match(r.rows[0].msgs, /Coordinates ESTIMATED/);
});
test('phones', () => { const n = E.noteList(); for (const p of ['9812300001','09812300001','+91 98123-00001','0091 9812300001','919812300001']) A.equal(E.phone(p, n, 'x', 'P'), '+919812300001'); A.equal(E.phone('1800 123 4567', n, 'x', 'P'), '1800 123 4567'); A.equal(E.phone('12345', n, 'x', 'P'), '12345'); A.ok(n.some(q => q.level === 'error')); });
test('hours', () => {
  const p = (t, off = []) => E.hoursText(E.parseHours(t, E.noteList()), off);
  A.equal(p('10:30 - 07:30', ['sunday']).split(', ')[0], '2:10:30:19:30'); A.equal(p('Mon to Sat 10 am to 8 pm, Sun 11am-5pm').split(', ')[0], '1:11:00:17:00'); A.equal(p(W), W); A.equal(p('10-9').slice(0, 13), '1:10:00:21:00');
});
test('CSV round trip keeps ids, quotes and new lines', () => { const rows = [['000123','a "b", c','x\ny','+9198']]; A.deepEqual(E.parseCSV(E.toCSV(['a','b','c','d'], rows)).slice(1), rows); });
test('messy addresses always meet the rules', () => {
  const list = [
    ['Nr. Royal Backery, Baner Rd, Baner, Pune','Pune','MH','411045'], ['G-12, Orbit Mall, A.B. Road, Vijay Nagar, Opp. C21 Mall, Indore, Pin - 452010','Indore','MP','452010'],
    ['Shop No 5 near SBI ATM MG Road Camp Pune 411001','Pune','Maharashtra',''], ['#112, 1st Floor, 27th Main, HSR Layout Sector-2, Bangalore - 560102','Bangalore','KA','560102'],
    ['A/P Wagholi, Tal. Haveli, Dist. Pune','Pune','MH','412207'], ['S.No. 45/2, Plot No: 13/A; Gat No.12 Opposite to Very Long Name Of The Government Primary School Building, Chakan Industrial Area Phase II, Chakan','Pune','MH','410501'],
    ['112','Kothrud','MH','411038'], ['Main Road','Raipur','Chattisgarh','492001'], ['SHOP NO-1&2,GR FLR,SHREE KRISHNA CHS LTD,L.B.S MARG,GHATKOPAR(W),MUMBAI-400086','Mumbai','MAHARASHTRA','400086'],
    ['H.No. 8-2-120/86/1, Road No. 2, Banjara Hills, Hyderabad, Telangana','Hyderabad','TS','500034'], ['','Surat','GJ','395007']];
  const r = run([base(), base({ 'Client Store ID':'A2','Circle':'South','State':'Karnataka','City':'Bengaluru' })], list.map((l, i) => R({ 'Store Code':'M' + i,'Address':l[0],'City':l[1],'State':l[2],'Pincode':l[3] })));
  r.rows.forEach(o => { if (process.env.SHOW) console.log(['Address 1','Address 2','Locality','Landmark','City','State','Postcode','Circle'].map(o.g).join(' # '), '\n     ', o.msgs); A.deepEqual(o.err.map(e => e.msg), [], list[o.n][0]); });
  A.equal(r.rows[6].g('City'), 'Pune'); A.equal(r.rows[3].g('City'), 'Bengaluru'); A.equal(r.rows[2].g('Postcode'), '411001');
});
test('store-specific unknown columns are not copied', () => { const i = H.length; const hd = [...H, 'Store Manager Photo']; const x = E.buildExport(E.toTable([hd, [...base(), 'p1.jpg'], [...base({ 'Client Store ID':'A2' }), 'p2.jpg']], E.exportScore)); A.equal(x.actions[i], 'vary'); });
test('2,000 rows convert quickly', () => { const t = Date.now(); run(Array.from({ length: 2000 }, (_, i) => base({ 'Client Store ID':'E' + i,'Business Profile ID':'b' + i })), Array.from({ length: 2000 }, (_, i) => R({ 'Store Code': i % 2 ? 'E' + i : 'N' + i }))); A.ok(Date.now() - t < 8000, String(Date.now() - t)); });

const T = (t) => { const r = E.textToRows(t), [h, ...b] = r.rows.length ? r.rows : [[]]; return { n: b.length, ignored: r.ignored, r: b.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]]))) }; };
test('text: labelled stores, multi-line address, greeting reported', () => {
  const t = T('Hi team,\nPlease add these stores\n\nStore Code: N8\nAddress: Shop No: 5, MG Road,\nBaner, Pune - 411045\nMobile No: 98123 00009\nEmail - x@y.com\n\nStore Code: N9\nAddress: 12/3 FC Road, Pune 411004\nTimings: 10:30 am to 8 pm\n\nRegards');
  A.equal(t.n, 2); A.equal(t.r[0]['Store Code'], 'N8'); A.match(t.r[0].Address, /Shop No: 5.*Baner/); A.equal(t.r[0].Phone, '98123 00009'); A.equal(t.r[0].Email, 'x@y.com'); A.equal(t.r[1]['Business Hours'], '10:30 am to 8 pm'); A.deepEqual(t.ignored, ['Hi team,', 'Please add these stores', 'Regards']);
});
test('text: labels with no blank line between stores, and blank lines inside one store', () => {
  A.equal(T('Store Code: 1\nAddress: A, Pune 411045\nStore Code: 2\nAddress: B, Pune 411045').n, 2);
  A.equal(T('Store Code: 1\n\nAddress: A, Pune 411045\n\nPhone: 9812300009').n, 1);
});
test('text: plain addresses', () => {
  let t = T('LUM010 - Shop No 5, MG Road, Baner, Pune, Maharashtra 411045, 9812300009, a@b.com'); A.equal(t.n, 1); A.equal(t.r[0]['Store Code'], 'LUM010'); A.equal(t.r[0].City, 'Pune'); A.equal(t.r[0].Phone, '9812300009'); A.match(t.r[0].Address, /^Shop No 5/);
  t = T('Shop 1, Baner, Pune 411045\nShop 2, Kothrud, Pune 411038'); A.equal(t.n, 2); A.equal(t.r[0]['Store Code'], '');
  t = T('00012\nShop 1, SV Road\nAndheri West\nMumbai 400058\n+91 98123 00009'); A.equal(t.n, 1); A.equal(t.r[0]['Store Code'], '00012'); A.equal(t.r[0].City, 'Mumbai');
  A.equal(T('hello there').n, 0);
});
test('text: rows copied from Excel', () => { const t = T('Store Code\tAddress\tPincode\n001\tShop 1, Baner, Pune\t411045'); A.equal(t.n, 1); A.equal(t.r[0]['Store Code'], '001'); });
