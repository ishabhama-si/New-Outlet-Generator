/* New Outlet Generator: conversion engine. No DOM access, so it can be tested in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../data/pincodes.js'));
  else root.Engine = factory(root.PIN_DATA);
})(typeof self !== 'undefined' ? self : this, function (PINS) {
  'use strict';

  var SORT_ORDER = '99999', ISO = 'IN', MAX = 40, GROUND = 'Ground Floor';
  var DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  /* ---------- small helpers ---------- */
  function str(v) { return v === null || v === undefined ? '' : String(v); }
  function trim(v) { return str(v).replace(/[\u00a0\u200b\ufeff]/g, ' ').trim(); }
  function nh(h) { return str(h).toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function low(v) { return trim(v).toLowerCase(); }
  function key(v) { return low(v).replace(/\s+/g, '').replace(/^'+/, '').replace(/\.0+$/, ''); }
  function looseKey(v) { return key(v).replace(/[^a-z0-9]/g, '').replace(/^0+/, ''); }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function squash(s) { return s.replace(/\s+/g, ' ').trim(); }
  function uniq(a) { return Array.from(new Set(a)); }
  function mode(a) {
    var c = new Map(), best = '', n = 0;
    a.forEach(function (x) { var k = (c.get(x) || 0) + 1; c.set(x, k); if (k >= n) { n = k; best = x; } });
    return best;
  }

  /* ---------- export columns ---------- */
  var ROLES = {
    clientStoreId: { label: 'Client Store ID', a: ['clientstoreid', 'clientoutletid', 'storeid', 'storecode', 'outletcode', 'clientid'], need: 1 },
    actualClientStoreId: { label: 'Actual Client Store ID', a: ['actualclientstoreid', 'actualstoreid', 'actualclientid'], need: 1 },
    brand: { label: 'Business / brand name', a: ['businessname', 'brandname', 'outletname', 'storename', 'name', 'business', 'brand'], need: 1 },
    altName: { label: 'Alternative Name', a: ['alternativename', 'alternatename', 'altname'] },
    address1: { label: 'Address 1', a: ['address1', 'addressline1', 'storeaddress1', 'outletaddress1'], need: 1 },
    address2: { label: 'Address 2', a: ['address2', 'addressline2', 'storeaddress2', 'outletaddress2'], need: 1 },
    locality: { label: 'Locality', a: ['locality', 'sublocality', 'area'], need: 1 },
    landmark: { label: 'Landmark', a: ['landmark', 'nearestlandmark'] },
    city: { label: 'City', a: ['city', 'cityname', 'storecity'], need: 1 },
    state: { label: 'State', a: ['state', 'statename', 'storestate'], need: 1 },
    pincode: { label: 'Postcode', a: ['postcode', 'postalcode', 'pincode', 'zipcode', 'pin', 'zip'], need: 1 },
    lat: { label: 'Latitude', a: ['latitude', 'lat'], need: 1 },
    lng: { label: 'Longitude', a: ['longitude', 'lng', 'long', 'lon'], need: 1 },
    managerName: { label: 'Manager Name', a: ['managername', 'storemanagername', 'outletmanagername', 'contactperson'] },
    managerEmail: { label: 'Manager Email', a: ['manageremail', 'storemanageremail', 'manageremailid', 'outletmanageremail'] },
    storeEmail: { label: 'Store Email', a: ['storeemail', 'email', 'emailid', 'storeemailid', 'outletemail', 'primaryemail'] },
    mainPhone: { label: 'Main Phone', a: ['mainphone', 'primaryphone', 'phone', 'phonenumber', 'storephone', 'mainphonenumber', 'primaryphonenumber'], need: 1 },
    managerPhone: { label: 'Manager Phone', a: ['managerphone', 'managermobile', 'storemanagerphone', 'managerphonenumber', 'managernumber', 'managercontact', 'managercontactnumber', 'managermobilenumber'] },
    circle: { label: 'Circle', a: ['circle', 'circlename', 'region', 'zone'] },
    sortOrder: { label: 'Sort Order', a: ['sortorder', 'sort', 'sortingorder'], need: 1 },
    iso: { label: 'ISO Alpha 2', a: ['isoalpha2', 'isoalpha2code', 'iso', 'isocode', 'countryiso', 'countrycodeiso', 'iso2', 'isoalpha'], need: 1 },
    vmn: { label: 'Virtual number (VMN)', a: ['isvirtualnumber', 'virtualnumber', 'vmn', 'isvmn', 'isvirtual', 'vmnenabled', 'isvirtualno', 'virtualnumberenabled', 'vmnstatus'], need: 1 },
    primaryCategory: { label: 'Primary Category', a: ['primarycategory', 'primarycategoryname', 'primarycategories', 'gbpprimarycategory'], need: 1 },
    hours: { label: 'Business Hours', a: ['businesshours', 'businesshour', 'openinghours', 'storehours', 'hours', 'timings', 'storetimings', 'regularhours'] },
    weeklyOff: { label: 'Weekly Off', a: ['weeklyoff', 'weekoff', 'weeklyoffday', 'weeklyoffs', 'weeklyholiday'] }
  };
  var SOURCE_ROLES = ['clientStoreId', 'actualClientStoreId', 'altName', 'address1', 'address2', 'locality', 'landmark', 'city', 'state', 'pincode', 'lat', 'lng', 'managerName', 'managerEmail', 'storeEmail', 'mainPhone', 'managerPhone'];
  var GENERATED = /businessprofileid|^gbpid|gbpprofileid|locationid$|^website|websiteurl|^qr|qrcode|shorturl|shortlink|livedate|liveon|createdate|createddate|createdat|createdon|createdby|updatedat|updatedon|updateddate|modified|gbpsync|syncstatus|lastsync|syncdate|placeid|pluscode|mapurl|mapsurl|maplink|mapslink|reviewurl|reviewlink|microsite/;
  var KNOWN_CONST = /description|designation|payment|parking|weeklyoff|weekoff|hours|category|ordertype|externallink|retailstore|canredirect|googlepost|virtual|vmn|outlettag|^tag|country|language|timezone|currency/;

  /* ---------- raw sheet fields ---------- */
  var FIELDS = [
    ['', 'Not used'],
    ['code', 'Store code'], ['otherCode', 'Other unique code (duplicate check)'], ['name', 'Store / dealer / agent name'],
    ['address', 'Address (parts are joined)'], ['locality', 'Locality'], ['landmark', 'Landmark'], ['city', 'City'], ['state', 'State'], ['pincode', 'Pincode'],
    ['lat', 'Latitude'], ['lng', 'Longitude'], ['latlng', 'Map link or "lat, long"'],
    ['managerName', 'Manager name'], ['managerPhone', 'Manager phone'], ['mainPhone', 'Main phone'], ['email', 'Email'],
    ['hours', 'Business hours'], ['open', 'Opening time'], ['close', 'Closing time'], ['weeklyOff', 'Weekly off']
  ];
  function guessField(h) {
    var n = nh(h);
    if (!n) return '';
    if (/^(srno|sno|slno|serialno|sr|sl|no|s)$/.test(n)) return '';
    if (/lat(itude)?(and|&)?(long|lng)/.test(n) || /(map|location|direction).*(link|url)|^(gmb|google|map|maps)(link|url|location)?$|coordinates|geolocation/.test(n)) return 'latlng';
    if (/latitude|^lat$|storelat$/.test(n)) return 'lat';
    if (/longitude|^(lng|long|lon)$/.test(n)) return 'lng';
    if (/pin(code)?$|postcode|postalcode|zip|^pin/.test(n)) return 'pincode';
    if (/email|mailid|^mail$/.test(n)) return 'email';
    if (/weeklyoff|weekoff|weeklyholiday|offday|closedon|holiday/.test(n)) return 'weeklyOff';
    if (/open(ing)?(time|hour)?$|starttime|^open|timefrom/.test(n) && !/date/.test(n)) return 'open';
    if (/clos(e|ing)(time|hour)?$|endtime|timeto$/.test(n)) return 'close';
    if (/hours|timing/.test(n)) return 'hours';
    if (/landmark/.test(n)) return 'landmark';
    if (/locality|^area$|areaname|suburb/.test(n)) return 'locality';
    if (/address/.test(n)) return 'address';
    if (/(phone|mobile|contact(no|num|$)|cell|telephone|^tel)/.test(n) && !/person|name/.test(n)) return /manager|owner|agent|incharge|spoc|person/.test(n) ? 'managerPhone' : 'mainPhone';
    if (/(actual|client|store|outlet|branch|dealer|agent|unique|location|shop|site|sol|emp|pos|partner|franchise)?(code|id|codes)$/.test(n) && !/gst|state|city|country/.test(n)) return 'code';
    if (/^(store|outlet|branch)(no|number)$/.test(n)) return 'code';
    if (/^(city|town|cityname|storecity|citytown)$/.test(n)) return 'city';
    if (/^(state|statename|storestate)$/.test(n)) return 'state';
    if (/manager|contactperson|incharge|spoc|ownername|personname/.test(n)) return 'managerName';
    if (/(store|outlet|dealer|agent|branch|shop|business|partner|firm|franchise|agency|company|advisor)name|^name$/.test(n)) return 'name';
    return '';
  }
  function guessMapping(headers) {
    var seen = {}, m = headers.map(guessField);
    // The most code-like header becomes the store code; the others are still checked for duplicates.
    var codes = [];
    m.forEach(function (f, i) { if (f === 'code') codes.push(i); });
    if (codes.length > 1) {
      var rank = function (i) { var n = nh(headers[i]); return /clientstoreid|clientstorecode/.test(n) ? 0 : /store(code|id)/.test(n) ? 1 : /outlet|branch|shop|dealer|agent/.test(n) ? 2 : 3; };
      var best = codes.slice().sort(function (a, b) { return rank(a) - rank(b) || a - b; })[0];
      codes.forEach(function (i) { if (i !== best) m[i] = 'otherCode'; });
    }
    return m.map(function (f) {
      if (!f || f === 'address' || f === 'otherCode') return f;
      if (seen[f]) return f === 'mainPhone' && !seen.managerPhone ? (seen.managerPhone = 1, 'managerPhone') : '';
      seen[f] = 1; return f;
    });
  }

  /* ---------- table reading ---------- */
  function detectHeader(rows, score) {
    var best = 0, bs = -1;
    for (var i = 0; i < Math.min(rows.length, 20); i++) {
      var s = score(rows[i].map(str)); if (s > bs) { bs = s; best = i; }
    }
    return { index: best, score: bs };
  }
  function exportScore(h) {
    var all = Object.keys(ROLES).map(function (r) { return ROLES[r].a; });
    var ns = h.map(nh);
    return all.filter(function (a) { return a.some(function (x) { return ns.indexOf(x) >= 0; }); }).length;
  }
  function rawScore(h) { return uniq(h.map(guessField).filter(Boolean)).length + h.filter(function (x) { return trim(x); }).length / 1000; }
  function toTable(rows, score) {
    var d = detectHeader(rows, score), header = (rows[d.index] || []).map(str), w = header.length;
    while (w && !trim(header[w - 1]) && !rows.slice(d.index + 1).some(function (r) { return trim(r[w - 1]); })) w--;
    header = header.slice(0, w);
    var body = [], nums = [];
    rows.slice(d.index + 1).forEach(function (r, i) {
      if (!r.some(function (c) { return trim(c); })) return;
      var o = []; for (var c = 0; c < w; c++) o.push(str(r[c]));
      body.push(o); nums.push(d.index + 2 + i);
    });
    return { headers: header, rows: body, rowNums: nums, score: d.score };
  }

  function buildExport(table) {
    var H = table.headers.map(nh), roles = {}, used = {};
    Object.keys(ROLES).forEach(function (r) {
      ROLES[r].a.some(function (a) {
        var i = H.findIndex(function (h, j) { return h === a && !used[j]; });
        if (i >= 0) { roles[r] = i; used[i] = 1; return true; }
      });
    });
    var cols = table.headers.map(function (h, i) {
      var vals = table.rows.map(function (r) { return r[i]; }), filled = vals.filter(function (v) { return trim(v); });
      var d = new Map(); filled.forEach(function (v) { d.set(v, (d.get(v) || 0) + 1); });
      var distinct = Array.from(d.entries()).sort(function (a, b) { return b[1] - a[1]; }).map(function (e) { return { value: e[0], count: e[1] }; });
      return { header: h, n: H[i], distinct: distinct, filled: filled.length, fill: vals.length ? filled.length / vals.length : 0 };
    });
    var x = { headers: table.headers, rows: table.rows, rowNums: table.rowNums, roles: roles, cols: cols };
    x.actions = defaultActions(x);
    return x;
  }
  function roleOf(x, i) { for (var r in x.roles) if (x.roles[r] === i) return r; return ''; }
  function defaultActions(x) {
    return x.cols.map(function (c, i) {
      var r = roleOf(x, i);
      if (r === 'sortOrder' || r === 'iso') return 'fixed';
      if (SOURCE_ROLES.indexOf(r) >= 0) return 'source';
      if (r) return 'copy';
      if (GENERATED.test(c.n)) return 'blank';
      if (!c.filled) return 'blank';
      if (KNOWN_CONST.test(c.n)) return 'copy';
      if (c.distinct.length === 1) return x.rows.length > 1 ? 'copy' : 'vary';
      // A handful of repeated values is a setting; mostly unique values belong to single stores.
      return c.distinct.length <= 6 && c.distinct[0].count > 1 && c.distinct[0].count / c.filled >= 0.5 ? 'copy' : 'vary';
    });
  }
  /* Values the person must choose because the export holds more than one. */
  function choicesNeeded(x) {
    return ['primaryCategory', 'vmn'].filter(function (r) { return x.roles[r] !== undefined && x.cols[x.roles[r]].distinct.length > 1; });
  }

  /* ---------- text cleaning ---------- */
  var UP = 'SBI HDFC ICICI LIC IDBI PNB BOB BOI UCO RBL IDFC ATM MG JP JM GT NH SH GIDC MIDC HSR BTM RTO BDA HIG LIG MIG CHS IT KPHB ECIL BHEL IIT NIT LBS SV FC JC RT KR KK DB AB RK SK PVR DLF HUDA CIDCO NTR MGR ESI CBD SEZ VIP TV BSNL DN LT PWD TNHB RR DD HP BPCL HPCL IOCL GST UPSC ERGO NIBM DP VT AC CG TC ITI AIIMS II III IV VI VII VIII IX XI XII'.split(' ');
  var UPSET = new Set(UP);
  function proper(s) {
    s = squash(str(s)); var allCaps = s === s.toUpperCase();
    return s.split(' ').map(function (w) {
      var u = w.toUpperCase(), bare = u.replace(/[^A-Z]/g, '');
      if (UPSET.has(bare) || (/^\d/.test(w) && !/^\d+(ST|ND|RD|TH)$/.test(u))) return u;
      if (/^\d+(ST|ND|RD|TH)$/.test(u)) return u.toLowerCase();
      if (bare.length > 1 && bare.length <= 4 && !/[AEIOUY]/.test(bare) && !/^(RD|ST|DR|MR|MRS|SMT|NR|LTD|PVT|SHR|SHRI|BLK|FLR|APT)$/.test(bare)) return u;
      if (!allCaps && bare.length > 1 && bare.length <= 4 && w === u && /^[A-Z]+$/.test(w)) return u;
      if (!allCaps && /^[A-Z][a-z]+[A-Z][a-z]/.test(w)) return w;
      return w.toLowerCase().replace(/(^|[\/(&'])([a-z])/g, function (m, a, b) { return a === "'" && w.length - w.indexOf("'") <= 2 ? m : a + b.toUpperCase(); });
    }).join(' ');
  }
  var SPELL = { backery: 'Bakery', bakary: 'Bakery', chattisgarh: 'Chhattisgarh', chhatisgarh: 'Chhattisgarh', chatisgarh: 'Chhattisgarh', maharastra: 'Maharashtra', maharashta: 'Maharashtra', gujrat: 'Gujarat', rajsthan: 'Rajasthan', oposite: 'Opposite', oppsite: 'Opposite', opposit: 'Opposite', oppostie: 'Opposite', complax: 'Complex', complexe: 'Complex', buliding: 'Building', bulding: 'Building', bilding: 'Building', hospitel: 'Hospital', hosptial: 'Hospital', stsation: 'Station', sation: 'Station', grond: 'Ground', groud: 'Ground', florr: 'Floor', flore: 'Floor', scool: 'School', collage: 'College', colny: 'Colony', coloney: 'Colony', tample: 'Temple', tempel: 'Temple', nagr: 'Nagar', raod: 'Road', rood: 'Road', steet: 'Street', streat: 'Street', petol: 'Petrol', behnd: 'Behind', oppisite: 'Opposite', extention: 'Extension', indutrial: 'Industrial', appartment: 'Apartment', apartmant: 'Apartment', plazza: 'Plaza', commerical: 'Commercial', shoping: 'Shopping', markat: 'Market', chowck: 'Chowk', besides: 'Beside' };
  var EXPAND = { ext: 'Extension', extn: 'Extension', extns: 'Extension', opp: 'Opposite', nr: 'Near', bldg: 'Building', bldng: 'Building', bld: 'Building', apt: 'Apartment', appt: 'Apartment', apts: 'Apartments', blk: 'Block', flr: 'Floor', fl: 'Floor', ngr: 'Nagar', soc: 'Society', rd: 'Road', indl: 'Industrial', ind: 'Industrial', cplx: 'Complex', compl: 'Complex', comp: 'Complex', jn: 'Junction', jnc: 'Junction', jct: 'Junction', hwy: 'Highway', mkt: 'Market', stn: 'Station', govt: 'Government', hosp: 'Hospital', hsg: 'Housing', grd: 'Ground', gr: 'Ground', gnd: 'Ground', bhd: 'Behind', beh: 'Behind', adj: 'Adjacent', clg: 'College', col: 'Colony', shp: 'Shop' };
  function noteList() { var a = []; a.add = function (level, field, msg) { if (!a.some(function (x) { return x.msg === msg; })) a.push({ level: level, field: field, msg: msg }); }; return a; }

  function words(s, notes, field) {
    return s.split(' ').map(function (w) {
      var k = w.toLowerCase();
      if (SPELL[k]) { notes.add('info', field, 'Spelling corrected: "' + w + '" to "' + SPELL[k] + '"'); return SPELL[k]; }
      return EXPAND[k] || w;
    }).join(' ').replace(/\bSt$/i, 'Street').replace(/\bSec (?=\d)/i, 'Sector ');
  }
  /* Removes everything the address rules forbid, leaving commas only between segments. */
  function cleanSegment(s, notes, field) {
    if (s === s.toUpperCase()) s = s.toLowerCase();
    s = ' ' + s + ' ';
    s = s.replace(/\ba\s*\/\s*p\b\.?/ig, ' ').replace(/\bc\s*\/\s*o\b\.?/ig, ' Care Of ')
      .replace(/\bg\s*[.\/]\s*f\b\.?/ig, ' Ground Floor ')
      .replace(/\b(s|survey)\.?\s*no\b\.?/ig, ' Survey No ').replace(/\bh\.?\s*no\b\.?/ig, ' House No ').replace(/\bd\.?\s*no\b\.?/ig, ' Door No ')
      .replace(/\bno\s*[.:\-]\s*/ig, 'No ').replace(/\bno(?=\d)/ig, 'No ').replace(/\bnumber\b/ig, 'No').replace(/#\s*/g, ' No ')
      .replace(/\b([a-z])\.(?=[a-z]\b)/ig, '$1').replace(/&amp;/g, '&');
    s = s.replace(/\//g, function (m, i, t) { return /\d/.test(t[i - 1] || '') && /\d/.test(t[i + 1] || '') ? '/' : ' '; });
    if (/\d-(?=\d)/.test(s)) { if (field === 'address1') notes.add('info', field, 'Hyphen between numbers written as a slash in "' + s.trim() + '"'); s = s.replace(/(\d)-(?=\d)/g, '$1/'); }
    s = s.replace(/[.\-+;:_*|"“”`~^=@\\–—]/g, ' ').replace(/[()\[\]{}<>]/g, ' ').replace(/\bno\s+no\b/ig, 'No');
    s = squash(s.replace(/,/g, ' '));
    return s ? proper(words(s, notes, field)) : '';
  }
  function cleanLine(v, notes, field) {
    return str(v).split(/[,;\n\r|]+|\s[-–—]\s/).map(function (p) { return cleanSegment(p, notes, field); }).filter(Boolean);
  }
  function cut(s, n) {
    if (s.length <= n) return s;
    var t = s.slice(0, n + 1), i = t.lastIndexOf(' ');
    return (i > 0 ? t.slice(0, i) : s.slice(0, n)).replace(/[,\s]+$/, '');
  }
  var SHORT = { Road: 'Rd', Building: 'Bldg', Extension: 'Extn', Industrial: 'Indl', Society: 'Soc', Apartment: 'Apt', Government: 'Govt', Number: 'No' };
  function shorten(s) { return s.replace(/\b(Road|Building|Extension|Industrial|Society|Apartment|Government)\b/g, function (m) { return SHORT[m]; }); }

  /* ---------- places ---------- */
  var STATES = {};
  ('Andhra Pradesh:ap,andhra,andhrapradesh|Arunachal Pradesh:arunachal,arp|Assam:as,asm|Bihar:br,bh|Chandigarh:ch,chd|Chhattisgarh:cg,ct,chattisgarh,chhatisgarh,chatisgarh,chattishgarh|Dadra and Nagar Haveli and Daman and Diu:dnh,dd,dnhdd,daman,damananddiu,dadraandnagarhaveli|Delhi:dl,newdelhi,delhincr,nctofdelhi|Goa:ga|Gujarat:gj,guj,gujrat|Haryana:hr,hry,hariyana|Himachal Pradesh:hp,himachal|Jammu and Kashmir:jk,jandk,jammu,kashmir,jammukashmir|Jharkhand:jh,jhr,jharkand|Karnataka:ka,kar,ktk,karnatka,karnatak|Kerala:kl,ker|Ladakh:la|Lakshadweep:ld|Madhya Pradesh:mp,madhyapradesh,madhyapardesh|Maharashtra:mh,mah,maharastra,maharashta,maha|Manipur:mn|Meghalaya:ml|Mizoram:mz|Nagaland:nl|Odisha:od,or,orissa,odissa|Puducherry:py,pondicherry,pondy|Punjab:pb,pun,panjab|Rajasthan:rj,raj,rajsthan,rajastan|Sikkim:sk|Tamil Nadu:tn,tamilnadu,tamilnad|Telangana:ts,tg,tel,telengana,telagana|Tripura:tr|Uttar Pradesh:up,uttarpradesh,uttarpardesh|Uttarakhand:uk,ua,uttaranchal,uttrakhand|West Bengal:wb,westbengal,bengal|Andaman and Nicobar Islands:an,andaman,andamanandnicobar')
    .split('|').forEach(function (l) { var p = l.split(':'); STATES[nh(p[0])] = p[0]; p[1].split(',').forEach(function (a) { STATES[a] = p[0]; }); });
  function stateName(v) { return STATES[nh(str(v).replace(/&/g, 'and'))] || ''; }
  var REGION = {};
  ('North:Delhi,Haryana,Punjab,Himachal Pradesh,Uttar Pradesh,Uttarakhand,Rajasthan,Chandigarh,Jammu and Kashmir,Ladakh|South:Karnataka,Tamil Nadu,Kerala,Andhra Pradesh,Telangana,Puducherry,Lakshadweep,Andaman and Nicobar Islands|West:Maharashtra,Gujarat,Goa,Madhya Pradesh,Chhattisgarh,Dadra and Nagar Haveli and Daman and Diu|East:West Bengal,Bihar,Jharkhand,Odisha,Assam,Sikkim,Meghalaya,Tripura,Manipur,Mizoram,Nagaland,Arunachal Pradesh')
    .split('|').forEach(function (l) { var p = l.split(':'); p[1].split(',').forEach(function (s) { REGION[s] = p[0]; }); });
  var CITY_ALIAS = [['Bengaluru', 'Bangalore', 'Bengaluru Urban', 'Bangalore Urban', 'Banglore'], ['Mumbai', 'Bombay', 'Mumbai Suburban', 'Mumbai City'], ['Gurugram', 'Gurgaon'], ['Chennai', 'Madras'], ['Kolkata', 'Calcutta'], ['Pune', 'Poona'], ['Vadodara', 'Baroda'], ['Mysuru', 'Mysore'], ['Mangaluru', 'Mangalore'], ['Hubballi', 'Hubli'], ['Belagavi', 'Belgaum'], ['Kalaburagi', 'Gulbarga'], ['Shivamogga', 'Shimoga'], ['Thiruvananthapuram', 'Trivandrum'], ['Kochi', 'Cochin', 'Ernakulam'], ['Kozhikode', 'Calicut'], ['Thrissur', 'Trichur'], ['Tiruchirappalli', 'Trichy', 'Tiruchirapalli'], ['Visakhapatnam', 'Vizag', 'Vishakhapatnam', 'Visakhapatanam'], ['Prayagraj', 'Allahabad'], ['Varanasi', 'Banaras', 'Benares'], ['Puducherry', 'Pondicherry'], ['Noida', 'Gautam Buddha Nagar'], ['Ahmedabad', 'Ahmadabad'], ['Nashik', 'Nasik'], ['Ahilyanagar', 'Ahmednagar', 'Ahmadnagar'], ['Chhatrapati Sambhajinagar', 'Aurangabad Mh', 'Chatrapati Sambhaji Nagar'], ['Guwahati', 'Kamrup Metropolitan', 'Kamrup Metro'], ['Raipur'], ['New Delhi', 'Delhi', 'Central Delhi', 'South Delhi', 'North Delhi', 'East Delhi', 'West Delhi', 'South West Delhi', 'South East Delhi', 'North West Delhi', 'North East Delhi', 'Shahdara']];
  var ALIAS = {}; CITY_ALIAS.forEach(function (g) { g.forEach(function (c) { ALIAS[nh(c)] = g; }); });
  var METRO = new Set(['Mumbai', 'Pune', 'New Delhi', 'Bengaluru', 'Chennai', 'Hyderabad', 'Kolkata', 'Ahmedabad', 'Jaipur', 'Lucknow', 'Surat', 'Nagpur', 'Indore', 'Bhopal', 'Vadodara', 'Coimbatore', 'Kanpur', 'Patna', 'Ludhiana', 'Raipur', 'Rajkot', 'Nashik', 'Chandigarh', 'Gurugram'].map(nh));
  var TOWNS = 'Pimpri,Chinchwad,Pimpri Chinchwad,Baramati,Navi Mumbai,Kalyan,Dombivli,Ulhasnagar,Ambernath,Badlapur,Bhiwandi,Mira Bhayandar,Mira Road,Vasai,Virar,Panvel,Greater Noida,Noida,Ghaziabad,Faridabad,Gurugram,Sonipat,Panipat,Karnal,Ambala,Rohtak,Hisar,Hosur,Secunderabad,Kochi,Guwahati,Siliguri,Asansol,Durgapur,Howrah,Haldia,Kharagpur,Jamshedpur,Bokaro,Dhanbad,Ranchi,Bhilai,Durg,Bilaspur,Korba,Vijayawada,Tirupati,Rajahmundry,Kakinada,Nellore,Warangal,Karimnagar,Roorkee,Haridwar,Dehradun,Haldwani,Rishikesh,Mohali,Zirakpur,Panchkula,Phagwara,Pathankot,Bhiwadi,Neemrana,Beawar,Kishangarh,Gandhidham,Anand,Nadiad,Vapi,Valsad,Ankleshwar,Navsari,Bharuch,Morbi,Jamnagar,Junagadh,Bhuj,Mehsana,Himmatnagar,Godhra,Ichalkaranji,Miraj,Malegaon,Shirdi,Shirur,Talegaon,Lonavala,Karad,Barshi,Pandharpur,Margao,Panaji,Mapusa,Vasco Da Gama,Ponda,Hubballi,Dharwad,Davanagere,Hospet,Ballari,Udupi,Manipal,Tumakuru,Tiruppur,Vellore,Salem,Erode,Madurai,Nagercoil,Kumbakonam,Pollachi,Karaikudi,Sivakasi,Cuddalore,Kanchipuram,Aluva,Thalassery,Kannur,Bhubaneswar,Cuttack,Rourkela,Berhampur,Sambalpur,Muzaffarpur,Hajipur,Modinagar,Rudrapur,Kashipur,Pithampur,Dewas,Nagda,Itarsi,Jalandhar,Amritsar,Patiala,Bathinda,Ajmer,Kota,Udaipur,Jodhpur,Dibrugarh,Silchar,Agartala,Shillong,Imphal,Aizawl,Gangtok,Daman,Silvassa,Srinagar,Jammu,Leh'.split(',');
  var KNOWN_CITY = new Set(TOWNS.map(nh));
  PINS.districts.forEach(function (d) { KNOWN_CITY.add(nh(d[0])); });
  Object.keys(ALIAS).forEach(function (k) { KNOWN_CITY.add(k); });

  function cityKey(c) { var k = nh(c), g = ALIAS[k]; return g ? nh(g[0]) : k; }
  function exportCity(x, c) { // follow the spelling the export already uses
    var k = cityKey(c), i = x.roles.city, hit = i === undefined ? null : x.cols[i].distinct.find(function (d) { return cityKey(d.value) === k; });
    return hit ? trim(hit.value) : c;
  }
  function pinInfo(pin) {
    var p = PINS.pins[pin]; if (!p) return null;
    var d = PINS.districts[p[0]], dn = d[0], g = ALIAS[nh(dn)], city = g ? g[0] : dn;
    var offices = p[3] ? p[3].split('|') : [], strip = new RegExp('^' + esc(city) + '\\s+|\\s+' + esc(city) + '$', 'i');
    offices = uniq(offices.map(function (o) { return squash(o.replace(strip, '')); })).filter(function (o) { return o.length > 2 && cityKey(o) !== cityKey(city) && !/\b(Gpo|Hpo|Rms|Court|University|College|School|Hospital|Mills?|Factory|Secretariat|Bhavan|Bhawan|Stock Exchange|Campus)\b/i.test(o); });
    return { city: city, state: PINS.states[d[1]] || '', lat: p[1], lng: p[2], offices: offices };
  }
  var officeIndex = null;
  function pinsForOffice(name) {
    if (!officeIndex) {
      officeIndex = new Map();
      Object.keys(PINS.pins).forEach(function (p) { PINS.pins[p][3].split('|').forEach(function (o) { var k = nh(o); if (!officeIndex.has(k)) officeIndex.set(k, []); officeIndex.get(k).push(p); }); });
    }
    return officeIndex.get(nh(name)) || [];
  }
  function km(a, b, c, d) { var r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return 6371 * Math.sqrt(x * x + y * y); }

  /* ---------- coordinates ---------- */
  function fx(v) {
    var p = trim(v).replace(/\s+/g, '').split('.'), d = p[0], f = (p[1] || '').replace(/\D/g, ''), n = 9 - d.replace(/\D/g, '').length;
    return d + '.' + (f.length >= n ? f.slice(0, n) : f + '0'.repeat(n - f.length - 1) + '1');
  }
  function dms(s) {
    var m = /^\s*(\d+)\s*°\s*(\d+)\s*['′’]\s*([\d.]+)?/.exec(s); if (m) return String(+(+m[1] + m[2] / 60 + (m[3] || 0) / 3600).toFixed(7));
    m = /-?\d+(?:\s*\.\s*\d+)?/.exec(s); return m ? m[0].replace(/\s/g, '') : '';
  }
  function readMap(v) {
    var s = trim(v), t = s, m; if (!s) return null;
    try { t = decodeURIComponent(s); } catch (e) { t = s.replace(/%2C/ig, ','); }
    var all = Array.from(t.matchAll(/!3d(-?[\d.]+)!4d(-?[\d.]+)/g));
    if (all.length) { m = all[all.length - 1]; return { lat: m[1], lng: m[2] }; }
    m = /[?&](?:q|query|ll|destination)=(?:loc:)?\s*(-?\d+\.\d+)\s*,\s*\+?(-?\d+\.\d+)/.exec(t); if (m) return { lat: m[1], lng: m[2] };
    m = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(t); if (m) return { lat: m[1], lng: m[2], weak: true };
    if (/^https?:|goo\.gl|maps\./i.test(s)) return { link: s };
    if (/°/.test(t)) { var p = t.split(/[NS],?\s*/i); if (p.length > 1 && dms(p[0]) && dms(p[1])) return { lat: dms(p[0]), lng: dms(p[1]) }; }
    m = /(-?\d+\.\d+)\s*[,\s]\s*(-?\d+\.\d+)/.exec(t); if (m) return { lat: m[1], lng: m[2] };
    return null;
  }
  function inIndia(a, b) { return a >= 6 && a <= 37.6 && b >= 68 && b <= 97.6; }
  function coordinates(src, pin, notes) {
    var lat = dms(str(src.lat)), lng = dms(str(src.lng)), m;
    if ((!lat || !lng) && (m = readMap(src.latlng) || (str(src.lat).indexOf(',') > 0 ? readMap(src.lat) : null))) {
      if (m.link) notes.add('review', 'lat', 'Short map link can\'t be read here. Open it, then paste the full address-bar link into the row editor: ' + m.link);
      else { lat = m.lat; lng = m.lng; if (m.weak) notes.add('review', 'lat', 'Coordinates read from the map view, not the pin. Check them'); }
    }
    if (lat && lng) {
      var a = +lat, b = +lng, t;
      if (!inIndia(a, b) && inIndia(b, a)) { t = lat; lat = lng; lng = t; a = +lat; b = +lng; notes.add('review', 'lat', 'Latitude and longitude were swapped in the source. Corrected'); }
      if (inIndia(a, b)) {
        var info = pinInfo(pin), far = info && info.lat ? km(a, b, info.lat, info.lng) : 0;
        if (far > 40) notes.add('review', 'lat', 'Coordinates are about ' + Math.round(far) + ' km from pincode ' + pin);
        [['lat', lat], ['lng', lng]].forEach(function (p) { var parts = p[1].split('.'); if ((parts[1] || '').length < 9 - parts[0].length) notes.add('info', p[0], (p[0] === 'lat' ? 'Latitude' : 'Longitude') + ' padded to 9 digits. The extra digits are ESTIMATED'); });
        return { lat: fx(lat), lng: fx(lng), given: true };
      }
      notes.add('review', 'lat', 'Source coordinates are outside India and were ignored (' + lat + ', ' + lng + ')');
    }
    var pi = pinInfo(pin);
    if (pi && pi.lat) { notes.add('review', 'lat', 'Coordinates ESTIMATED from the post office for pincode ' + pin); return { lat: fx(pi.lat), lng: fx(pi.lng) }; }
    return { lat: '', lng: '' };
  }

  /* ---------- contact details ---------- */
  function phone(v, notes, field, label) {
    var s = trim(v); if (!s || /^(na|n\/a|nil|none|-)$/i.test(s)) return '';
    var parts = s.split(/[\/,;&|\n]| or /i).map(function (p) { return p.replace(/\D/g, ''); }).filter(function (p) { return p.length >= 8; });
    if (!parts.length) parts = [s.replace(/\D/g, '')];
    if (parts.length > 1) notes.add('info', field, label + ': more than one number given, the first was used (' + s + ')');
    var d = parts[0];
    if (/^(0|91)?1[89]00\d{6,7}$/.test(d)) { notes.add('info', field, label + ' is a toll-free number, kept as given'); return s.split(/[\/,;&|\n]/)[0].trim(); }
    while (d.length > 10 && /^(0|91)/.test(d)) d = d.replace(/^(0|91)/, '');
    if (d.length !== 10) { notes.add('error', field, label + ' "' + s + '" isn\'t a 10-digit number'); return s; }
    if (/^[0-5]/.test(d)) notes.add('review', field, label + ' looks like a landline. Check the STD code');
    return '+91' + d;
  }
  function email(v, notes) {
    var m = str(v).toLowerCase().replace(/\s*@\s*/g, '@').match(/[^\s,;<>\/]+@[^\s,;<>\/]+/g);
    if (!m) { if (trim(v) && !/^(na|n\/a|nil|none|-)$/i.test(trim(v))) notes.add('review', 'managerEmail', 'Email "' + trim(v) + '" isn\'t valid and was left out'); return ''; }
    if (m.length > 1) notes.add('info', 'managerEmail', 'More than one email given, the first was used');
    return m[0].replace(/\.+$/, '');
  }

  /* ---------- hours ---------- */
  var DAYRE = '(sun|mon|tue|wed|thu|fri|sat)[a-z]*';
  function dayIdx(s) { return DAYS.findIndex(function (d) { return d.slice(0, 3) === s.slice(0, 3).toLowerCase(); }); }
  function daysIn(text) {
    var out = [], t = text.toLowerCase(), m, re = new RegExp(DAYRE + '(?:\\s*(?:to|-|–|till)\\s*' + DAYRE + ')?', 'g');
    while ((m = re.exec(t))) { var a = dayIdx(m[1]); out.push(a); if (m[2]) { var b = dayIdx(m[2]); while (a !== b) { a = (a + 1) % 7; out.push(a); } } }
    return uniq(out);
  }
  function weeklyOff(v) { return daysIn(str(v)).map(function (i) { return DAYS[i]; }).join(','); }
  function time(h, m, ap) { h = +h; m = +(m || 0); if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; return h > 24 || m > 59 ? null : h * 60 + m; }
  function hm(t) { return ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2); }
  function parseHours(text, notes) {
    var t = str(text).toLowerCase().replace(/([ap])\.?\s?m\b\.?/g, '$1m').replace(/\bnoon\b/g, 'pm'), map = {}, m, last = 0, any = false;
    if (/^\s*[1-7]:\d{1,2}:\d{2}:\d{1,2}:\d{2}/.test(t)) {
      var si = /([1-7]):(\d{1,2}):(\d{2}):(\d{1,2}):(\d{2})/g;
      while ((m = si.exec(t))) { var d = +m[1] - 1; (map[d] = map[d] || []).push([time(m[2], m[3]), time(m[4], m[5])]); }
      return map;
    }
    if (/24\s*(hours|hrs|x\s*7|\/\s*7)/.test(t)) { notes.add('review', 'hours', 'Open 24 hours: entered as 00:00 to 23:59. Check how this client records it'); for (var i = 0; i < 7; i++) map[i] = [[0, 1439]]; return map; }
    var re = /(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm)?\s*(?:to|-|–|—|till|until)\s*(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm)?/g;
    while ((m = re.exec(t))) {
      var a = time(m[1], m[2], m[3]), b = time(m[4], m[5], m[6]); if (a === null || b === null) continue;
      if (b <= a && !m[6] && b < 720) { b += 720; notes.add('info', 'hours', 'Closing time read as ' + hm(b)); }
      if (b <= a) notes.add('review', 'hours', 'Closing time is not after opening time. Check the hours');
      var before = t.slice(last, m.index), ds = daysIn(before); last = re.lastIndex;
      if (!ds.length) ds = any ? [] : [0, 1, 2, 3, 4, 5, 6];
      ds.forEach(function (d) { map[d] = [[a, b]]; }); any = true;
    }
    return any ? map : null;
  }
  function hoursText(map, off) {
    var o = []; for (var d = 0; d < 7; d++) if (map[d] && off.indexOf(DAYS[d]) < 0) map[d].forEach(function (r) { o.push((d + 1) + ':' + hm(r[0]) + ':' + hm(r[1])); });
    return o.join(', ');
  }

  /* ---------- address ---------- */
  var LM = /^(near|opposite|behind|beside|next to|adjacent|in front of|above|below|close to|front of|infront of)\b/i;
  var LM_IN = /\s(?=(?:near|opposite|behind|beside|next to|adjacent to|in front of|infront of)\s)/i;
  var NOISE = /^(taluka|tal|tq|tehsil|tehsildar|teh|distt|dist|district|post office|post|po|ps|police station|via)\b\s*(?:no\b)?/i;
  var UNIT = /^(shop|office|flat|unit|gala|plot|door|house|survey|no|building|bldg|cabin|stall|kiosk|showroom|godown|room|suite|block|wing|khata|khasra|municipal|cts|gat|basement|lower ground|upper ground|ground floor|ground|\w+ floor|[a-z]? ?\d+[a-z]?\b)/i;
  var BUILD = /\b(complex|plaza|tower|towers|mall|arcade|heights|apartment|apartments|chambers|chamber|building|bldg|centre|center|residency|house|bhavan|bhawan|mansion|enclave building|shopping|society|chs|hospital|hotel|floor|estate)\b/i;
  var ROAD = /\b(road|rd|street|marg|highway|lane|gali|cross|main|path|bypass|expressway)\b/i;
  var LOCSUF = /(nagar|colony|vihar|puram|pura|puri|layout|extension|gaon|wadi|peth|ganj|chowk|bazar|bazaar|market|phase \w+|sector \w+|enclave|garden|gardens|pally|palli|palya|halli|guda|pet|peta|pettai|park|camp|cantonment|bagh|khurd|budruk|kunj|pada|circle|midc|gidc|industrial area|industrial estate|naka|village)$/i;

  function stripWords(seg, name) { return squash(seg.replace(new RegExp('(^|\\s)' + esc(name) + '(?=\\s|$)', 'ig'), ' ')); }
  function parseAddress(src, ctx, notes) {
    var text = src.address, dropped = [], landmarks = [], city = ctx.city, state = ctx.state, info = ctx.info;
    text = str(text).replace(/\b(phone|mobile|mob|contact|ph|tel)\b\s*(no)?\s*[.:\-]*\s*[+\d][\d\s\-]{8,}/ig, ' ')
      .replace(/\bpin\s*(code)?\s*(no)?\b\s*[.:\-]*/ig, ' ').replace(/(^|\D)([1-8]\d{2})\s?(\d{3})(?!\d)/g, function (m, a, b, c) { return b + c === ctx.pin || PINS.pins[b + c] && m.indexOf(' ' + c) < 0 ? a + ' ' : m; });
    var segs = [];
    cleanLine(text, notes, 'address1').forEach(function (s) { s.split(LM_IN).forEach(function (p) { if (trim(p)) segs.push(trim(p)); }); });
    var cityNames = uniq([city].concat(ALIAS[nh(city)] || [], src.city ? [cleanSegment(src.city, noteList(), '')] : [])).filter(function (c) { return c && c !== src._cityAsLocality; }).sort(function (a, b) { return b.length - a.length; });
    var fallback = '';
    segs = segs.map(function (s) {
      var m = NOISE.exec(s);
      if (m) { dropped.push(s); if (/^(post|po)/i.test(m[0])) fallback = squash(s.slice(m[0].length)); return ''; }
      if (/^india$/i.test(s) || stateName(s)) return '';
      m = /^(.*?)\s(?:taluka|tal|tehsil|dist|distt|district)\s.*$/i.exec(s); if (m) { dropped.push(s.slice(m[1].length + 1)); s = m[1]; }
      s = squash(s.replace(/^village\s+/i, '').replace(/\s+india$/i, ''));
      if (LM.test(s)) {
        s = s.replace(/^(opposite|adjacent|beside) to\b/i, '$1');
        // A landmark with no comma after it can swallow the road and locality that follow
        m = /^(.*\b(?:ATM|Bank|Temple|Mandir|Masjid|Church|School|College|Hospital|Station|Stand|Depot|Mall|Hotel|Theatre|Cinema|Office|Pump|Building|Bakery|Showroom|Court))\s+(\S+\s+\S.*)$/i.exec(s);
        landmarks.push(m ? m[1] : s); if (!m) return ''; s = m[2];
        var rd = /^(.*?\b(?:Road|Street|Marg|Lane))\s+(\S.*)$/i.exec(s); if (rd) s = rd[1] + '\n' + rd[2];
      }
      var before = s;
      if (state) s = s.split('\n').map(function (q) { return stripWords(q, state); }).join('\n');
      s = s.split('\n').map(function (q) { cityNames.forEach(function (c) { q = stripWords(q, c); }); return q; }).join('\n');
      if (s !== before && s) notes.add('info', 'address1', 'City or state removed from "' + squash(before) + '"');
      return s;
    }).join('\n').split('\n').filter(Boolean);
    if (src.landmark) { cleanLine(src.landmark, notes, 'landmark').reverse().forEach(function (l) { if (!landmarks.some(function (x) { return nh(x) === nh(l); })) landmarks.unshift(l); }); }
    // Unit details written without commas
    segs = segs.reduce(function (a, s) {
      var m = /^((?:shop|office|flat|unit|gala|plot|door|house|survey|no|showroom)\s*(?:no\s*)?[a-z]?\s?\d[\w\/]*(?:\s[a-z](?=\s|$))?(?:\s(?:&|and)\s\d+)?)\s+([a-z].*)$/i.exec(s);
      if (m && m[2].length > 1 && !/^(floor|block|wing)/i.test(m[2])) a.push(m[1], m[2]); else a.push(s); return a;
    }, []).map(function (s) { return /^\d+[A-Z]?(\/\d+)*$/i.test(s) ? 'No ' + s.toUpperCase() : s; });
    segs = segs.filter(function (s, i) { return segs.findIndex(function (t) { return nh(t) === nh(s); }) === i; });

    // Locality
    var loc = '', given = cleanLine(src.locality || src._cityAsLocality, notes, 'locality').join(' ');
    if (given && cityKey(given) === cityKey(city)) { notes.add('info', 'locality', 'Locality in the source is the city itself, so another was used'); given = ''; }
    if (given) loc = given;
    else {
      var best = null, offices = info ? info.offices : [];
      segs.forEach(function (s, i) {
        var score = 0, name = s, unit = UNIT.test(s), hit = offices.filter(function (o) { return new RegExp('(^|\\s)' + esc(o) + '(\\s|$)', 'i').test(s); }).sort(function (a, b) { return b.length - a.length; })[0];
        if (hit && nh(hit) === nh(s)) score = 10;
        else if (hit && new RegExp(esc(hit) + '$', 'i').test(s)) { score = 8; name = proper(hit); }
        else if (unit && !/^block/i.test(s)) score = 0;
        else if (ROAD.test(s)) { score = hit ? 4 : 1; if (hit) name = proper(hit); }
        else if (BUILD.test(s)) score = LOCSUF.test(s) ? 2 : 0;
        else if (LOCSUF.test(s)) score = 6;
        else if (!/\d/.test(s) && i > 0) score = 3;
        else if (!/\d/.test(s) && segs.length === 1) score = 2.5;
        score += score ? i / 100 : 0;
        if (score && (!best || score > best.score)) best = { score: score, name: name, i: i };
      });
      if (best && best.score >= 2.5) { loc = best.name; if (best.score < 6) notes.add('review', 'locality', 'Locality "' + loc + '" ASSUMED from the address. Check it'); }
      else if (fallback && cityKey(fallback) !== cityKey(city)) { loc = fallback; notes.add('review', 'locality', 'Locality "' + loc + '" ASSUMED from the post office in the address'); }
      else if (offices.length) { loc = proper(offices[0]); notes.add('review', 'locality', 'Locality "' + loc + '" ESTIMATED from pincode ' + ctx.pin + '. Not in the source address'); }
      else if (best) { loc = best.name; notes.add('review', 'locality', 'Road name "' + loc + '" used as the locality because nothing better was found'); }
    }
    if (loc.length > MAX) { notes.add('review', 'locality', 'Locality shortened from "' + loc + '"'); loc = cut(loc, MAX); }
    if (loc) segs = segs.map(function (s) {
      var t = stripWords(s, loc); if (t !== s && t) notes.add('info', 'address2', 'Locality removed from "' + s + '"'); return t;
    }).filter(function (s) { return s && !/^(no|shop|main|road)$/i.test(s); });

    // Lines
    var units = segs.filter(function (s) { return UNIT.test(s); }), builds = segs.filter(function (s) { return !UNIT.test(s) && BUILD.test(s); }), rest = segs.filter(function (s) { return !UNIT.test(s) && !BUILD.test(s); });
    var a1 = [], over = [];
    units.concat(builds).forEach(function (s) {
      var t = a1.concat([s]).join(', ');
      if (t.length <= MAX) a1.push(s); else if (shorten(t).length <= MAX) a1 = [shorten(t)]; else over.push(s);
    });
    if (!a1.length && over.length) { var f = over.shift(), c = cut(f, MAX), r = squash(f.slice(c.length)); a1 = [c]; if (r) over.unshift(r); }
    if (!a1.length) { a1 = [GROUND]; notes.add('review', 'address1', 'No unit or building given, so "Ground Floor" was used'); }
    var budget = MAX - (loc ? loc.length + 2 : 0), a2 = [];
    over.concat(rest).forEach(function (s) {
      var t = a2.concat([s]).join(', ');
      if (t.length <= budget) a2.push(s); else if (shorten(t).length <= budget) a2 = [shorten(t)];
      else if (a1[0] !== GROUND && a1.concat([s]).join(', ').length <= MAX) a1.push(s);
      else { var part = a2.length ? '' : cut(shorten(s), budget); if (part && part.length > 5 && part.length <= budget) { a2.push(part); notes.add('review', 'address2', 'Address 2 shortened from "' + s + '"'); } else dropped.push(s); }
    });
    var lm = landmarks.shift() || '';
    if (lm.length > MAX) { var l2 = cut(shorten(lm), MAX); notes.add('review', 'landmark', 'Landmark shortened from "' + lm + '"'); lm = l2; }
    dropped = dropped.concat(landmarks);
    if (dropped.length) notes.add('info', 'address2', 'Dropped from the address: ' + dropped.join('; '));
    return { address1: a1.join(', '), address2: a2.join(', '), locality: loc, landmark: lm };
  }

  /* ---------- conversion ---------- */
  function constantFor(x, i, tpl, opts, notes) {
    var c = x.cols[i], r = roleOf(x, i);
    if (r === 'primaryCategory' || r === 'vmn') {
      if (!c.distinct.length) return '';
      if (c.distinct.length === 1) return c.distinct[0].value;
      return (opts.choices || {})[r] || '';
    }
    if (!c.distinct.length) return '';
    if (c.distinct.length === 1 && c.fill >= 0.5) return c.distinct[0].value;
    var v = tpl ? tpl[i] : '';
    if (!trim(v) && c.fill > 0.5) { v = c.distinct[0].value; notes.add('info', '', c.header + ': most common export value used'); }
    return v;
  }
  function get(row, map) {
    var s = { address: [], other: [] };
    map.forEach(function (f, i) {
      var v = trim(row[i]); if (!f || !v) return;
      if (f === 'address') s.address.push(v); else if (f === 'otherCode') s.other.push(v); else s[f] = v;
    });
    s.address = uniq(s.address).join(', ');
    return s;
  }
  function tokens(list) { return new Set(squash(list.join(' ').toLowerCase().replace(/[^a-z0-9\/]+/g, ' ')).split(' ').map(function (w) { return (EXPAND[w] || SPELL[w] || w).toLowerCase(); }).filter(function (w) { return w && !/^(no|ground|floor|and|the|of|to|at|india|taluka|tal|dist|district|post|near|opposite)$/.test(w); })); }
  function sameAddress(src, ex, ctx) {
    var skip = tokens([ctx.city, ctx.state, ctx.pin, src.city || '', src.state || '', ex.city, ex.state, ex.pincode].concat(ALIAS[nh(ctx.city)] || []));
    var f = function (l) { return Array.from(tokens(l)).filter(function (w) { return !skip.has(w); }); };
    var raw = f(cleanLine([src.address, src.locality || '', src.landmark || ''].join(','), noteList(), '')), old = f([ex.address1, ex.address2, ex.locality, ex.landmark]);
    if (!old.length) return false; if (!raw.length) return true;
    var R = new Set(raw), O = new Set(old);
    if (raw.every(function (w) { return O.has(w); })) return true;
    return old.every(function (w) { return R.has(w); }) && !raw.some(function (w) { return !O.has(w) && /\d/.test(w); });
  }

  function convert(x, raw, map, opts) {
    opts = opts || {};
    var R = x.roles, general = [], out = [], col = function (r) { return R[r]; };
    // The first two columns are always checked, plus both store ID columns wherever they are.
    var checkCols = uniq([0, 1, R.clientStoreId, R.actualClientStoreId].filter(function (i) { return i !== undefined && i < x.headers.length; }));
    var idx = new Map(), loose = new Map();
    x.rows.forEach(function (r, ri) { checkCols.forEach(function (c) {
      var k = key(r[c]); if (!k) return; if (!idx.has(k)) idx.set(k, []); idx.get(k).push({ row: ri, col: c });
      var l = looseKey(r[c]); if (l && !loose.has(l)) loose.set(l, { row: ri, col: c });
    }); });
    var stateCircle = {};
    if (R.circle !== undefined && R.state !== undefined) {
      var g = {}; x.rows.forEach(function (r) { var s = stateName(r[R.state]), c = r[R.circle]; if (s && trim(c)) (g[s] = g[s] || []).push(c); });
      Object.keys(g).forEach(function (s) { stateCircle[s] = mode(g[s]); });
    }
    var altUsed = R.altName !== undefined && x.cols[R.altName].fill >= 0.3;
    var brandCol = R.brand !== undefined ? x.cols[R.brand] : null, prefix = '';
    if (brandCol && brandCol.distinct.length > 1) {
      var pre = brandCol.distinct.map(function (d) { var m = /^(.*?:\s*)\S/.exec(d.value); return m ? m[1] : ''; });
      if (pre[0] && pre.filter(function (p) { return p === pre[0]; }).length / pre.length > 0.8) prefix = pre[0];
    }
    var seen = new Map(), matchedRows = new Set();
    raw.rows.forEach(function (r) { var s = get(r, map); uniq([s.code].concat(s.other).map(key).filter(Boolean)).forEach(function (k) { seen.set(k, (seen.get(k) || 0) + 1); }); });

    raw.rows.forEach(function (r, ri) {
      var src = get(r, map), notes = noteList(), codes = [src.code].concat(src.other).filter(Boolean), hits = [], hitCode = '';
      codes.forEach(function (c) { if (!hits.length && idx.has(key(c))) { hits = idx.get(key(c)); hitCode = c; } });
      var match = hits.length ? hits[hits.length - 1].row : -1, ex = match >= 0 ? x.rows[match] : null;
      var cell = function (role) { return ex && R[role] !== undefined ? trim(ex[R[role]]) : ''; };
      var exf = {}; Object.keys(ROLES).forEach(function (k) { exf[k] = cell(k); });
      var hitCols = uniq(hits.map(function (h) { return x.headers[h.col]; }));
      if (ex) {
        hits.forEach(function (h) { matchedRows.add(h.row); });
        notes.add('info', 'clientStoreId', 'Code ' + hitCode + ' already exists in the export: ' + hitCols.join(' and ') + ', row ' + x.rowNums[match]);
        if (uniq(hits.map(function (h) { return h.row; })).length > 1) notes.add('review', 'clientStoreId', 'Code ' + hitCode + ' is on more than one export row. The last one was compared');
      } else if (src.code && loose.has(looseKey(src.code))) {
        var lh = loose.get(looseKey(src.code)); notes.add('review', 'clientStoreId', 'Close to existing code "' + trim(x.rows[lh.row][lh.col]) + '" (differs only in zeros or punctuation)');
      }
      var rep = codes.some(function (c) { return seen.get(key(c)) > 1; });
      if (rep) notes.add('review', 'clientStoreId', 'Code appears more than once in the raw sheet. All rows kept');
      if (/e\+?\d+$/i.test(src.code || '') && /^\d/.test(src.code)) notes.add('error', 'clientStoreId', 'Store code looks damaged by Excel (' + src.code + '). Enter the full number');
      if (/^\d{16,}$/.test(src.code || '') && /0$/.test(src.code)) notes.add('review', 'clientStoreId', 'Excel may have rounded this long store code. Check the last digits');

      // Pincode, state, city
      var pin = (trim(src.pincode).replace(/\.0+$/, '').replace(/\s/g, '').match(/\d{6}/) || [''])[0], inText = (str(src.address).replace(/(\d{3})\s(\d{3})(?!\d)\s*\.?$/, '$1$2').match(/(^|\D)([1-8]\d{5})(?!\d)/) || [])[2] || '';
      if (inText && pin && inText !== pin && PINS.pins[inText]) notes.add('review', 'pincode', 'Address says pincode ' + inText + ' but the pincode column says ' + pin + '. The address was used');
      if (inText && PINS.pins[inText]) pin = inText; else if (!pin) pin = inText;
      var info = pinInfo(pin), state = stateName(src.state);
      if (src.state && !state) notes.add('review', 'state', 'State "' + src.state + '" not recognised');
      if (src.state && state && nh(src.state) !== nh(state) && src.state.length > 3) notes.add('info', 'state', 'State corrected from "' + src.state + '" to "' + state + '"');
      if (!state && info && info.state) { state = info.state; if (!ex) notes.add('review', 'state', 'State ' + state + ' taken from the pincode'); }
      if (!state && !src.state) { var ts = str(src.address).split(/[,\n]/).map(stateName).filter(Boolean).pop(); if (ts) state = ts; }
      if (info && info.state && state && info.state !== state) notes.add('review', 'state', 'Pincode ' + pin + ' belongs to ' + info.state + ', not ' + state);
      var city = src.city ? cleanLine(src.city, notes, 'city').join(' ') : '';
      if (city && !KNOWN_CITY.has(nh(city)) && !(R.city !== undefined && x.cols[R.city].distinct.some(function (d) { return nh(d.value) === nh(city); }))) {
        if (info && METRO.has(nh(info.city)) && info.offices.some(function (o) { return nh(o) === nh(city); })) {
          notes.add('review', 'city', 'City "' + city + '" is a locality. Replaced with ' + info.city);
          if (!src.locality) src._cityAsLocality = city; city = info.city;
        } else notes.add('review', 'city', 'City "' + city + '" isn\'t a known city or district town.' + (info ? ' The pincode is in ' + info.city + ' district' : ''));
      }
      if (!city && info) { city = info.city; if (!ex) notes.add('review', 'city', 'City ' + city + ' taken from the pincode'); }
      city = exportCity(x, city);
      if (!pin && !ex) {
        var want = cleanLine(src.locality || '', noteList(), '').concat(cleanLine(src.address, noteList(), '')).reverse(), got = '';
        want.some(function (w) { var p = pinsForOffice(w).filter(function (q) { var i2 = pinInfo(q); return cityKey(i2.city) === cityKey(city) && (!state || i2.state === state); }); if (p.length) { got = p[0]; return true; } });
        if (!got && city && R.pincode !== undefined) { var same = x.rows.filter(function (q) { return R.city !== undefined && cityKey(q[R.city]) === cityKey(city) && R.locality !== undefined && want.some(function (w) { return nh(w) === nh(q[R.locality]); }); }); if (same.length) got = trim(same[0][R.pincode]); }
        if (got) { pin = got; info = pinInfo(pin); notes.add('review', 'pincode', 'Pincode ' + pin + ' ESTIMATED from the locality and city'); }
      }
      if (pin && !info) notes.add('review', 'pincode', 'Pincode ' + pin + ' isn\'t in the India Post list');

      // Contacts
      var mp = phone(src.managerPhone, notes, 'managerPhone', 'Manager phone'), main = phone(src.mainPhone, notes, 'mainPhone', 'Main phone');
      var one = !mp || !main; mp = mp || main; main = main || mp;
      var mail = email(src.email, notes), mgr = src.managerName ? proper(src.managerName.replace(/[,;:+=@]/g, ' ')) : '';
      if (main && one && R.mainPhone !== undefined && x.cols[R.mainPhone].distinct.length === 1 && x.cols[R.mainPhone].filled > 2 && trim(x.cols[R.mainPhone].distinct[0].value) !== main) notes.add('review', 'mainPhone', 'Every export row uses ' + trim(x.cols[R.mainPhone].distinct[0].value) + ' as Main Phone. The source number was used here');

      var ctx = { city: city, state: state, pin: pin, info: info }, vals, status, diffs = [];
      var set = function (role, v) { if (R[role] !== undefined) vals[R[role]] = v; };

      if (ex) {
        /* Existing store: start from the export row and change only what the source really changes. */
        vals = ex.slice();
        var change = function (role, v, same) { if (R[role] === undefined || !v || same) return; diffs.push({ role: role, col: R[role], from: exf[role], to: v }); set(role, v); };
        var addrSame = !src.address || sameAddress(src, exf, ctx);
        if (!addrSame) {
          var pa = parseAddress(src, ctx, notes);
          ['address1', 'address2', 'locality', 'landmark'].forEach(function (k) { if (R[k] !== undefined && nh(pa[k]) !== nh(exf[k])) { diffs.push({ role: k, col: R[k], from: exf[k], to: pa[k] }); set(k, pa[k]); } });
        }
        if (src.city) change('city', city, cityKey(city) === cityKey(exf.city));
        if (src.state) change('state', state, state === stateName(exf.state));
        change('pincode', pin, pin === exf.pincode.replace(/\s/g, ''));
        if (src.lat || src.lng || src.latlng) {
          var n2 = noteList(), cc = coordinates(src, pin, n2);
          if (cc.given && (Math.abs(cc.lat - exf.lat) > 2e-5 || Math.abs(cc.lng - exf.lng) > 2e-5 || !exf.lat)) { change('lat', cc.lat, false); change('lng', cc.lng, false); n2.forEach(function (n) { notes.add(n.level, n.field, n.msg); }); }
          else if (!cc.given) n2.filter(function (n) { return !/ESTIMATED/.test(n.msg); }).forEach(function (n) { notes.add(n.level, n.field, n.msg); });
        }
        if (mgr) change('managerName', mgr, nh(mgr) === nh(exf.managerName));
        var tail = function (p) { return p.replace(/\D/g, '').slice(-10); };
        if (src.managerPhone || src.mainPhone) { change('managerPhone', mp, tail(mp) === tail(exf.managerPhone)); if (src.mainPhone) change('mainPhone', main, tail(main) === tail(exf.mainPhone)); }
        change('managerEmail', mail, mail === exf.managerEmail.toLowerCase()); change('storeEmail', mail, mail === exf.storeEmail.toLowerCase());
        hoursFor(true);
        if (altUsed && src.name) { var an = altClean(src.name, notes); change('altName', an, nh(an) === nh(exf.altName) || nh(src.name) === nh(exf.altName)); }
        if (prefix && src.name) change('brand', prefix + proper(src.name), nh(exf.brand).endsWith(nh(src.name)));
        ['lat', 'lng'].forEach(function (k) { if (R[k] === undefined) return; var cv = trim(vals[R[k]]); if (/^\d{1,2}(\.\d+)?$/.test(cv) && fx(cv) !== cv) { set(k, fx(cv)); notes.add('info', k, ROLES[k].label + ' from the export set to 9 digits'); } });
        status = diffs.length ? 'update' : 'exact';
        ['primaryCategory', 'vmn'].forEach(function (k) { if (R[k] !== undefined && !exf[k]) { var v = constantFor(x, R[k], null, opts, notes); if (trim(v)) { set(k, v); notes.add('info', k, ROLES[k].label + ' was blank on the export row, filled with "' + v + '"'); } } });
      } else {
        status = 'new';
        var tpl = template(x, state), addr = parseAddress(src, ctx, notes), co = coordinates(src, pin, notes);
        vals = x.headers.map(function (h, i) {
          var a = x.actions[i]; return a === 'copy' ? constantFor(x, i, tpl, opts, notes) : '';
        });
        set('clientStoreId', src.code || ''); set('actualClientStoreId', src.code || '');
        ['address1', 'address2', 'locality', 'landmark'].forEach(function (k) { set(k, addr[k]); });
        set('city', city); set('state', state); set('pincode', pin); set('lat', co.lat); set('lng', co.lng);
        set('managerName', mgr); set('managerEmail', mail); set('storeEmail', mail); set('managerPhone', mp); set('mainPhone', main);
        if (!main) notes.add('review', 'mainPhone', 'No phone number in the source');
        if (!mail) notes.add('review', 'managerEmail', 'No email in the source');
        if (src.name) {
          if (altUsed) set('altName', altClean(src.name, notes));
          if (prefix) set('brand', prefix + proper(src.name));
          else if (!altUsed) notes.add('info', 'altName', 'Source name "' + src.name + '" not used, because the export leaves Alternative Name blank');
        } else if (prefix) { set('brand', ''); notes.add('error', 'brand', 'Brand name needs the store name: "' + prefix.trim() + ' ..."'); }
        if (brandCol && brandCol.distinct.length > 1 && !prefix) notes.add('review', 'brand', 'The export has ' + brandCol.distinct.length + ' different brand names. Check the one copied here');
        circleFor(tpl); hoursFor(false);
      }
      set('sortOrder', SORT_ORDER); set('iso', ISO);

      function altClean(n, notes) { var a = cleanLine(n, notes, 'altName').join(' '), b = cut(a, MAX); if (a !== b) notes.add('review', 'altName', 'Alternative Name shortened from "' + a + '"'); return b; }
      function circleFor(tpl) {
        if (R.circle === undefined || !x.cols[R.circle].filled) return;
        var d = x.cols[R.circle].distinct;
        if (stateCircle[state]) { set('circle', stateCircle[state]); return; }
        if (d.length === 1) { set('circle', d[0].value); notes.add('review', 'circle', 'No ' + (state || 'matching') + ' store in the export. Circle "' + d[0].value + '" ASSUMED'); return; }
        var reg = REGION[state], hit = reg && d.find(function (v) { return nh(v.value).indexOf(nh(reg)) === 0; });
        if (hit || (reg && d.some(function (v) { return /^(north|south|east|west)$/i.test(trim(v.value)); }))) { var v = hit ? hit.value : reg; set('circle', v); notes.add('review', 'circle', 'No ' + state + ' store in the export. Circle "' + v + '" ASSUMED'); }
        else { set('circle', ''); notes.add('error', 'circle', 'No ' + (state || 'matching') + ' store in the export, so the circle can\'t be worked out. Enter it'); }
      }
      function hoursFor(existing) {
        if (R.hours === undefined) return;
        var given = src.hours ? src.hours : src.open && src.close ? src.open + ' to ' + src.close : '';
        var off = src.weeklyOff !== undefined ? weeklyOff(src.weeklyOff) : null;
        if (src.weeklyOff && !off && !/^(no|none|nil|na|n\/a|-|open|0|all|7)/i.test(src.weeklyOff)) notes.add('review', 'weeklyOff', 'Weekly off "' + src.weeklyOff + '" not understood');
        var n3 = noteList(), m = given ? parseHours(given, n3) : null;
        if (given && !m) n3.add('review', 'hours', 'Hours "' + given + '" not understood. Export hours used');
        if (off === null && given) { var cl = /((?:(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*[\s,&]*)+)[\s:\-]*(closed|off|holiday)/i.exec(given); if (cl) off = weeklyOff(cl[1]); else if (m) { var shut = DAYS.filter(function (d, i) { return !m[i]; }); off = shut.length && shut.length < 3 ? shut.join(',') : null; if (off) n3.add('info', 'weeklyOff', 'Weekly off ' + off + ' worked out from the hours given'); } }
        if (off === null && !m) { n3.forEach(function (n) { notes.add(n.level, n.field, n.msg); }); return; }
        var curOff = trim(vals[R.weeklyOff] || '').toLowerCase().replace(/\s/g, '');
        if (off === null) off = curOff;
        if (!m) { m = parseHours(vals[R.hours], noteList()) || {}; var any = m[Object.keys(m)[0]]; if (any) DAYS.forEach(function (d, i) { if (!m[i]) m[i] = any; }); }
        else if (src.weeklyOff && off.split(',').some(function (d) { var i = DAYS.indexOf(d); return i >= 0 && new RegExp(d.slice(0, 3), 'i').test(given) && m[i]; })) n3.add('review', 'hours', 'Hours were given for the weekly off day. It was left as off');
        var t = hoursText(m, off ? off.split(',') : []);
        var sameH = t.replace(/\s/g, '') === trim(vals[R.hours]).replace(/\s/g, ''), sameO = off === curOff;
        if (existing) {
          if (!sameH && t) { diffs.push({ role: 'hours', col: R.hours, from: trim(vals[R.hours]), to: t }); set('hours', t); }
          if (!sameO && R.weeklyOff !== undefined) { diffs.push({ role: 'weeklyOff', col: R.weeklyOff, from: trim(vals[R.weeklyOff]), to: off }); set('weeklyOff', off); }
        } else { if (t) set('hours', t); set('weeklyOff', off); }
        n3.forEach(function (n) { notes.add(n.level, n.field, n.msg); });
      }

      out.push({ n: ri, srcRow: raw.rowNums[ri], src: r, code: src.code || (src.other[0] || ''), values: vals, original: ex, exportRow: ex ? x.rowNums[match] : null, hitCols: hitCols, status: status, repeated: rep, notes: notes.slice(), diffs: diffs, estimates: [] });
    });

    // Assumptions that apply to the whole file
    ['sortOrder', 'iso', 'primaryCategory', 'vmn'].forEach(function (r) { if (R[r] === undefined) general.push({ level: 'error', msg: ROLES[r].label + ' column not found in the export. Pick it under Export columns' }); });
    var copied = x.cols.filter(function (c, i) { return x.actions[i] === 'copy' && c.filled; }).map(function (c) { return c.header; });
    general.push({ level: 'info', msg: 'Sort Order set to 99999 and ISO Alpha 2 set to IN on every row' });
    if (R.primaryCategory !== undefined && !x.cols[R.primaryCategory].filled) general.push({ level: 'review', msg: 'Primary Category is blank on every export row, so it is blank here too' });
    if (copied.length) general.push({ level: 'info', msg: 'Copied from the export for new stores: ' + copied.join(', ') });
    var vary = x.cols.filter(function (c, i) { return x.actions[i] === 'vary'; }).map(function (c) { return c.header; });
    if (vary.length) general.push({ level: 'review', msg: 'Left blank for new stores because the value differs store by store: ' + vary.join(', ') });
    var missing = x.rows.map(function (r, i) { return i; }).filter(function (i) { return !matchedRows.has(i); });
    var overlap = matchedRows.size > 0;
    if (!overlap) general.push({ level: 'info', msg: 'No store code matches the export, so every row is treated as new' });
    return { rows: out, general: general, missing: missing, overlap: overlap, checked: checkCols.map(function (i) { return x.headers[i]; }) };
  }
  function template(x, state) {
    var R = x.roles, ok = x.rows;
    if (state && R.state !== undefined) { var s = ok.filter(function (r) { return stateName(r[R.state]) === state; }); if (s.length) return s[s.length - 1]; }
    return ok[ok.length - 1] || null;
  }

  /* ---------- checks run before download and after every edit ---------- */
  function validate(x, row) {
    var R = x.roles, v = row.values, out = [], g = function (r) { return R[r] === undefined ? '' : str(v[R[r]]); };
    var add = function (role, msg) {
      var i = R[role], old = row.original && i !== undefined && row.original[i] === v[i];
      out.push({ level: old && ['primaryCategory', 'vmn', 'sortOrder', 'iso'].indexOf(role) < 0 ? 'review' : 'error', field: role, msg: msg + (old ? ' (already like this in the export)' : '') });
    };
    ['clientStoreId', 'address1', 'locality', 'city', 'state', 'pincode', 'lat', 'lng'].forEach(function (r) { if (R[r] !== undefined && !trim(g(r))) add(r, ROLES[r].label + ' is missing'); });
    ['address1', 'landmark', 'altName'].forEach(function (r) { if (g(r).length > MAX) add(r, ROLES[r].label + ' is ' + g(r).length + ' characters (limit 40)'); });
    var comb = [g('address2'), g('locality')].filter(Boolean).join(', ');
    if (comb.length > MAX) add('address2', 'Address 2 with Locality is ' + comb.length + ' characters (limit 40)');
    ['address1', 'address2', 'locality', 'landmark', 'altName'].forEach(function (r) {
      if (/[.\-+;:]/.test(g(r))) add(r, ROLES[r].label + ' contains . - + ; or :');
      if (r !== 'altName' && /(^|\D)\/|\/(\D|$)/.test(g(r))) add(r, ROLES[r].label + ' has a slash that isn\'t between digits');
    });
    if (g('locality') && cityKey(g('locality')) === cityKey(g('city'))) add('locality', 'Locality is the same as the city');
    ['address1', 'address2'].forEach(function (r) { ['city', 'state', 'locality'].forEach(function (p) { var n = trim(g(p)); if (n && new RegExp('(^|[\\s,])' + esc(n) + '([\\s,]|$)', 'i').test(g(r))) add(r, ROLES[r].label + ' repeats the ' + p); }); });
    if (g('pincode') && !/^\d{6}$/.test(trim(g('pincode')))) add('pincode', 'Postcode must be 6 digits');
    ['lat', 'lng'].forEach(function (r) { if (g(r) && !(/^\d{1,3}\.\d+$/.test(g(r)) && g(r).replace('.', '').length === 9)) add(r, ROLES[r].label + ' must have exactly 9 digits'); });
    ['mainPhone', 'managerPhone'].forEach(function (r) { var p = g(r); if (p && !/^\+91\d{10}$/.test(p) && !/^[+\d\s\-]*1[89]00/.test(p)) add(r, ROLES[r].label + ' must look like +91XXXXXXXXXX'); });
    if (R.sortOrder !== undefined && g('sortOrder') !== SORT_ORDER) add('sortOrder', 'Sort Order must be 99999');
    if (R.iso !== undefined && g('iso') !== ISO) add('iso', 'ISO Alpha 2 must be IN');
    ['primaryCategory', 'vmn'].forEach(function (r) {
      if (R[r] === undefined) return; var d = x.cols[R[r]].distinct; if (!d.length) return;
      if (!trim(g(r))) add(r, ROLES[r].label + ' is blank but the export has a value');
      else if (!d.some(function (o) { return o.value === g(r); })) add(r, ROLES[r].label + ' doesn\'t match any value in the export');
    });
    if (R.clientStoreId !== undefined && R.actualClientStoreId !== undefined && !row.original && g('clientStoreId') !== g('actualClientStoreId')) add('actualClientStoreId', 'Both store ID columns must match');
    return out;
  }

  /* ---------- CSV ---------- */
  function csvCell(v) { v = str(v); return /[",\r\n]/.test(v) || /^\s|\s$/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCSV(headers, rows) { return [headers].concat(rows).map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n'; }
  function parseCSV(text) {
    text = text.replace(/^\ufeff/, '');
    var first = text.slice(0, 5000).split(/\r?\n/)[0], delim = [',', '\t', ';', '|'].sort(function (a, b) { return first.split(b).length - first.split(a).length; })[0];
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"' && cur === '') q = true;
      else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }

  /* ---------- typed or pasted text ---------- */
  var TEXT_HEAD = { code: 'Store Code', otherCode: 'Unique Code', name: 'Store Name', address: 'Address', locality: 'Locality', landmark: 'Landmark', city: 'City', state: 'State', pincode: 'Pincode', lat: 'Latitude', lng: 'Longitude', latlng: 'Map Link', managerName: 'Manager Name', managerPhone: 'Manager Phone', mainPhone: 'Phone', email: 'Email', hours: 'Business Hours', open: 'Opening Time', close: 'Closing Time', weeklyOff: 'Weekly Off' };
  var PHONE = /(?:\+?91[\s\-]*|\b0)?\b[6-9]\d{4}[\s\-]?\d{5}\b|\b1800[\s\-]?\d{2,4}[\s\-]?\d{3,4}\b/g, PIN = /(^|\D)([1-8]\d{2}\s?\d{3})(?!\d)/;
  function label(line) {
    var m = /^[\s*•\-\d.)]*?([A-Za-z][A-Za-z .\/()&#]{1,40}?)\s*(?::|=|\s[-–]\s|\t)\s*(.*)$/.exec(line); if (!m) return null;
    var f = guessField(m[1]); return f ? { key: nh(m[1]), field: f, value: m[2].trim() } : null;
  }
  /* Works out one store from text that has no labels. */
  function freeText(block) {
    var o = {}, t = block, m;
    t = t.replace(/https?:\/\/\S+|\b(?:maps\.app\.goo\.gl|goo\.gl)\/\S+/g, function (u) { if (!o.latlng) o.latlng = u; return '\n'; });
    t = t.replace(/[^\s,;<>()]+@[^\s,;<>()]+/g, function (u) { if (!o.email) o.email = u.replace(/\.$/, ''); return '\n'; });
    m = /(-?\d{1,2}\.\d{3,})\s*[,\s]\s*(-?\d{2}\.\d{3,})/.exec(t); if (m) { o.latlng = m[1] + ', ' + m[2]; t = t.replace(m[0], '\n'); }
    var ph = t.match(PHONE); if (ph) { o.mainPhone = ph.map(trim).join(' / '); t = t.replace(PHONE, '\n').replace(/\b(phone|mobile|mob|contact|ph|tel|email|mail)\b\s*(no|number|id)?\s*[.:\-]*/ig, ' '); }
    t = t.trim();
    m = /^(?:(?:store|outlet|shop)?\s*code\s*[:\-]?\s*)?([A-Z]{1,10}[\-_\/]?\d[A-Z0-9\-_]*|\d{4,}|\d+(?=\s*(?:[\-–:|\t]|\n)))\s*(?:[\-–:,|\t]|\n|\s(?=\S)|$)\s*/i.exec(t);
    if (m && !/^(g|gf|b|a|no|sy|s)[\-\/]?\d{1,3}$/i.test(m[1]) && !(/^\d{6}$/.test(m[1]) && PINS.pins[m[1]] && !PIN.test(t.slice(m[0].length)))) { o.code = m[1]; t = t.slice(m[0].length); }
    var lines = t.split(/\n/).map(function (l) { return l.replace(/^[\s,;|\-]+|[\s,;|\-]+$/g, ''); }).filter(Boolean);
    o.address = lines.join(', ');
    var p = PIN.exec(o.address); if (p) o.pincode = p[2].replace(/\s/g, '');
    var parts = o.address.replace(PIN, '$1').split(/[,\n]|\s[-–]\s/).map(function (q) { return q.replace(/[.\-\s]+$/, '').trim(); }).filter(Boolean);
    for (var i = parts.length - 1; i > 0 && !o.city; i--) if (KNOWN_CITY.has(nh(parts[i])) && !stateName(parts[i])) o.city = parts[i];
    var st = parts.map(stateName).filter(Boolean).pop(); if (st) o.state = st;
    return o;
  }
  function textToRows(text) {
    text = str(text).replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
    var lines = text.split('\n').filter(trim), ignored = [], recs = [];
    var rows = lines.length > 1 ? parseCSV(text).filter(function (r) { return r.some(trim); }) : [];
    if (rows.length > 1) { // a table with a header row
      var d = detectHeader(rows, rawScore), w = rows[d.index].filter(trim).length;
      if (w >= 2 && Math.floor(d.score) >= 2 && rows[d.index].filter(guessField).length >= w / 2 && rows.slice(d.index + 1).some(function (r) { return r.length >= w / 2; })) return { rows: rows, ignored: [], kind: 'table' };
    }
    var labels = lines.map(label).filter(Boolean), blocks = text.split(/\n\s*(?:[-=_*]{3,}\s*)?\n/).map(trim).filter(Boolean);
    if (labels.length >= 2 || (labels.length && labels[0].field === 'address')) {
      var cur = null, last = '';
      var start = function () { cur = { keys: {}, v: {} }; recs.push(cur); last = ''; };
      var has = function (f) { return cur && cur.v[f]; };
      blocks.forEach(function (b) {
        var L = b.split('\n').filter(trim), found = L.map(label).filter(Boolean);
        if (!found.length) { // unlabelled block among labelled ones
          var f = freeText(b); if (f.pincode && f.address) { start(); cur.v = f; cur.done = true; } else ignored = ignored.concat(L); return;
        }
        if (!cur || cur.done || found.some(function (q) { return cur.keys[q.key]; }) || (has('address') && found.some(function (q) { return /^(address|code)$/.test(q.field) && !/address/.test(q.key) || q.field === 'code'; }))) start();
        last = '';
        L.forEach(function (l) {
          var q = label(l);
          if (q) {
            if (cur.keys[q.key]) start();
            cur.keys[q.key] = 1; var f = q.field;
            if (f === 'code' && cur.v.code) f = 'otherCode'; else if (f !== 'address' && cur.v[f]) f = f === 'mainPhone' && !cur.v.managerPhone ? 'managerPhone' : '';
            if (f && q.value) cur.v[f] = cur.v[f] ? cur.v[f] + ', ' + q.value : q.value; else if (!f) ignored.push(l);
            last = q.field;
          } else if (last === 'address') cur.v.address = (cur.v.address ? cur.v.address + ', ' : '') + trim(l); // address on several lines
          else ignored.push(l);
        });
      });
      recs = recs.map(function (q) { return q.v; });
    } else {
      var one = blocks.length === 1 && lines.length > 1 && lines.filter(function (l) { return PIN.test(l.replace(PHONE, ' ')); }).length >= Math.ceil(lines.length / 2) && lines.filter(function (l) { return PIN.test(l.replace(PHONE, ' ')); }).length > 1;
      (one ? lines : blocks).forEach(function (b) {
        var f = freeText(b);
        // A greeting or sign-off has no pincode, code, phone or comma-separated address.
        if (!f.pincode && !f.code && !f.city && !f.latlng && !(f.mainPhone && f.address) && (blocks.length > 1 || one || !/,|\d/.test(b))) ignored.push(squash(b)); else recs.push(f);
      });
    }
    recs = recs.filter(function (q) { return Object.keys(q).some(function (k) { return trim(q[k]); }); });
    var used = Object.keys(TEXT_HEAD).filter(function (k) { return k === 'code' || k === 'address' || recs.some(function (q) { return trim(q[k]); }); });
    return { rows: recs.length ? [used.map(function (k) { return TEXT_HEAD[k]; })].concat(recs.map(function (q) { return used.map(function (k) { return trim(q[k]); }); })) : [], ignored: ignored, kind: 'text' };
  }

  return { textToRows: textToRows, ROLES: ROLES, FIELDS: FIELDS, toTable: toTable, exportScore: exportScore, rawScore: rawScore, buildExport: buildExport, defaultActions: defaultActions, roleOf: roleOf, guessMapping: guessMapping, choicesNeeded: choicesNeeded, convert: convert, validate: validate, toCSV: toCSV, parseCSV: parseCSV, fx: fx, readMap: readMap, parseHours: parseHours, hoursText: hoursText, proper: proper, phone: phone, noteList: noteList, pinInfo: pinInfo, stateName: stateName };
});
