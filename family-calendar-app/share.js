/* 💬 카톡 공유 — 안드로이드 공유 시트 / 웹 Share API
   - 안드로이드 앱의 AndroidApp.shareText(title, text) 브리지를 먼저 씁니다
     (JS 브리지의 trustedPage 검증은 MainActivity 쪽에 그대로 유지됩니다).
   - 브라우저에서는 navigator.share(지원 기기) → 없으면 클립보드로 복사하고 안내합니다.
   - 공식 사이트 열기: AndroidApp.openExternal(https만) → 없으면 새 창으로 엽니다.
   - 여기서는 민감한 권한이나 카카오 SDK(외부 스크립트)를 전혀 쓰지 않습니다 —
     안드로이드 공유 시트만 띄우므로 Play 스토어 심사에서 문제가 없습니다. */
(function () {
  'use strict';

  function androidBridge() {
    if (window.AndroidApp && typeof window.AndroidApp.shareText === 'function') return window.AndroidApp;
    return null;
  }

  function hasClipboard() {
    return !!(navigator.clipboard && typeof navigator.clipboard.writeText === 'function');
  }

  function canShare() {
    if (androidBridge()) return true;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') return true;
    return hasClipboard();
  }

  function toast(msg) {
    try {
      if (window.FamilyCalendar && typeof window.FamilyCalendar.toast === 'function') {
        window.FamilyCalendar.toast(msg);
        return;
      }
    } catch (e) { /* 아래로 */ }
    try { window.alert(msg); } catch (e2) { /* 무시 */ }
  }

  function fallbackCopy(text, okMsg) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) { toast(okMsg || '복사했어요 · 카톡에 붙여넣으세요'); return Promise.resolve(true); }
    } catch (e) { /* 아래로 */ }
    try { window.prompt('아래 내용을 복사해 주세요.', text); } catch (e2) { /* 무시 */ }
    return Promise.resolve(false);
  }

  function copyText(text, okMsg) {
    var body = String(text == null ? '' : text);
    if (!body) return Promise.resolve(false);
    if (hasClipboard()) {
      return navigator.clipboard.writeText(body).then(function () {
        toast(okMsg || '복사했어요 · 카톡에 붙여넣으세요');
        return true;
      }, function () { return fallbackCopy(body, okMsg); });
    }
    return fallbackCopy(body, okMsg);
  }

  /* 제목·본문을 공유합니다 → Promise<{ok, via:'android'|'web'|'copy', cancelled?}> */
  function share(title, text) {
    var body = String(text == null ? '' : text).trim();
    if (!body) return Promise.resolve({ ok: false, error: 'empty' });
    var subj = String(title == null ? '' : title).trim();
    var b = androidBridge();
    if (b) {
      try {
        var handled = b.shareText(subj, body);
        if (handled !== false) return Promise.resolve({ ok: true, via: 'android' });
      } catch (e) { /* 브리지 실패 → 아래 웹 방식으로 */ }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        return navigator.share({ title: subj, text: body }).then(function () {
          return { ok: true, via: 'web' };
        }, function (err) {
          if (err && err.name === 'AbortError') return { ok: false, cancelled: true };
          return copyText(body, '공유 창을 열지 못해 내용을 복사했어요 · 카톡에 붙여넣으세요').then(function () {
            return { ok: true, via: 'copy' };
          });
        });
      } catch (e) { /* 아래로 */ }
    }
    return copyText(body, '공유 기능을 쓸 수 없어 내용을 복사했어요 · 카톡에 붙여넣으세요').then(function () {
      return { ok: true, via: 'copy' };
    });
  }

  /* 공식 사이트를 기본 브라우저로 엽니다 — https 주소만 허용 */
  function openExternal(url) {
    var u = String(url == null ? '' : url).trim();
    if (!/^https:\/\//i.test(u)) return false;
    if (window.AndroidApp && typeof window.AndroidApp.openExternal === 'function') {
      try { window.AndroidApp.openExternal(u); return true; } catch (e) { /* 아래로 */ }
    }
    try {
      var w = window.open(u, '_blank', 'noopener,noreferrer');
      if (w) return true;
    } catch (e2) { /* 아래로 */ }
    try {
      var a = document.createElement('a');
      a.href = u;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    } catch (e3) { return false; }
  }

  window.FamilyShare = {
    canShare: canShare,
    share: share,
    copyText: copyText,
    openExternal: openExternal,
    androidBridge: androidBridge,
    isAndroid: function () { return !!androidBridge(); }
  };
})();
