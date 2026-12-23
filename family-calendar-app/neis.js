/* 🏫 나이스(NEIS) 학사일정 — 학교 검색 + 학사일정 가져오기
   - 교육정보 개방 포털(open.neis.go.kr) 공식 Open API
       · schoolInfo    : 학교명으로 학교 찾기(시도교육청 코드로 좁히기 가능)
       · SchoolSchedule: 학교·기간(AA_FROM_YMD~AA_TO_YMD)의 학사일정(방학·개학·운동회·시험·재량휴업일·현장체험 등)
   - 무료 인증키 없이도 조회됩니다. 다만 키 없이 호출하면 한 번에 5건까지만 돌아옵니다
     (list_total_count 로 전체 건수를 받아 "전체 N건 중 5건만" 이라고 안내).
     인증키를 넣으면(neis-config.js 또는 앱 안 🔑 인증키 칸) 1,000건씩 쪽을 넘겨 모두 가져옵니다.
   - 가져온 일정에는 neisKey(교육청:학교:날짜:행사명)를 붙여 중복을 막고, 재동기화 때 달라진 것만 고칩니다.
   - 달력에 넣는 일은 app.js(FamilyCloud.saveEvents)가 맡습니다 — 이 파일은 조회·화면만 합니다.
   - 실명은 코드에 넣지 않습니다. 학교 이름·행사명은 나이스가 준 공개 정보입니다. */
(function () {
  'use strict';

  var LS_KEY = 'family-calendar.neis.key.v1';
  var LS_SCHOOLS = 'family-calendar.neis.schools.v1';

  /* 시도교육청 코드(나이스) — 2026년 기준 */
  var OFFICES = [
    { code: '', name: '전국' },
    { code: 'B10', name: '서울특별시교육청' },
    { code: 'C10', name: '부산광역시교육청' },
    { code: 'D10', name: '대구광역시교육청' },
    { code: 'E10', name: '인천광역시교육청' },
    { code: 'F10', name: '광주광역시교육청' },
    { code: 'G10', name: '대전광역시교육청' },
    { code: 'H10', name: '울산광역시교육청' },
    { code: 'I10', name: '세종특별자치시교육청' },
    { code: 'J10', name: '경기도교육청' },
    { code: 'K10', name: '강원특별자치도교육청' },
    { code: 'M10', name: '충청북도교육청' },
    { code: 'N10', name: '충청남도교육청' },
    { code: 'P10', name: '전북특별자치도교육청' },
    { code: 'Q10', name: '전라남도교육청' },
    { code: 'R10', name: '경상북도교육청' },
    { code: 'S10', name: '경상남도교육청' },
    { code: 'T10', name: '제주특별자치도교육청' },
    { code: 'V10', name: '재외한국학교교육청' }
  ];

  /* 학교별 색·아이콘 — 자녀·학교를 달력에서 색 띠와 아이콘으로 구분합니다 */
  var COLORS = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#db2777', '#059669', '#dc2626', '#0891b2'];
  var ICONS = ['🏫', '🎒', '📚', '📝', '🎓', '🚌', '🎽', '🎨', '🔬', '⚽', '🎵', '🌈'];

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function trim(v) { return String(v == null ? '' : v).trim(); }

  /* ---------------- 인증키 ---------------- */
  function getKey() {
    var stored = null;
    try { stored = localStorage.getItem(LS_KEY); } catch (e) { stored = null; }
    if (stored !== null) return trim(stored);
    var cfg = window.NEIS_CONFIG || {};
    return trim(cfg.apiKey || '');
  }
  function setKey(k) {
    var v = trim(k).replace(/[\s]+/g, '');
    try { localStorage.setItem(LS_KEY, v); } catch (e) { /* 저장 못 해도 이번 세션에는 씁니다 */ }
    sessionKey = v;
    return v;
  }
  var sessionKey = '';
  function activeKey() {
    if (sessionKey) return sessionKey;
    return getKey();
  }

  function baseUrl() {
    var cfg = window.NEIS_CONFIG || {};
    return String(cfg.baseUrl || 'https://open.neis.go.kr/hub').replace(/\/+$/, '');
  }

  function urlFor(path, params) {
    var q = [];
    Object.keys(params || {}).forEach(function (k) {
      if (params[k] === undefined || params[k] === null || params[k] === '') return;
      q.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
    });
    var key = activeKey();
    if (key) q.push('KEY=' + encodeURIComponent(key));
    return baseUrl() + '/' + path + '?' + q.join('&');
  }

  function neisErrorText(res) {
    var code = trim(res && res.CODE);
    var msg = trim(res && res.MESSAGE);
    if (code === 'ERROR-290') return '인증키가 올바르지 않아요 · 🔑 인증키 칸을 비우거나 새 키를 넣어 주세요';
    if (code === 'ERROR-300') return '필수 값이 빠졌어요 (나이스 ' + code + ')';
    if (code === 'ERROR-301') return '값 형식이 올라요 (나이스 ' + code + ')';
    if (code === 'ERROR-333') return '한 번에 요청할 수 있는 건수를 넘었어요 (나이스 ' + code + ')';
    if (code === 'ERROR-336') return '요청이 너무 많아요 · 잠시 뒤 다시 시도해 주세요';
    if (code === 'ERROR-337') return '인증키 사용 한도를 넘었어요 (나이스 ' + code + ')';
    if (code === 'INFO-200') return '';
    return '나이스 오류' + (code ? ' (' + code + ')' : '') + (msg ? ' · ' + msg : '');
  }

  /* 나이스 JSON 응답 → { total, rows, code, error } */
  function parseResponse(data, root) {
    if (!data || typeof data !== 'object') return { error: '나이스 응답을 읽지 못했어요', total: 0, rows: [] };
    if (!data[root]) {
      if (data.RESULT) return { error: neisErrorText(data.RESULT), code: trim(data.RESULT.CODE), total: 0, rows: [] };
      return { error: '나이스 응답 형식이 달라요', total: 0, rows: [] };
    }
    var arr = data[root];
    if (!Array.isArray(arr)) return { error: '나이스 응답 형식이 달라요', total: 0, rows: [] };
    var head = (arr[0] && arr[0].head) || [];
    var total = 0, code = '', message = '';
    head.forEach(function (h) {
      if (h && typeof h.list_total_count === 'number') total = h.list_total_count;
      if (h && h.RESULT) { code = trim(h.RESULT.CODE); message = trim(h.RESULT.MESSAGE); }
    });
    var rows = (arr[1] && Array.isArray(arr[1].row)) ? arr[1].row : [];
    if (code && code !== 'INFO-000' && code !== 'INFO-200') {
      return { error: neisErrorText({ CODE: code, MESSAGE: message }), code: code, total: total, rows: rows };
    }
    if (code === 'INFO-200') return { total: 0, rows: [], code: code };
    return { total: total, rows: rows, code: code };
  }

  function fetchJson(path, params) {
    var url = urlFor(path, params);
    return fetch(url, { method: 'GET', cache: 'no-store' }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = JSON.parse(txt); } catch (e) { throw new Error('나이스 응답을 읽지 못했어요 (HTTP ' + res.status + ')'); }
        var out = parseResponse(data, path);
        if (!res.ok && !out.error) out.error = '나이스에 연결하지 못했어요 (HTTP ' + res.status + ')';
        return out;
      });
    }, function () {
      throw new Error('인터넷 연결을 확인해 주세요 · 나이스에 연결하지 못했어요');
    });
  }

  /* ---------------- 학교 검색 ---------------- */
  function cleanSchoolRow(row) {
    return {
      officeCode: trim(row.ATPT_OFCDC_SC_CODE).slice(0, 8),
      officeName: trim(row.ATPT_OFCDC_SC_NM).slice(0, 30),
      schoolCode: trim(row.SD_SCHUL_CODE).slice(0, 12),
      schoolName: trim(row.SCHUL_NM).slice(0, 40),
      kind: trim(row.SCHUL_KND_SC_NM).slice(0, 12),
      address: trim(row.ORG_RDNMA).slice(0, 80),
      tel: trim(row.ORG_TELNO).slice(0, 20)
    };
  }

  function searchSchools(query, officeCode) {
    var q = trim(query);
    if (!q) return Promise.reject(new Error('학교 이름을 넣어 주세요 (예: 면목초등학교)'));
    var params = { Type: 'json', pIndex: 1, pSize: 100, SCHUL_NM: q };
    if (officeCode) params.ATPT_OFCDC_SC_CODE = officeCode;
    var keyless = !activeKey();
    return fetchJson('schoolInfo', params).then(function (r) {
      if (r.error) throw new Error(r.error);
      var rows = (r.rows || []).map(cleanSchoolRow).filter(function (s) { return s.schoolCode && s.schoolName; });
      return { total: r.total || rows.length, rows: rows, keyless: keyless, capped: keyless && (r.total || 0) > rows.length };
    });
  }

  /* ---------------- 학사일정 ---------------- */
  /* 학년도: 3월 ~ 다음 해 2월 */
  function schoolYearOf(iso) {
    var p = String(iso || '').split('-').map(Number);
    if (p.length !== 3 || !p[0] || !p[1]) return new Date().getFullYear();
    return p[1] >= 3 ? p[0] : p[0] - 1;
  }

  function rangeFor(sy, monthVal) {
    var y = Number(sy);
    if (!monthVal) {
      var lastDay = new Date(y + 1, 2, 0).getDate();
      return { from: String(y) + '0301', to: String(y + 1) + '02' + pad2(lastDay) };
    }
    var m = Number(monthVal);
    var yy = m >= 3 ? y : y + 1;
    var last = new Date(yy, m, 0).getDate();
    return { from: String(yy) + pad2(m) + '01', to: String(yy) + pad2(m) + pad2(last) };
  }

  function isoOfYmd(ymd) {
    var s = String(ymd || '');
    if (!/^\d{8}$/.test(s)) return '';
    return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
  }

  /* 나이스 SchoolSchedule 행 → 일정 목록(토요휴업일 제외 · 같은 날 같은 행사는 하나로) */
  function buildItems(rows, school) {
    var seen = {};
    var out = [];
    var off = trim(school && school.officeCode);
    var sch = trim(school && school.schoolCode);
    (rows || []).forEach(function (row) {
      if (!row || typeof row !== 'object') return;
      var ymd = String(row.AA_YMD || '');
      var date = isoOfYmd(ymd);
      if (!date) return;
      var name = trim(row.EVENT_NM).slice(0, 60);
      if (!name) return;
      if (name === '토요휴업일') return;   /* 매주 토요일 — 달력을 채우지 않게 뺍니다 */
      var key = ('neis:' + off + ':' + sch + ':' + ymd + ':' + name).slice(0, 78);
      if (seen[key]) return;
      seen[key] = 1;
      out.push({
        key: key,
        date: date,
        title: name,
        content: trim(row.EVENT_CNTNT).slice(0, 120),
        kind: trim(row.SBTR_DD_SC_NM).slice(0, 12)
      });
    });
    out.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return a.title.localeCompare(b.title, 'ko');
    });
    return out;
  }

  function fetchSchedule(officeCode, schoolCode, fromYmd, toYmd) {
    var keyless = !activeKey();
    var out = [];
    var total = 0;
    function page(pIndex) {
      var params = {
        Type: 'json', pIndex: pIndex, pSize: keyless ? 100 : 1000,
        ATPT_OFCDC_SC_CODE: officeCode, SD_SCHUL_CODE: schoolCode,
        AA_FROM_YMD: fromYmd, AA_TO_YMD: toYmd
      };
      return fetchJson('SchoolSchedule', params).then(function (r) {
        if (r.error) throw new Error(r.error);
        total = r.total || 0;
        (r.rows || []).forEach(function (row) { out.push(row); });
        /* 키가 있으면 1,000건씩 쪽을 넘겨 전체를 받습니다(키 없으면 pIndex·pSize 가 5건 고정). */
        if (keyless) return;
        if (r.rows && r.rows.length && out.length < total && pIndex < 8) return page(pIndex + 1);
      });
    }
    return page(1).then(function () {
      return { total: total, rows: out, keyless: keyless, capped: keyless && total > out.length };
    });
  }

  /* ---------------- 화면 ---------------- */
  var UI = null;
  var S = {
    cfg: null,
    schools: [],
    today: '',
    keyless: false,
    results: [],
    picked: null,      /* 검색 결과에서 고른 학교 */
    memberId: '',
    color: COLORS[0],
    icon: ICONS[0],
    preview: [],
    busy: false
  };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function setStatus(node, msg, kind) {
    if (!node) return;
    node.textContent = msg || '';
    node.hidden = !msg;
    node.className = node.className.replace(/\s*is-(warn|ok|err)/g, '') + (kind ? ' is-' + kind : '');
  }

  function schoolIdOf(officeCode, schoolCode) { return String(officeCode || '') + '-' + String(schoolCode || ''); }

  function normalizeSchool(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var officeCode = trim(raw.officeCode).slice(0, 8);
    var schoolCode = trim(raw.schoolCode).slice(0, 12);
    if (!officeCode || !schoolCode) return null;
    var color = /^#[0-9a-fA-F]{3,8}$/.test(raw.color || '') ? raw.color : COLORS[0];
    var icon = trim(raw.icon) || ICONS[0];
    return {
      id: schoolIdOf(officeCode, schoolCode),
      officeCode: officeCode,
      officeName: trim(raw.officeName).slice(0, 30),
      schoolCode: schoolCode,
      schoolName: trim(raw.schoolName).slice(0, 40),
      kind: trim(raw.kind).slice(0, 12),
      address: trim(raw.address).slice(0, 80),
      memberId: trim(raw.memberId).slice(0, 40),
      memberName: trim(raw.memberName).slice(0, 12),
      color: color,
      icon: icon.slice(0, 8),
      addedAt: Number(raw.addedAt) || Date.now()
    };
  }

  function normalizeSchools(list) {
    var out = [];
    var seen = {};
    (Array.isArray(list) ? list : []).forEach(function (r) {
      var s = normalizeSchool(r);
      if (!s || seen[s.id]) return;
      seen[s.id] = 1;
      out.push(s);
    });
    return out.slice(0, 20);
  }

  function loadLocalSchools() {
    try {
      var raw = localStorage.getItem(LS_SCHOOLS);
      return raw ? normalizeSchools(JSON.parse(raw)) : [];
    } catch (e) { return []; }
  }
  function cacheLocalSchools(list) {
    try { localStorage.setItem(LS_SCHOOLS, JSON.stringify(list)); } catch (e) { /* 무시 */ }
  }

  function makeUI() {
    return {
      modal: $('neisModal'),
      closeBtn: $('neisClose'),
      query: $('neisQuery'),
      office: $('neisOffice'),
      searchBtn: $('neisSearchBtn'),
      searchStatus: $('neisSearchStatus'),
      results: $('neisResults'),
      pickBlock: $('neisPickBlock'),
      pickName: $('neisPickName'),
      pickMeta: $('neisPickMeta'),
      kids: $('neisKids'),
      colors: $('neisColors'),
      icons: $('neisIcons'),
      year: $('neisYear'),
      month: $('neisMonth'),
      fetchBtn: $('neisFetchBtn'),
      fetchStatus: $('neisFetchStatus'),
      preview: $('neisPreview'),
      importBtn: $('neisImportBtn'),
      schoolList: $('neisSchoolList'),
      schoolsEmpty: $('neisSchoolsEmpty'),
      keyInput: $('neisKeyInput'),
      keySave: $('neisKeySave'),
      keyState: $('neisKeyState'),
      keyLink: $('neisKeyLink')
    };
  }

  function memberList() {
    return (S.cfg && Array.isArray(S.cfg.members)) ? S.cfg.members : [];
  }
  function memberName(id) {
    var list = memberList();
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i].name || '';
    return '';
  }

  function renderOffices() {
    if (!UI.office || UI.office.options.length) return;
    OFFICES.forEach(function (o) {
      var op = document.createElement('option');
      op.value = o.code;
      op.textContent = o.name;
      UI.office.appendChild(op);
    });
  }

  function renderPeriodSelects() {
    if (!UI.year || UI.year.options.length) return;
    var cur = schoolYearOf(S.today);
    for (var y = cur - 1; y <= cur + 2; y++) {
      var op = document.createElement('option');
      op.value = String(y);
      op.textContent = y + '학년도';
      UI.year.appendChild(op);
    }
    UI.year.value = String(cur);
    var opts = [{ v: '', t: '학년도 전체 (3월~다음 해 2월)' }];
    for (var m = 3; m <= 12; m++) opts.push({ v: String(m), t: m + '월' });
    for (var m2 = 1; m2 <= 2; m2++) opts.push({ v: String(m2), t: m2 + '월' });
    opts.forEach(function (o) {
      var op2 = document.createElement('option');
      op2.value = o.v;
      op2.textContent = o.t;
      UI.month.appendChild(op2);
    });
    UI.month.value = String(Number(S.today.slice(5, 7)) || 3);
  }

  function paintKeyState() {
    if (!UI.keyState) return;
    var has = !!activeKey();
    UI.keyState.textContent = has
      ? '🔑 인증키 사용 중 · 한 번에 1,000건씩 모두 가져와요'
      : '아직 인증키가 없어요 · 지금은 한 번에 5건만 보여요 (무료 인증키를 입력하면 1년치 전체 자동 연동 · 1분 발급)';
    UI.keyState.className = 'neis-keystate' + (has ? ' is-on' : '');
  }

  /* ---- 검색 결과 ---- */
  function renderResults(res) {
    if (!UI.results) return;
    UI.results.innerHTML = '';
    if (!res) return;
    if (!res.rows.length) {
      setStatus(UI.searchStatus, '검색 결과가 없어요 · 학교 이름을 조금 더 짧게 넣어 보세요 (예: 면목초)', 'warn');
      return;
    }
    var msg = '학교 ' + res.rows.length + '곳을 찾았어요 · 달력에 넣을 학교를 눌러 주세요';
    if (res.total > res.rows.length) {
      msg = '전체 ' + res.total + '곳 중 ' + res.rows.length + '곳만 보여요 · ' + (res.keyless
        ? '🔑 무료 인증키를 입력하면 1년치 전체 자동 연동(1분 발급) · 또는 시도교육청을 골라 좁혀 보세요'
        : '학교 이름을 더 길게 넣어 좁혀 보세요');
    }
    setStatus(UI.searchStatus, msg, res.total > res.rows.length ? 'warn' : 'ok');
    res.rows.forEach(function (s) {
      var li = document.createElement('li');
      var b = el('button', 'neis-result');
      b.type = 'button';
      var top = el('span', 'neis-result__name', s.schoolName);
      var meta = el('span', 'neis-result__meta', [s.officeName, s.kind, s.address].filter(Boolean).join(' · '));
      b.appendChild(top);
      b.appendChild(meta);
      b.addEventListener('click', function () { pickSchool(s); });
      li.appendChild(b);
      UI.results.appendChild(li);
    });
  }

  function pickSchool(s) {
    S.picked = s;
    S.preview = [];
    renderPreview();
    setStatus(UI.fetchStatus, '', '');
    if (UI.pickBlock) UI.pickBlock.hidden = false;
    if (UI.pickName) UI.pickName.textContent = s.schoolName;
    if (UI.pickMeta) UI.pickMeta.textContent = [s.officeName, s.kind, s.address].filter(Boolean).join(' · ');
    /* 이미 등록한 학교면 그 설정(자녀·색·아이콘)을 그대로 불러옵니다. */
    var saved = null;
    S.schools.forEach(function (x) { if (x.id === schoolIdOf(s.officeCode, s.schoolCode)) saved = x; });
    if (saved) {
      S.memberId = saved.memberId || '';
      S.color = saved.color || COLORS[0];
      S.icon = saved.icon || ICONS[0];
    } else {
      S.memberId = '';
      S.color = COLORS[(S.schools.length + 1) % COLORS.length];
      S.icon = ICONS[(S.schools.length + 1) % ICONS.length];
    }
    renderKids();
    renderColors();
    renderIcons();
    try {
      if (UI.pickBlock && UI.pickBlock.scrollIntoView) UI.pickBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) { /* 무시 */ }
  }

  function renderKids() {
    if (!UI.kids) return;
    UI.kids.innerHTML = '';
    var none = el('button', 'pick neis-kid is-on');
    none.type = 'button';
    none.setAttribute('data-id', '');
    none.textContent = '🏫 공통(자녀 없음)';
    none.addEventListener('click', function () { S.memberId = ''; renderKids(); });
    UI.kids.appendChild(none);
    memberList().forEach(function (m) {
      var b = el('button', 'pick neis-kid');
      b.type = 'button';
      b.setAttribute('data-id', m.id);
      if (m.color) b.style.setProperty('--c', m.color);
      if (m.bg) b.style.setProperty('--bgc', m.bg);
      b.textContent = m.name;
      b.addEventListener('click', function () { S.memberId = m.id; renderKids(); });
      UI.kids.appendChild(b);
    });
    Array.prototype.forEach.call(UI.kids.children, function (c) {
      c.classList.toggle('is-on', (c.getAttribute('data-id') || '') === (S.memberId || ''));
    });
  }

  function renderColors() {
    if (!UI.colors) return;
    UI.colors.innerHTML = '';
    COLORS.forEach(function (c) {
      var b = el('button', 'neis-color');
      b.type = 'button';
      b.style.background = c;
      b.setAttribute('aria-label', '색 ' + c);
      if (c === S.color) b.classList.add('is-on');
      b.addEventListener('click', function () { S.color = c; renderColors(); });
      UI.colors.appendChild(b);
    });
  }

  function renderIcons() {
    if (!UI.icons) return;
    UI.icons.innerHTML = '';
    ICONS.forEach(function (ic) {
      var b = el('button', 'neis-icon', ic);
      b.type = 'button';
      b.setAttribute('aria-label', '아이콘 ' + ic);
      if (ic === S.icon) b.classList.add('is-on');
      b.addEventListener('click', function () { S.icon = ic; renderIcons(); });
      UI.icons.appendChild(b);
    });
  }

  /* ---- 미리보기 ---- */
  function renderPreview() {
    if (!UI.preview) return;
    UI.preview.innerHTML = '';
    S.preview.forEach(function (it) {
      var li = el('li', 'neis-item');
      var lab = el('label', 'neis-item__main');
      var ck = document.createElement('input');
      ck.type = 'checkbox';
      ck.className = 'neis-item__ck';
      ck.checked = !!it.checked;
      ck.addEventListener('change', function () { it.checked = ck.checked; updateImportBtn(); });
      lab.appendChild(ck);
      var body = el('span', 'neis-item__body');
      body.appendChild(el('span', 'neis-item__date', it.date.slice(5).replace('-', '/') + ' (' + ['일', '월', '화', '수', '목', '금', '토'][new Date(Number(it.date.slice(0, 4)), Number(it.date.slice(5, 7)) - 1, Number(it.date.slice(8, 10))).getDay()] + ')'));
      body.appendChild(el('span', 'neis-item__title', (S.icon || '🏫') + ' ' + it.title));
      if (it.content) body.appendChild(el('span', 'neis-item__content', it.content));
      lab.appendChild(body);
      li.appendChild(lab);
      UI.preview.appendChild(li);
    });
    updateImportBtn();
  }

  function updateImportBtn() {
    if (!UI.importBtn) return;
    var n = S.preview.filter(function (i) { return i.checked; }).length;
    UI.importBtn.disabled = !n || S.busy;
    UI.importBtn.textContent = S.busy ? '넣는 중…' : ('선택한 ' + n + '건 달력에 추가');
  }

  /* ---- 등록한 학교 ---- */
  function renderSchools() {
    if (!UI || !UI.schoolList) return;
    UI.schoolList.innerHTML = '';
    if (UI.schoolsEmpty) UI.schoolsEmpty.hidden = S.schools.length > 0;
    S.schools.forEach(function (sch) {
      var li = el('li', 'neis-school');
      var head = el('div', 'neis-school__head');
      var badge = el('span', 'neis-school__badge', sch.icon || '🏫');
      badge.style.background = (sch.color || '#2563eb') + '22';
      badge.style.color = sch.color || '#2563eb';
      head.appendChild(badge);
      var info = el('div', 'neis-school__info');
      info.appendChild(el('strong', 'neis-school__name', sch.schoolName));
      info.appendChild(el('span', 'neis-school__meta', [sch.officeName, sch.memberName ? sch.memberName + ' 담당' : '공통'].filter(Boolean).join(' · ')));
      head.appendChild(info);
      li.appendChild(head);

      var acts = el('div', 'neis-school__acts');
      var sync = el('button', 'btn-ghost btn-small', '🔄 재동기화');
      sync.type = 'button';
      sync.addEventListener('click', function () { resyncOne(sch, sync); });
      var del = el('button', 'btn-ghost btn-small btn-danger', '🗑 삭제');
      del.type = 'button';
      del.addEventListener('click', function () { deleteOne(sch); });
      acts.appendChild(sync);
      acts.appendChild(del);
      li.appendChild(acts);
      var st = el('p', 'neis-school__status');
      st.hidden = true;
      st.setAttribute('data-school-status', sch.id);
      li.appendChild(st);
      UI.schoolList.appendChild(li);
    });
  }

  function setSchoolRowStatus(id, msg, kind) {
    if (!UI || !UI.schoolList) return;
    var node = UI.schoolList.querySelector('[data-school-status="' + id + '"]');
    setStatus(node, msg, kind);
  }

  /* ---- 저장 ---- */
  function persist(next) {
    S.schools = normalizeSchools(next);
    cacheLocalSchools(S.schools);
    renderSchools();
    if (S.cfg && typeof S.cfg.onSaveSchools === 'function') {
      return Promise.resolve(S.cfg.onSaveSchools(S.schools.slice())).catch(function () { /* 서버 실패해도 이 기기에는 남음 */ });
    }
    return Promise.resolve();
  }

  function schoolObjFromPick(pick) {
    var memberId = S.memberId || '';
    return normalizeSchool({
      officeCode: pick.officeCode, officeName: pick.officeName, schoolCode: pick.schoolCode,
      schoolName: pick.schoolName, kind: pick.kind, address: pick.address,
      memberId: memberId, memberName: memberName(memberId),
      color: S.color, icon: S.icon, addedAt: Date.now()
    });
  }

  function doSearch() {
    if (!UI || !UI.query) return;
    var q = trim(UI.query.value);
    if (!q) { setStatus(UI.searchStatus, '학교 이름을 넣어 주세요 (예: 면목초등학교)', 'warn'); return; }
    setStatus(UI.searchStatus, '학교를 찾는 중…', '');
    S.results = [];
    if (UI.results) UI.results.innerHTML = '';
    if (UI.pickBlock) UI.pickBlock.hidden = true;
    S.busy = true;
    searchSchools(q, UI.office ? UI.office.value : '').then(function (res) {
      S.busy = false;
      S.results = res.rows;
      renderResults(res);
    }).catch(function (err) {
      S.busy = false;
      setStatus(UI.searchStatus, (err && err.message) || '학교를 찾지 못했어요', 'err');
    });
  }

  function doFetch() {
    if (!S.picked || S.busy) return;
    var sy = UI.year ? UI.year.value : String(schoolYearOf(S.today));
    var mv = UI.month ? UI.month.value : '';
    var range = rangeFor(sy, mv);
    S.busy = true;
    S.preview = [];
    renderPreview();
    if (UI.fetchBtn) UI.fetchBtn.disabled = true;
    setStatus(UI.fetchStatus, '나이스에서 학사일정을 불러오는 중…', '');
    fetchSchedule(S.picked.officeCode, S.picked.schoolCode, range.from, range.to).then(function (res) {
      S.busy = false;
      if (UI.fetchBtn) UI.fetchBtn.disabled = false;
      S.preview = buildItems(res.rows, S.picked).map(function (it) { it.checked = true; return it; });
      renderPreview();
      if (!S.preview.length) {
        setStatus(UI.fetchStatus, '이 기간에 등록된 학사일정이 없어요 · 다른 달을 골라 보세요', 'warn');
        return;
      }
      var msg = '학사일정 ' + S.preview.length + '건을 찾았어요 · 달력에 넣을 것을 고르고 아래 버튼을 눌러 주세요';
      if (res.total > res.rows.length) {
        msg = '전체 ' + res.total + '건 중 ' + res.rows.length + '건만 가져왔어요 · ' + (res.keyless
          ? '무료 인증키를 입력하면 1년치 전체 자동 연동(1분 발급 · 아래 🔑 인증키 칸)'
          : '기간을 나눠 다시 시도해 주세요');
      }
      setStatus(UI.fetchStatus, msg, res.total > res.rows.length ? 'warn' : 'ok');
    }).catch(function (err) {
      S.busy = false;
      if (UI.fetchBtn) UI.fetchBtn.disabled = false;
      updateImportBtn();
      setStatus(UI.fetchStatus, (err && err.message) || '학사일정을 불러오지 못했어요', 'err');
    });
  }

  function doImport() {
    if (!S.picked || S.busy) return;
    var picked = S.preview.filter(function (i) { return i.checked; });
    if (!picked.length) return;
    if (!S.cfg || typeof S.cfg.onImport !== 'function') {
      setStatus(UI.fetchStatus, '지금은 달력에 넣을 수 없어요 · 잠시 뒤 다시 시도해 주세요', 'err');
      return;
    }
    var sch = schoolObjFromPick(S.picked);
    S.busy = true;
    updateImportBtn();
    setStatus(UI.fetchStatus, '달력에 넣는 중…', '');
    Promise.resolve(S.cfg.onImport(picked, sch)).then(function (r) {
      S.busy = false;
      updateImportBtn();
      var added = r && r.added != null ? r.added : picked.length;
      var skipped = r && r.skipped ? r.skipped : 0;
      var msg = added + '건을 달력에 넣었어요' + (skipped ? ' · 이미 있던 ' + skipped + '건은 건너뜀' : '');
      setStatus(UI.fetchStatus, msg, 'ok');
      if (S.cfg && typeof S.cfg.onDone === 'function') { try { S.cfg.onDone(msg); } catch (e) { /* 무시 */ } }
      /* 학교 목록에 저장(이미 있으면 설정만 갱신) */
      var next = S.schools.filter(function (x) { return x.id !== sch.id; }).concat([sch]);
      return persist(next);
    }).catch(function (err) {
      S.busy = false;
      updateImportBtn();
      setStatus(UI.fetchStatus, (err && err.message) || '달력에 넣지 못했어요', 'err');
    });
  }

  function resyncOne(sch, btn) {
    if (S.busy) return;
    if (!S.cfg || typeof S.cfg.onResync !== 'function') return;
    var sy = schoolYearOf(S.today);
    var range = rangeFor(sy, '');
    S.busy = true;
    if (btn) btn.disabled = true;
    setSchoolRowStatus(sch.id, '🔄 이번 학년도(' + sy + '학년도) 학사일정을 다시 확인하는 중…', '');
    fetchSchedule(sch.officeCode, sch.schoolCode, range.from, range.to).then(function (res) {
      var items = buildItems(res.rows, sch);
      return Promise.resolve(S.cfg.onResync(sch, items)).then(function (r) {
        S.busy = false;
        if (btn) btn.disabled = false;
        var added = (r && r.added) || 0, updated = (r && r.updated) || 0, same = (r && r.same) || 0;
        var msg = '✅ 재동기화 완료 · 새로 ' + added + '건 · 갱신 ' + updated + '건 · 그대로 ' + same + '건';
        if (res.keyless && res.total > res.rows.length) msg += ' · 🔑 인증키가 없어 앞의 ' + res.rows.length + '건만 확인했어요 (무료 인증키 입력 시 1년치 전체 자동 연동)';
        if (S.cfg && typeof S.cfg.onDone === 'function') { try { S.cfg.onDone('학사일정을 다시 맞췄어요 · 새로 ' + added + '건'); } catch (e) { /* 무시 */ } }
        setSchoolRowStatus(sch.id, msg, 'ok');
      });
    }).catch(function (err) {
      S.busy = false;
      if (btn) btn.disabled = false;
      setSchoolRowStatus(sch.id, (err && err.message) || '재동기화하지 못했어요', 'err');
    });
  }

  function deleteOne(sch) {
    if (S.busy) return;
    if (!S.cfg || typeof S.cfg.onDelete !== 'function') return;
    if (!window.confirm('"' + sch.schoolName + '" 학사일정을 달력에서 지울까요?\n가져온 학사일정이 가족 모두의 달력에서 빠집니다.')) return;
    S.busy = true;
    setSchoolRowStatus(sch.id, '지우는 중…', '');
    Promise.resolve(S.cfg.onDelete(sch)).then(function (r) {
      S.busy = false;
      var n = r && r.deleted ? r.deleted : 0;
      var next = S.schools.filter(function (x) { return x.id !== sch.id; });
      return persist(next).then(function () {
        if (S.cfg && typeof S.cfg.onDone === 'function') {
          try { S.cfg.onDone(sch.schoolName + ' 삭제 완료 · 가져온 일정 ' + n + '건을 지웠어요'); } catch (e) { /* 무시 */ }
        }
      });
    }).catch(function (err) {
      S.busy = false;
      setSchoolRowStatus(sch.id, (err && err.message) || '지우지 못했어요', 'err');
    });
  }

  function saveKeyFromInput() {
    if (!UI || !UI.keyInput) return;
    setKey(UI.keyInput.value);
    paintKeyState();
    setStatus(UI.searchStatus, '', '');
    if (S.cfg && typeof S.cfg.onDone === 'function') {
      try { S.cfg.onDone(activeKey() ? '인증키를 저장했어요 · 이제 1년치 전체를 자동으로 가져와요' : '인증키를 비웠어요 · 키 없이도 조회되지만 한 번에 5건까지만 보여요'); } catch (e) { /* 무시 */ }
    }
  }

  function bind() {
    if (!UI || UI.modal.getAttribute('data-bound')) return;
    UI.modal.setAttribute('data-bound', '1');
    if (UI.closeBtn) UI.closeBtn.addEventListener('click', close);
    var back = UI.modal.querySelector('[data-close]');
    if (back) back.addEventListener('click', close);
    if (UI.searchBtn) UI.searchBtn.addEventListener('click', doSearch);
    if (UI.query) UI.query.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); doSearch(); }
    });
    if (UI.fetchBtn) UI.fetchBtn.addEventListener('click', doFetch);
    if (UI.importBtn) UI.importBtn.addEventListener('click', doImport);
    if (UI.keySave) UI.keySave.addEventListener('click', saveKeyFromInput);
    if (UI.keyInput) UI.keyInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); saveKeyFromInput(); }
    });
    if (UI.keyLink) UI.keyLink.addEventListener('click', function (e) {
      e.preventDefault();
      var url = 'https://open.neis.go.kr/portal/guide/apiGuidePage.do';
      if (window.FamilyShare && typeof window.FamilyShare.openExternal === 'function') window.FamilyShare.openExternal(url);
      else try { window.open(url, '_blank', 'noopener'); } catch (err) { /* 무시 */ }
    });
  }

  function open(cfg) {
    if (!UI) UI = makeUI();
    if (!UI || !UI.modal) return;
    S.cfg = cfg || {};
    S.today = (cfg && cfg.today) || (new Date()).toISOString().slice(0, 10);
    S.schools = normalizeSchools((cfg && cfg.schools) || loadLocalSchools());
    S.picked = null;
    S.preview = [];
    S.busy = false;
    S.memberId = '';
    S.color = COLORS[S.schools.length % COLORS.length];
    S.icon = ICONS[S.schools.length % ICONS.length];
    bind();
    renderOffices();
    renderPeriodSelects();
    paintKeyState();
    if (UI.keyInput) UI.keyInput.value = activeKey();
    if (UI.pickBlock) UI.pickBlock.hidden = true;
    if (UI.results) UI.results.innerHTML = '';
    if (UI.preview) UI.preview.innerHTML = '';
    setStatus(UI.searchStatus, '', '');
    setStatus(UI.fetchStatus, '', '');
    S.preview = [];
    updateImportBtn();
    renderKids();
    renderColors();
    renderIcons();
    renderSchools();
    UI.modal.hidden = false;
    var sheet = UI.modal.querySelector('.modal__sheet');
    if (sheet) sheet.scrollTop = 0;
  }

  function close() {
    if (!UI || !UI.modal) return;
    UI.modal.hidden = true;
  }

  function setSchools(list) {
    S.schools = normalizeSchools(list);
    cacheLocalSchools(S.schools);
    if (UI && UI.schoolList) renderSchools();
  }

  window.FamilyNeis = {
    open: open,
    close: close,
    setSchools: setSchools,
    schools: function () { return S.schools.slice(); },
    searchSchools: searchSchools,
    fetchSchedule: fetchSchedule,
    buildItems: buildItems,
    rangeFor: rangeFor,
    schoolYearOf: schoolYearOf,
    urlFor: urlFor,
    parseResponse: parseResponse,
    normalizeSchools: normalizeSchools,
    setKey: setKey,
    getKey: function () { return activeKey(); },
    OFFICES: OFFICES
  };
})();
