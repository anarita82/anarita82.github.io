/* 💰 금전출납부 — 사장님(본인)만 보는 비공개 장부
   - 가족·매장 달력과 다른 비공개 방을 씁니다(방 코드는 이 기기에서 만들어 기기에만 저장).
   - 이 기기에서 '사장님 모드'를 켠 뒤 내가 정한 PIN을 넣어야 열립니다.
   - 문자·카톡 붙여넣기 자동입력과, APK v1.5의 알림 자동 수집을 함께 지원합니다.
*/
(function () {
  'use strict';

  var LS_OWNER = 'family-calendar.ledger.owner.v1';
  var LS_AUTO = 'family-calendar.ledger.auto.v1';
  var LS_FINANCE = 'family-calendar.ledger.finance.v1';
  var LS_EXCL = 'family-calendar.ledger.exclude.v1';
  var LS_LOANS = 'family-calendar.ledger.loans.v1';
  /* 기본 제외 키워드 — 사용자가 직접 넣는 목록입니다(기본은 비어 있음).
     '월드클래스(PC방) 매출 정산 입금'은 아래 WC_* 내장 규칙으로 **항상** 제외되므로
     이 목록에 넣지 않습니다. 목록에서 지우거나 꺼도 내장 규칙은 계속 동작합니다.
     mode 'income' = 입금만 제외(지출·결제는 그대로), 'all' = 입금·지출 모두 제외 */
  var DEFAULT_EXCLUDES = [];
  var PIN_MAX_TRY = 5;
  var PIN_WAIT_MS = 60000;
  var PIN_GUARD_KEY = 'family-calendar.ledger.pin.guard.v1';

  function pinGuard() {
    try { return JSON.parse(localStorage.getItem(PIN_GUARD_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function pinGuardSave(g) {
    try { localStorage.setItem(PIN_GUARD_KEY, JSON.stringify(g || {})); } catch (e) { /* 무시 */ }
  }
  function pinWaitUntil() {
    return Number(pinGuard().until) || 0;
  }
  function pinMissOnce() {
    var g = pinGuard();
    var tries = (Number(g.tries) || 0) + 1;
    var blocked = false;
    if (tries >= PIN_MAX_TRY) { tries = 0; g.until = Date.now() + PIN_WAIT_MS; blocked = true; }
    g.tries = tries;
    pinGuardSave(g);
    return { tries: tries, blocked: blocked };
  }
  function pinClearTries() { pinGuardSave({}); }

  var CATS = [
    { id: 'sales', label: '매장매출', emoji: '🏪' },
    { id: 'ingredient', label: '식자재', emoji: '🥬' },
    { id: 'labor', label: '인건비', emoji: '👥' },
    { id: 'utility', label: '임대/공과금', emoji: '🏠' },
    { id: 'card', label: '카드', emoji: '💳' },
    { id: 'living', label: '생활비', emoji: '🛒' },
    { id: 'etc', label: '기타', emoji: '📌' }
  ];
  var CAT_LABEL = {};
  CATS.forEach(function (c) { CAT_LABEL[c.id] = c.label; });
  var METHOD_LABEL = { card: '카드', account: '계좌', cash: '현금' };
  var AREA_LABEL = { store: '매장', personal: '개인' };

  var S = {
    y: 0,
    m: 0,
    day: '',
    filter: 'all',
    active: false,
    unlocked: false,
    owner: false,
    autoImmediate: false,
    financeOnly: true,
    entries: [],
    pending: [],
    pendingSkipped: [],
    lastExcluded: [],
    excludes: [],
    editing: null,
    draft: null,
    parsed: [],
    pinTries: 0,
    pinBlockedUntil: 0,
    cloudStarted: false,
    toastTimer: null,
    applying: false,
    /* 🏦 대출 현황 — 이 기기(비공개 방)에만 저장됩니다 */
    loans: [],
    loanOpen: true,
    loanEdit: null,
    loanParsed: [],
    loansPushed: false
  };

  var el = {};

  /* ---------------- 작은 도구 ---------------- */
  function $(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function iso(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }
  function todayISO() {
    var d = new Date();
    return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  }
  function won(n) {
    var v = Math.round(Number(n) || 0);
    try { return v.toLocaleString('ko-KR'); } catch (e) { return String(v); }
  }
  function shortWon(n) {
    var v = Math.round(Number(n) || 0);
    if (v < 10000) return won(v);
    if (v < 100000000) {
      var man = v / 10000;
      var txt = man >= 100 ? String(Math.round(man)) : (Math.round(man * 10) / 10).toString().replace(/\.0$/, '');
      return txt + '만';
    }
    return (Math.round(v / 1000000) / 100) + '억';
  }
  function digits(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }
  function lsGet(k) { try { return window.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* 무시 */ } }
  function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) { /* 무시 */ } }

  /* ---------------- 자동 제외 키워드 ---------------- */
  /* 띄어쓰기·(주)·주식회사를 지우고 비교 — '월드 클래스', '(주)월드클래스' 모두 같은 단어로 봅니다. */
  function normKw(s) {
    return String(s == null ? '' : s)
      .replace(/\(주\)|\(유\)|㈜|㈔|주식회사|유한회사/gi, '')
      .replace(/\s+/g, '')
      .toLowerCase();
  }

  /* 🔒 월드클래스 입금 — 설정과 관계없이 항상 제외하는 고정 규칙.
     은행 적요·알림에는 '월드클래스', '(주)월드클래스', '㈜월드클래스', '주식회사 월드클래스',
     '월드 클래스', '월클', 'WORLDCLASS', 'World Class' 처럼 여러 모양으로 들어옵니다.
     글자 사이의 띄어쓰기·특수문자·전각문자를 모두 지운 뒤 한글·영문·숫자만 남겨 비교합니다. */
  function wcNorm(s) {
    var t = String(s == null ? '' : s);
    try { if (t.normalize) t = t.normalize('NFKC'); } catch (e) { /* 구형 웹뷰는 그대로 */ }
    t = t.replace(/\(주\)|\(유\)|㈜|㈔|주식회사|유한회사/gi, '');
    return t.toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
  }
  /* '월드클래스'를 은행이 잘라 적은 '월드클래', '월드클라스', 줄임말 '월클', 영문 'worldclass'까지 */
  var WC_RE = /(월드클래스|월드클라스|월드클래|월드클라|월클|worldclass)/;
  function isWorldClass(text) {
    var t = wcNorm(text);
    if (!t) return false;
    return WC_RE.test(t);
  }

  /* 입금으로 볼 수 있는 내역인지 — 월드클래스는 '입금'만 빼고, 지출·결제는 그대로 둡니다.
     알림에 '입금'이라는 글자가 없어도 정산·매출·충전이면 입금으로 봅니다. */
  var DEPOSIT_RE = /(입금|정산|매출|충전|받았|받음|입금액|deposit|received)/i;
  function itemText(item) {
    if (!item) return '';
    return [item.full, item.raw, item.memo, item.issuer, item.app, item.title].join(' ');
  }
  function isDepositLike(item) {
    if (!item) return false;
    if (item.type === 'income') return true;
    return DEPOSIT_RE.test(itemText(item));
  }

  function defaultExcludes() {
    return DEFAULT_EXCLUDES.map(function (x) { return { kw: x.kw, mode: x.mode, on: x.on }; });
  }

  function loadExcludes() {
    var raw = lsGet(LS_EXCL);
    if (!raw) return defaultExcludes();
    try {
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return defaultExcludes();
      /* 예전 버전이 저장해 둔 '월드클래스' 줄은 고정 규칙과 겹치므로 목록에서 뺍니다. */
      return arr.filter(function (x) { return x && typeof x.kw === 'string' && x.kw.trim() && !isWorldClass(x.kw); })
        .map(function (x) {
          return {
            kw: String(x.kw).trim().slice(0, 20),
            mode: x.mode === 'all' ? 'all' : 'income',
            on: x.on !== false
          };
        });
    } catch (e) { return defaultExcludes(); }
  }

  function saveExcludes() {
    lsSet(LS_EXCL, JSON.stringify(S.excludes || []));
    renderExcludes();
  }

  /* 이 내역이 제외 규칙에 걸리는지 — ① 월드클래스 입금(고정) ② 내가 넣은 키워드 */
  function excludeHit(item) {
    if (!item) return null;
    var text = itemText(item);
    if (!text.trim()) return null;
    if (isDepositLike(item) && isWorldClass(text)) {
      return { kw: '월드클래스', mode: 'income', on: true, builtin: true };
    }
    var list = S.excludes || [];
    if (!list.length) return null;
    var hay = normKw(text);
    if (!hay) return null;
    for (var i = 0; i < list.length; i++) {
      var x = list[i];
      if (!x || x.on === false) continue;
      var k = normKw(x.kw);
      if (!k || hay.indexOf(k) < 0) continue;
      if (x.mode === 'income' && item.type !== 'income') continue;
      return x;
    }
    return null;
  }

  /* 카드·은행·간편결제 앱 패키지 및 금융사명 판별 */
  var FINANCE_PKG_RE = /^(com\.(kbcard|kbstar|shcard|shinhan|hyundaicard|wooribank|wooricard|hanaskcard|kebhana|ibk|kakaobank|kbankwith|scbank|lcacorp|nhcard|nonghyup|kakaopay|naverfin|citibank|bnk|dgb|jb|kj|suhyup|kfcc|cu)|kr\.co\.(samsungcard|bccard|citibank)|nh\.smart|viva\.republica\.toss|kvp\.jjy\.MispAndroid320|com\.samsung\.android\.spay)/i;
  var STRICT_FINANCE_RE = /(KB\s*국민카드|KB\s*국민은행|KB\s*Pay|국민카드|국민은행|현대카드|삼성카드|삼성페이|삼성월렛|신한카드|신한은행|신한\s*SOL|롯데카드|디지로카|하나카드|하나은행|하나원큐|우리카드|우리은행|우리\s*WON|NH\s*농협카드|NH\s*농협은행|농협카드|농협은행|NH\s*pay|NH\s*올원|기업은행|IBK\s*기업|i-ONE|카카오뱅크|카뱅|토스뱅크|토스페이|케이뱅크|SC\s*제일은행|제일은행|새마을금고|MG\s*더뱅킹|신협|우체국\s*(예금|금융|카드)|수협은행|대구은행|iM뱅크|부산은행|경남은행|광주은행|전북은행|제주은행|저축은행|OK저축은행|SBI저축은행|BC카드|비씨카드|씨티카드|씨티은행|카카오페이|네이버페이|페이코)/i;

  function isFinanceNotification(item) {
    if (!item) return false;
    var pkg = String(item.pkg || '').trim();
    if (pkg && FINANCE_PKG_RE.test(pkg)) return true;
    var hay = [item.app, item.full, item.raw].join(' ');
    return STRICT_FINANCE_RE.test(hay);
  }

  function describeExcluded(list) {
    list = list || [];
    if (!list.length) return '';
    var by = {};
    list.forEach(function (p) {
      var label;
      if (p.skipReason === 'non_finance') {
        label = '카드·은행 외 알림';
      } else {
        var hit = excludeHit(p);
        label = (hit ? hit.kw : '제외 키워드') + ' ' + (p.type === 'income' ? '입금' : '지출');
      }
      by[label] = (by[label] || 0) + 1;
    });
    return Object.keys(by).map(function (k) { return k + ' ' + by[k] + '건'; }).join(' · ') + ' 제외';
  }

  /* 규칙을 바꾼 직후 대기함·붙여넣기 결과를 다시 계산 */
  function refreshAfterExcludeChange() {
    if (hasBridge()) collectPending();
    else { prunePending(); renderPending(); renderTab(); }
    if (el.pasteArea && el.pasteModal && !el.pasteModal.hidden) runParse();
  }

  function addExclude() {
    var kw = String((el.exclInput && el.exclInput.value) || '').trim();
    if (!kw) { toast('제외할 키워드를 넣어 주세요'); return; }
    if (isWorldClass(kw)) { toast('월드클래스 입금은 이미 항상 제외되어 있어요'); return; }
    var mode = (el.exclMode && el.exclMode.value === 'all') ? 'all' : 'income';
    var dup = (S.excludes || []).some(function (x) { return normKw(x.kw) === normKw(kw); });
    if (dup) { toast('이미 있는 키워드예요'); return; }
    S.excludes.push({ kw: kw.slice(0, 20), mode: mode, on: true });
    if (el.exclInput) el.exclInput.value = '';
    saveExcludes();
    refreshAfterExcludeChange();
    toast('[' + kw + '] ' + (mode === 'all' ? '입금·지출을' : '입금을') + ' 넣지 않아요');
  }

  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    if (S.toastTimer) clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(function () { t.hidden = true; }, 2800);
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
      document.execCommand('copy');
      document.body.removeChild(ta);
      toast(okMsg);
    } catch (e) {
      window.prompt('아래 내용을 복사해 주세요.', text);
    }
  }

  function catLabel(id) { return CAT_LABEL[id] || '기타'; }
  function catEmoji(id) {
    for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i].emoji;
    return '📌';
  }
  function entryTitle(e) {
    return e.memo || catLabel(e.category);
  }

  /* ---------------- 이미 들어가 있는 월드클래스 입금 가리기 ---------------- */
  /* v96 이전에 이미 장부에 들어간 월드클래스 입금도 화면·합계·요약·CSV 어디에도 나오지 않게 합니다.
     (지우지는 않고 가리기만 합니다. 지우는 것은 설정의 [정리] 버튼을 누를 때만.) */
  function isHiddenEntry(e) {
    if (!e) return false;
    if (e.type !== 'income') return false;
    return isWorldClass(e.memo || '');
  }
  function hiddenEntries() {
    return (S.entries || []).filter(isHiddenEntry);
  }
  function visibleEntries() {
    return (S.entries || []).filter(function (e) { return !isHiddenEntry(e); });
  }
  function purgeHidden() {
    var list = hiddenEntries();
    if (!list.length) { toast('정리할 월드클래스 입금이 없어요'); return; }
    var sum = list.reduce(function (a, e) { return a + (Number(e.amount) || 0); }, 0);
    if (!window.confirm('기존에 들어간 월드클래스 입금 ' + list.length + '건(' + won(sum) + '원)을 장부에서 지울까요?\n\n지운 내역은 되돌릴 수 없고, 다른 내역은 그대로 둡니다.')) return;
    var chain = Promise.resolve();
    var done = 0;
    list.forEach(function (e) {
      chain = chain.then(function () {
        return window.LedgerCloud.deleteEntry(e.id).then(function () { done++; }).catch(function () { /* 한 건 실패는 넘어감 */ });
      });
    });
    chain.then(function () {
      renderMain();
      renderSettings();
      toast(done + '건을 지웠어요 · 월드클래스 입금은 계속 빠집니다');
    });
  }

  /* ---------------- 반복(매월) 계산 ---------------- */
  function monthOccurrences(y, m) {
    var out = [];
    visibleEntries().forEach(function (e) {
      var d = parseISO(e.date);
      if (!d) return;
      if (!e.repeatMonthly) {
        if (d.y === y && d.m === m + 1) out.push({ e: e, date: e.date, occ: false });
        return;
      }
      var startIdx = d.y * 12 + (d.m - 1);
      var targetIdx = y * 12 + m;
      if (targetIdx < startIdx) return;
      var lastDay = new Date(y, m + 1, 0).getDate();
      var day = Math.min(d.d, lastDay);
      out.push({ e: e, date: iso(y, m + 1, day), occ: targetIdx !== startIdx });
    });
    out.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      if (a.e.type !== b.e.type) return a.e.type === 'income' ? -1 : 1;
      return b.e.amount - a.e.amount;
    });
    return out;
  }

  function totals(list, ignoreFilter) {
    var t = { income: 0, expense: 0 };
    list.forEach(function (item) {
      var e = item.e || item;
      var hit = ignoreFilter || S.filter === 'all' || e.area === S.filter;
      if (!hit) return;
      if (e.type === 'income') t.income += e.amount;
      else t.expense += e.amount;
    });
    t.net = t.income - t.expense;
    return t;
  }

  /* ---------------- 탭 · 화면 전환 ---------------- */
  function renderTab() {
    var tab = $('tabLedger');
    if (!tab) return;
    var locked = false;
    try { locked = !!(window.StoreMode && window.StoreMode.shouldSkipFamily && window.StoreMode.shouldSkipFamily()); } catch (e) { locked = false; }
    tab.hidden = !S.owner || locked;
    if (S.owner && S.pending.length) {
      tab.innerHTML = '💰 출납부<span class="mode-tab__badge">' + S.pending.length + '</span>';
    } else {
      tab.textContent = '💰 출납부';
    }
    tab.classList.toggle('is-active', S.active);
    var tabs = $('modeTabs');
    if (tabs && S.owner && !locked) tabs.hidden = false;
  }

  function hideOthers() {
    var fv = $('familyView');
    var sv = $('storeView');
    var fs = $('familySubRow');
    var ss = $('storeSubRow');
    if (fv) fv.hidden = true;
    if (sv) sv.hidden = true;
    if (fs) fs.hidden = true;
    if (ss) ss.hidden = true;
    var add = $('addBtn');
    if (add) add.hidden = true;
    var storeAdd = $('storeAddBtn');
    if (storeAdd) storeAdd.hidden = true;
    document.body.classList.remove('store-mode');
  }

  function enterLedger() {
    /* 추가 캘린더(➕) 화면이 떠 있으면 먼저 닫습니다 — 두 화면이 겹치지 않게 */
    if (window.ExtraMode && typeof window.ExtraMode.isActive === 'function' && window.ExtraMode.isActive()) {
      try { window.ExtraMode.leave(); } catch (e) { /* 무시 */ }
    }
    S.active = true;
    document.body.classList.add('ledger-mode');
    closeOtherModals();
    hideOthers();
    var note = $('appBarNote');
    if (note) note.textContent = '사장님 전용 장부 · 가족·매장과 분리 저장';
    if (el.view) el.view.hidden = false;
    if (el.title) el.title.textContent = '💰 금전출납부';
    document.querySelectorAll('#tabFamily, #tabStore').forEach(function (b) { b.classList.remove('is-active'); });
    renderTab();
    if (!S.owner) { showLock(true); ensureCloud(); return; }
    if (!S.unlocked) { showLock(false); ensureCloud(); return; }
    showMain();
    ensureCloud().then(function () { collectPending(); });
  }

  /* 가족·매장 쪽 모달이 열린 채로 출납부에 들어오면 화면을 가리므로 함께 닫습니다. */
  function closeOtherModals() {
    ['profileModal', 'adminModal', 'roomModal', 'entryModal', 'detailModal', 'approveModal', 'daySheetModal',
      'familyBlockedModal', 'storeSettingsModal', 'storePinModal', 'shiftModal', 'shiftReqModal',
      'storeApproveModal', 'payrollModal', 'storeDaySheetModal'].forEach(function (id) {
      var m = $(id);
      if (m) m.hidden = true;
    });
  }

  function leaveLedger() {
    if (!S.active) return;
    S.active = false;
    S.unlocked = false;
    document.body.classList.remove('ledger-mode');
    if (el.view) el.view.hidden = true;
    if (el.fab) el.fab.hidden = true;
    closeModals();
    renderTab();
    var add = $('addBtn');
    var fv = $('familyView');
    var fs = $('familySubRow');
    var sv = $('storeView');
    var ss = $('storeSubRow');
    var storeActive = !!(window.StoreMode && window.StoreMode.isStoreActive && window.StoreMode.isStoreActive());
    if (storeActive) {
      if (sv) sv.hidden = false;
      if (ss) ss.hidden = false;
      if (fv) fv.hidden = true;
      if (fs) fs.hidden = true;
      document.body.classList.add('store-mode');
      if (el.title) el.title.textContent = '🏪 매장 달력';
      if (window.StoreMode && window.StoreMode.render) {
        try { window.StoreMode.render(); } catch (e) { /* 무시 */ }
      }
    } else {
      if (fv) fv.hidden = false;
      if (fs) fs.hidden = false;
      if (sv) sv.hidden = true;
      if (ss) ss.hidden = true;
      if (add) add.hidden = false;
      if (el.title) el.title.textContent = '📅 우리 가족 달력';
      if (window.FamilyCalendar && typeof window.FamilyCalendar.paintStatus === 'function') {
        try { window.FamilyCalendar.paintStatus(); } catch (e) { /* 무시 */ }
      }
    }
  }

  function showLock(notOwner) {
    if (el.lockCard) el.lockCard.hidden = false;
    if (el.main) el.main.hidden = true;
    if (el.fab) el.fab.hidden = true;
    if (el.lockError) el.lockError.hidden = true;
    if (el.lockPin) el.lockPin.value = '';
    if (el.lockOff) el.lockOff.hidden = notOwner;
    if (el.lockHint) {
      el.lockHint.innerHTML = notOwner
        ? '아직 <b>사장님 모드</b>가 꺼진 기기예요.<br>가족·매장 설정의 <b>💰 금전출납부</b>에서 PIN을 넣어 켜 주세요.'
        : (hasPin() ? '내가 정한 4자리 PIN을 넣어 주세요.' : '이 기기에서 처음 여는 출납부예요. <b>새 PIN(4자리)</b>을 넣으면 그 PIN으로 잠깁니다.');
    }
  }

  function hasPin() {
    return !!(window.LedgerCloud && window.LedgerCloud.hasPin && window.LedgerCloud.hasPin());
  }

  function showMain() {
    if (el.lockCard) el.lockCard.hidden = true;
    if (el.main) el.main.hidden = false;
    if (el.fab) el.fab.hidden = false;
    renderMain();
  }

  /* ---------------- 연결 ---------------- */
  function ensureCloud() {
    if (!window.LedgerCloud) return Promise.resolve(false);
    if (S.cloudStarted) return Promise.resolve(true);
    S.cloudStarted = true;
    return window.LedgerCloud.start({
      onEntries: function (list) {
        S.entries = list || [];
        if (S.active && S.unlocked) renderMain();
        if (S.owner) renderTab();
      },
      onRoom: function (room) { applyRoomLoans(room); },
      onStatus: function () { /* 상태는 화면 하단 안내로만 씁니다 */ }
    }).then(function () { return true; }).catch(function () { S.cloudStarted = false; return false; });
  }

  function checkPin(pin) {
    return ensureCloud().then(function () {
      return window.LedgerCloud.fetchPinHash();
    }).then(function (hash) {
      if (!hash) return { ok: true, noPin: true };
      return { ok: window.LedgerCloud.verifyPin(pin), noPin: false };
    });
  }

  /* 처음 쓰는 기기는 기본 PIN 없이 사용자가 정한 PIN을 바로 저장합니다. */
  function setFirstPin(pin) {
    return window.LedgerCloud.savePin(pin).then(function () { return true; });
  }

  /* ---------------- 요약 · 달력 ---------------- */
  function renderMain() {
    var occ = monthOccurrences(S.y, S.m);
    var t = totals(occ);
    if (el.monthHint) el.monthHint.textContent = S.y + '년 ' + (S.m + 1) + '월';
    if (el.sumIn) el.sumIn.textContent = '+' + won(t.income);
    if (el.sumOut) el.sumOut.textContent = '-' + won(t.expense);
    if (el.sumNet) {
      el.sumNet.textContent = (t.net >= 0 ? '+' : '-') + won(Math.abs(t.net));
      el.sumNet.className = 'lg-sum__v ' + (t.net >= 0 ? 'lg-sum__v--net' : 'lg-sum__v--neg');
    }
    if (el.calTitle) el.calTitle.textContent = S.y + '년 ' + (S.m + 1) + '월';
    if (el.calSub) el.calSub.textContent = '수입 ' + shortWon(t.income) + ' · 지출 ' + shortWon(t.expense);

    Array.prototype.forEach.call(document.querySelectorAll('#lgFilter .lg-filter__btn'), function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-filter') === S.filter);
    });

    renderGrid(occ);
    renderPending();
    renderLoans();
    if (S.day) renderDaySheet();
  }

  function renderGrid(occ) {
    if (!el.grid) return;
    var byDate = {};
    occ.forEach(function (item) {
      var e = item.e;
      if (S.filter !== 'all' && e.area !== S.filter) return;
      var b = byDate[item.date] || (byDate[item.date] = { income: 0, expense: 0, count: 0 });
      if (e.type === 'income') b.income += e.amount;
      else b.expense += e.amount;
      b.count++;
    });

    var first = new Date(S.y, S.m, 1);
    var startPad = first.getDay();
    var daysInMonth = new Date(S.y, S.m + 1, 0).getDate();
    var totalCells = Math.ceil((startPad + daysInMonth) / 7) * 7;
    var today = todayISO();
    var html = '';
    for (var i = 0; i < totalCells; i++) {
      var dayNum = i - startPad + 1;
      var out = dayNum < 1 || dayNum > daysInMonth;
      var dt = new Date(S.y, S.m, dayNum);
      var dateISO = iso(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
      var cls = 'lg-day' + (out ? ' lg-day--out' : '');
      var col = i % 7;
      if (!out && col === 0) cls += ' lg-day--sun';
      if (!out && col === 6) cls += ' lg-day--sat';
      if (dateISO === today && !out) cls += ' lg-day--today';
      if (S.day === dateISO && !out) cls += ' lg-day--sel';
      var b = byDate[dateISO];
      html += '<button type="button" class="' + cls + '" data-date="' + dateISO + '"' + (out ? ' data-out="1"' : '') + '>';
      html += '<span class="lg-day__n">' + (out ? dt.getDate() : dayNum) + '</span>';
      if (b) {
        if (b.income > 0) html += '<span class="lg-amt lg-amt--in">+' + shortWon(b.income) + '</span>';
        if (b.expense > 0) html += '<span class="lg-amt lg-amt--out">-' + shortWon(b.expense) + '</span>';
        if (b.count > 2) html += '<span class="lg-amt lg-amt--more">' + (b.count - 2) + '건 더</span>';
      }
      html += '</button>';
    }
    el.grid.innerHTML = html;
  }

  /* ---------------- 날짜 바텀시트 ---------------- */
  function openDaySheet(dateISO) {
    S.day = dateISO;
    renderGrid(monthOccurrences(S.y, S.m));
    renderDaySheet();
    if (el.dayModal) el.dayModal.hidden = false;
  }

  function renderDaySheet() {
    var d = parseISO(S.day);
    if (!d) return;
    var wd = ['일', '월', '화', '수', '목', '금', '토'][new Date(d.y, d.m - 1, d.d).getDay()];
    if (el.dayTitle) el.dayTitle.textContent = d.m + '월 ' + d.d + '일 (' + wd + ')';
    var list = monthOccurrences(S.y, S.m).filter(function (item) {
      if (item.date !== S.day) return false;
      return S.filter === 'all' || item.e.area === S.filter;
    });
    var t = totals(list);
    if (el.daySum) {
      el.daySum.innerHTML = (t.income ? '<span class="in">수입 +' + won(t.income) + '</span>' : '') +
        (t.expense ? '<span class="out">지출 −' + won(t.expense) + '</span>' : '') +
        (!t.income && !t.expense ? '<span style="color:var(--ink-faint)">내역 없음</span>' : '');
    }
    if (el.dayList) {
      el.dayList.innerHTML = list.map(function (item) {
        var e = item.e;
        var tags = '<span class="lg-tag ' + (e.area === 'store' ? 'lg-tag--store' : '') + '">' + AREA_LABEL[e.area] + '</span>';
        if (e.repeatMonthly) tags += '<span class="lg-tag lg-tag--repeat">매월</span>';
        if (e.source === 'auto') tags += '<span class="lg-tag lg-tag--auto">자동</span>';
        return '<li><button type="button" class="lg-row lg-row--' + (e.type === 'income' ? 'in' : 'out') + '" data-id="' + e.id + '">' +
          '<span class="lg-row__main">' +
          '<span class="lg-row__title">' + escapeHtml(catEmoji(e.category) + ' ' + entryTitle(e)) + '</span>' +
          '<span class="lg-row__meta">' + tags + ' · ' + catLabel(e.category) + ' · ' + METHOD_LABEL[e.method] + '</span>' +
          '</span>' +
          '<span class="lg-row__amt lg-row__amt--' + (e.type === 'income' ? 'in' : 'out') + '">' +
          (e.type === 'income' ? '+' : '−') + won(e.amount) + '</span>' +
          '</button></li>';
      }).join('');
    }
    if (el.dayEmpty) el.dayEmpty.hidden = list.length > 0;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------- 내역 등록/수정 ---------------- */
  function openEntry(entry, dateISO) {
    S.editing = entry ? entry.id : null;
    S.draft = entry ? {
      type: entry.type, area: entry.area, category: entry.category, amount: entry.amount,
      date: entry.date, method: entry.method, memo: entry.memo, repeatMonthly: entry.repeatMonthly
    } : {
      type: 'expense', area: 'personal', category: 'living', amount: 0,
      date: dateISO || S.day || todayISO(), method: 'card', memo: '', repeatMonthly: false
    };
    S.formFresh = true;
    renderEntryForm();
    if (el.entryModal) el.entryModal.hidden = false;
    setTimeout(function () { try { el.amountInput.focus(); } catch (e) { /* 무시 */ } }, 60);
  }

  /* 입력 중인 금액·날짜·메모를 잃지 않도록, 다시 그리기 전에 초안에 옮겨 담습니다. */
  function syncDraftInputs() {
    if (!S.draft) return;
    if (el.amountInput) S.draft.amount = Number(digits(el.amountInput.value)) || 0;
    if (el.dateInput && /^\d{4}-\d{2}-\d{2}$/.test(el.dateInput.value || '')) S.draft.date = el.dateInput.value;
    if (el.memoInput) S.draft.memo = el.memoInput.value;
    if (el.repeatCheck) S.draft.repeatMonthly = !!el.repeatCheck.checked;
  }

  function renderEntryForm() {
    var d = S.draft;
    if (!d) return;
    if (!S.formFresh) syncDraftInputs();
    S.formFresh = false;
    if (el.entryTitle) el.entryTitle.textContent = S.editing ? '내역 수정' : '내역 등록';
    Array.prototype.forEach.call(document.querySelectorAll('#lgType .lg-seg__btn'), function (b) {
      var on = b.getAttribute('data-type') === d.type;
      b.classList.toggle('is-on', on);
      b.classList.toggle('lg-seg__btn--in', on && d.type === 'income');
      b.classList.toggle('lg-seg__btn--out', on && d.type === 'expense');
    });
    Array.prototype.forEach.call(document.querySelectorAll('#lgArea .lg-seg__btn'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-area') === d.area);
    });
    Array.prototype.forEach.call(document.querySelectorAll('#lgMethod .lg-seg__btn'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-method') === d.method);
    });
    if (el.amountInput) el.amountInput.value = d.amount ? won(d.amount) : '';
    if (el.dateInput) el.dateInput.value = d.date;
    if (el.memoInput) el.memoInput.value = d.memo || '';
    if (el.repeatCheck) el.repeatCheck.checked = !!d.repeatMonthly;
    if (el.catWrap) {
      el.catWrap.innerHTML = CATS.map(function (c) {
        return '<button type="button" class="lg-cat' + (c.id === d.category ? ' is-on' : '') + '" data-cat="' + c.id + '">' + c.emoji + ' ' + c.label + '</button>';
      }).join('');
    }
    if (el.entryDelete) el.entryDelete.hidden = !S.editing;
    if (el.entryError) el.entryError.hidden = true;
    if (el.repeatHint) el.repeatHint.hidden = true;
  }
  function saveEntry() {
    var d = S.draft;
    if (!d) return;
    var amount = Number(digits(el.amountInput && el.amountInput.value)) || 0;
    var date = el.dateInput ? String(el.dateInput.value || '').trim() : '';
    if (!amount) { showEntryError('금액을 넣어 주세요.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { showEntryError('날짜를 골라 주세요.'); return; }
    d.amount = amount;
    d.date = date;
    d.memo = String((el.memoInput && el.memoInput.value) || '').trim().slice(0, 120);
    d.repeatMonthly = !!(el.repeatCheck && el.repeatCheck.checked);
    /* 직접 적어 넣을 때도 월드클래스 입금은 장부에 남기지 않습니다(고정 규칙). */
    if (d.type === 'income' && isWorldClass(d.memo)) {
      showEntryError('월드클래스 입금은 출납부에 넣지 않도록 고정돼 있어요.');
      return;
    }
    if (el.entrySave) el.entrySave.disabled = true;
    var p = S.editing
      ? window.LedgerCloud.updateEntry(S.editing, d)
      : window.LedgerCloud.addEntry(d);
    p.then(function () {
      if (el.entrySave) el.entrySave.disabled = false;
      el.entryModal.hidden = true;
      toast(S.editing ? '내역을 고쳤어요' : '내역을 저장했어요');
      S.editing = null;
      renderMain();
    }).catch(function (err) {
      if (el.entrySave) el.entrySave.disabled = false;
      showEntryError('저장하지 못했어요 · ' + (err && (err.code || err.message) || '오류'));
    });
  }

  function showEntryError(msg) {
    if (!el.entryError) return;
    el.entryError.textContent = msg;
    el.entryError.hidden = false;
  }

  function deleteEntry() {
    if (!S.editing) return;
    var target = null;
    S.entries.forEach(function (e) { if (e.id === S.editing) target = e; });
    var msg = target && target.repeatMonthly
      ? '매월 반복하는 고정 내역이에요.\n반복을 그만두고 이 내역을 지울까요?'
      : '이 내역을 지울까요?\n금전출납부에서 사라져요.';
    if (!window.confirm(msg)) return;
    window.LedgerCloud.deleteEntry(S.editing).then(function () {
      S.editing = null;
      el.entryModal.hidden = true;
      toast('내역을 지웠어요');
      renderMain();
    }).catch(function () { showEntryError('지우지 못했어요. 인터넷 연결을 확인해 주세요.'); });
  }

  /* ---------------- 문자·카톡 자동 입력(파싱) ---------------- */
  var ISSUERS = [
    { re: /(KB\s*국민카드|국민카드)/i, name: 'KB국민카드', method: 'card' },
    { re: /(KB\s*국민은행|국민은행)/i, name: 'KB국민은행', method: 'account' },
    { re: /(현대카드|현대카드M|현대)/i, name: '현대카드', method: 'card' },
    { re: /(삼성카드|삼성)/i, name: '삼성카드', method: 'card' },
    { re: /(신한카드|신한)/i, name: '신한카드', method: 'card' },
    { re: /(롯데카드|롯데)/i, name: '롯데카드', method: 'card' },
    { re: /(하나카드)/i, name: '하나카드', method: 'card' },
    { re: /(하나은행)/i, name: '하나은행', method: 'account' },
    { re: /(우리카드)/i, name: '우리카드', method: 'card' },
    { re: /(우리은행)/i, name: '우리은행', method: 'account' },
    { re: /(BC카드|BC\b)/i, name: 'BC카드', method: 'card' },
    { re: /(NH농협카드|농협카드)/i, name: 'NH농협카드', method: 'card' },
    { re: /(NH농협|농협|NH)/i, name: 'NH농협', method: 'account' },
    { re: /(SC제일은행|SC제일|SC은행|SC\b)/i, name: 'SC제일은행', method: 'account' },
    { re: /(IBK기업은행|기업은행|IBK)/i, name: 'IBK기업은행', method: 'account' },
    { re: /(카카오뱅크)/i, name: '카카오뱅크', method: 'account' },
    { re: /(케이뱅크)/i, name: '케이뱅크', method: 'account' },
    { re: /(토스뱅크)/i, name: '토스뱅크', method: 'account' },
    { re: /(카카오페이)/i, name: '카카오페이', method: 'card' },
    { re: /(네이버페이)/i, name: '네이버페이', method: 'card' },
    { re: /(토스페이|토스)/i, name: '토스페이', method: 'card' },
    { re: /(삼성페이)/i, name: '삼성페이', method: 'card' },
    { re: /(애플페이)/i, name: '애플페이', method: 'card' },
    { re: /(페이코)/i, name: '페이코', method: 'card' },
    { re: /(우체국|우체국은행)/i, name: '우체국', method: 'account' },
    { re: /(수협|신협|새마을금고)/i, name: '수협', method: 'account' }
  ];

  var STORE_WORDS = /(식자재|도매|삼마|멍게|청과|농산|수산|축산|PC방|피시방|옥스|정육|반찬|유통)/;
  var CAT_WORDS = [
    { cat: 'ingredient', re: /(식자재|도매|삼마|멍게|청과|농산|수산|축산|정육|채소|과일|마트\s*도매|식봄|푸드)/ },
    { cat: 'labor', re: /(급여|시급|인건비|알바|일당|주휴|상여)/ },
    { cat: 'utility', re: /(월세|임대|관리비|전기|수도|가스|도시가스|통신|인터넷|KT|SKT|SK브로드|LG유플러스|LGU|한국전력|상하수도|공과금)/ },
    { cat: 'card', re: /(카드대금|결제대금|카드값|이용대금|청구금액|자동이체.*카드)/ },
    { cat: 'sales', re: /(매출|정산|판매|POS|입금.*매장|매장.*입금)/ },
    { cat: 'living', re: /(마트|편의점|GS25|CU|이마트|홈플러스|롯데마트|코스트코|배달|쿠팡|식당|커피|스타벅스|약국|병원|주유|택시|버스|지하철)/ }
  ];

  var EXCLUDE_AMOUNT = /(누적|잔액|한도|포인트|마일리지|개월|할부\s*개월|이자율|수수료율|잔여)/;

  function parseAmounts(text) {
    var re = /(\d[\d,]{2,13})\s*원|원\s*(\d[\d,]{2,13})/g;
    var list = [];
    var m;
    while ((m = re.exec(text))) {
      var raw = m[1] || m[2];
      var idx = m.index;
      var prefix = text.slice(Math.max(0, idx - 12), idx);
      var value = Number(String(raw).replace(/[^0-9]/g, '')) || 0;
      if (!value) continue;
      list.push({ value: value, index: idx, excluded: EXCLUDE_AMOUNT.test(prefix) });
    }
    return list;
  }

  function parseLine(line) {
    var raw = String(line || '').trim();
    if (!raw) return null;
    var text = raw.replace(/\s+/g, ' ');
    var amounts = parseAmounts(text);
    var usable = amounts.filter(function (a) { return !a.excluded && a.value >= 10; });
    if (!usable.length) return null;

    /* 날짜 */
    var date = '';
    var dmy = /(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})/.exec(text);
    if (dmy) {
      date = iso(Number(dmy[1]), Number(dmy[2]), Number(dmy[3]));
    } else {
      var md = /(\d{1,2})\s*[\/.\-]\s*(\d{1,2})(?!\d)/.exec(text);
      var kmd = /(\d{1,2})월\s*(\d{1,2})일/.exec(text);
      if (md) {
        date = safeMD(Number(md[1]), Number(md[2]));
      } else if (kmd) {
        date = safeMD(Number(kmd[1]), Number(kmd[2]));
      } else if (/그제|그저께/.test(text)) {
        date = shiftISO(-2);
      } else if (/어제/.test(text)) {
        date = shiftISO(-1);
      } else if (/(\d{1,2})\s*일\s*전/.test(text)) {
        var dd = Number(/(\d{1,2})\s*일\s*전/.exec(text)[1]);
        date = shiftISO(-dd);
      }
    }
    if (!date) date = todayISO();

    /* 수입/지출 */
    var type = 'expense';
    if (/(승인\s*취소|취소\s*승인|환불|입금|매출|정산|충전|받았|받음|캐시백|적립|이자)/.test(text)) type = 'income';
    if (/(승인\s*취소|취소\s*승인)/.test(text) && !/입금/.test(text)) type = 'income';

    /* 카드사/은행 */
    var issuer = '';
    var method = '';
    for (var i = 0; i < ISSUERS.length; i++) {
      if (ISSUERS[i].re.test(text)) { issuer = ISSUERS[i].name; method = ISSUERS[i].method; break; }
    }
    if (!method) {
      if (/현금/.test(text)) method = 'cash';
      else if (/(은행|계좌|ATM)/.test(text)) method = 'account';
      else method = 'card';
    }

    /* 금액: 승인/결제/입금/출금 글자와 가까운 것 → 첫 번째 */
    var amount = usable[0].value;
    for (var k = 0; k < usable.length; k++) {
      var near = text.slice(Math.max(0, usable[k].index - 14), usable[k].index);
      if (/(승인|결제|입금|출금|이체|사용|청구)/.test(near)) { amount = usable[k].value; break; }
    }

    /* 내용(가맹점·적요) */
    var memo = text
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\(주\)/g, ' ')
      .replace(/\d{4}[.\-\/]\d{1,2}[.\-\/]\d{1,2}/g, ' ')
      .replace(/\d{1,2}\s*[\/.\-]\s*\d{1,2}/g, ' ')
      .replace(/\d{1,2}:\d{2}(:\d{2})?/g, ' ')
      .replace(/[\d,]+\s*원/g, ' ')
      .replace(/(승인\s*취소|취소\s*승인|승인번호|승인|결제|입금|출금|이체|자동이체|누적|잔액|사용|환불|취소|정상|일시불|할부|가맹점|포인트|적립|Web발신|web발신|안내|알림|님|건)/g, ' ')
      .replace(/\b\d{5,}\b/g, ' ')
      .replace(/[|:·•\-–—>]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    memo = memo.replace(/^[,\s]+|[,\s]+$/g, '').slice(0, 30);
    if (!memo) memo = issuer || (type === 'income' ? '입금' : '결제');

    /* 영역·분류 */
    var area = 'personal';
    if (STORE_WORDS.test(text) || (type === 'income' && /(매출|정산|POS)/.test(text))) area = 'store';
    var cat = '';
    for (var c = 0; c < CAT_WORDS.length; c++) {
      if (CAT_WORDS[c].re.test(text)) { cat = CAT_WORDS[c].cat; break; }
    }
    if (!cat) {
      if (type === 'income') cat = area === 'store' ? 'sales' : 'etc';
      else cat = 'etc';
    }
    if (type === 'income' && area === 'store') cat = 'sales';

    return {
      full: raw,
      date: date,
      type: type,
      area: area,
      category: cat,
      amount: amount,
      method: method,
      memo: memo,
      issuer: issuer,
      raw: raw,
      include: true
    };
  }

  function safeMD(month, day) {
    if (!(month >= 1 && month <= 12) || !(day >= 1 && day <= 31)) return todayISO();
    var now = new Date();
    var y = now.getFullYear();
    var candidate = new Date(y, month - 1, day);
    if (candidate.getTime() > now.getTime() + 2 * 86400000) candidate = new Date(y - 1, month - 1, day);
    return iso(candidate.getFullYear(), candidate.getMonth() + 1, candidate.getDate());
  }

  function shiftISO(days) {
    var d = new Date();
    d.setDate(d.getDate() + days);
    return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  function parseMessages(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var out = [];
    var skipped = [];
    var seen = {};
    lines.forEach(function (line) {
      var item = parseLine(line);
      if (!item) return;
      if (excludeHit(item)) { skipped.push(item); return; }
      var key = item.date + '|' + item.amount + '|' + item.memo;
      if (seen[key]) return;
      seen[key] = true;
      out.push(item);
    });
    if (!out.length) {
      var single = parseLine(String(text || '').replace(/\n/g, ' '));
      if (single) {
        if (excludeHit(single)) skipped.push(single);
        else out.push(single);
      }
    }
    S.lastExcluded = skipped;
    return out;
  }

  /* 이미 있는 내역과 같은지(중복) */
  function isDuplicate(item) {
    return S.entries.some(function (e) {
      return e.date === item.date && Math.round(e.amount) === Math.round(item.amount) && (e.memo || '') === (item.memo || '');
    });
  }

  function openPaste() {
    S.parsed = [];
    if (el.pasteArea) el.pasteArea.value = '';
    renderParsed();
    if (el.pasteModal) el.pasteModal.hidden = false;
    setTimeout(function () { try { el.pasteArea.focus(); } catch (e) { /* 무시 */ } }, 80);
  }

  function runParse() {
    var text = el.pasteArea ? el.pasteArea.value : '';
    S.parsed = parseMessages(text);
    S.parsed.forEach(function (p) { p.dup = isDuplicate(p); p.include = !p.dup; });
    renderParsed();
    if (!S.parsed.length && text.trim()) {
      var skip = describeExcluded(S.lastExcluded);
      toast(skip ? skip + '했어요' : '금액이 들어간 줄을 찾지 못했어요. 문자를 그대로 붙여넣어 주세요');
    }
  }

  function renderParsed() {
    if (el.parsedWrap) {
      if (!S.parsed.length) {
        el.parsedWrap.innerHTML = '<p class="lg-set-note" style="text-align:center;margin-top:14px">' +
          '카드 결제 문자·은행 입출금 문자·카톡 알림을 <b>그대로 붙여넣고</b> [자동으로 나누기]를 눌러 주세요.<br>여러 건을 한 번에 넣을 수 있어요.</p>';
      } else {
        el.parsedWrap.innerHTML = '<ul class="lg-parsed">' + S.parsed.map(function (p, idx) {
          return '<li class="lg-card' + (p.dup ? ' lg-card--dup' : '') + '" data-idx="' + idx + '">' +
            '<div class="lg-card__top">' +
            '<div class="lg-seg" data-seg="type">' +
            '<button type="button" class="lg-seg__btn' + (p.type === 'income' ? ' is-on lg-seg__btn--in' : '') + '" data-v="income">수입</button>' +
            '<button type="button" class="lg-seg__btn' + (p.type === 'expense' ? ' is-on lg-seg__btn--out' : '') + '" data-v="expense">지출</button>' +
            '</div>' +
            '<div class="lg-seg" data-seg="area">' +
            '<button type="button" class="lg-seg__btn' + (p.area === 'personal' ? ' is-on' : '') + '" data-v="personal">개인</button>' +
            '<button type="button" class="lg-seg__btn' + (p.area === 'store' ? ' is-on' : '') + '" data-v="store">매장</button>' +
            '</div>' +
            (p.dup ? '<span class="lg-dup-note">이미 있는 내역</span>' : '') +
            '</div>' +
            '<div class="lg-card__grid">' +
            '<label class="lg-mini">금액<input type="text" inputmode="numeric" data-f="amount" value="' + won(p.amount) + '" /></label>' +
            '<label class="lg-mini">날짜<input type="date" data-f="date" value="' + p.date + '" /></label>' +
            '<label class="lg-mini">분류<select data-f="category">' + CATS.map(function (c) {
              return '<option value="' + c.id + '"' + (c.id === p.category ? ' selected' : '') + '>' + c.label + '</option>';
            }).join('') + '</select></label>' +
            '<label class="lg-mini">결제수단<select data-f="method">' +
            ['card', 'account', 'cash'].map(function (m) {
              return '<option value="' + m + '"' + (m === p.method ? ' selected' : '') + '>' + METHOD_LABEL[m] + '</option>';
            }).join('') + '</select></label>' +
            '<label class="lg-mini" style="grid-column:1 / -1">내용<input type="text" data-f="memo" value="' + escapeHtml(p.memo) + '" maxlength="40" /></label>' +
            '</div>' +
            '<p class="lg-card__raw">' + escapeHtml(p.raw.slice(0, 120)) + '</p>' +
            '</li>';
        }).join('') + '</ul>';
      }
    }
    if (el.pasteCount) {
      var n = S.parsed.filter(function (p) { return p.include; }).length;
      var skipTxt = describeExcluded(S.lastExcluded);
      el.pasteCount.textContent = S.parsed.length
        ? (S.parsed.length + '건 찾음 · ' + n + '건 등록' + (skipTxt ? ' · 🚫 ' + skipTxt : ''))
        : (skipTxt ? '🚫 ' + skipTxt : '');
    }
    if (el.pasteSave) el.pasteSave.disabled = !S.parsed.some(function (p) { return p.include; });
  }

  function registerParsed() {
    var list = S.parsed.filter(function (p) { return p.include && !excludeHit(p); });
    if (!list.length) return;
    if (el.pasteSave) el.pasteSave.disabled = true;
    var chain = Promise.resolve();
    var saved = 0;
    list.forEach(function (p) {
      chain = chain.then(function () {
        return window.LedgerCloud.addEntry({
          type: p.type, area: p.area, category: p.category, amount: p.amount,
          date: p.date, method: p.method, memo: p.memo, repeatMonthly: false, source: 'paste'
        }).then(function () { saved++; }).catch(function () { /* 한 건 실패는 넘어감 */ });
      });
    });
    chain.then(function () {
      if (el.pasteSave) el.pasteSave.disabled = false;
      el.pasteModal.hidden = true;
      toast(saved + '건을 출납부에 넣었어요');
      S.parsed = [];
      renderMain();
    });
  }

  /* ---------------- APK 알림 자동 수집 ---------------- */
  function hasBridge() {
    return !!(window.AndroidApp && typeof window.AndroidApp.getPendingAutoEntries === 'function');
  }

  function notificationAccess() {
    try {
      return !!(window.AndroidApp && typeof window.AndroidApp.hasNotificationAccess === 'function' && window.AndroidApp.hasNotificationAccess());
    } catch (e) { return false; }
  }

  function collectPending() {
    if (!hasBridge()) { S.pending = []; S.pendingSkipped = []; renderPending(); renderTab(); return; }
    var raw = '';
    try { raw = window.AndroidApp.getPendingAutoEntries() || '[]'; } catch (e) { raw = '[]'; }
    var items = [];
    try { items = JSON.parse(raw) || []; } catch (e) { items = []; }
    var parsed = [];
    var skipped = [];
    items.forEach(function (it) {
      var body = (it && it.text ? String(it.text) : '').trim();
      var title = (it && it.title ? String(it.title) : '').trim();
      /* 알림 본문에 금액이 있으면 제목(보통 카드사·보낸 사람 이름)은 빼고 본문만 읽습니다. */
      var text = /[\d,]+\s*원/.test(body) ? body : (title + ' ' + body).trim();
      if (!text) return;
      var p = parseLine(text);
      if (!p) return;
      p.raw = text;
      /* 본문에 금액이 있으면 제목이 빠지므로, 제외 키워드 판정은 제목+본문 전체로 합니다. */
      p.full = (title + ' ' + body).trim();
      p.app = (it && it.app) || '';
      p.pkg = (it && it.pkg) || '';
      p.when = (it && it.time) || '';
      if (S.financeOnly && !isFinanceNotification(p)) { p.skipReason = 'non_finance'; skipped.push(p); return; }
      if (excludeHit(p)) { p.skipReason = 'exclude'; skipped.push(p); return; }
      p.dup = isDuplicate(p);
      p.include = !p.dup;
      parsed.push(p);
    });
    S.pendingSkipped = skipped;
    S.pending = parsed;
    renderPending();
    renderTab();
    if (S.autoImmediate && parsed.length) applyPending(true);
  }

  /* 그사이 제외 키워드가 켜졌거나 추가됐을 때도 이미 대기함에 들어와 있던 내역을 걸러냅니다. */
  function prunePending() {
    var gone = [];
    S.pending = (S.pending || []).filter(function (p) {
      if (S.financeOnly && !isFinanceNotification(p)) { p.skipReason = 'non_finance'; gone.push(p); return false; }
      if (excludeHit(p)) { p.skipReason = 'exclude'; gone.push(p); return false; }
      return true;
    });
    if (gone.length) {
      var seen = {};
      (S.pendingSkipped || []).forEach(function (p) { seen[normKw(p.full || p.raw || '') + '|' + p.amount] = true; });
      gone.forEach(function (p) {
        var k = normKw(p.full || p.raw || '') + '|' + p.amount;
        if (seen[k]) return;
        seen[k] = true;
        (S.pendingSkipped = S.pendingSkipped || []).push(p);
      });
    }
    return gone.length;
  }

  function renderPending() {
    if (!el.pendingCard) return;
    prunePending();
    var list = S.pending || [];
    var skipTxt = describeExcluded(S.pendingSkipped);
    el.pendingCard.hidden = (!list.length && !skipTxt) || !S.unlocked;
    if (el.pendingApply) el.pendingApply.hidden = !list.length;
    if (el.pendingSkipped) {
      el.pendingSkipped.hidden = !skipTxt;
      el.pendingSkipped.textContent = skipTxt ? '🚫 ' + skipTxt + '했어요 — 알림이 와도 출납부에 넣지 않습니다' : '';
    }
    if (!list.length) {
      if (el.pendingCount) el.pendingCount.textContent = '0건';
      if (el.pendingList) el.pendingList.innerHTML = '';
      if (el.pendingReady) el.pendingReady.textContent = '대기 0건';
      return;
    }
    if (el.pendingCount) el.pendingCount.textContent = list.length + '건';
    if (el.pendingList) {
      el.pendingList.innerHTML = list.map(function (p) {
        return '<li class="lg-pending__row"><b>' + (p.type === 'income' ? '+' : '−') + won(p.amount) + '원</b>' +
          '<span>' + p.date.slice(5).replace('-', '/') + ' · ' + escapeHtml(p.memo) + '</span></li>';
      }).join('');
    }
    if (el.pendingReady) el.pendingReady.textContent = '대기 ' + list.length + '건';
  }

  function applyPending(silent) {
    prunePending();
    var list = (S.pending || []).filter(function (p) { return p.include && !excludeHit(p); });
    if (!list.length) { toast('반영할 내역이 없어요'); return; }
    if (!silent && !window.confirm(list.length + '건을 출납부에 넣을까요?\n넣은 뒤에도 날짜별로 고칠 수 있어요.')) return;
    S.applying = true;
    var chain = Promise.resolve();
    var saved = 0;
    list.forEach(function (p) {
      chain = chain.then(function () {
        return window.LedgerCloud.addEntry({
          type: p.type, area: p.area, category: p.category, amount: p.amount,
          date: p.date, method: p.method, memo: p.memo, repeatMonthly: false, source: 'auto'
        }).then(function () { saved++; }).catch(function () { /* 무시 */ });
      });
    });
    chain.then(function () {
      S.applying = false;
      try { if (window.AndroidApp && window.AndroidApp.clearPendingAutoEntries) window.AndroidApp.clearPendingAutoEntries(); } catch (e) { /* 무시 */ }
      S.pending = [];
      renderPending();
      renderTab();
      renderMain();
      toast(saved + '건을 자동으로 넣었어요');
    });
  }

  function clearPending() {
    if (!window.confirm('자동 수집한 대기 내역을 지울까요?\n출납부에는 들어가지 않아요.')) return;
    try { if (window.AndroidApp && window.AndroidApp.clearPendingAutoEntries) window.AndroidApp.clearPendingAutoEntries(); } catch (e) { /* 무시 */ }
    S.pending = [];
    S.pendingSkipped = [];
    renderPending();
    renderTab();
  }

  /* ---------------- 요약 복사 · CSV ---------------- */
  function buildKakao() {
    var occ = monthOccurrences(S.y, S.m);
    var all = totals(occ, true);
    var store = totals(occ.filter(function (i) { return i.e.area === 'store'; }), true);
    var personal = totals(occ.filter(function (i) { return i.e.area === 'personal'; }), true);
    var byCat = {};
    occ.forEach(function (item) {
      var e = item.e;
      if (e.type !== 'expense') return;
      byCat[e.category] = (byCat[e.category] || 0) + e.amount;
    });
    var catRows = Object.keys(byCat).map(function (k) { return { label: catLabel(k), amount: byCat[k] }; })
      .sort(function (a, b) { return b.amount - a.amount; });
    var lines = [];
    lines.push('💰 ' + S.y + '년 ' + (S.m + 1) + '월 금전출납부');
    lines.push('총수입 ' + won(all.income) + '원 · 총지출 ' + won(all.expense) + '원');
    lines.push('순수익 ' + (all.net >= 0 ? '+' : '-') + won(Math.abs(all.net)) + '원');
    lines.push('');
    lines.push('· 매장: 수입 ' + won(store.income) + ' / 지출 ' + won(store.expense) + ' (순 ' + (store.net >= 0 ? '+' : '-') + won(Math.abs(store.net)) + ')');
    lines.push('· 개인: 수입 ' + won(personal.income) + ' / 지출 ' + won(personal.expense) + ' (순 ' + (personal.net >= 0 ? '+' : '-') + won(Math.abs(personal.net)) + ')');
    if (catRows.length) {
      lines.push('');
      lines.push('[지출 많은 순]');
      catRows.forEach(function (r) { lines.push('· ' + r.label + ' ' + won(r.amount) + '원'); });
    }
    var recent = occ.filter(function (i) { return i.e.type === 'expense'; }).slice(-6).reverse();
    if (recent.length) {
      lines.push('');
      lines.push('[최근 지출]');
      recent.forEach(function (i) {
        lines.push('· ' + Number(i.date.slice(5, 7)) + '/' + Number(i.date.slice(8, 10)) + ' ' + entryTitle(i.e) + ' −' + won(i.e.amount) + '원');
      });
    }
    return lines.join('\n');
  }

  function csvText() {
    var rows = [['날짜', '구분', '영역', '분류', '금액', '결제수단', '내용', '매월반복']];
    visibleEntries().slice().sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); }).forEach(function (e) {
      rows.push([
        e.date,
        e.type === 'income' ? '수입' : '지출',
        AREA_LABEL[e.area] || '',
        catLabel(e.category),
        String(e.amount),
        METHOD_LABEL[e.method] || '',
        e.memo || '',
        e.repeatMonthly ? 'Y' : ''
      ]);
    });
    return '\ufeff' + rows.map(function (r) {
      return r.map(function (v) {
        var s = String(v == null ? '' : v);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
  }

  function exportCsv() {
    if (!visibleEntries().length) { toast('내보낼 내역이 없어요'); return; }
    var name = '금전출납부-' + S.y + pad2(S.m + 1) + '.csv';
    var text = csvText();
    if (window.AndroidApp && typeof window.AndroidApp.saveTextFile === 'function') {
      try {
        var saved = window.AndroidApp.saveTextFile(name, text);
        if (saved) { toast('CSV를 폰에 저장했어요 · ' + saved); return; }
      } catch (e) { /* 아래 복사로 */ }
    }
    try {
      var blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('CSV 파일을 내려받았어요 (엑셀에서 열면 됩니다)');
    } catch (e) {
      copyText(text, 'CSV 내용을 복사했어요. 엑셀에 붙여넣으세요');
    }
  }

  /* ---------------- PIN ---------------- */
  function unlockWithPin(pin) {
    if (Date.now() < pinWaitUntil()) {
      showLockError('너무 여러 번 틀렸어요. 잠시 뒤에 다시 넣어 주세요.');
      return;
    }
    if (!/^\d{4}$/.test(pin)) { showLockError('4자리 숫자를 넣어 주세요.'); return; }
    checkPin(pin).then(function (res) {
      if (res.noPin) {
        return setFirstPin(pin).then(function () {
          pinClearTries();
          S.unlocked = true;
          if (el.lockPin) el.lockPin.value = '';
          if (el.lockError) el.lockError.hidden = true;
          showMain();
          collectPending();
          toast('출납부 PIN을 새로 정했어요 · 다음부터 이 PIN으로 열립니다');
        });
      }
      if (!res.ok) {
        var rec = pinMissOnce();
        if (rec.blocked) {
          showLockError('5번 틀렸어요. 1분 뒤에 다시 넣어 주세요.');
        } else {
          showLockError('PIN이 맞지 않아요. (' + rec.tries + '/' + PIN_MAX_TRY + ')');
        }
        if (el.lockPin) el.lockPin.value = '';
        return;
      }
      pinClearTries();
      S.unlocked = true;
      if (el.lockPin) el.lockPin.value = '';
      if (el.lockError) el.lockError.hidden = true;
      showMain();
      collectPending();
    });
  }

  function showLockError(msg) {
    if (!el.lockError) return;
    el.lockError.textContent = msg;
    el.lockError.hidden = false;
  }

  function grantDevice(pin) {
    if (!/^\d{4}$/.test(pin)) { showGrantError('4자리 숫자를 넣어 주세요.'); return; }
    checkPin(pin).then(function (res) {
      if (res.noPin) {
        return setFirstPin(pin).then(function () { finishGrant(true); });
      }
      if (!res.ok) { showGrantError('PIN이 맞지 않아요.'); return; }
      finishGrant(false);
    }).catch(function () { showGrantError('인터넷 연결을 확인해 주세요.'); });
  }

  function finishGrant(first) {
    S.owner = true;
    S.unlocked = true;
    lsSet(LS_OWNER, '1');
    if (el.grantModal) el.grantModal.hidden = true;
    if (el.grantPin) el.grantPin.value = '';
    renderTab();
    if (!S.active) enterLedger(); else showMain();
    ensureCloud().then(function () { collectPending(); });
    toast(first
      ? '이 기기에서 출납부를 켰어요 · 새 PIN으로 잠겨 있어요'
      : '이 기기에서 출납부를 켰어요 · PIN으로 잠겨 있어요');
  }

  function showGrantError(msg) {
    if (!el.grantError) return;
    el.grantError.textContent = msg;
    el.grantError.hidden = false;
  }

  function changePin() {
    var cur = el.pinCur ? digits(el.pinCur.value) : '';
    var n1 = el.pinNew ? digits(el.pinNew.value) : '';
    var n2 = el.pinNew2 ? digits(el.pinNew2.value) : '';
    if (!/^\d{4}$/.test(n1)) { showPinError('새 PIN은 4자리 숫자로 넣어 주세요.'); return; }
    if (n1 !== n2) { showPinError('새 PIN을 두 번 똑같이 넣어 주세요.'); return; }
    checkPin(cur).then(function (res) {
      if (!res.noPin && !res.ok) { showPinError('지금 PIN이 맞지 않아요.'); return; }
      return window.LedgerCloud.savePin(n1).then(function () {
        if (el.pinCur) el.pinCur.value = '';
        if (el.pinNew) el.pinNew.value = '';
        if (el.pinNew2) el.pinNew2.value = '';
        if (el.pinError) el.pinError.hidden = true;
        toast('출납부 PIN을 바꿨어요');
      });
    }).catch(function () { showPinError('PIN을 바꾸지 못했어요. 인터넷 연결을 확인해 주세요.'); });
  }

  function showPinError(msg) {
    if (!el.pinError) return;
    el.pinError.textContent = msg;
    el.pinError.hidden = false;
  }

  /* ---------------- 설정 · 권한 ---------------- */
  function renderExcludes() {
    if (!el.exclList) return;
    /* 고정 규칙 — 끄거나 지울 수 없습니다. */
    var locked = '<li class="lg-excl__row lg-excl__row--lock">' +
      '<span class="lg-excl__kw">🔒 월드클래스 입금</span>' +
      '<span class="lg-excl__lock">항상 제외</span>' +
      '<span class="lg-excl__lock">월클 · WORLDCLASS 포함</span>' +
      '</li>';
    var list = S.excludes || [];
    if (!list.length) {
      el.exclList.innerHTML = locked + '<li class="lg-excl__empty">직접 넣은 키워드는 없어요 · 월드클래스 입금은 위처럼 항상 빠집니다</li>';
      return;
    }
    el.exclList.innerHTML = locked + list.map(function (x, i) {
      return '<li class="lg-excl__row" data-idx="' + i + '">' +
        '<span class="lg-excl__kw">' + escapeHtml(x.kw) + '</span>' +
        '<label class="lg-excl__on"><input type="checkbox" data-act="on"' + (x.on !== false ? ' checked' : '') + ' /> 사용</label>' +
        '<select data-act="mode" aria-label="제외 범위">' +
        '<option value="income"' + (x.mode !== 'all' ? ' selected' : '') + '>입금만</option>' +
        '<option value="all"' + (x.mode === 'all' ? ' selected' : '') + '>입금·지출</option>' +
        '</select>' +
        '<button type="button" class="lg-excl__del" data-act="del" aria-label="키워드 삭제">✕</button>' +
        '</li>';
    }).join('');
  }

  function renderSettings() {
    if (el.autoCheck) el.autoCheck.checked = !!S.autoImmediate;
    if (el.financeCheck) el.financeCheck.checked = !!S.financeOnly;
    renderExcludes();
    if (el.notifyState) {
      if (!hasBridge()) {
        el.notifyState.innerHTML = '<span class="lg-badge">웹 버전</span> 폰 앱(APK 1.5)에서 켤 수 있어요';
      } else if (notificationAccess()) {
        el.notifyState.innerHTML = '<span class="lg-badge lg-badge--on">켜짐</span> 카드·은행·카톡 입출금 알림을 모으는 중';
      } else {
        el.notifyState.innerHTML = '<span class="lg-badge lg-badge--off">꺼짐</span> 알림 접근 권한을 한 번 켜 주세요';
      }
    }
    if (el.notifyOpen) el.notifyOpen.hidden = !hasBridge();
    if (el.setTotal) {
      var hid = hiddenEntries().length;
      el.setTotal.textContent = '저장된 내역 ' + visibleEntries().length + '건'
        + (hid ? ' (월드클래스 입금 ' + hid + '건은 가려 둠)' : '')
        + ' · 비공개 출납부 방(가족·매장과 분리)';
    }
    if (el.wcClean) {
      var hid2 = hiddenEntries().length;
      el.wcClean.hidden = !hid2;
      el.wcClean.textContent = '기존 월드클래스 입금 ' + hid2 + '건 정리하기';
    }
    if (el.wcNote) {
      var hid3 = hiddenEntries().length;
      el.wcNote.textContent = hid3
        ? '이미 장부에 들어간 월드클래스 입금 ' + hid3 + '건은 화면·합계·CSV에서 가려져 있어요. 완전히 지우려면 위 정리 버튼을 눌러 주세요.'
        : '지금 장부에 남아 있는 월드클래스 입금은 없어요.';
    }
    if (el.codeNow) el.codeNow.textContent = window.LedgerCloud && window.LedgerCloud.currentCode
      ? '복구 코드: ' + window.LedgerCloud.currentCode()
      : '';
  }

  function openSettings() {
    renderSettings();
    if (el.settingsModal) el.settingsModal.hidden = false;
  }

  function toggleAuto(on) {
    S.autoImmediate = !!on;
    lsSet(LS_AUTO, S.autoImmediate ? '1' : '');
    toast(S.autoImmediate ? '새 알림을 받으면 바로 출납부에 넣어요' : '자동 반영을 껐어요 · 대기함에서 직접 넣을 수 있어요');
  }

  function toggleFinance(on) {
    S.financeOnly = !!on;
    lsSet(LS_FINANCE, S.financeOnly ? '1' : '0');
    collectPending();
    toast(S.financeOnly ? '카드·은행 알림만 모읍니다' : '금액이 있는 모든 알림을 모읍니다');
  }

  function turnOffDevice() {
    if (!window.confirm('이 기기에서 출납부를 숨길까요?\n\n장부 내용은 서버에 그대로 남고, 다시 PIN을 넣으면 또 열 수 있어요.')) return;
    S.owner = false;
    S.unlocked = false;
    lsDel(LS_OWNER);
    if (el.settingsModal) el.settingsModal.hidden = true;
    leaveLedger();
    renderTab();
    toast('이 기기에서 출납부를 숨겼어요');
  }

  /* ---------------- 🏦 대출 현황 ---------------- */
  /* 대출 한 건 = { id, name, balance(남은 잔액), monthly(매월 상환액), day(출금일 '10' 또는 '5·10'), memo }
     개인 금융 정보라 소스에는 아무 값도 두지 않고, 이 기기의 비공개 출납부 방(Firestore)·localStorage에만 듭니다. */
  function loanId() {
    return 'ln' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function normalizeLoan(x) {
    var d = x || {};
    return {
      id: String(d.id || '') || loanId(),
      name: String(d.name || '').slice(0, 40).trim() || '대출',
      balance: Math.max(0, Math.round(Number(d.balance) || 0)),
      monthly: Math.max(0, Math.round(Number(d.monthly) || 0)),
      day: normalizeDay(d.day),
      memo: String(d.memo || '').slice(0, 80).trim()
    };
  }

  function normalizeDay(v) {
    var nums = String(v == null ? '' : v).match(/\d{1,2}/g) || [];
    var out = [];
    nums.forEach(function (n) {
      var k = Number(n);
      if (k >= 1 && k <= 31 && out.indexOf(String(k)) < 0) out.push(String(k));
    });
    return out.slice(0, 4).join('·');
  }

  function dayText(day) {
    var nums = String(day || '').match(/\d{1,2}/g) || [];
    if (!nums.length) return '출금일 미지정';
    return '매월 ' + nums.join('·') + '일';
  }

  function loadLoansLocal() {
    try {
      var arr = JSON.parse(lsGet(LS_LOANS) || '[]');
      if (!Array.isArray(arr)) return [];
      return arr.map(normalizeLoan);
    } catch (e) { return []; }
  }

  function saveLoansLocal() {
    try { lsSet(LS_LOANS, JSON.stringify(S.loans || [])); } catch (e) { /* 무시 */ }
  }

  /* 저장 — 기기에 먼저 쓰고, 연결돼 있으면 비공개 방에도 올립니다. */
  function persistLoans() {
    saveLoansLocal();
    renderLoans();
    if (window.LedgerCloud && window.LedgerCloud.saveLoans) {
      window.LedgerCloud.saveLoans(S.loans).catch(function () {
        toast('이 기기에 저장했어요 · 다른 기기와는 연결되면 다시 맞춰요');
      });
    }
  }

  /* 방 문서에 저장된 대출 목록을 받아 옵니다. */
  function applyRoomLoans(room) {
    if (!room) return;
    var remote = null;
    try { remote = Array.isArray(room.loans) ? room.loans : null; } catch (e) { remote = null; }
    if (remote) {
      S.loans = remote.map(normalizeLoan);
      saveLoansLocal();
      if (S.active && S.unlocked) renderLoans();
      return;
    }
    /* 방에는 아직 없음 — 이 기기에 있던 목록을 한 번만 올립니다. */
    if (!S.loansPushed && S.loans.length && window.LedgerCloud && window.LedgerCloud.saveLoans) {
      S.loansPushed = true;
      window.LedgerCloud.saveLoans(S.loans).catch(function () { S.loansPushed = false; });
    }
  }

  /* 다음 상환일 — 이번 달·다음 달 출금일 중 가장 가까운 건 */
  function nextLoanDue() {
    var today = todayISO();
    var t = parseISO(today);
    var best = null;
    (S.loans || []).forEach(function (l) {
      var days = String(l.day || '').match(/\d{1,2}/g) || [];
      days.forEach(function (ds) {
        var dn = Math.min(31, Math.max(1, Number(ds) || 0));
        if (!dn) return;
        [0, 1].forEach(function (plus) {
          var dt = new Date(t.y, (t.m - 1) + plus, dn);
          if (dt.getDate() !== dn) return;
          var key = iso(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
          if (key < today) return;
          if (!best || key < best.date) best = { date: key, loan: l };
        });
      });
    });
    return best;
  }

  function renderLoans() {
    if (!el.loanList) return;
    var list = S.loans || [];
    var sumB = 0, sumM = 0, noBal = 0;
    list.forEach(function (l) {
      sumB += Number(l.balance) || 0;
      sumM += Number(l.monthly) || 0;
      if (!Number(l.balance)) noBal++;
    });

    if (el.loanCount) el.loanCount.textContent = list.length + '건';
    if (el.loanSumBalance) el.loanSumBalance.textContent = shortWon(sumB) + '원';
    if (el.loanSumBalanceExact) el.loanSumBalanceExact.textContent = won(sumB) + '원';
    if (el.loanSumMonthly) el.loanSumMonthly.textContent = shortWon(sumM) + '원';
    if (el.loanSumMonthlyExact) el.loanSumMonthlyExact.textContent = won(sumM) + '원';

    var due = nextLoanDue();
    if (el.loanNext) {
      if (due) {
        var dd = parseISO(due.date);
        el.loanNext.innerHTML = '<span class="lg-loan__nextk">다음 상환 · ' + dd.m + '/' + dd.d + '</span>' +
          (due.loan.monthly ? '<b>' + won(due.loan.monthly) + '원</b>' : '') +
          '<em>' + escapeHtml(due.loan.name) + '</em>';
        el.loanNext.hidden = false;
      } else {
        el.loanNext.hidden = true;
      }
    }

    var html = '';
    list.forEach(function (l) {
      html += '<li class="lg-loan__row" data-id="' + escapeHtml(l.id) + '">' +
        '<div class="lg-loan__rowmain">' +
          '<b>' + escapeHtml(l.name) + '</b>' +
          '<span class="lg-loan__meta">' + escapeHtml(dayText(l.day)) +
            (l.monthly ? ' · 월 ' + won(l.monthly) + '원' : '') + '</span>' +
          (l.memo ? '<span class="lg-loan__memo">' + escapeHtml(l.memo) + '</span>' : '') +
        '</div>' +
        '<div class="lg-loan__rowamt">' +
          (l.balance ? won(l.balance) + '<em>원</em>' : '<span class="lg-loan__na">잔액 미확인</span>') +
        '</div>' +
      '</li>';
    });
    el.loanList.innerHTML = html;

    if (el.loanEmpty) el.loanEmpty.hidden = list.length > 0;
    if (el.loanNote) {
      el.loanNote.hidden = !(list.length && noBal);
      if (list.length && noBal) el.loanNote.textContent = '잔액이 비어 있는 대출 ' + noBal + '건은 합계에서 빠져 있어요 · 목록을 눌러 채울 수 있어요';
    }
    if (el.loanCard) el.loanCard.classList.toggle('lg-loan--folded', !S.loanOpen);
    if (el.loanFold) {
      el.loanFold.textContent = S.loanOpen ? '접기' : '펼치기';
      el.loanFold.setAttribute('aria-expanded', S.loanOpen ? 'true' : 'false');
    }
  }

  function openLoanForm(loan) {
    S.loanEdit = loan ? normalizeLoan(loan) : null;
    if (el.loanTitle) el.loanTitle.textContent = S.loanEdit ? '🏦 대출 수정' : '🏦 대출 추가';
    if (el.loanName) el.loanName.value = S.loanEdit ? S.loanEdit.name : '';
    if (el.loanBalance) el.loanBalance.value = S.loanEdit && S.loanEdit.balance ? won(S.loanEdit.balance) : '';
    if (el.loanMonthly) el.loanMonthly.value = S.loanEdit && S.loanEdit.monthly ? won(S.loanEdit.monthly) : '';
    if (el.loanDay) el.loanDay.value = S.loanEdit ? (S.loanEdit.day || '') : '';
    if (el.loanMemo) el.loanMemo.value = S.loanEdit ? (S.loanEdit.memo || '') : '';
    if (el.loanDelete) el.loanDelete.hidden = !S.loanEdit;
    if (el.loanError) el.loanError.hidden = true;
    if (el.loanModal) el.loanModal.hidden = false;
    setTimeout(function () { try { if (el.loanName && !S.loanEdit) el.loanName.focus(); } catch (e) { /* 무시 */ } }, 90);
  }

  function showLoanError(msg) {
    if (!el.loanError) return;
    el.loanError.textContent = msg;
    el.loanError.hidden = false;
  }

  function saveLoan() {
    var name = el.loanName ? String(el.loanName.value || '').trim().slice(0, 40) : '';
    if (!name) { showLoanError('대출명을 넣어 주세요.'); return; }
    var balance = Number(digits(el.loanBalance && el.loanBalance.value)) || 0;
    var monthly = Number(digits(el.loanMonthly && el.loanMonthly.value)) || 0;
    if (!balance && !monthly) { showLoanError('남은 잔액이나 매월 상환액 중 하나는 넣어 주세요.'); return; }
    var day = normalizeDay(el.loanDay && el.loanDay.value);
    var memo = el.loanMemo ? String(el.loanMemo.value || '').trim().slice(0, 80) : '';

    if (S.loanEdit) {
      S.loans = S.loans.map(function (l) {
        if (l.id !== S.loanEdit.id) return l;
        return { id: l.id, name: name, balance: balance, monthly: monthly, day: day, memo: memo };
      });
    } else {
      S.loans = S.loans.concat([{ id: loanId(), name: name, balance: balance, monthly: monthly, day: day, memo: memo }]);
    }
    S.loanEdit = null;
    if (el.loanModal) el.loanModal.hidden = true;
    persistLoans();
    toast('대출 현황을 저장했어요');
  }

  function deleteLoan() {
    if (!S.loanEdit) return;
    if (!window.confirm('이 대출을 목록에서 지울까요?\n잔액·상환 기록도 함께 사라져요.')) return;
    S.loans = S.loans.filter(function (l) { return l.id !== S.loanEdit.id; });
    S.loanEdit = null;
    if (el.loanModal) el.loanModal.hidden = true;
    persistLoans();
    toast('대출을 지웠어요');
  }

  /* ----- 은행 안내 문자·한 줄 붙여넣기 → 대출 목록 ----- */
  function parseMoneyText(s) {
    var t = String(s == null ? '' : s).replace(/,/g, '');
    var total = 0, hit = false, m;
    var re = /(\d+(?:\.\d+)?)\s*(억|만|천)?/g;
    while ((m = re.exec(t))) {
      var v = Number(m[1]);
      if (!isFinite(v)) continue;
      if (m[2] === '억') v *= 100000000;
      else if (m[2] === '만') v *= 10000;
      else if (m[2] === '천') v *= 1000;
      total += v;
      hit = true;
    }
    return hit ? Math.round(total) : 0;
  }

  function dayFromDateValue(v) {
    var s = String(v == null ? '' : v);
    var d = /(\d{4})\s*[년.\-\/]\s*(\d{1,2})\s*[월.\-\/]\s*(\d{1,2})\s*일?/.exec(s);
    if (d) return String(Number(d[3]));
    var m = /(\d{1,2})\s*일/.exec(s);
    if (m) return normalizeDay(m[1]);
    return normalizeDay(s);
  }

  function moneyUnit(u) {
    return u === '억' ? 100000000 : u === '만' ? 10000 : u === '천' ? 1000 : 1;
  }

  function amountRe() {
    return /(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*(억|만|천)?\s*원?/g;
  }

  /* ▶ 대출잔액 : 40,000,000원 같은 은행 안내 문자 한 통 */
  function loanFromSms(text) {
    var f = {};
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var m = /(?:▶\s*)?([^:：▶]{1,24})\s*[:：]\s*(.+)$/.exec(String(line).trim());
      if (!m) return;
      var k = m[1].replace(/\s+/g, '');
      var v = m[2].trim();
      if (/대출상품|상품명|대출명|상품/.test(k)) f.name = f.name || v;
      else if (/^대출금액$/.test(k) && !f.amount) f.amount = parseMoneyText(v);
      else if (/대출잔액|^잔액$|잔여액/.test(k)) f.balance = parseMoneyText(v);
      else if (/예정금액|납입예정|상환예정|원리금|이자/.test(k)) f.monthly = parseMoneyText(v);
      else if (/예정일자|상환일|출금일|납입일/.test(k)) f.day = dayFromDateValue(v);
      else if (/금리/.test(k)) f.rate = v;
    });
    if (!f.name && !f.balance && !f.monthly) return null;
    var memo = [];
    if (f.rate) memo.push('금리 ' + f.rate);
    if (f.amount && !f.balance) memo.push('대출금액 ' + won(f.amount) + '원');
    return normalizeLoan({
      name: f.name || '대출',
      balance: f.balance || f.amount || 0,
      monthly: f.monthly || 0,
      day: f.day || '',
      memo: memo.join(' · ')
    });
  }

  /* 한 줄: "대출명 / 잔액 / 월납입 / 출금일" (순서가 바뀌어도 라벨이 있으면 읽습니다) */
  function loanFromLine(line) {
    var t = String(line == null ? '' : line).trim();
    if (!t) return null;
    if (/^(※|＊|\*|•|■|□|#)/.test(t)) return null;

    /* '1억3,054만'처럼 억·만이 붙은 금액을 하나의 숫자로 펀친다 */
    t = t.replace(/(\d+)\s*억\s*(\d[\d,]*(?:\.\d+)?)\s*(만|천)?/g, function (_all, a, b, u) {
      var v = Number(a) * 100000000 + Number(String(b).replace(/,/g, '')) * moneyUnit(u || '만');
      return ' ' + Math.round(v) + '원 ';
    });

    var day = '';
    var dl = t.match(/(\d{1,2}(?:\s*[·ㆍ]\s*\d{1,2})+)\s*일/);
    if (dl) { day = dl[1]; t = t.replace(dl[0], ' '); }
    else {
      var dm = t.match(/(\d{1,2})\s*일(?:자)?/);
      if (dm) { day = dm[1]; t = t.replace(dm[0], ' '); }
    }
    day = normalizeDay(day);

    function takeLabel(re) {
      var m = re.exec(t);
      if (!m) return 0;
      var v = parseMoneyText(m[1]);
      t = t.replace(m[0], ' ');
      return v;
    }
    var balance = takeLabel(/(?:잔액|잔여액|남은\s*잔액|남은\s*금액)\s*[:：=]?\s*([\d,\.]+\s*(?:억|만|천)?\s*원?)/);
    var monthly = takeLabel(/(?:월\s*(?:납입|상환|불입)|월납입|월상환|원리금|상환액|납입액|이자)\s*[:：=]?\s*([\d,\.]+\s*(?:억|만|천)?\s*원?)/);

    /* 남은 숫자 = 금액(1000원 이상만) */
    var nums = [];
    var re2 = amountRe(), m2;
    while ((m2 = re2.exec(t))) {
      var v = Number(String(m2[1]).replace(/,/g, '')) * moneyUnit(m2[2]);
      if (v >= 1000) nums.push(Math.round(v));
    }
    if (!balance && !monthly) {
      if (nums.length >= 2) { balance = nums[0]; monthly = nums[1]; }
      else if (nums.length === 1) { balance = nums[0]; }
    } else if (!monthly && nums.length) { monthly = nums[0]; }
    else if (!balance && nums.length) { balance = nums[0]; }

    var cleanT = t.replace(amountRe(), ' ')
      .replace(/(잔액|월납입|월상환|원리금|상환액|납입액|출금일|상환일)/g, ' ')
      .replace(/[\/|,;:·•=\u2013\u2014]/g, ' ')
      .replace(/(^|\s)(월|원|잔액|상환|납입|이자|매월)(?=\s|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    var name = cleanT.replace(/^[-–—]+|-+$/g, '').trim();
    if (!name && !balance && !monthly) return null;
    return normalizeLoan({ name: name || '대출', balance: balance, monthly: monthly, day: day, memo: '' });
  }

  function parseLoanText(text) {
    var raw = String(text || '');
    if (!raw.trim()) return [];
    if (/▶/.test(raw) || /대출잔액\s*[:：]/.test(raw)) {
      var one = loanFromSms(raw);
      if (one) return [one];
    }
    var out = [];
    raw.split(/\r?\n/).forEach(function (line) {
      var loan = loanFromLine(line);
      if (loan) out.push(loan);
    });
    if (!out.length) {
      var merged = loanFromLine(raw.replace(/\s*\n\s*/g, ' '));
      if (merged) out.push(merged);
    }
    return out;
  }

  function openLoanPaste() {
    S.loanParsed = [];
    if (el.loanPasteArea) el.loanPasteArea.value = '';
    if (el.loanParsedWrap) el.loanParsedWrap.innerHTML = '';
    if (el.loanPasteCount) el.loanPasteCount.textContent = '';
    if (el.loanPasteSave) el.loanPasteSave.disabled = true;
    if (el.loanPasteModal) el.loanPasteModal.hidden = false;
  }

  function runLoanParse() {
    S.loanParsed = parseLoanText(el.loanPasteArea ? el.loanPasteArea.value : '');
    renderLoanParsed();
  }

  function renderLoanParsed() {
    if (!el.loanParsedWrap) return;
    var list = S.loanParsed || [];
    if (el.loanPasteCount) {
      el.loanPasteCount.textContent = list.length
        ? '대출 ' + list.length + '건을 찾았어요 — 확인하고 아래 버튼을 눌러 주세요'
        : '아직 대출을 찾지 못했어요 · 대출명과 금액을 한 줄로 넣어 주세요';
    }
    if (el.loanPasteSave) el.loanPasteSave.disabled = !list.length;
    el.loanParsedWrap.innerHTML = list.map(function (l, i) {
      return '<div class="lg-loan__prev" data-i="' + i + '">' +
        '<div class="lg-loan__prevmain">' +
          '<b>' + escapeHtml(l.name) + '</b>' +
          '<span>잔액 ' + (l.balance ? won(l.balance) + '원' : '-') + ' · 월 ' + (l.monthly ? won(l.monthly) + '원' : '-') +
          ' · ' + escapeHtml(dayText(l.day)) + '</span>' +
        '</div>' +
        '<button type="button" class="lg-excl__del" data-del="' + i + '" aria-label="이 대출 빼기">✕</button>' +
      '</div>';
    }).join('');
  }

  function applyParsedLoans() {
    var list = S.loanParsed || [];
    if (!list.length) return;
    var added = 0, updated = 0;
    function key(name) { return String(name || '').toLowerCase().replace(/[\s()\[\]{}·.,_-]/g, ''); }
    list.forEach(function (p) {
      var k = key(p.name);
      var hit = null;
      S.loans.forEach(function (l) {
        if (hit) return;
        var lk = key(l.name);
        if (lk === k) { hit = l; return; }
        /* '소상공인 혁신성장촉진자금' ↔ '혁신성장촉진자금'처럼 한쪽 이름이 다른 쪽에 들어 있으면 같은 대출로 봅니다 */
        if (k.length >= 4 && lk.length >= 4 && (lk.indexOf(k) >= 0 || k.indexOf(lk) >= 0)) hit = l;
      });
      if (hit) {
        if (p.balance) hit.balance = p.balance;
        if (p.monthly) hit.monthly = p.monthly;
        if (p.day) hit.day = p.day;
        if (p.memo) hit.memo = p.memo;
        updated++;
      } else {
        S.loans = S.loans.concat([{ id: loanId(), name: p.name, balance: p.balance, monthly: p.monthly, day: p.day, memo: p.memo }]);
        added++;
      }
    });
    S.loanParsed = [];
    if (el.loanPasteModal) el.loanPasteModal.hidden = true;
    persistLoans();
    toast('대출 ' + (added + updated) + '건을 저장했어요' + (added && updated ? ' (새로 ' + added + ' · 고침 ' + updated + ')' : ''));
  }

  /* ---------------- 이벤트 연결 ---------------- */
  function bind() {
    el.view = $('ledgerView');
    el.entryModal = $('lgEntryModal');
    el.dayModal = $('lgDayModal');
    el.pasteModal = $('lgPasteModal');
    el.settingsModal = $('lgSettingsModal');
    el.grantModal = $('lgGrantModal');
    el.dayTitle = $('lgDayTitle');
    el.daySum = $('lgDaySum');
    el.dayList = $('lgDayList');
    el.dayEmpty = $('lgDayEmpty');
    el.pendingCard = $('lgPendingCard');
    el.pendingList = $('lgPendingList');
    el.pendingReady = $('lgPendingReady');
    el.pendingCount = $('lgPendingReady');
    el.pendingSkipped = $('lgPendingSkipped');
    el.pendingApply = $('lgPendingApply');
    el.exclList = $('lgExclList');
    el.exclInput = $('lgExclInput');
    el.exclMode = $('lgExclMode');
    el.lockCard = $('lgLockCard');
    el.lockError = $('lgLockError');
    el.lockPin = $('lgLockPin');
    el.lockHint = $('lgLockHint');
    el.lockOff = $('lgLockOffBtn');
    el.main = $('lgMain');
    el.fab = $('lgAddFab');
    el.title = $('appTitle');
    el.grid = $('lgGrid');
    el.calTitle = $('lgCalTitle');
    el.calSub = $('lgCalSub');
    el.monthHint = $('lgMonthHint');
    el.sumIn = $('lgSumIn');
    el.sumOut = $('lgSumOut');
    el.sumNet = $('lgSumNet');

    /* 🏦 대출 현황 */
    el.loanCard = $('lgLoanCard');
    el.loanList = $('lgLoanList');
    el.loanCount = $('lgLoanCount');
    el.loanEmpty = $('lgLoanEmpty');
    el.loanNote = $('lgLoanNote');
    el.loanNext = $('lgLoanNext');
    el.loanFold = $('lgLoanFold');
    el.loanSumBalance = $('lgLoanSumBalance');
    el.loanSumBalanceExact = $('lgLoanSumBalanceExact');
    el.loanSumMonthly = $('lgLoanSumMonthly');
    el.loanSumMonthlyExact = $('lgLoanSumMonthlyExact');
    el.loanModal = $('lgLoanModal');
    el.loanTitle = $('lgLoanTitle');
    el.loanName = $('lgLoanName');
    el.loanBalance = $('lgLoanBalance');
    el.loanMonthly = $('lgLoanMonthly');
    el.loanDay = $('lgLoanDay');
    el.loanMemo = $('lgLoanMemo');
    el.loanError = $('lgLoanError');
    el.loanSave = $('lgLoanSave');
    el.loanDelete = $('lgLoanDelete');
    el.loanPasteModal = $('lgLoanPasteModal');
    el.loanPasteArea = $('lgLoanPasteArea');
    el.loanParsedWrap = $('lgLoanParsedWrap');
    el.loanPasteCount = $('lgLoanPasteCount');
    el.loanPasteSave = $('lgLoanPasteSave');

    var tabLedger = $('tabLedger');
    if (tabLedger) tabLedger.addEventListener('click', function () { enterLedger(); });
    var tabFamily = $('tabFamily');
    if (tabFamily) tabFamily.addEventListener('click', leaveLedger);
    var tabStore = $('tabStore');
    if (tabStore) tabStore.addEventListener('click', leaveLedger);

    var unlockBtn = $('lgUnlockBtn');
    if (unlockBtn) unlockBtn.addEventListener('click', function () { unlockWithPin(digits(el.lockPin && el.lockPin.value)); });
    if (el.lockPin) {
      el.lockPin.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); unlockWithPin(digits(el.lockPin.value)); }
      });
      el.lockPin.addEventListener('input', function () { if (el.lockError) el.lockError.hidden = true; });
    }
    if (el.lockOff) el.lockOff.addEventListener('click', turnOffDevice);

    var prev = $('lgPrev'); if (prev) prev.addEventListener('click', function () { shiftMonth(-1); });
    var next = $('lgNext'); if (next) next.addEventListener('click', function () { shiftMonth(1); });
    if (el.grid) {
      var sx = 0, sy = 0, st = 0;
      el.grid.addEventListener('touchstart', function (e) {
        if (!e.touches || e.touches.length !== 1) { st = 0; return; }
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
      }, { passive: true });
      el.grid.addEventListener('touchend', function (e) {
        if (!st || !e.changedTouches || !e.changedTouches.length) return;
        var t = e.changedTouches[0];
        var dx = t.clientX - sx, dy = t.clientY - sy, dt = Date.now() - st;
        st = 0;
        if (dt > 700 || Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        shiftMonth(dx < 0 ? 1 : -1);
      }, { passive: true });
    }
    if (el.fab) el.fab.addEventListener('click', function () { openEntry(null, S.day); });
    if (el.grid) {
      el.grid.addEventListener('click', function (ev) {
        var btn = ev.target.closest('.lg-day');
        if (!btn) return;
        var dateISO = btn.getAttribute('data-date');
        if (!dateISO) return;
        if (btn.getAttribute('data-out')) {
          var d = parseISO(dateISO);
          S.y = d.y; S.m = d.m - 1;
          renderMain();
        }
        openDaySheet(dateISO);
      });
    }

    var filter = $('lgFilter');
    if (filter) {
      filter.addEventListener('click', function (ev) {
        var b = ev.target.closest('.lg-filter__btn');
        if (!b) return;
        S.filter = b.getAttribute('data-filter') || 'all';
        renderMain();
      });
    }

    var pasteBtn = $('lgPasteBtn'); if (pasteBtn) pasteBtn.addEventListener('click', openPaste);

    /* 🏦 대출 현황 */
    if (el.loanFold) el.loanFold.addEventListener('click', function () {
      S.loanOpen = !S.loanOpen;
      renderLoans();
    });
    var loanAddBtn = $('lgLoanAdd');
    if (loanAddBtn) loanAddBtn.addEventListener('click', function () { openLoanForm(null); });
    var loanPasteBtn = $('lgLoanPaste');
    if (loanPasteBtn) loanPasteBtn.addEventListener('click', openLoanPaste);
    if (el.loanList) {
      el.loanList.addEventListener('click', function (ev) {
        var row = ev.target.closest('.lg-loan__row');
        if (!row) return;
        var id = row.getAttribute('data-id');
        var hit = null;
        (S.loans || []).forEach(function (l) { if (l.id === id) hit = l; });
        if (hit) openLoanForm(hit);
      });
    }
    if (el.loanSave) el.loanSave.addEventListener('click', saveLoan);
    if (el.loanDelete) el.loanDelete.addEventListener('click', deleteLoan);
    var loanClose = $('lgLoanClose');
    if (loanClose) loanClose.addEventListener('click', function () { el.loanModal.hidden = true; S.loanEdit = null; });
    if (el.loanModal) {
      var lb = el.loanModal.querySelector('[data-close]');
      if (lb) lb.addEventListener('click', function () { el.loanModal.hidden = true; S.loanEdit = null; });
    }
    ['lgLoanBalance', 'lgLoanMonthly'].forEach(function (id) {
      var inp = $(id);
      if (!inp) return;
      inp.addEventListener('input', function () {
        var raw = digits(inp.value);
        inp.value = raw ? won(Number(raw)) : '';
      });
    });
    var loanPasteClose = $('lgLoanPasteClose');
    if (loanPasteClose) loanPasteClose.addEventListener('click', function () { el.loanPasteModal.hidden = true; });
    if (el.loanPasteModal) {
      var lpb = el.loanPasteModal.querySelector('[data-close]');
      if (lpb) lpb.addEventListener('click', function () { el.loanPasteModal.hidden = true; });
    }
    var loanParseBtn = $('lgLoanParseBtn');
    if (loanParseBtn) loanParseBtn.addEventListener('click', runLoanParse);
    if (el.loanPasteArea) {
      el.loanPasteArea.addEventListener('input', function () {
        if (S.loanParsed.length) { S.loanParsed = []; renderLoanParsed(); }
      });
    }
    var loanSampleBtn = $('lgLoanPasteSample');
    if (loanSampleBtn) loanSampleBtn.addEventListener('click', function () {
      if (el.loanPasteArea) {
        el.loanPasteArea.value = '예시은행 주택담보대출 / 120,000,000 / 620,000 / 10일\n' +
          '예시저축은행 신용대출, 12,000,000, 350,000, 25일';
      }
      runLoanParse();
    });
    if (el.loanParsedWrap) {
      el.loanParsedWrap.addEventListener('click', function (ev) {
        var del = ev.target.closest('[data-del]');
        if (!del) return;
        var i = Number(del.getAttribute('data-del'));
        S.loanParsed.splice(i, 1);
        renderLoanParsed();
      });
    }
    if (el.loanPasteSave) el.loanPasteSave.addEventListener('click', applyParsedLoans);
    var kakaoBtn = $('lgKakaoBtn'); if (kakaoBtn) kakaoBtn.addEventListener('click', function () { copyText(buildKakao(), '이번 달 요약을 복사했어요\n카톡에 붙여넣으세요'); });
    var settingsBtn = $('lgSettingsBtn'); if (settingsBtn) settingsBtn.addEventListener('click', openSettings);
    var notifyBtn = $('lgNotifySetupBtn');
    if (notifyBtn) notifyBtn.addEventListener('click', function () {
      if (!hasBridge()) {
        openSettings();
        toast('웹에서는 [📋 문자·카톡 자동입력]을 써 주세요');
        return;
      }
      openNotificationSettings();
    });

    /* 날짜 바텀시트 */
    var dayClose = $('lgDayClose'); if (dayClose) dayClose.addEventListener('click', closeDaySheet);
    var dayModal = $('lgDayModal');
    if (dayModal) {
      var back = dayModal.querySelector('[data-close]');
      if (back) back.addEventListener('click', closeDaySheet);
    }
    var dayAdd = $('lgDayAdd');
    if (dayAdd) dayAdd.addEventListener('click', function () { closeDaySheet(); openEntry(null, S.day); });
    if (el.dayList) {
      el.dayList.addEventListener('click', function (ev) {
        var row = ev.target.closest('.lg-row');
        if (!row) return;
        var id = row.getAttribute('data-id');
        var hit = null;
        S.entries.forEach(function (e) { if (e.id === id) hit = e; });
        if (!hit) return;
        closeDaySheet();
        if (hit.repeatMonthly && hit.date !== S.day) toast('매월 반복하는 내역이라 원래 날짜(' + hit.date + ')로 열었어요');
        openEntry(hit);
      });
    }

    /* 내역 모달 */
    var entryClose = $('lgEntryClose');
    if (entryClose) entryClose.addEventListener('click', function () { el.entryModal.hidden = true; });
    var entryModal = $('lgEntryModal');
    if (entryModal) {
      var eb = entryModal.querySelector('[data-close]');
      if (eb) eb.addEventListener('click', function () { el.entryModal.hidden = true; });
    }
    var typeWrap = $('lgType');
    if (typeWrap) typeWrap.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-type]');
      if (!b) return;
      S.draft.type = b.getAttribute('data-type');
      renderEntryForm();
    });
    var areaWrap = $('lgArea');
    if (areaWrap) areaWrap.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-area]');
      if (!b) return;
      S.draft.area = b.getAttribute('data-area');
      renderEntryForm();
    });
    var methodWrap = $('lgMethod');
    if (methodWrap) methodWrap.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-method]');
      if (!b) return;
      S.draft.method = b.getAttribute('data-method');
      renderEntryForm();
    });
    el.amountInput = $('lgAmount');
    el.dateInput = $('lgDate');
    el.memoInput = $('lgMemo');
    el.repeatCheck = $('lgRepeat');
    el.catWrap = $('lgCatWrap');
    el.entryTitle = $('lgEntryTitle');
    el.entryError = $('lgEntryError');
    el.entrySave = $('lgEntrySave');
    el.entryDelete = $('lgEntryDelete');
    el.repeatHint = $('lgRepeatHint');
    if (el.amountInput) {
      el.amountInput.addEventListener('input', function () {
        var raw = digits(el.amountInput.value);
        el.amountInput.value = raw ? won(Number(raw)) : '';
      });
    }
    if (el.catWrap) el.catWrap.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-cat]');
      if (!b) return;
      S.draft.category = b.getAttribute('data-cat');
      renderEntryForm();
    });
    if (el.entrySave) el.entrySave.addEventListener('click', saveEntry);
    if (el.entryDelete) el.entryDelete.addEventListener('click', deleteEntry);
    var quick = $('lgQuick');
    if (quick) quick.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-add]');
      if (!b) return;
      var cur = Number(digits(el.amountInput.value)) || 0;
      var v = cur + Number(b.getAttribute('data-add'));
      el.amountInput.value = won(v);
    });

    /* 자동입력 모달 */
    var pasteClose = $('lgPasteClose'); if (pasteClose) pasteClose.addEventListener('click', function () { el.pasteModal.hidden = true; });
    var pasteModal = $('lgPasteModal');
    if (pasteModal) {
      var pb = pasteModal.querySelector('[data-close]');
      if (pb) pb.addEventListener('click', function () { el.pasteModal.hidden = true; });
    }
    el.pasteArea = $('lgPasteArea');
    el.parsedWrap = $('lgParsedWrap');
    el.pasteCount = $('lgPasteCount');
    el.pasteSave = $('lgPasteSave');
    var parseBtn = $('lgParseBtn');
    if (parseBtn) parseBtn.addEventListener('click', runParse);
    if (el.pasteSave) el.pasteSave.addEventListener('click', registerParsed);
    var pasteSample = $('lgPasteSample');
    if (pasteSample) pasteSample.addEventListener('click', function () {
      el.pasteArea.value = '[KB국민카드] 11/17 09:12 12,300원 승인 홈플러스 강동점 누적 1,234,567원\n' +
        '[현대카드] 승인 45,000원 11/16 19:20 교촌치킨 잠실\n' +
        '[NH농협] 11/17 08:00 입금 150,000원 박성희\n' +
        '[삼성카드] 11/15 14:05 320,000원 승인 삼마몰 식자재';
      runParse();
    });
    if (el.parsedWrap) {
      el.parsedWrap.addEventListener('click', function (ev) {
        var seg = ev.target.closest('.lg-seg__btn');
        if (seg) {
          var card = seg.closest('.lg-card');
          var idx = Number(card.getAttribute('data-idx'));
          var grp = seg.parentNode.getAttribute('data-seg');
          var v = seg.getAttribute('data-v');
          if (S.parsed[idx]) {
            S.parsed[idx][grp] = v;
            if (grp === 'area' && v === 'store' && S.parsed[idx].type === 'income') S.parsed[idx].category = 'sales';
            renderParsed();
          }
          return;
        }
      });
      el.parsedWrap.addEventListener('change', function (ev) {
        var f = ev.target.getAttribute && ev.target.getAttribute('data-f');
        if (!f) return;
        var card = ev.target.closest('.lg-card');
        var idx = Number(card.getAttribute('data-idx'));
        if (!S.parsed[idx]) return;
        if (f === 'amount') S.parsed[idx].amount = Number(digits(ev.target.value)) || 0;
        else if (f === 'date') S.parsed[idx].date = ev.target.value;
        else S.parsed[idx][f] = ev.target.value;
      });
      el.parsedWrap.addEventListener('input', function (ev) {
        var f = ev.target.getAttribute && ev.target.getAttribute('data-f');
        if (f !== 'amount') return;
        var card = ev.target.closest('.lg-card');
        var idx = Number(card.getAttribute('data-idx'));
        if (!S.parsed[idx]) return;
        var raw = digits(ev.target.value);
        S.parsed[idx].amount = Number(raw) || 0;
        ev.target.value = raw ? won(Number(raw)) : '';
      });
    }

    /* 설정 모달 */
    var setClose = $('lgSettingsClose'); if (setClose) setClose.addEventListener('click', function () { el.settingsModal.hidden = true; });
    var setModal = $('lgSettingsModal');
    if (setModal) {
      var sb = setModal.querySelector('[data-close]');
      if (sb) sb.addEventListener('click', function () { el.settingsModal.hidden = true; });
    }
    el.autoCheck = $('lgAutoImmediate');
    if (el.autoCheck) el.autoCheck.addEventListener('change', function () { toggleAuto(el.autoCheck.checked); });
    el.financeCheck = $('lgFinanceOnly');
    if (el.financeCheck) el.financeCheck.addEventListener('change', function () { toggleFinance(el.financeCheck.checked); });
    /* 제외 키워드 목록 */
    if (el.exclList) {
      el.exclList.addEventListener('change', function (ev) {
        var t = ev.target;
        var act = t && t.getAttribute && t.getAttribute('data-act');
        if (!act) return;
        var row = t.closest('.lg-excl__row');
        var idx = Number(row && row.getAttribute('data-idx'));
        if (!S.excludes[idx]) return;
        if (act === 'on') {
          S.excludes[idx].on = !!t.checked;
          saveExcludes();
          refreshAfterExcludeChange();
        } else if (act === 'mode') {
          S.excludes[idx].mode = t.value === 'all' ? 'all' : 'income';
          saveExcludes();
          refreshAfterExcludeChange();
        }
      });
      el.exclList.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-act="del"]');
        if (!b) return;
        var row = b.closest('.lg-excl__row');
        var idx = Number(row && row.getAttribute('data-idx'));
        if (!S.excludes[idx]) return;
        S.excludes.splice(idx, 1);
        saveExcludes();
        refreshAfterExcludeChange();
        toast('제외 키워드를 지웠어요');
      });
    }
    var exclAdd = $('lgExclAdd');
    if (exclAdd) exclAdd.addEventListener('click', addExclude);
    if (el.exclInput) {
      el.exclInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); addExclude(); }
      });
    }
    var exclReset = $('lgExclReset');
    if (exclReset) exclReset.addEventListener('click', function () {
      S.excludes = defaultExcludes();
      saveExcludes();
      refreshAfterExcludeChange();
      toast('제외 키워드를 비웠어요 · 월드클래스 입금은 계속 빠집니다');
    });
    el.notifyState = $('lgNotifyState');
    el.notifyOpen = $('lgNotifyOpen');
    if (el.notifyOpen) el.notifyOpen.addEventListener('click', openNotificationSettings);
    el.setTotal = $('lgSetTotal');
    el.codeNow = $('lgCodeNow');
    var codeCopy = $('lgCodeCopy');
    if (codeCopy) codeCopy.addEventListener('click', function () {
      var code = window.LedgerCloud && window.LedgerCloud.currentCode ? window.LedgerCloud.currentCode() : '';
      if (code) copyText(code, '복구 코드를 복사했어요 · 다른 기기에서 붙여넣으면 같은 장부가 열립니다');
    });
    var codeApply = $('lgCodeApply');
    if (codeApply) codeApply.addEventListener('click', function () {
      var input = $('lgCodeInput');
      var code = String(input ? input.value : '').trim().toLowerCase();
      if (!/^[a-z0-9-]{10,40}$/.test(code)) { showPinError('복구 코드를 다시 확인해 주세요.'); return; }
      if (!window.confirm('이 기기를 그 복구 코드의 장부로 연결할까요?\n\n지금 이 기기에 있던 장부와는 다른 장부가 열립니다.')) return;
      window.LedgerCloud.rememberCode(code);
      window.LedgerCloud.stop();
      location.reload();
    });
    el.wcClean = $('lgWcClean');
    el.wcNote = $('lgWcCleanNote');
    if (el.wcClean) el.wcClean.addEventListener('click', purgeHidden);
    el.pinCur = $('lgPinCur');
    el.pinNew = $('lgPinNew');
    el.pinNew2 = $('lgPinNew2');
    el.pinError = $('lgPinError');
    var pinSave = $('lgPinSave');
    if (pinSave) pinSave.addEventListener('click', changePin);
    var csvBtn = $('lgCsvBtn'); if (csvBtn) csvBtn.addEventListener('click', exportCsv);
    var csvCopy = $('lgCsvCopyBtn'); if (csvCopy) csvCopy.addEventListener('click', function () { copyText(csvText(), 'CSV 내용을 복사했어요 · 엑셀에 붙여넣으세요'); });
    var kakao2 = $('lgKakaoBtn2'); if (kakao2) kakao2.addEventListener('click', function () { copyText(buildKakao(), '이번 달 요약을 복사했어요'); });
    var refresh = $('lgRefreshBtn');
    if (refresh) refresh.addEventListener('click', function () {
      S.cloudStarted = false;
      if (window.LedgerCloud) window.LedgerCloud.stop();
      ensureCloud().then(function () { collectPending(); renderSettings(); toast('출납부를 새로 불러왔어요'); });
    });
    var ownerOff = $('lgOwnerOffBtn'); if (ownerOff) ownerOff.addEventListener('click', turnOffDevice);

    /* 가족 관리자 설정·매장 설정에서 출납부로 들어오는 길 */
    var fromFamily = $('openLedgerBtn');
    if (fromFamily) fromFamily.addEventListener('click', function () {
      var m = $('adminModal');
      if (m) m.hidden = true;
      requestOpen();
    });
    var fromStore = $('storeOpenLedgerBtn');
    if (fromStore) fromStore.addEventListener('click', function () {
      var m = $('storeSettingsModal');
      if (m) m.hidden = true;
      requestOpen();
    });

    /* 대기함 */
    var pApply = $('lgPendingApply'); if (pApply) pApply.addEventListener('click', function () { applyPending(false); });
    var pClear = $('lgPendingClear'); if (pClear) pClear.addEventListener('click', clearPending);

    /* 이 기기에서 켜기(설정에서 진입) */
    var grantBtn = $('lgGrantBtn');
    if (grantBtn) grantBtn.addEventListener('click', function () { grantDevice(digits(el.grantPin && el.grantPin.value)); });
    el.grantModal = $('lgGrantModal');
    el.grantPin = $('lgGrantPin');
    el.grantError = $('lgGrantError');
    if (el.grantPin) {
      el.grantPin.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); grantDevice(digits(el.grantPin.value)); }
      });
    }
    var grantClose = $('lgGrantClose'); if (grantClose) grantClose.addEventListener('click', function () { el.grantModal.hidden = true; });
    if (el.grantModal) {
      var gb = el.grantModal.querySelector('[data-close]');
      if (gb) gb.addEventListener('click', function () { el.grantModal.hidden = true; });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      ['lgEntryModal', 'lgPasteModal', 'lgSettingsModal', 'lgDayModal', 'lgGrantModal'].forEach(function (id) {
        var m = $(id);
        if (m && !m.hidden) m.hidden = true;
      });
    });

    if (window.AndroidApp && typeof window.AndroidApp.hasNotificationAccess === 'function') {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) return;
        if (S.active && S.unlocked) collectPending();
      });
    }
  }

  function shiftMonth(delta) {
    var idx = S.y * 12 + S.m + delta;
    S.y = Math.floor(idx / 12);
    S.m = idx % 12;
    if (S.m < 0) { S.m += 12; S.y -= 1; }
    renderMain();
  }

  function closeDaySheet() {
    if (el.dayModal) el.dayModal.hidden = true;
  }

  function closeModals() {
    ['lgEntryModal', 'lgPasteModal', 'lgSettingsModal', 'lgDayModal', 'lgGrantModal', 'lgLoanModal', 'lgLoanPasteModal'].forEach(function (id) {
      var m = $(id);
      if (m) m.hidden = true;
    });
  }

  function openNotificationSettings() {
    try {
      if (window.AndroidApp && typeof window.AndroidApp.openNotificationAccessSettings === 'function') {
        window.AndroidApp.openNotificationAccessSettings();
        toast('알림 접근 권한에서 [우리 가족 달력]을 켜 주세요');
      } else {
        toast('폰 설정 → 알림 → 알림 접근 권한에서 [우리 가족 달력]을 켜 주세요');
      }
    } catch (e) {
      toast('폰 설정에서 알림 접근 권한을 켜 주세요');
    }
  }

  function requestOpen() {
    if (S.owner) { enterLedger(); return; }
    if (el.grantModal) {
      if (el.grantError) el.grantError.hidden = true;
      if (el.grantPin) el.grantPin.value = '';
      el.grantModal.hidden = false;
      setTimeout(function () { try { el.grantPin.focus(); } catch (e) { /* 무시 */ } }, 80);
    }
  }

  /* ---------------- 시작 ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    S.owner = lsGet(LS_OWNER) === '1';
    S.autoImmediate = lsGet(LS_AUTO) === '1';
    S.financeOnly = lsGet(LS_FINANCE) !== '0';
    S.excludes = loadExcludes();
    S.loans = loadLoansLocal();
    var now = new Date();
    S.y = now.getFullYear();
    S.m = now.getMonth();
    S.day = todayISO();
    bind();
    renderTab();
    if (S.owner) {
      ensureCloud().then(function () { collectPending(); });
    }
  });

  window.LedgerMode = {
    requestOpen: requestOpen,
    open: enterLedger,
    leave: leaveLedger,
    isActive: function () { return S.active; },
    isOwnerDevice: function () { return S.owner; },
    isUnlocked: function () { return S.unlocked; },
    entries: function () { return S.entries.slice(); },
    visibleEntries: function () { return visibleEntries(); },
    hiddenCount: function () { return hiddenEntries().length; },
    isWorldClass: isWorldClass,
    parse: parseMessages,
    parseLoans: parseLoanText,
    loans: function () { return (S.loans || []).slice(); },
    summary: buildKakao,
    csv: csvText,
    excludes: function () { return (S.excludes || []).slice(); }
  };
})();
