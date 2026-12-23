/* ➕ 추가 캘린더 — 가족 달력과 별도로 관리하는 모임·일정 캘린더의 화면·동작
   - 상단 탭 [＋ 추가] → 새 캘린더 만들기 / 초대 코드로 참여
   - 가족 달력(app.js)과 저장 방이 달라 데이터가 섞이지 않습니다.
   - 이 기기에서 추가·참여한 캘린더 목록은 localStorage 에, 일정은 Firestore 방에 저장합니다.
*/
(function () {
  'use strict';

  var LIST_KEY = 'family-calendar.custom.list.v1';
  var LAST_KEY = 'family-calendar.custom.last.v1';
  var ME_KEY = 'family-calendar.custom.me.v1';
  var MODE_KEY = 'family-calendar.mode.v1';
  var ICONS = ['📅', '💼', '⚽', '🎓', '✈️', '🏠', '🎯', '🎵', '🍽️', '🚗', '🐶'];
  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  var S = {
    active: false,
    code: '',
    connectedCode: '',
    connected: false,
    connecting: false,
    exists: true,
    name: '',
    icon: '📅',
    pinHash: '',
    events: [],
    year: 0,
    month: 0,
    selected: '',
    editingId: null,
    newIcon: '📅',
    setIcon: '📅',
    found: null,
    foundCode: '',
    lastStatus: { kind: 'pending', text: '' }
  };

  var el = {};
  var toastTimer = null;
  var pasteUI = null;

  function $(id) { return document.getElementById(id); }
  function val(id) { var n = $(id); return n ? String(n.value == null ? '' : n.value) : ''; }
  function num(id) { return Math.max(0, Math.round(Number(String(val(id)).replace(/[^0-9]/g, '')) || 0)); }

  /* ---------------- 저장소 ---------------- */
  function ls(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
  function lsSet(key, v) {
    try { if (v) localStorage.setItem(key, v); else localStorage.removeItem(key); } catch (e) { /* 무시 */ }
  }

  function cleanEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var code = String(raw.code || '').trim();
    if (!code) return null;
    return {
      code: code,
      name: String(raw.name || '').slice(0, 16) || '내 캘린더',
      icon: String(raw.icon || '📅').slice(0, 8),
      owner: raw.owner === true
    };
  }

  function readList() {
    var raw;
    try { raw = JSON.parse(ls(LIST_KEY) || '[]'); } catch (e) { return []; }
    if (!Array.isArray(raw)) return [];
    var out = [];
    raw.forEach(function (r) {
      var e = cleanEntry(r);
      if (e && !out.some(function (x) { return x.code === e.code; })) out.push(e);
    });
    return out;
  }

  function writeList(list) {
    try { localStorage.setItem(LIST_KEY, JSON.stringify(list || [])); } catch (e) { /* 무시 */ }
  }

  function entryOf(code) {
    var c = String(code || '');
    var list = readList();
    for (var i = 0; i < list.length; i++) if (list[i].code === c) return list[i];
    return null;
  }

  /* 목록에 넣거나 고칩니다. owner(이 기기에서 만든 캘린더) 표시는 덮어쓰지 않습니다. */
  function upsertEntry(patch) {
    if (!patch || !patch.code) return readList();
    var list = readList();
    var idx = -1, i;
    for (i = 0; i < list.length; i++) if (list[i].code === patch.code) { idx = i; break; }
    if (idx >= 0) {
      var cur = list[idx];
      list[idx] = {
        code: cur.code,
        name: patch.name || cur.name,
        icon: patch.icon || cur.icon,
        owner: patch.owner === true ? true : cur.owner
      };
    } else {
      list.push(cleanEntry(patch));
    }
    writeList(list);
    return list;
  }

  function dropEntry(code) {
    writeList(readList().filter(function (e) { return e.code !== code; }));
    var map = readMe();
    delete map[code];
    writeMe(map);
    if (ls(LAST_KEY) === code) lsSet(LAST_KEY, '');
  }

  function readMe() {
    try {
      var m = JSON.parse(ls(ME_KEY) || '{}');
      return (m && typeof m === 'object') ? m : {};
    } catch (e) { return {}; }
  }
  function writeMe(map) {
    try { localStorage.setItem(ME_KEY, JSON.stringify(map || {})); } catch (e) { /* 무시 */ }
  }
  function meOf(code) {
    var map = readMe();
    var v = map[String(code || '')];
    return (v && typeof v === 'object') ? v : {};
  }
  function setMe(code, patch) {
    var map = readMe();
    var cur = (map[code] && typeof map[code] === 'object') ? map[code] : {};
    var next = {};
    Object.keys(cur).forEach(function (k) { next[k] = cur[k]; });
    Object.keys(patch || {}).forEach(function (k) {
      if (patch[k] === undefined) return;
      next[k] = patch[k];
    });
    map[code] = next;
    writeMe(map);
    return next;
  }
  function myName() { return String(meOf(S.code).name || ''); }
  function isManager() { return meOf(S.code).mgr === true; }

  /* ---------------- 날짜·시간 도우미 ---------------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function iso(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }
  function isoOfDate(d) { return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); }
  function parseISO(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return null;
    var p = String(s).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function todayISO() { return isoOfDate(new Date()); }
  function addDaysISO(base, n) {
    var d = parseISO(base);
    if (!d) return base;
    d.setDate(d.getDate() + n);
    return isoOfDate(d);
  }
  function dayDiff(a, b) {
    var d1 = parseISO(a), d2 = parseISO(b);
    if (!d1 || !d2) return 0;
    return Math.round((d2 - d1) / 86400000);
  }
  function fmtMD(dateISO) {
    var d = parseISO(dateISO);
    if (!d) return dateISO;
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }
  function nowHM() {
    var d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function hmToMin(hm) {
    if (!/^\d{2}:\d{2}$/.test(String(hm || ''))) return null;
    var p = String(hm).split(':');
    return Number(p[0]) * 60 + Number(p[1]);
  }

  /* ---------------- 안내·토스트 ---------------- */
  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2400);
  }

  function setNote(text, kind) {
    S.lastStatus = { kind: kind || 'pending', text: text || '' };
    if (!S.active) return;
    if (el.note) el.note.textContent = text || '';
    var bar = $('appBarNote');
    if (bar) bar.textContent = text || '';
    var pill = $('statusPill');
    if (pill) {
      var label = (kind === 'online') ? '공유 중' : (kind === 'offline') ? '오프라인' : (kind === 'error') ? '확인 필요' : '연결 중';
      pill.textContent = label;
      pill.className = 'app-bar__status app-bar__status--' + (kind === 'online' ? 'online' : (kind === 'offline' ? 'offline' : (kind === 'error' ? 'error' : 'pending')));
    }
  }

  function err(id, msg) {
    var n = $(id);
    if (!n) return;
    n.textContent = msg || '';
    n.hidden = !msg;
  }
  function hideErr(id) { err(id, ''); }

  function hintOf(e) {
    if (!e) return '알 수 없는 오류가 났어요';
    if (e.code === 'permission-denied') return '이 캘린더에 쓸 권한이 없어요. 초대 코드를 확인해 주세요.';
    if (e.code === 'unavailable') return '인터넷 연결을 확인해 주세요.';
    if (e.message === 'firebase-sdk-missing') return '공유 모듈을 불러오지 못했어요.';
    if (e.message === 'empty-code') return '초대 코드를 넣어 주세요.';
    if (e.message === 'empty-name') return '캘린더 이름을 넣어 주세요.';
    if (e.message === 'code-taken') return '같은 코드의 캘린더가 이미 있어요. 다시 시도해 주세요.';
    if (e.code) return e.code;
    return e.message || '알 수 없는 오류가 났어요';
  }

  /* ---------------- 탭 ---------------- */
  function renderTabs() {
    var wrap = $('calTabs');
    if (!wrap) return;
    wrap.innerHTML = '';
    readList().forEach(function (e) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mode-tab mode-tab--custom';
      b.setAttribute('data-code', e.code);
      b.textContent = e.icon + ' ' + e.name;
      b.title = e.name;
      if (S.active && S.code === e.code) b.classList.add('is-active');
      b.addEventListener('click', function () {
        /* 이미 이 캘린더 화면이면 그대로 */
        if (S.active && S.code === e.code) return;
        enter(e.code);
      });
      wrap.appendChild(b);
    });
    var tabs = $('modeTabs');
    if (tabs) tabs.hidden = false;
    var add = $('tabAddCal');
    if (add) add.hidden = false;
  }

  function paintTabs() {
    var wrap = $('calTabs');
    if (!wrap) return;
    Array.prototype.forEach.call(wrap.children, function (b) {
      b.classList.toggle('is-active', !!(S.active && b.getAttribute('data-code') === S.code));
    });
    if (S.active) {
      var famTab = $('tabFamily');
      if (famTab) famTab.classList.remove('is-active');
    }
  }

  /* ---------------- 화면 전환 ---------------- */
  function closeOtherModals() {
    ['profileModal', 'adminModal', 'roomModal', 'entryModal', 'detailModal', 'approveModal', 'daySheetModal',
      'familyBlockedModal'].forEach(function (id) {
      var m = $(id);
      if (m) m.hidden = true;
    });
  }

  function deactivateOthers() {
    closeOtherModals();
  }

  function activateView() {
    S.active = true;
    document.body.classList.add('custom-mode');
    ['familyView', 'familySubRow', 'addBtn'].forEach(function (id) {
      var n = $(id);
      if (n) n.hidden = true;
    });
    if (el.view) el.view.hidden = false;
    if (el.addBtn) el.addBtn.hidden = false;
    if ($('appTitle')) $('appTitle').textContent = S.icon + ' ' + S.name;
    paintTabs();
  }

  function leave() {
    if (!S.active) return;
    S.active = false;
    document.body.classList.remove('custom-mode');
    if (el.view) el.view.hidden = true;
    if (el.addBtn) el.addBtn.hidden = true;
    /* 가족 화면을 다시 보여 줍니다(추가 캘린더 화면에서 돌아올 때). */
    ['familyView', 'familySubRow', 'addBtn'].forEach(function (id) {
      var n = $(id);
      if (n) n.hidden = false;
    });
    var famTab = $('tabFamily');
    if (famTab) famTab.classList.add('is-active');
    if ($('appTitle')) $('appTitle').textContent = '📅 우리 가족 달력';
    closeModals();
    paintTabs();
    /* 가족 화면으로 돌아갈 때 상단 상태 문구를 그 화면 것으로 되돌립니다. */
    if (window.FamilyCalendar && typeof window.FamilyCalendar.paintStatus === 'function') {
      try { window.FamilyCalendar.paintStatus(); } catch (e) { /* 무시 */ }
    }
  }

  function closeModals() {
    ['calAddModal', 'calSettingsModal', 'calEventModal'].forEach(function (id) {
      var m = $(id);
      if (m) m.hidden = true;
    });
  }

  /* ---------------- 연결 ---------------- */
  function enter(code) {
    if (!window.ExtraCloud) { toast('공유 모듈을 불러오지 못했어요'); return; }
    var clean = ExtraCloud.normalizeCode(code);
    var entry = entryOf(clean);
    if (!entry) { openJoin(clean); return; }

    deactivateOthers();
    S.code = clean;
    S.name = entry.name;
    S.icon = entry.icon;
    S.selected = todayISO();
    S.year = new Date().getFullYear();
    S.month = new Date().getMonth();
    S.events = [];
    activateView();
    renderHeader();
    renderBody();
    lsSet(LAST_KEY, clean);
    lsSet(MODE_KEY, 'family');
    connect(clean);
  }

  function connect(code) {
    S.connecting = true;
    S.connectedCode = code;
    ExtraCloud.start(code, {
      onRoom: function (info) { applyRoom(info); },
      onRoomError: function (e) { setNote(hintOf(e), 'error'); },
      onEvents: function (list) {
        S.events = Array.isArray(list) ? list : [];
        S.connected = true;
        S.connecting = false;
        if (S.active && S.code === code) renderBody();
      },
      onStatus: function (st) { setNote(st.text, st.kind); }
    }).then(function (res) {
      if (res && res.exists === false) {
        setNote('이 캘린더 방을 찾을 수 없어요. 초대 코드를 확인해 주세요.', 'error');
      } else if (res && res.denied) {
        setNote('이 캘린더에 들어갈 수 없어요 · 초대 코드를 확인해 주세요', 'error');
      }
    }).catch(function (e) {
      S.connecting = false;
      S.connected = false;
      setNote(hintOf(e), 'error');
    });
  }

  function applyRoom(info) {
    if (!info || !info.exists) {
      S.exists = false;
      setNote('캘린더 방을 찾을 수 없어요. 초대 코드를 확인해 주세요.', 'error');
      return;
    }
    S.exists = true;
    S.name = info.name || S.name;
    S.icon = info.icon || S.icon;
    S.pinHash = info.pinHash || '';
    upsertEntry({ code: S.code, name: S.name, icon: S.icon });
    renderTabs();
    if (S.active) {
      renderHeader();
      renderBody();
      if ($('appTitle')) $('appTitle').textContent = S.icon + ' ' + S.name;
    }
  }

  function renderHeader() {
    if (el.icon) el.icon.textContent = S.icon;
    if (el.name) el.name.textContent = S.name;
    if (el.meta) {
      var role = isManager() ? '관리자' : '구성원';
      el.meta.textContent = '📅 모임·일반형' + ' · ' + role;
    }
    if (el.note) el.note.textContent = S.lastStatus.text || '연결 중…';
    if (el.addBtn) el.addBtn.textContent = '＋ 일정 추가';
  }

  /* ---------------- 공통 조회 ---------------- */
  function eventsOf(dateISO) {
    return S.events.filter(function (e) { return e.date === dateISO; });
  }
  function byTime(a, b) {
    var x = hmToMin(a.time), y = hmToMin(b.time);
    if (x === null) x = -1;
    if (y === null) y = -1;
    if (x !== y) return x - y;
    return String(a.title).localeCompare(String(b.title));
  }
  function dateEventsForRange(fromISO, toISO) {
    return S.events.filter(function (e) {
      return e.date >= fromISO && e.date <= toISO;
    }).sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return byTime(a, b);
    });
  }

  /* ---------------- 본문 ---------------- */
  function renderBody() {
    if (!S.active) return;
    var g = $('calvGeneral');
    if (g) g.hidden = false;
    renderGeneral();
  }

  function chipRow(color, text, time) {
    var row = document.createElement('span');
    row.className = 'day__ev';
    var bar = document.createElement('i');
    bar.style.background = color || '#94a3b8';
    row.appendChild(bar);
    var tx = document.createElement('span');
    tx.className = 'day__ev-t';
    tx.textContent = text;
    row.appendChild(tx);
    if (time) {
      var tm = document.createElement('span');
      tm.className = 'day__ev-h';
      tm.textContent = time;
      row.appendChild(tm);
    }
    return row;
  }

  function buildMonthGrid(gridId, titleId, subId) {
    var grid = $(gridId);
    if (!grid) return;
    var y = S.year, m = S.month;
    if ($(titleId)) $(titleId).textContent = y + '년 ' + (m + 1) + '월';
    if ($(subId)) {
      var me = S.events.filter(function (e) {
        var d = parseISO(e.date);
        return d && d.getFullYear() === y && d.getMonth() === m;
      });
      $(subId).textContent = me.length ? '일정 ' + me.length + '건' : '';
    }

    var first = new Date(y, m, 1);
    var total = new Date(y, m + 1, 0).getDate();
    var weeks = Math.ceil((first.getDay() + total) / 7);
    var start = new Date(y, m, 1 - first.getDay());
    var today = todayISO();

    grid.innerHTML = '';
    for (var i = 0; i < weeks * 7; i++) {
      var dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var dateISO = isoOfDate(dt);
      var inMonth = dt.getMonth() === m;
      var wd = dt.getDay();
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'day'
        + (inMonth ? '' : ' day--out')
        + (wd === 0 ? ' day--sun' : '')
        + (wd === 6 ? ' day--sat' : '')
        + (dateISO === today ? ' day--today' : '')
        + (dateISO === S.selected ? ' day--selected' : '');
      cell.setAttribute('data-date', dateISO);

      var numEl = document.createElement('span');
      numEl.className = 'day__num';
      numEl.textContent = String(dt.getDate());
      cell.appendChild(numEl);

      var chips = [];
      eventsOf(dateISO).sort(byTime).forEach(function (e) {
        chips.push({ color: '#4f46e5', text: e.title, time: '' });
      });
      if (chips.length) {
        var box = document.createElement('span');
        box.className = 'day__evs';
        chips.slice(0, 2).forEach(function (c) { box.appendChild(chipRow(c.color, c.text, c.time)); });
        if (chips.length > 2) {
          var more = document.createElement('span');
          more.className = 'day__more';
          more.textContent = '+' + (chips.length - 2);
          box.appendChild(more);
        }
        cell.appendChild(box);
      }

      (function (target, inM) {
        cell.addEventListener('click', function () {
          if (!inM) {
            var d2 = parseISO(target);
            if (d2) { S.year = d2.getFullYear(); S.month = d2.getMonth(); }
          }
          S.selected = target;
          renderBody();
        });
      })(dateISO, inMonth);

      grid.appendChild(cell);
    }
  }

  /* ---------------- 일반형 ---------------- */
  function renderGeneral() {
    buildMonthGrid('calvGrid', 'calvCalTitle', 'calvCalSub');
    renderDayCard();
    renderUpcoming();
  }

  function renderDayCard() {
    var box = $('calvDayCard');
    if (!box) return;
    var d = parseISO(S.selected) || new Date();
    var list = eventsOf(S.selected).sort(byTime);
    box.innerHTML = '';

    var head = document.createElement('div');
    head.className = 'card-head';
    var h = document.createElement('h2');
    h.textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WEEKDAYS[d.getDay()] + '요일';
    head.appendChild(h);
    var hint = document.createElement('span');
    hint.className = 'card-head__hint';
    hint.textContent = list.length ? '일정 ' + list.length + '건' : '일정 없음';
    head.appendChild(hint);
    box.appendChild(head);

    if (!list.length) {
      var empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = '이 날은 일정이 없어요. 아래 [＋ 일정 추가]로 넣어 보세요.';
      box.appendChild(empty);
    } else {
      var ul = document.createElement('ul');
      ul.className = 'sheet-events';
      list.forEach(function (ev) {
        var li = document.createElement('li');
        li.className = 'sheet-item';
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'sheet-row';
        row.style.setProperty('--cat', '#4f46e5');
        if (ev.time) {
          var tm = document.createElement('span');
          tm.className = 'sheet-row__time';
          tm.textContent = ev.time;
          row.appendChild(tm);
        }
        var tt = document.createElement('span');
        tt.className = 'sheet-row__title';
        tt.textContent = ev.title;
        row.appendChild(tt);
        if (ev.by) {
          var bd = document.createElement('span');
          bd.className = 'sheet-row__more';
          bd.textContent = ev.by;
          row.appendChild(bd);
        }
        var chev = document.createElement('span');
        chev.className = 'sheet-row__chev';
        chev.textContent = '›';
        row.appendChild(chev);
        row.addEventListener('click', function () { openEvent(ev); });
        li.appendChild(row);
        if (ev.memo) {
          var memo = document.createElement('p');
          memo.className = 'cal-row-memo';
          memo.textContent = ev.memo;
          li.appendChild(memo);
        }
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }

    var acts = document.createElement('div');
    acts.className = 'cal-row-actions';
    var add = document.createElement('button');
    add.type = 'button';
    add.className = 'btn-primary btn-small';
    add.textContent = '＋ 이 날 일정';
    add.addEventListener('click', function () { openEvent(null, S.selected); });
    acts.appendChild(add);
    box.appendChild(acts);
  }

  function ddayLabel(dateISO) {
    var n = dayDiff(todayISO(), dateISO);
    if (n === 0) return '오늘';
    if (n === 1) return '내일';
    return 'D-' + n;
  }

  function renderUpcoming() {
    var ul = $('calvUpcoming');
    if (!ul) return;
    var from = todayISO();
    var list = dateEventsForRange(from, addDaysISO(from, 60)).slice(0, 6);
    ul.innerHTML = '';
    if (!list.length) {
      var li0 = document.createElement('li');
      li0.className = 'empty';
      li0.textContent = '앞으로 2달 동안 잡힌 일정이 없어요.';
      ul.appendChild(li0);
      return;
    }
    list.forEach(function (ev) {
      var n = dayDiff(from, ev.date);
      var li = document.createElement('li');
      li.className = 'dday';
      var badge = document.createElement('span');
      badge.className = 'dday__badge' + (n === 0 ? ' is-today' : (n <= 3 ? ' is-soon' : ''));
      badge.textContent = ddayLabel(ev.date);
      li.appendChild(badge);
      var body = document.createElement('div');
      body.className = 'dday__body';
      var title = document.createElement('div');
      title.className = 'dday__title';
      title.textContent = ev.title;
      body.appendChild(title);
      var meta = document.createElement('div');
      meta.className = 'dday__meta';
      meta.textContent = fmtMD(ev.date) + ' (' + WEEKDAYS[(parseISO(ev.date) || new Date()).getDay()] + ')' + (ev.time ? ' · ' + ev.time : '');
      body.appendChild(meta);
      li.appendChild(body);
      li.addEventListener('click', function () { openEvent(ev); });
      ul.appendChild(li);
    });
  }

  /* ---------------- 일정 모달 (일반형) ---------------- */
  function canEditEvent(ev) {
    if (!ev) return true;
    if (isManager()) return true;
    var mine = myName();
    return !!mine && ev.by === mine;
  }

  function openEvent(ev, presetDate) {
    S.editingId = ev ? ev.id : null;
    var ro = ev ? !canEditEvent(ev) : false;
    resetPasteBox();
    if ($('calEvTitle')) $('calEvTitle').textContent = ev ? '일정 수정' : '일정 추가';
    if ($('calEvTitleInput')) $('calEvTitleInput').value = ev ? ev.title : '';
    if ($('calEvDate')) $('calEvDate').value = ev ? ev.date : (presetDate || S.selected || todayISO());
    if ($('calEvTime')) $('calEvTime').value = ev && ev.time ? ev.time : '';
    if ($('calEvMemo')) $('calEvMemo').value = ev ? ev.memo : '';
    ['calEvTitleInput', 'calEvDate', 'calEvTime', 'calEvMemo'].forEach(function (id) {
      var n = $(id);
      if (n) n.disabled = ro;
    });
    if ($('calEvSave')) $('calEvSave').hidden = ro;
    if ($('calEvDelete')) $('calEvDelete').hidden = !ev || ro;
    if (ro) err('calEvError', '다른 사람이 넣은 일정이라 볼 수만 있어요.');
    else hideErr('calEvError');
    if ($('calEventModal')) $('calEventModal').hidden = false;
  }

  /* ---------------- 문자·카톡 붙여넣기 (일반형) ---------------- */
  function resetPasteBox() {
    var area = $('calPasteArea');
    if (area) area.value = '';
    var st = $('calPasteStatus');
    if (st) { st.hidden = true; st.textContent = ''; st.classList.remove('paste-status--warn'); }
    var cands = $('calPasteCands');
    if (cands) { cands.hidden = true; cands.innerHTML = ''; }
    if (pasteUI) pasteUI.close();
  }

  function renderPasteCands(parsed) {
    var wrap = $('calPasteCands');
    if (!wrap) return;
    wrap.innerHTML = '';
    var list = (parsed && parsed.candidates) || [];
    if (list.length < 2) { wrap.hidden = true; return; }
    wrap.hidden = false;
    list.forEach(function (cand) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'paste-cand' + (cand.date === parsed.date ? ' is-on' : '');
      b.textContent = fmtMD(cand.date) + (cand.hasTime ? ' ' + cand.time : '');
      b.addEventListener('click', function () {
        if ($('calEvDate')) $('calEvDate').value = cand.date;
        if ($('calEvTime')) $('calEvTime').value = cand.hasTime ? cand.time : '';
        Array.prototype.forEach.call(wrap.children, function (x) { x.classList.remove('is-on'); });
        b.classList.add('is-on');
      });
      wrap.appendChild(b);
    });
  }

  function applyPastedEvent(parsed) {
    if (!parsed) return;
    /* 일반형 캘린더에는 담당 가족 칸이 없어 그 안내는 빼 줍니다. */
    parsed.notes = (parsed.notes || []).filter(function (n) { return n.indexOf('담당') === -1; });
    if (parsed.date && $('calEvDate')) $('calEvDate').value = parsed.date;
    if ($('calEvTime')) $('calEvTime').value = parsed.hasTime ? parsed.time : '';
    if (parsed.title && $('calEvTitleInput')) $('calEvTitleInput').value = parsed.title.slice(0, 80);
    if (parsed.memo && $('calEvMemo')) $('calEvMemo').value = parsed.memo.slice(0, 600);
    renderPasteCands(parsed);
    var st = $('calPasteStatus');
    if (st) st.classList.toggle('paste-status--warn', !parsed.date);
  }

  function saveEventForm() {
    if (!window.ExtraCloud) return;
    var title = val('calEvTitleInput').trim();
    var date = val('calEvDate');
    if (!title) { err('calEvError', '제목을 넣어 주세요.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { err('calEvError', '날짜를 골라 주세요.'); return; }
    hideErr('calEvError');
    var data = {
      kind: 'event',
      title: title,
      date: date,
      time: val('calEvTime') || null,
      memo: val('calEvMemo'),
      by: myName() || '구성원'
    };
    ExtraCloud.saveEvent(S.editingId, data).then(function () {
      if ($('calEventModal')) $('calEventModal').hidden = true;
      S.selected = date;
      var d = parseISO(date);
      if (d) { S.year = d.getFullYear(); S.month = d.getMonth(); }
      toast(S.editingId ? '일정을 고쳤어요' : '일정을 넣었어요');
    }, function (e) { err('calEvError', hintOf(e)); });
  }

  /* 🏥 국가 검진·예방접종 — 일반형 캘린더에서는 이 캘린더 일정으로 담습니다. */
  function openHealthSheet() {
    if (!window.FamilyHealth) { toast('잠시 뒤 다시 열어 주세요'); return; }
    window.FamilyHealth.open({
      members: [],
      today: todayISO(),
      onSave: saveHealthToCalendar,
      onSaved: function (n) {
        if ($('calEventModal')) $('calEventModal').hidden = true;
        toast(n + '건을 넣었어요');
      },
      onError: function (e) { return hintOf(e); }
    });
  }

  function saveHealthToCalendar(list) {
    if (!window.ExtraCloud) return Promise.reject(new Error('이 캘린더에 연결되지 않았어요. 잠시 후 다시 시도해 주세요.'));
    var rows = Array.isArray(list) ? list : [];
    if (!rows.length) return Promise.resolve({ count: 0 });
    var someone = myName() || '구성원';
    var seq = Promise.resolve(0);
    rows.forEach(function (it) {
      seq = seq.then(function (n) {
        return ExtraCloud.saveEvent(null, {
          kind: 'event',
          title: it.title,
          date: it.date,
          time: null,
          memo: it.memo,
          by: someone
        }).then(function () { return n + 1; });
      });
    });
    return seq.then(function (n) {
      var first = rows[0].date;
      S.selected = first;
      var d = parseISO(first);
      if (d) { S.year = d.getFullYear(); S.month = d.getMonth(); }
      return { count: n };
    });
  }

  function deleteEventForm() {
    if (!S.editingId || !window.ExtraCloud) return;
    if (!window.confirm('이 일정을 지울까요?')) return;
    ExtraCloud.deleteEvent(S.editingId).then(function () {
      if ($('calEventModal')) $('calEventModal').hidden = true;
      toast('일정을 지웠어요');
    }, function (e) { err('calEvError', hintOf(e)); });
  }

  /* ---------------- 캘린더 추가 모달 ---------------- */
  function paintPane(pane) {
    var seg = $('calAddSeg');
    if (seg) {
      Array.prototype.forEach.call(seg.children, function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-pane') === pane);
      });
    }
    if ($('calNewPane')) $('calNewPane').hidden = pane !== 'new';
    if ($('calJoinPane')) $('calJoinPane').hidden = pane !== 'join';
  }

  function renderIconPick(wrapId, current, onPick) {
    var wrap = $(wrapId);
    if (!wrap) return;
    wrap.innerHTML = '';
    ICONS.forEach(function (ic) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cal-icon-pick__btn' + (ic === current ? ' is-active' : '');
      b.textContent = ic;
      b.setAttribute('data-icon', ic);
      b.addEventListener('click', function () {
        onPick(ic);
        Array.prototype.forEach.call(wrap.children, function (c) {
          c.classList.toggle('is-active', c.getAttribute('data-icon') === ic);
        });
      });
      wrap.appendChild(b);
    });
  }

  function openAdd() {
    closeOtherModals();
    S.newIcon = '📅';
    S.found = null;
    S.foundCode = '';
    if ($('calNewName')) $('calNewName').value = '';
    if ($('calNewPin')) $('calNewPin').value = '';
    if ($('calNewMe')) $('calNewMe').value = myName() && S.active ? myName() : '';
    if ($('calJoinCode')) $('calJoinCode').value = '';
    if ($('calJoinMe')) $('calJoinMe').value = '';
    if ($('calFound')) { $('calFound').hidden = true; $('calFound').innerHTML = ''; }
    if ($('calJoinGo')) $('calJoinGo').disabled = true;
    hideErr('calNewError');
    hideErr('calJoinError');
    renderIconPick('calNewIcons', S.newIcon, function (ic) { S.newIcon = ic; });
    paintPane('new');
    if ($('calAddModal')) $('calAddModal').hidden = false;
  }

  function closeAdd() {
    if ($('calAddModal')) $('calAddModal').hidden = true;
  }

  function createCalendar() {
    if (!window.ExtraCloud) return;
    var name = val('calNewName').trim();
    if (!name) { err('calNewError', '캘린더 이름을 넣어 주세요.'); return; }
    var pin = val('calNewPin').replace(/[^0-9]/g, '');
    if (pin && pin.length !== 4) { err('calNewError', '관리자 PIN은 4자리 숫자예요. (비우면 PIN 없이 열려요)'); return; }
    hideErr('calNewError');
    var btn = $('calNewCreate');
    if (btn) { btn.disabled = true; btn.textContent = '만드는 중…'; }
    var meName = val('calNewMe').trim() || '관리자';
    createWithFreshCode(name, pin, meName).then(function (code) {
      setMe(code, { name: meName, mgr: true });
      upsertEntry({ code: code, name: name, icon: S.newIcon, owner: true });
      renderTabs();
      closeAdd();
      enter(code);
      toast('캘린더를 만들었어요');
    }).catch(function (e) {
      err('calNewError', hintOf(e));
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = '만들기'; }
    });
  }

  /* 초대 코드가 이미 쓰이고 있으면(code-taken) 새 코드로 다시 시도합니다. */
  function createWithFreshCode(name, pin, meName) {
    var attempts = 0;
    function tryOnce() {
      var code = ExtraCloud.generateCode();
      attempts++;
      return ExtraCloud.create(code, { name: name, icon: S.newIcon, pin: pin || '' }).then(function () {
        return code;
      }, function (e) {
        if (e && e.message === 'code-taken' && attempts < 3) return tryOnce();
        throw e;
      });
    }
    return tryOnce();
  }

  function openJoin(code) {
    openAdd();
    paintPane('join');
    if (code) {
      if ($('calJoinCode')) $('calJoinCode').value = code;
      lookupJoin();
    }
  }

  function lookupJoin() {
    if (!window.ExtraCloud) return;
    var code = ExtraCloud.normalizeCode(val('calJoinCode'));
    if (!code) { err('calJoinError', '초대 코드를 넣어 주세요.'); return; }
    hideErr('calJoinError');
    var box = $('calFound');
    if (box) { box.hidden = true; box.innerHTML = ''; }
    if ($('calJoinGo')) $('calJoinGo').disabled = true;
    var btn = $('calJoinLookup');
    if (btn) { btn.disabled = true; btn.textContent = '확인 중…'; }
    ExtraCloud.fetchRoom(code).then(function (info) {
      if (!info || !info.exists) {
        err('calJoinError', '그 코드의 캘린더를 찾을 수 없어요. 코드를 다시 확인해 주세요.');
        return;
      }
      S.found = info;
      S.foundCode = info.code || code;
      if (box) {
        box.innerHTML = '';
        var title = document.createElement('b');
        title.textContent = info.name ? (info.icon + ' ' + info.name) : '🔒 초대 코드가 맞는 캘린더';
        box.appendChild(title);
        var sub = document.createElement('span');
        sub.textContent = info.name
          ? '📅 모임·일반형'
          : '참여를 누르면 이 캘린더가 목록에 추가됩니다.';
        box.appendChild(sub);
        box.hidden = false;
      }
      if ($('calJoinGo')) $('calJoinGo').disabled = false;
    }).catch(function (e) {
      err('calJoinError', hintOf(e));
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = '코드 확인'; }
    });
  }

  function joinCalendar() {
    var info = S.found;
    if (!info) return;
    var code = S.foundCode || info.code;
    var meName = val('calJoinMe').trim() || '구성원';
    setMe(code, { name: meName });
    upsertEntry({ code: code, name: info.name || '캘린더', icon: info.icon || '📅', owner: false });
    renderTabs();
    closeAdd();
    enter(code);
    toast('캘린더에 참여했어요');
  }

  /* ---------------- 설정 모달 ---------------- */
  function inviteLink() {
    var base = location.origin + location.pathname.replace(/index\.html$/, '');
    if (base.charAt(base.length - 1) !== '/') base += '/';
    return base + '?cal=' + encodeURIComponent(S.code);
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, function () { fallbackCopy(text, okMsg); });
      return;
    }
    fallbackCopy(text, okMsg);
  }

  function fallbackCopy(text, okMsg) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      toast(ok ? okMsg : '복사가 막혀 있어요. 길게 눌러 복사해 주세요.');
    } catch (e) {
      toast('복사가 막혀 있어요. 길게 눌러 복사해 주세요.');
    }
  }

  function openSettings() {
    renderSettings();
    if ($('calSettingsModal')) $('calSettingsModal').hidden = false;
  }

  function renderSettings() {
    S.setIcon = S.icon;
    if ($('calSetCode')) $('calSetCode').textContent = S.code || '-';
    if ($('calSetName')) {
      $('calSetName').value = S.name;
      $('calSetName').disabled = !isManager();
    }
    renderIconPick('calSetIcons', S.setIcon, function (ic) { S.setIcon = ic; });
    Array.prototype.forEach.call(($('calSetIcons') || { children: [] }).children, function (b) { b.disabled = !isManager(); });
    if ($('calSetSave')) $('calSetSave').hidden = !isManager();
    if ($('calSetMetaNote')) {
      $('calSetMetaNote').textContent = '📅 모임·일반형'
        + (isManager() ? ' · 관리자로 열려 있어요' : ' · 이름·아이콘은 관리자만 바꿀 수 있어요');
    }
    if ($('calSetMe')) $('calSetMe').value = myName();

    var pinBlock = $('calSetPinBlock');
    if (pinBlock) {
      if (isManager()) {
        pinBlock.hidden = true;
      } else {
        pinBlock.hidden = false;
        if ($('calSetPinNote')) $('calSetPinNote').textContent = '관리자 PIN을 넣으면 이 기기에서도 이름·아이콘을 바꿀 수 있어요.';
      }
    }
    if ($('calSetPin')) $('calSetPin').value = '';
    hideErr('calSetPinError');
  }

  function saveMeta() {
    if (!window.ExtraCloud || !isManager()) return;
    var name = val('calSetName').trim();
    if (!name) { toast('캘린더 이름을 넣어 주세요'); return; }
    ExtraCloud.saveRoom({ name: name, icon: S.setIcon }).then(function () {
      S.name = name;
      S.icon = S.setIcon;
      upsertEntry({ code: S.code, name: name, icon: S.setIcon });
      renderTabs();
      renderHeader();
      if ($('appTitle')) $('appTitle').textContent = S.icon + ' ' + S.name;
      toast('이름·아이콘을 저장했어요');
      renderSettings();
    }, function (e) { toast(hintOf(e)); });
  }

  function unlockManager() {
    if (!window.ExtraCloud) return;
    var pin = val('calSetPin').replace(/[^0-9]/g, '');
    if (pin.length !== 4) { err('calSetPinError', 'PIN 4자리를 넣어 주세요.'); return; }
    hideErr('calSetPinError');
    ExtraCloud.checkPin(S.code, pin).then(function (ok) {
      if (!ok) { err('calSetPinError', 'PIN이 맞지 않아요.'); return; }
      setMe(S.code, { mgr: true });
      toast('관리자로 열었어요');
      renderSettings();
      renderHeader();
    }).catch(function (e) { err('calSetPinError', hintOf(e)); });
  }

  function saveMyInfo() {
    var name = val('calSetMe').trim();
    if (!name) { toast('이름을 넣어 주세요'); return; }
    setMe(S.code, { name: name });
    toast('내 정보를 저장했어요');
    renderSettings();
  }

  function leaveCalendar() {
    if (!window.confirm('이 기기에서 "' + S.name + '" 캘린더를 뺄까요?\n서버의 일정은 지워지지 않아요. 초대 코드로 다시 들어올 수 있어요.')) return;
    var code = S.code;
    dropEntry(code);
    leave();
    renderTabs();
    var fam = $('tabFamily');
    if (fam) fam.click();
    toast('이 기기에서 캘린더를 뺐어요');
  }

  /* ---------------- 카톡 요약 ---------------- */
  function buildGeneralKakao(scope) {
    var days = scope === 'week' ? 7 : 1;
    var from = todayISO();
    var lines = ['📅 ' + S.name + ' · ' + (scope === 'week' ? '이번 주(오늘부터 7일)' : '오늘 ' + fmtMD(from))];
    var count = 0;
    for (var i = 0; i < days; i++) {
      var dISO = addDaysISO(from, i);
      var list = eventsOf(dISO).sort(byTime);
      if (!list.length) continue;
      var d = parseISO(dISO);
      lines.push('');
      lines.push('· ' + fmtMD(dISO) + ' (' + WEEKDAYS[d.getDay()] + ')' + (dISO === from ? ' 오늘' : ''));
      list.forEach(function (ev) {
        lines.push('  · ' + (ev.time ? ev.time + ' ' : '') + ev.title + (ev.memo ? ' — ' + ev.memo : ''));
        count++;
      });
    }
    if (!count) lines.push('', '일정이 없어요.');
    return lines.join('\n');
  }

  function copyKakao(scope) {
    var text = buildGeneralKakao(scope);
    var prev = $('calvKakaoPreview');
    if (prev) {
      prev.textContent = text;
      prev.hidden = false;
    }
    copyText(text, '카톡에 붙여넣을 수 있게 복사했어요');
  }

  /* ---------------- 이벤트 연결 ---------------- */
  function bind() {
    el.view = $('customView');
    el.icon = $('calvIcon');
    el.name = $('calvName');
    el.meta = $('calvMeta');
    el.note = $('calvNote');
    el.addBtn = $('calvAddBtn');

    var addTab = $('tabAddCal');
    if (addTab) addTab.addEventListener('click', openAdd);

    var famTab = $('tabFamily');
    if (famTab) famTab.addEventListener('click', function () { leave(); });

    if ($('calvSettingsBtn')) $('calvSettingsBtn').addEventListener('click', openSettings);
    if (el.addBtn) el.addBtn.addEventListener('click', function () {
      openEvent(null, S.selected);
    });

    /* 일반형 달력 */
    if ($('calvPrev')) $('calvPrev').addEventListener('click', function () { shiftMonth(-1); });
    if ($('calvNext')) $('calvNext').addEventListener('click', function () { shiftMonth(1); });
    if ($('calvTodayBtn')) $('calvTodayBtn').addEventListener('click', goToday);
    ['calvGrid'].forEach(function (gid) {
      var g = $(gid);
      if (!g) return;
      var sx = 0, sy = 0, st = 0;
      g.addEventListener('touchstart', function (e) {
        if (!e.touches || e.touches.length !== 1) { st = 0; return; }
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
      }, { passive: true });
      g.addEventListener('touchend', function (e) {
        if (!st || !e.changedTouches || !e.changedTouches.length) return;
        var t = e.changedTouches[0];
        var dx = t.clientX - sx, dy = t.clientY - sy, dt = Date.now() - st;
        st = 0;
        if (dt > 700 || Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        shiftMonth(dx < 0 ? 1 : -1);
      }, { passive: true });
    });

    if ($('calvKakaoToday')) $('calvKakaoToday').addEventListener('click', function () { copyKakao('today'); });
    if ($('calvKakaoWeek')) $('calvKakaoWeek').addEventListener('click', function () { copyKakao('week'); });

    /* 추가 모달 */
    if ($('calAddClose')) $('calAddClose').addEventListener('click', closeAdd);
    var addBackdrop = $('calAddModal') && $('calAddModal').querySelector('[data-close]');
    if (addBackdrop) addBackdrop.addEventListener('click', closeAdd);
    if ($('calAddSeg')) $('calAddSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-pane]');
      if (!b) return;
      paintPane(b.getAttribute('data-pane'));
    });
    if ($('calNewCreate')) $('calNewCreate').addEventListener('click', createCalendar);
    if ($('calJoinLookup')) $('calJoinLookup').addEventListener('click', lookupJoin);
    if ($('calJoinGo')) $('calJoinGo').addEventListener('click', joinCalendar);
    if ($('calJoinCode')) $('calJoinCode').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); lookupJoin(); }
    });

    /* 설정 모달 */
    if ($('calSetClose')) $('calSetClose').addEventListener('click', function () { $('calSettingsModal').hidden = true; });
    var setBackdrop = $('calSettingsModal') && $('calSettingsModal').querySelector('[data-close]');
    if (setBackdrop) setBackdrop.addEventListener('click', function () { $('calSettingsModal').hidden = true; });
    if ($('calSetInviteBtn')) $('calSetInviteBtn').addEventListener('click', function () {
      copyText(inviteLink(), '초대 링크를 복사했어요\n카카오톡으로 보내면 받은 사람 폰에서 바로 열려요');
    });
    if ($('calSetCodeBtn')) $('calSetCodeBtn').addEventListener('click', function () {
      copyText(S.code, '초대 코드를 복사했어요');
    });
    if ($('calSetSave')) $('calSetSave').addEventListener('click', saveMeta);
    if ($('calSetPinBtn')) $('calSetPinBtn').addEventListener('click', unlockManager);
    if ($('calSetPin')) $('calSetPin').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); unlockManager(); }
    });
    if ($('calSetMeSave')) $('calSetMeSave').addEventListener('click', saveMyInfo);
    if ($('calSetLeave')) $('calSetLeave').addEventListener('click', leaveCalendar);

    /* 일정 모달 */
    if ($('calEvClose')) $('calEvClose').addEventListener('click', function () { $('calEventModal').hidden = true; });
    var evBackdrop = $('calEventModal') && $('calEventModal').querySelector('[data-close]');
    if (evBackdrop) evBackdrop.addEventListener('click', function () { $('calEventModal').hidden = true; });
    if ($('calEvSave')) $('calEvSave').addEventListener('click', saveEventForm);
    if ($('calHealthBtn')) $('calHealthBtn').addEventListener('click', openHealthSheet);
    if (window.CalendarPaste && $('calPasteBtn')) {
      pasteUI = CalendarPaste.attachUI({
        entry: $('calPasteBtn'),
        box: $('calPasteBox'),
        area: $('calPasteArea'),
        runBtn: $('calPasteRunBtn'),
        clipBtn: $('calPasteClipBtn'),
        clearBtn: $('calPasteClearBtn'),
        statusEl: $('calPasteStatus'),
        tryClipboard: true,
        getCtx: function () { return { members: [], today: todayISO() }; },
        onFill: applyPastedEvent
      });
    }
    if ($('calEvDelete')) $('calEvDelete').addEventListener('click', deleteEventForm);

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      ['calAddModal', 'calSettingsModal', 'calEventModal'].forEach(function (id) {
        var m = $(id);
        if (m && !m.hidden) m.hidden = true;
      });
    });
  }

  function shiftMonth(delta) {
    var d = new Date(S.year, S.month + delta, 1);
    S.year = d.getFullYear();
    S.month = d.getMonth();
    renderBody();
  }

  function goToday() {
    var d = new Date();
    S.year = d.getFullYear();
    S.month = d.getMonth();
    S.selected = todayISO();
    renderBody();
  }

  /* ---------------- 시작 ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    if (!window.ExtraCloud) return;
    var now = new Date();
    S.year = now.getFullYear();
    S.month = now.getMonth();
    S.selected = todayISO();
    bind();
    renderTabs();

    var params = new URLSearchParams(location.search);
    var cal = params.get('cal');
    if (cal) {
      var clean = ExtraCloud.normalizeCode(cal);
      if (entryOf(clean)) enter(clean);
      else openJoin(clean);
      return;
    }
    if (params.get('code')) return;
    var last = ls(LAST_KEY);
    if (last && entryOf(last)) enter(last);
  });

  window.ExtraMode = {
    enter: enter,
    leave: leave,
    openAdd: openAdd,
    isActive: function () { return S.active; },
    currentCode: function () { return S.code; },
    events: function () { return S.events.slice(); },
    list: readList,
    summary: function (scope) { return buildGeneralKakao(scope); },
    inviteLink: inviteLink
  };
})();
