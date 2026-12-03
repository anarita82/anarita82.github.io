/* ═══════════════════════════════════════════════════════════════
   AI 작업방 — 우영화 · 닷츠 · 피클 공유 작업방
   - 가족 달력과 같은 Firebase(family-calendar-woo) · 같은 보안 규칙 사용
   - rooms/{sha256('ai-workroom:'+코드)}/events 에 작업(kind:task)·대화(kind:chat)
   - 새 기기는 autoJoin 규칙(#6)으로 allowedUids 에 자기 uid 만 추가하고 입장
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyCutf-64Bl3sXtm-xZtr5vRZUqwpkNI6NY',
    authDomain: 'family-calendar-woo.firebaseapp.com',
    projectId: 'family-calendar-woo',
    storageBucket: 'family-calendar-woo.firebasestorage.app',
    messagingSenderId: '819610372929',
    appId: '1:819610372929:web:f250787e0e73d87fe32fc0'
  };

  var ROOM_SALT = 'ai-workroom:';
  var STORE_KEY = 'ai-room.v1';
  var ROOM_KIND = 'ai-workroom';

  var ROLE = {
    user:   { name: '우영화', emoji: '🙋' },
    dots:   { name: '닷츠',   emoji: '🧩' },
    pickle: { name: '피클',   emoji: '🥒' }
  };
  var ASSIGN_LABEL = { both: '🤝 함께', pickle: '🥒 피클', dots: '🧩 닷츠', user: '🙋 나' };
  var ASSIGN_CLASS = { both: '', pickle: 'who-pickle', dots: 'who-dots', user: 'who-user' };
  var ASSIGN_BTN = { both: '🤝 함께 맡기', pickle: '🥒 피클 맡기', dots: '🧩 닷츠 맡기', user: '🙋 내가 맡기' };
  var STATUS_LABEL = { todo: '대기', doing: '진행중', done: '완료' };

  var SHA_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function utf8Bytes(str) {
    var out = [], i, c, c2, cp;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) { out.push(0xc0 | (c >> 6), 0x80 | (c & 63)); }
      else if (c < 0xd800 || c >= 0xe000) { out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
      else {
        i++; c2 = str.charCodeAt(i);
        cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      }
    }
    return out;
  }

  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  function sha256Hex(str) {
    var bytes = utf8Bytes(String(str));
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    bytes.push(0, 0, 0, 0);
    bytes.push((bitLen >>> 24) & 255, (bitLen >>> 16) & 255, (bitLen >>> 8) & 255, bitLen & 255);

    var w = new Array(64), i, off;
    for (off = 0; off < bytes.length; off += 64) {
      for (i = 0; i < 16; i++) {
        w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
      }
      for (i = 16; i < 64; i++) {
        var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + SHA_K[i] + w[i]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0;
        d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var hex = '';
    for (var k = 0; k < 8; k++) hex += ('00000000' + (H[k] >>> 0).toString(16)).slice(-8);
    return hex;
  }

  /* ───────────── 방 코드 → 방 ID ───────────── */
  function normalizeCode(raw) {
    var code = String(raw == null ? '' : raw).trim();
    if (code && code.normalize) code = code.normalize('NFC');
    return code.toLowerCase().replace(/\s+/g, '');
  }

  function roomIdForCode(code) {
    return sha256Hex(ROOM_SALT + normalizeCode(code));
  }

  /* ───────────── 작은 도구들 ───────────── */
  function byId(id) { return document.getElementById(id); }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function millis(v) {
    if (!v) return 0;
    if (typeof v.toMillis === 'function') return v.toMillis();
    if (typeof v === 'number') return v;
    if (v instanceof Date) return v.getTime();
    return 0;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function fmtTime(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function dayKey(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function fmtDay(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    var now = new Date();
    var today = dayKey(now.getTime());
    var key = dayKey(ms);
    var yesterday = dayKey(now.getTime() - 86400000);
    if (key === today) return '오늘';
    if (key === yesterday) return '어제';
    if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }

  function fmtStamp(ms) {
    if (!ms) return '';
    return fmtDay(ms) + ' ' + fmtTime(ms);
  }

  function agoText(ms) {
    if (!ms) return '';
    var diff = Date.now() - ms;
    if (diff < 60000) return '방금';
    if (diff < 3600000) return Math.floor(diff / 60000) + '분 전';
    if (diff < 86400000) return Math.floor(diff / 3600000) + '시간 전';
    if (diff < 86400000 * 7) return Math.floor(diff / 86400000) + '일 전';
    return fmtDay(ms);
  }

  function makeCode() {
    var abc = 'abcdefghjkmnpqrstuvwxyz23456789';
    var out = '';
    for (var i = 0; i < 4; i++) out += abc.charAt(Math.floor(Math.random() * abc.length));
    return 'ai-' + out;
  }

  /* ───────────── 상태 ───────────── */
  var S = {
    db: null,
    auth: null,
    uid: '',
    code: '',
    roomId: '',
    role: 'user',
    pendingRole: 'user',
    roomRef: null,
    room: null,
    events: [],
    unsubRoom: null,
    unsubEvents: null,
    tab: 'board',
    filter: 'all',
    openMemos: {},
    drafts: {},
    chatSeen: 0,
    serverSeen: false,
    firstSnapshot: true,
    connecting: false,
    roleMarkAt: 0
  };

  var dom = {};

  /* ───────────── Firebase ───────────── */
  function ensureApp() {
    if (!window.firebase) throw new Error('연결 모듈을 불러오지 못했어요. 새로고침해 주세요.');
    if (!S.db) {
      var app = (firebase.apps && firebase.apps.length) ? firebase.apps[0] : firebase.initializeApp(FIREBASE_CONFIG);
      S.auth = firebase.auth();
      S.db = firebase.firestore();
      try { S.db.settings({ ignoreUndefinedProperties: true }); } catch (e) { /* 무시 */ }
      /* 오프라인 캐시(enablePersistence)는 쓰지 않습니다.
         캐시가 있으면 다시 열었을 때 서버 응답 전에 '오프라인'으로 보이고
         새 소식이 늦게 붙는 일이 있어, 항상 서버에서 바로 받아 옵니다. */
      void app;
    }
    return S.db;
  }

  function waitAuth() {
    ensureApp();
    if (S.auth.currentUser) return Promise.resolve(S.auth.currentUser);
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        resolve(S.auth.currentUser || null);
      }, 6000);
      S.auth.onAuthStateChanged(function (user) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(user || null);
      }, function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(null);
      });
    });
  }

  function ts() { return firebase.firestore.FieldValue.serverTimestamp(); }
  function arrayUnion(uid) { return firebase.firestore.FieldValue.arrayUnion(uid); }

  /* ───────────── 입장 / 방 만들기 ───────────── */
  function joinRoom() {
    return S.roomRef.get().then(function (snap) {
      if (snap.exists) return absorb(snap.data());
      return createRoom();
    }, function (err) {
      if (err && err.code === 'permission-denied') return autoJoin();
      throw err;
    });
  }

  function absorb(data) {
    S.room = data || {};
    if (S.room.kind && S.room.kind !== ROOM_KIND) {
      throw new Error('이 코드는 AI 작업방 코드가 아니에요. 다른 코드를 입력해 주세요.');
    }
    return true;
  }

  function createRoom() {
    var now = ts();
    return S.roomRef.set({
      schema: 1,
      kind: ROOM_KIND,
      name: 'AI 작업방',
      code: S.code,
      createdAt: now,
      allowedUids: [S.uid],
      adminUids: [S.uid],
      autoJoin: true
    }).then(function () {
      S.room = { kind: ROOM_KIND, allowedUids: [S.uid], adminUids: [S.uid], autoJoin: true };
      return true;
    }).catch(function (err) {
      // 그사이 다른 기기가 먼저 방을 만들었으면 입장을 다시 시도합니다.
      if (err && err.code === 'permission-denied') return autoJoin();
      throw err;
    });
  }

  function autoJoin() {
    return S.roomRef.update({ allowedUids: arrayUnion(S.uid) }).then(function () {
      return S.roomRef.get();
    }).then(function (snap) {
      if (!snap.exists) throw new Error('방을 찾지 못했어요.');
      return absorb(snap.data());
    }).catch(function (err) {
      if (err && err.code === 'permission-denied') {
        throw new Error('이 코드의 방에는 들어갈 수 없어요. 코드를 다시 확인해 주세요.');
      }
      throw err;
    });
  }

  function connect() {
    ensureApp();
    setStatus('connecting', '연결 중…');
    return waitAuth().then(function (user) {
      if (user) return user;
      return S.auth.signInAnonymously().then(function (cred) { return cred.user; });
    }).then(function (user) {
      if (!user) throw new Error('기기 인증에 실패했어요. 잠시 뒤 다시 시도해 주세요.');
      S.uid = user.uid;
      S.roomRef = S.db.collection('rooms').doc(S.roomId);
      return joinRoom();
    }).then(function () {
      saveStore();
      startListeners();
      markRole(true);
      setStatus('live', '실시간 연결됨');
    });
  }

  function stopListeners() {
    if (S.unsubRoom) { try { S.unsubRoom(); } catch (e) {} S.unsubRoom = null; }
    if (S.unsubEvents) { try { S.unsubEvents(); } catch (e) {} S.unsubEvents = null; }
  }

  function startListeners() {
    stopListeners();
    if (!S.roomRef) return;
    S.firstSnapshot = true;
    S.serverSeen = false;

    S.unsubRoom = S.roomRef.onSnapshot(function (snap) {
      if (!snap.exists) return;
      S.room = snap.data() || {};
      noteSnapshot(snap);
      renderHeader();
    }, function (err) {
      setStatus('offline', err && err.code === 'permission-denied' ? '이 방을 읽을 권한이 없어요' : '연결이 끊겼어요');
    });

    S.unsubEvents = S.roomRef.collection('events').onSnapshot(function (snap) {
      var list = [];
      snap.forEach(function (doc) {
        var d = doc.data() || {};
        d.id = doc.id;
        var created = millis(d.createdAt);
        if (!created && typeof d.clientAt === 'number') created = d.clientAt;
        d.ms = created;
        if (d.kind !== 'chat' && d.kind !== 'task') return;
        list.push(d);
      });
      list.sort(function (a, b) { return (a.ms || 0) - (b.ms || 0); });
      S.events = list;
      noteSnapshot(snap);
      render();
    }, function (err) {
      setStatus('offline', err && err.code === 'permission-denied' ? '이 방을 읽을 권한이 없어요' : '연결이 끊겼어요');
    });
  }

  /* 스냅숏이 서버에서 온 것인지로 연결 상태를 정확히 표시합니다. */
  function noteSnapshot(snap) {
    var fromCache = !!(snap && snap.metadata && snap.metadata.fromCache);
    if (!fromCache) {
      S.serverSeen = true;
      setStatus('live', '실시간 연결됨');
      return;
    }
    if (!S.serverSeen) setStatus('connecting', '연결 중…');
    else setStatus('offline', '연결이 잠시 끊겼어요 · 다시 붙는 중');
  }

  function markRole(force) {
    if (!S.roomRef || !S.uid) return;
    var now = Date.now();
    if (!force && now - S.roleMarkAt < 4 * 60 * 1000) return;
    S.roleMarkAt = now;
    var patch = {};
    patch['roles.' + S.uid] = { r: S.role, t: now };
    S.roomRef.update(patch).catch(function () { /* 표시용이라 실패해도 괜찮음 */ });
    // 관리자 목록에 자기 자신이 없는 경우(다른 사람이 만든 방)는 건드리지 않습니다.
  }

  /* ───────────── 저장소 ───────────── */
  function saveStore() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ code: S.code, role: S.role }));
    } catch (e) { /* 사생활 보호 모드 등 */ }
  }

  function loadStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data.code !== 'string') return null;
      return { code: normalizeCode(data.code), role: ROLE[data.role] ? data.role : 'user' };
    } catch (e) { return null; }
  }

  function clearStore() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* 무시 */ }
  }

  /* ───────────── 화면 전환 ───────────── */
  function showEntry(message) {
    stopListeners();
    dom.app.hidden = true;
    dom.entry.hidden = false;
    dom.codeInput.value = S.code || dom.codeInput.value;
    if (message) entryError(message);
    else hideEntryError();
    setEntryBusy(false);
  }

  function showApp() {
    dom.entry.hidden = true;
    dom.app.hidden = false;
    dom.codeChip.textContent = S.code;
    dom.roleSwitch.value = S.role;
    setEntryBusy(false);
  }

  function entryError(msg) {
    dom.entryError.textContent = msg;
    dom.entryError.hidden = false;
  }
  function hideEntryError() { dom.entryError.hidden = true; }

  function setEntryBusy(busy) {
    S.connecting = busy;
    dom.enterBtn.disabled = busy;
    dom.enterBtn.textContent = busy ? '연결 중…' : '입장';
    if (!busy) dom.enterBtn.textContent = '입장';
  }

  function setStatus(kind, text) {
    if (!dom.status) return;
    dom.status.className = 'status ' + kind;
    dom.statusText.textContent = text;
  }

  /* ───────────── 렌더 ───────────── */
  function render() {
    renderHeader();
    renderBoard();
    renderChat();
    updateBadges();
  }

  function renderHeader() {
    dom.codeChip.textContent = S.code || '';
    var allowed = (S.room && Array.isArray(S.room.allowedUids)) ? S.room.allowedUids : [];
    dom.memberCount.textContent = '기기 ' + Math.max(allowed.length, 1) + '대';
    dom.roleSwitch.value = S.role;

    var roles = (S.room && S.room.roles) ? S.room.roles : {};
    var order = ['user', 'dots', 'pickle'];
    var seen = {};
    var parts = [];
    allowed.forEach(function (uid) {
      var rec = roles[uid];
      var r = rec && ROLE[rec.r] ? rec.r : '';
      if (r) seen[r] = Math.max(seen[r] || 0, Number(rec.t) || 0);
    });
    order.forEach(function (r) {
      if (!seen[r]) return;
      var at = seen[r] || 0;
      var info = ROLE[r];
      var online = at && (Date.now() - at < 3 * 60 * 1000);
      parts.push('<span class="person' + (online ? ' on' : '') + '"><i></i>' + info.emoji + ' ' +
        esc(info.name) + (at ? ' · ' + esc(agoText(at)) : '') + '</span>');
    });
    if (parts.length) {
      dom.people.innerHTML = parts.join('');
      dom.people.hidden = false;
    } else {
      dom.people.hidden = true;
    }
  }

  function statusOf(task) {
    var s = task.status;
    return (s === 'doing' || s === 'done') ? s : 'todo';
  }

  function captureFocus() {
    var a = document.activeElement;
    if (!a || !a.id) return null;
    try { return { id: a.id, s: a.selectionStart, e: a.selectionEnd }; } catch (err) { return null; }
  }

  function restoreFocus(f) {
    if (!f) return;
    var el = byId(f.id);
    if (!el || typeof el.focus !== 'function') return;
    try {
      el.focus({ preventScroll: true });
      if (typeof f.s === 'number' && el.setSelectionRange) el.setSelectionRange(f.s, f.e);
    } catch (err) { /* 무시 */ }
  }

  function cardHtml(t) {
    var st = statusOf(t);
    var who = ASSIGN_CLASS.hasOwnProperty(t.assignee) ? t.assignee : 'both';
    var open = S.openMemos[t.id] ? ' open' : '';
    var draft = (S.drafts[t.id] != null) ? S.drafts[t.id] : (t.result || '');
    var resultBlock = (t.result && !S.openMemos[t.id])
      ? '<div class="card-result"><b>결과·메모</b>' + esc(t.result) + '</div>' : '';

    var assignBtns = ['both', 'pickle', 'dots', 'user'].map(function (k) {
      return '<button type="button" class="act' + (who === k ? ' is-on' : '') + '" data-act="assign" data-to="' + k + '">' +
        ASSIGN_BTN[k] + '</button>';
    }).join('');

    var statusBtns = ['todo', 'doing', 'done'].map(function (k) {
      return '<button type="button" class="act' + (st === k ? ' is-on' : '') + (k === 'done' ? ' act-done' : '') +
        '" data-act="status" data-to="' + k + '">' + STATUS_LABEL[k] + '</button>';
    }).join('');

    return '' +
      '<article class="card st-' + st + '" data-id="' + esc(t.id) + '">' +
        '<div class="card-top">' +
          '<span class="badge badge-status">' + STATUS_LABEL[st] + '</span>' +
          '<span class="badge badge-who ' + ASSIGN_CLASS[who] + '">' + ASSIGN_LABEL[who] + '</span>' +
          '<span class="card-time">' + esc(fmtStamp(t.ms)) + '</span>' +
          '<button type="button" class="card-del" data-act="del" aria-label="작업 지우기">✕</button>' +
        '</div>' +
        '<h3 class="card-title">' + esc(t.title || '(제목 없음)') + '</h3>' +
        (t.detail ? '<p class="card-detail">' + esc(t.detail) + '</p>' : '') +
        resultBlock +
        '<div class="card-actions">' + assignBtns + '</div>' +
        '<div class="card-actions card-actions--second">' + statusBtns + '</div>' +
        '<details class="memo"' + open + ' data-id="' + esc(t.id) + '">' +
          '<summary>결과 · 메모</summary>' +
          '<div class="memo-body">' +
            '<textarea id="memo-' + esc(t.id) + '" data-memo="' + esc(t.id) + '" rows="3" ' +
              'placeholder="진행 상황이나 결과를 적어 주세요 (피클·닷츠도 여기에 남깁니다)">' + esc(draft) + '</textarea>' +
            '<div class="memo-foot">' +
              '<button type="button" class="primary-btn" data-act="memo">메모 저장</button>' +
              '<span class="memo-hint">' + (t.result ? '저장됨 · ' + esc(agoText(millis(t.updatedAt) || t.ms)) : '아직 메모 없음') + '</span>' +
            '</div>' +
          '</div>' +
        '</details>' +
      '</article>';
  }

  function renderBoard() {
    var focus = captureFocus();
    var tasks = S.events.filter(function (e) { return e.kind === 'task'; });
    var counts = { all: tasks.length, todo: 0, doing: 0, done: 0 };
    tasks.forEach(function (t) { counts[statusOf(t)] += 1; });

    dom.fAll.textContent = counts.all;
    dom.fTodo.textContent = counts.todo;
    dom.fDoing.textContent = counts.doing;
    dom.fDone.textContent = counts.done;

    Array.prototype.forEach.call(dom.filters.querySelectorAll('.chip'), function (chip) {
      chip.classList.toggle('is-on', chip.getAttribute('data-filter') === S.filter);
    });

    var shown = (S.filter === 'all') ? tasks.slice() : tasks.filter(function (t) { return statusOf(t) === S.filter; });
    shown.sort(function (a, b) { return (b.ms || 0) - (a.ms || 0); });

    var html = '';
    if (S.filter === 'all') {
      ['doing', 'todo', 'done'].forEach(function (st) {
        var group = shown.filter(function (t) { return statusOf(t) === st; });
        if (!group.length) return;
        html += '<div class="group-title">' + STATUS_LABEL[st] + ' <b>' + group.length + '</b></div>';
        html += group.map(cardHtml).join('');
      });
    } else {
      html = shown.map(cardHtml).join('');
    }

    dom.cardList.innerHTML = html;
    dom.boardEmpty.hidden = shown.length > 0;
    restoreFocus(focus);
  }

  function chatHtml() {
    var chats = S.events.filter(function (e) { return e.kind === 'chat'; });
    S.chatTotal = chats.length;
    if (!chats.length) return '';

    var html = '';
    var lastDay = '';
    var lastRole = '';
    var lastUid = '';
    chats.forEach(function (m) {
      var day = dayKey(m.ms || Date.now());
      if (day !== lastDay) {
        html += '<div class="day-sep">' + esc(fmtDay(m.ms)) + '</div>';
        lastDay = day;
        lastRole = '';
        lastUid = '';
      }
      var r = ROLE[m.role] ? m.role : 'user';
      var info = ROLE[r];
      var mine = (r === S.role) && (m.uid === S.uid);
      var showHead = !(lastRole === r && lastUid === (m.uid || ''));
      html += '<div class="msg ' + (mine ? 'msg-me ' : '') + 'msg-' + r + '">' +
        (showHead ? '<div class="ava">' + info.emoji + '</div>' : '<div class="ava ava-ghost"></div>') +
        '<div class="msg-body">' +
          (showHead ? '<div class="msg-name">' + esc(info.name) + ' <time>' + esc(fmtTime(m.ms)) + '</time></div>' : '') +
          '<div class="bubble">' + esc(m.text || '') + '</div>' +
        '</div>' +
      '</div>';
      lastRole = r;
      lastUid = m.uid || '';
    });
    return html;
  }

  function renderChat() {
    var nearBottom = true;
    var el = dom.chatList;
    if (el.scrollHeight - el.scrollTop - el.clientHeight > 120) nearBottom = false;
    var wasEmpty = el.innerHTML === '';

    el.innerHTML = chatHtml();
    dom.chatEmpty.hidden = (S.chatTotal || 0) > 0;

    if (S.tab === 'chat' && (nearBottom || wasEmpty)) {
      el.scrollTop = el.scrollHeight;
    }
    if (S.tab === 'chat') {
      S.chatSeen = S.chatTotal || 0;
    }
    if (S.firstSnapshot) {
      S.chatSeen = S.chatTotal || 0;
      S.firstSnapshot = false;
    }
  }

  function updateBadges() {
    var todo = S.events.filter(function (e) { return e.kind === 'task' && statusOf(e) === 'todo'; }).length;
    dom.boardBadge.textContent = todo;
    dom.boardBadge.hidden = todo === 0;

    var unread = Math.max(0, (S.chatTotal || 0) - (S.chatSeen || 0));
    dom.chatBadge.textContent = unread;
    dom.chatBadge.hidden = unread === 0 || S.tab === 'chat';
  }

  /* ───────────── 탭 ───────────── */
  function setTab(tab) {
    S.tab = tab;
    var board = tab === 'board';
    dom.tabBoard.classList.toggle('is-active', board);
    dom.tabBoard.setAttribute('aria-selected', board ? 'true' : 'false');
    dom.tabChat.classList.toggle('is-active', !board);
    dom.tabChat.setAttribute('aria-selected', board ? 'false' : 'true');
    dom.panelBoard.classList.toggle('is-on', board);
    dom.panelChat.classList.toggle('is-on', !board);
    dom.panelBoard.hidden = !board;
    dom.panelChat.hidden = board;
    if (!board) {
      S.chatSeen = S.chatTotal || 0;
      dom.chatList.scrollTop = dom.chatList.scrollHeight;
    }
    updateBadges();
  }

  /* ───────────── 쓰기 ───────────── */
  function eventsRef() { return S.roomRef.collection('events'); }

  function sendChat() {
    var text = dom.chatInput.value.trim();
    if (!text) { dom.chatInput.focus(); return; }
    dom.chatInput.value = '';
    autoGrow();
    eventsRef().add({
      kind: 'chat',
      text: text,
      role: S.role,
      uid: S.uid,
      createdAt: ts(),
      clientAt: Date.now()
    }).then(function () {
      S.chatSeen = (S.chatTotal || 0) + 1;
    }, function () {
      dom.chatInput.value = text;
      autoGrow();
      toast('보내지 못했어요. 연결을 확인해 주세요.');
    });
  }

  function addTask(title, detail, assignee) {
    title = String(title || '').trim();
    if (!title) { toast('작업 제목을 적어 주세요.'); return Promise.resolve(false); }
    return eventsRef().add({
      kind: 'task',
      title: title.slice(0, 120),
      detail: String(detail || '').trim().slice(0, 2000),
      assignee: ASSIGN_LABEL[assignee] ? assignee : 'both',
      status: 'todo',
      result: '',
      role: S.role,
      uid: S.uid,
      createdAt: ts(),
      clientAt: Date.now()
    }).then(function () { return true; }, function () {
      toast('작업을 올리지 못했어요. 연결을 확인해 주세요.');
      return false;
    });
  }

  function setTask(id, patch, okMsg) {
    var p = Object.assign({}, patch, { updatedAt: ts(), updatedRole: S.role, updatedBy: S.uid });
    return eventsRef().doc(id).update(p).then(function () {
      if (okMsg) toast(okMsg);
      return true;
    }, function () {
      toast('저장하지 못했어요. 연결을 확인해 주세요.');
      return false;
    });
  }

  function deleteTask(id) {
    return eventsRef().doc(id).delete().then(function () {
      toast('작업을 지웠어요');
    }, function () {
      toast('지우지 못했어요. 연결을 확인해 주세요.');
    });
  }

  /* ───────────── 초대 시트 ───────────── */
  function baseUrl() {
    return location.origin + location.pathname;
  }

  function inviteUrl(role) {
    return baseUrl() + '?code=' + encodeURIComponent(S.code) + '&role=' + role;
  }

  function noteFor(role) {
    var who = ROLE[role] ? ROLE[role].name : '함께';
    return [
      '[AI 작업방 안내]',
      '우영화 · 닷츠 · 피클이 함께 쓰는 작업방이에요.',
      '주소: ' + inviteUrl(role),
      '역할: ' + who,
      '',
      '1) 위 주소를 열면 작업방에 바로 들어갑니다.',
      '2) [작업 보드]에서 지시를 확인하고, 맡은 작업의 담당을 누른 뒤 [진행중] → [완료]로 바꿔 주세요.',
      '3) 결과는 카드의 [결과·메모]에 적고, 물어볼 것은 [대화방]에 남겨 주세요.',
      '4) 새 지시가 필요하면 대화방에 물어보면 됩니다.'
    ].join('\n');
  }

  function fillSheet() {
    Array.prototype.forEach.call(document.querySelectorAll('.invite-row'), function (row) {
      var role = row.getAttribute('data-invite');
      var codeEl = row.querySelector('.invite-url');
      codeEl.textContent = inviteUrl(role);
    });
    dom.inviteNote.value = noteFor(S.role === 'user' ? 'dots' : S.role);
  }

  function openSheet() {
    fillSheet();
    dom.sheetWrap.hidden = false;
    document.body.classList.add('sheet-open');
  }

  function closeSheet() {
    dom.sheetWrap.hidden = true;
    document.body.classList.remove('sheet-open');
  }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'readonly');
      ta.className = 'copy-probe';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? (okMsg || '복사했어요') : '복사하지 못했어요. 길게 눌러 복사해 주세요.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast(okMsg || '복사했어요');
      }, fallback);
    } else {
      fallback();
    }
  }

  /* ───────────── 토스트 ───────────── */
  var toastTimer = null;
  function toast(msg) {
    dom.toast.textContent = msg;
    dom.toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { dom.toast.hidden = true; }, 2400);
  }

  /* ───────────── 입력 자동 높이 ───────────── */
  function autoGrow() {
    var ta = dom.chatInput;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 132) + 'px';
  }

  /* ───────────── 이벤트 ───────────── */
  function bind() {
    /* 입장 화면 */
    dom.entryForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      doEnter(dom.codeInput.value, S.pendingRole);
    });

    dom.rolePick.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-role]');
      if (!btn) return;
      var role = btn.getAttribute('data-role');
      if (!ROLE[role]) return;
      S.pendingRole = role;
      Array.prototype.forEach.call(dom.rolePick.querySelectorAll('button[data-role]'), function (b) {
        var on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    });

    dom.diceBtn.addEventListener('click', function () {
      dom.codeInput.value = makeCode();
      dom.codeInput.focus();
      dom.codeInput.select();
    });

    /* 헤더 */
    dom.roleSwitch.addEventListener('change', function () {
      var role = dom.roleSwitch.value;
      if (!ROLE[role]) return;
      S.role = role;
      S.pendingRole = role;
      saveStore();
      markRole(true);
      renderBoard();
      renderChat();
      renderHeader();
      toast(ROLE[role].name + '(으)로 말합니다');
    });

    dom.tabBoard.addEventListener('click', function () { setTab('board'); });
    dom.tabChat.addEventListener('click', function () { setTab('chat'); });

    dom.inviteBtn.addEventListener('click', function () {
      copyText(inviteUrl('user'), '초대 링크를 복사했어요 · 역할별 링크는 ⋯');
    });

    dom.menuBtn.addEventListener('click', openSheet);
    dom.sheetClose.addEventListener('click', closeSheet);
    dom.sheetBg.addEventListener('click', closeSheet);
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !dom.sheetWrap.hidden) closeSheet();
    });

    dom.sheetWrap.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-copy]');
      if (!btn) return;
      var row = btn.closest('.invite-row');
      var url = row.querySelector('.invite-url').textContent;
      copyText(url, '초대 링크를 복사했어요');
    });

    dom.copyNoteBtn.addEventListener('click', function () {
      copyText(dom.inviteNote.value, '안내문을 복사했어요');
    });

    dom.copyCodeBtn.addEventListener('click', function () {
      copyText(S.code, '방 코드를 복사했어요');
    });

    dom.leaveBtn.addEventListener('click', function () {
      if (!confirm('이 기기에서 방을 나갈까요?\n다시 들어오면 같은 방으로 들어옵니다.')) return;
      clearStore();
      closeSheet();
      S.code = '';
      S.room = null;
      S.events = [];
      S.roomRef = null;
      showEntry('');
      toast('방에서 나왔어요');
    });

    /* 작업 보드 */
    dom.taskForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var title = dom.taskTitle.value.trim();
      if (!title) { dom.taskTitle.focus(); return; }
      var detail = dom.taskDetail.value;
      var assignee = dom.taskAssignee.value;
      dom.taskSubmit.disabled = true;
      addTask(title, detail, assignee).then(function (ok) {
        dom.taskSubmit.disabled = false;
        if (!ok) return;
        dom.taskTitle.value = '';
        dom.taskDetail.value = '';
        dom.taskAssignee.value = 'both';
        toast('작업을 올렸어요');
      });
    });

    dom.filters.addEventListener('click', function (ev) {
      var chip = ev.target.closest('.chip');
      if (!chip) return;
      S.filter = chip.getAttribute('data-filter') || 'all';
      renderBoard();
    });

    dom.cardList.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-act]');
      if (!btn) return;
      var card = btn.closest('.card');
      if (!card) return;
      var id = card.getAttribute('data-id');
      var act = btn.getAttribute('data-act');

      if (act === 'assign') {
        setTask(id, { assignee: btn.getAttribute('data-to') }, null);
        return;
      }
      if (act === 'status') {
        var to = btn.getAttribute('data-to');
        setTask(id, { status: to }, to === 'done' ? '완료로 표시했어요' : (to === 'doing' ? '진행중으로 바꿨어요' : '대기로 되돌렸어요'));
        return;
      }
      if (act === 'memo') {
        var ta = card.querySelector('textarea[data-memo]');
        var text = ta ? ta.value.trim() : '';
        setTask(id, { result: text }, text ? '메모를 저장했어요' : '메모를 비웠어요').then(function (ok) {
          if (ok) delete S.drafts[id];
        });
        return;
      }
      if (act === 'del') {
        if (!confirm('이 작업을 보드에서 지울까요?')) return;
        deleteTask(id);
      }
    });

    dom.cardList.addEventListener('input', function (ev) {
      var ta = ev.target;
      if (ta && ta.getAttribute && ta.getAttribute('data-memo')) {
        S.drafts[ta.getAttribute('data-memo')] = ta.value;
      }
    });

    dom.cardList.addEventListener('toggle', function (ev) {
      var d = ev.target;
      if (!d || d.tagName !== 'DETAILS' || !d.classList.contains('memo')) return;
      var id = d.getAttribute('data-id');
      if (d.open) S.openMemos[id] = true;
      else { delete S.openMemos[id]; delete S.drafts[id]; }
    }, true);

    /* 대화방 */
    dom.sendBtn.addEventListener('click', sendChat);

    dom.chatInput.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter') return;
      if (ev.shiftKey || ev.isComposing || ev.keyCode === 229) return;
      ev.preventDefault();
      sendChat();
    });

    dom.chatInput.addEventListener('input', function () {
      autoGrow();
      updateBadges();
    });

    dom.toTaskBtn.addEventListener('click', function () {
      var text = dom.chatInput.value.trim();
      if (!text) {
        dom.chatInput.focus();
        toast('작업으로 올릴 내용을 먼저 적어 주세요.');
        return;
      }
      var lines = text.split('\n');
      var title = (lines[0] || '').slice(0, 120) || text.slice(0, 120);
      var detail = (lines.length > 1) ? text : '';
      addTask(title, detail, 'both').then(function (ok) {
        if (!ok) return;
        dom.chatInput.value = '';
        autoGrow();
        setTab('board');
        toast('작업 보드에 올렸어요 — 담당을 골라 주세요');
      });
    });

    /* 연결 상태 */
    window.addEventListener('online', function () {
      if (!S.roomRef) return;
      setStatus('connecting', '다시 연결하는 중…');
      S.roomRef.get().catch(function () { /* 무시 */ });
    });
    window.addEventListener('offline', function () {
      setStatus('offline', '오프라인 · 다시 연결되면 이어집니다');
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && S.roomRef) markRole(false);
    });
  }

  /* ───────────── 시작 ───────────── */
  function doEnter(code, role) {
    var clean = normalizeCode(code);
    if (!clean) { entryError('방 코드를 입력해 주세요.'); return; }
    if (clean.length < 3) { entryError('코드는 3자 이상으로 정해 주세요.'); return; }
    hideEntryError();
    setEntryBusy(true);

    S.code = clean;
    S.role = ROLE[role] ? role : 'user';
    S.pendingRole = S.role;
    S.roomId = roomIdForCode(clean);
    S.events = [];
    S.room = null;
    S.filter = 'all';
    S.firstSnapshot = true;
    S.chatSeen = 0;

    showApp();
    dom.codeChip.textContent = clean;
    dom.cardList.innerHTML = '';
    dom.chatList.innerHTML = '';
    dom.boardEmpty.hidden = true;
    dom.chatEmpty.hidden = true;
    setTab('board');

    connect().then(function () {
      setEntryBusy(false);
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : '방에 들어가지 못했어요.';
      if (err && err.code === 'auth/operation-not-allowed') {
        msg = '기기 인증(익명 로그인)이 꺼져 있어요. 잠시 뒤 다시 시도해 주세요.';
      } else if (err && err.code === 'auth/network-request-failed') {
        msg = '인터넷 연결을 확인해 주세요.';
      } else if (err && err.code === 'unavailable') {
        msg = '서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
      }
      showEntry(msg);
    });
  }

  function boot() {
    dom = {
      entry: byId('entry'),
      entryForm: byId('entryForm'),
      codeInput: byId('codeInput'),
      diceBtn: byId('diceBtn'),
      codeHint: byId('codeHint'),
      rolePick: byId('rolePick'),
      enterBtn: byId('enterBtn'),
      entryError: byId('entryError'),
      app: byId('app'),
      codeChip: byId('codeChip'),
      menuBtn: byId('menuBtn'),
      inviteBtn: byId('inviteBtn'),
      status: byId('status'),
      statusText: byId('statusText'),
      memberCount: byId('memberCount'),
      roleSwitch: byId('roleSwitch'),
      people: byId('people'),
      tabBoard: byId('tabBoard'),
      tabChat: byId('tabChat'),
      boardBadge: byId('boardBadge'),
      chatBadge: byId('chatBadge'),
      panelBoard: byId('panelBoard'),
      panelChat: byId('panelChat'),
      taskForm: byId('taskForm'),
      taskTitle: byId('taskTitle'),
      taskDetail: byId('taskDetail'),
      taskAssignee: byId('taskAssignee'),
      taskSubmit: byId('taskSubmit'),
      filters: byId('filters'),
      fAll: byId('fAll'),
      fTodo: byId('fTodo'),
      fDoing: byId('fDoing'),
      fDone: byId('fDone'),
      cardList: byId('cardList'),
      boardEmpty: byId('boardEmpty'),
      chatList: byId('chatList'),
      chatEmpty: byId('chatEmpty'),
      chatInput: byId('chatInput'),
      sendBtn: byId('sendBtn'),
      toTaskBtn: byId('toTaskBtn'),
      sheetWrap: byId('sheetWrap'),
      sheetBg: byId('sheetBg'),
      sheetClose: byId('sheetClose'),
      inviteNote: byId('inviteNote'),
      copyNoteBtn: byId('copyNoteBtn'),
      copyCodeBtn: byId('copyCodeBtn'),
      leaveBtn: byId('leaveBtn'),
      toast: byId('toast')
    };

    bind();

    var params = new URLSearchParams(location.search);
    var saved = loadStore();
    var urlCode = normalizeCode(params.get('code') || '');
    var urlRole = params.get('role') || '';
    var code = urlCode || (saved ? saved.code : '');
    var role = ROLE[urlRole] ? urlRole : (saved && ROLE[saved.role] ? saved.role : 'user');

    S.pendingRole = role;
    Array.prototype.forEach.call(dom.rolePick.querySelectorAll('button[data-role]'), function (b) {
      var on = b.getAttribute('data-role') === role;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });

    dom.codeInput.value = code || makeCode();
    if (code) dom.codeHint.textContent = '저장된 방 코드예요. 그대로 입장하면 이어서 들어갑니다.';

    if (code) {
      doEnter(code, role);
    } else {
      showEntry('');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
