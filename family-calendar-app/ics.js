/* 📥📤 표준 .ics 캘린더 파일 가져오기 · 내보내기 — 100% 기기 안에서 처리(서버 전송 0건, 새 권한 0개)
   - RFC 5545 기본 VEVENT: SUMMARY, DTSTART, DTEND, DESCRIPTION, LOCATION, RRULE(WEEKLY/MONTHLY/YEARLY)
   - 종일(YYYYMMDD) 일정과 시간(HH:MM) 일정, UTC(Z) 시각 → 기기 시간으로 변환
   - 가져오기: 파일을 골라 파싱 → 미리보기(추가 N건 / 중복 M건 건너뜀) → [달력에 추가]
   - 내보내기: 지금 달력의 일정을 .ics 파일로 저장(안드로이드 앱은 Downloads 폴더에 저장)
*/
(function () {
  'use strict';

  var S = { pending: [], existingKeys: null, fileName: '', bound: false };

  function $(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function isoOf(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function parseISO(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return null;
    var p = String(s).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function addDaysISO(base, n) {
    var d = parseISO(base);
    if (!d) return base;
    d.setDate(d.getDate() + n);
    return isoOf(d);
  }
  function addMinutesHM(hm, minutes) {
    if (!/^\d{2}:\d{2}$/.test(String(hm || ''))) return '18:00';
    var p = hm.split(':').map(Number);
    var total = p[0] * 60 + p[1] + minutes;
    total = ((total % 1440) + 1440) % 1440;
    return pad2(Math.floor(total / 60)) + ':' + pad2(total % 60);
  }

  /* ---------------- .ics 텍스트 이스케이프 ---------------- */
  function escapeText(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r\n|\r|\n/g, '\\n');
  }
  function unescapeText(s) {
    return String(s == null ? '' : s)
      .replace(/\\n/gi, '\n')
      .replace(/\\,/g, ',')
      .replace(/\\;/g, ';')
      .replace(/\\\\/g, '\\');
  }

  /* 줄 펼치기(RFC 5545: 줄바꿈 + 공백/탭 = 앞 줄에 이어짐) */
  function unfold(text) {
    return String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '');
  }

  /* RFC 5545 줄 접기(75자 넘으면 줄바꿈 + 공백) */
  function foldLine(line) {
    var s = String(line == null ? '' : line);
    if (s.length <= 73) return s;
    var out = [];
    var cur = s;
    while (cur.length > 73) {
      out.push(cur.slice(0, 73));
      cur = ' ' + cur.slice(73);
    }
    out.push(cur);
    return out.join('\r\n');
  }

  /* DTSTART/DTEND 값 → { allDay, date:'YYYY-MM-DD', time:'HH:MM'|null } */
  function parseIcsDate(raw, params) {
    var v = String(raw == null ? '' : raw).trim();
    var isDateOnly = /;?VALUE=DATE\b/i.test(String(params || '')) || /^\d{8}$/.test(v);
    var m = v.match(/^(\d{4})-?(\d{2})-?(\d{2})(?:T(\d{2}):?(\d{2})(?::?(\d{2}))?(Z)?)?$/i);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (!mo || !d) return null;
    var hh = m[4] != null ? Number(m[4]) : 0;
    var mm = m[5] != null ? Number(m[5]) : 0;
    var ss = m[6] != null ? Number(m[6]) : 0;
    if (m[7] && m[4] != null) {
      /* UTC(Z) → 이 기기의 현지 시각으로 */
      var u = new Date(Date.UTC(y, mo - 1, d, hh, mm, ss));
      return { allDay: false, date: isoOf(u), time: pad2(u.getHours()) + ':' + pad2(u.getMinutes()) };
    }
    if (isDateOnly || m[4] == null) {
      return { allDay: true, date: y + '-' + pad2(mo) + '-' + pad2(d), time: null };
    }
    return { allDay: false, date: y + '-' + pad2(mo) + '-' + pad2(d), time: pad2(hh) + ':' + pad2(mm) };
  }

  /* ---------------- .ics 파싱 ---------------- */
  function parseIcs(text) {
    var lines = unfold(text).split('\n');
    var out = [];
    var cur = null;
    var inAlarm = false;
    lines.forEach(function (line) {
      var t = line.trim();
      if (!t) return;
      var up = t.toUpperCase();
      if (up === 'BEGIN:VEVENT') { cur = { summary: '', dtstart: null, dtend: null, description: '', location: '', rrule: '', uid: '' }; inAlarm = false; return; }
      if (up === 'END:VEVENT') { if (cur) out.push(cur); cur = null; inAlarm = false; return; }
      if (!cur) return;
      if (up === 'BEGIN:VALARM') { inAlarm = true; return; }
      if (up === 'END:VALARM') { inAlarm = false; return; }
      if (inAlarm) return;
      var idx = t.indexOf(':');
      if (idx < 0) return;
      var head = t.slice(0, idx);
      var val = t.slice(idx + 1);
      var hp = head.split(';');
      var name = hp[0].toUpperCase();
      var params = hp.slice(1).join(';');
      if (name === 'SUMMARY') cur.summary = unescapeText(val).trim();
      else if (name === 'DTSTART') cur.dtstart = parseIcsDate(val, params);
      else if (name === 'DTEND') cur.dtend = parseIcsDate(val, params);
      else if (name === 'DESCRIPTION') cur.description = unescapeText(val).trim();
      else if (name === 'LOCATION') cur.location = unescapeText(val).trim();
      else if (name === 'RRULE') cur.rrule = val.trim().toUpperCase();
      else if (name === 'UID') cur.uid = val.trim();
    });
    return out;
  }

  function repeatFromRrule(rrule) {
    var r = String(rrule || '').toUpperCase();
    if (!r) return 'none';
    var m = r.match(/FREQ=(WEEKLY|MONTHLY|YEARLY|DAILY)/);
    if (!m) return 'none';
    if (m[1] === 'WEEKLY') return 'weekly';
    if (m[1] === 'MONTHLY') return 'monthly';
    if (m[1] === 'YEARLY') return 'yearly-solar';
    return 'none';
  }

  /* 파싱한 VEVENT → 앱 일정 payload (FamilyCloud.saveEvents 형식) */
  function toEventPayload(item) {
    if (!item || !item.dtstart) return null;
    var title = String(item.summary || '').trim().slice(0, 80);
    if (!title) title = '(제목 없음)';
    var date = item.dtstart.date;
    if (!parseISO(date)) return null;
    var time = item.dtstart.allDay ? null : item.dtstart.time;
    var endDate = '';
    if (item.dtend) {
      if (item.dtstart.allDay || item.dtend.allDay) {
        /* RFC 5545 종일 DTEND 는 '다음 날(배타적)' — 앱의 endDate 는 마지막 날(포함) */
        var last = addDaysISO(item.dtend.date, -1);
        if (last > date) endDate = last;
      } else if (item.dtend.date > date) {
        endDate = item.dtend.date;
      }
    }
    var memoParts = [];
    if (item.description) memoParts.push(item.description);
    if (item.location) memoParts.push('장소: ' + item.location);
    var memo = memoParts.join('\n').slice(0, 300);
    var repeat = repeatFromRrule(item.rrule);
    var meta = null;
    try {
      if (window.FamilyCalendar && typeof window.FamilyCalendar.inferEventMeta === 'function') {
        meta = window.FamilyCalendar.inferEventMeta(title);
      }
    } catch (e) { meta = null; }
    var weekday = null;
    if (repeat === 'weekly') weekday = parseISO(date).getDay();
    return {
      title: title,
      date: date,
      endDate: endDate || null,
      time: time,
      remind: null,
      members: [],
      category: meta && meta.category ? meta.category : 'etc',
      emoji: meta && meta.emoji ? meta.emoji : null,
      color: null,
      memo: memo,
      repeat: repeat,
      weekday: weekday,
      checklist: [],
      lunar: null,
      neisKey: null
    };
  }

  function dedupeKey(ev) {
    return String(ev.date || '') + '|' + String(ev.time || '') + '|' + String(ev.title || '').trim();
  }

  /* 미리보기 — 기존 일정(FamilyCalendar.events)과 겹치거나 파일 안에 중복이면 건너뜀 */
  function previewFor(icsText, existingList) {
    var raw = parseIcs(icsText);
    var existing = existingList || [];
    var seen = {};
    existing.forEach(function (ev) { if (ev) seen[dedupeKey(ev)] = true; });
    var events = [];
    var skipped = 0;
    raw.forEach(function (item) {
      var ev = toEventPayload(item);
      if (!ev) { if (item && (item.summary || item.dtstart)) skipped++; return; }
      var key = dedupeKey(ev);
      if (seen[key]) { skipped++; return; }
      seen[key] = true;
      events.push(ev);
    });
    return { total: raw.length, added: events.length, skipped: skipped, events: events };
  }

  /* ---------------- .ics 만들기(내보내기) ---------------- */
  function utcStamp(now) {
    var d = now || new Date();
    return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  }
  function icsDate(dateISO, time) {
    return String(dateISO).replace(/-/g, '') + (time ? 'T' + String(time).replace(':', '') + '00' : '');
  }

  /* 음력 반복 일정의 DTSTART 는 '다음에 오는 양력 날짜'로 (ICS 는 음력을 표현하지 못해 메모에 음력을 적음) */
  function exportStartFor(ev) {
    var repeat = ev.repeat || 'none';
    if (repeat === 'yearly-lunar' && ev.lunar && window.FamilyCalendar &&
        typeof window.FamilyCalendar.occurrenceForYear === 'function') {
      var y = new Date().getFullYear();
      var today = isoOf(new Date());
      for (var k = 0; k < 4; k++) {
        try {
          var occ = window.FamilyCalendar.occurrenceForYear(ev, y + k);
          if (occ && occ >= today) return occ;
        } catch (e) { /* 다음 해로 */ }
      }
    }
    return ev.date;
  }

  function buildIcs(eventsList, now) {
    var list = Array.isArray(eventsList) ? eventsList : [];
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//OXPC//Family Calendar//KO',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH'
    ];
    list.forEach(function (ev) {
      if (!ev || typeof ev.title !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ev.date || '')) return;
      var repeat = ev.repeat || 'none';
      var startDate = exportStartFor(ev);
      var startTime = ev.time || null;
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + escapeText(String(ev.id || ('ev' + Math.random().toString(36).slice(2, 8))) + '@family-calendar'));
      lines.push('DTSTAMP:' + utcStamp(now));
      lines.push('SUMMARY:' + escapeText(ev.title));
      lines.push('DTSTART:' + icsDate(startDate, startTime));
      if (startTime) {
        lines.push('DTEND:' + icsDate(startDate, addMinutesHM(startTime, 60)));
      } else {
        var endBase = ev.endDate && ev.endDate >= startDate ? ev.endDate : startDate;
        lines.push('DTEND:' + icsDate(addDaysISO(endBase, 1), null));
      }
      var desc = [];
      if (ev.memo) desc.push(String(ev.memo));
      if (repeat === 'yearly-lunar' && ev.lunar) {
        desc.push('음력 ' + ev.lunar.month + '월 ' + ev.lunar.day + '일 반복 (음력 기준 · 해마다 양력 날짜가 바뀜)');
      }
      if (ev.category) {
        var cats = { birthday: '생일·기념일', memorial: '제사', school: '학교', hospital: '병원', etc: '여행·기타' };
        if (cats[ev.category]) desc.push('분류: ' + cats[ev.category]);
      }
      if (desc.length) lines.push('DESCRIPTION:' + escapeText(desc.join('\n')));
      if (ev.color) lines.push('X-FC-COLOR:' + escapeText(ev.color));
      if (repeat === 'weekly') lines.push('RRULE:FREQ=WEEKLY');
      else if (repeat === 'monthly') lines.push('RRULE:FREQ=MONTHLY');
      else if (repeat === 'yearly-solar' || repeat === 'yearly-lunar') lines.push('RRULE:FREQ=YEARLY');
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(foldLine).join('\r\n') + '\r\n';
  }

  function eventsNow() {
    try {
      if (window.FamilyCalendar && window.FamilyCalendar.events) return window.FamilyCalendar.events || [];
    } catch (e) { /* 아래 */ }
    return [];
  }

  /* ---------------- 내보내기 저장 / 공유 ---------------- */
  function downloadIcs(text, name) {
    if (window.AndroidApp && typeof window.AndroidApp.saveTextFile === 'function') {
      try {
        var saved = window.AndroidApp.saveTextFile(name, text);
        if (saved) return { ok: true, via: 'android', path: String(saved) };
      } catch (e) { /* 웹 다운로드로 */ }
    }
    try {
      var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* 무시 */ } }, 4000);
      return { ok: true, via: 'download', path: name };
    } catch (e) {
      return { ok: false, via: '', path: '' };
    }
  }

  function exportFileName() {
    var d = new Date();
    return '우리-가족-달력-' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '.ics';
  }

  /* ---------------- 화면 ---------------- */
  function setStatus(id, msg, kind) {
    var n = $(id);
    if (!n) return;
    n.textContent = msg || '';
    n.hidden = !msg;
    n.className = 'ics-status' + (kind ? ' is-' + kind : '');
  }

  function resetPreview() {
    S.pending = [];
    var pv = $('icsPreview');
    if (pv) pv.hidden = true;
    var list = $('icsList');
    if (list) list.innerHTML = '';
    if ($('icsFileInput')) { try { $('icsFileInput').value = ''; } catch (e) { /* 무시 */ } }
  }

  function repeatText(ev) {
    if (ev.repeat === 'weekly') return ' · 매주 반복';
    if (ev.repeat === 'monthly') return ' · 매월 반복';
    if (ev.repeat === 'yearly-solar') return ' · 매년 반복';
    return '';
  }

  function showPreview(res) {
    var pv = $('icsPreview');
    var list = $('icsList');
    var btn = $('icsImportBtn');
    if (!pv || !list) return;
    list.innerHTML = '';
    if (!res.added) {
      pv.hidden = true;
      setStatus('icsStatus', '가져올 새 일정이 없어요 · ' + (res.skipped ? '이미 있는 일정 ' + res.skipped + '건은 건너뜁니다.' : '.ics 파일에서 일정을 찾지 못했어요.'), 'warn');
      return;
    }
    setStatus('icsStatus', '', '');
    pv.hidden = false;
    var countEl = $('icsCount');
    if (countEl) {
      countEl.textContent = '가져올 일정 ' + res.added + '건' + (res.skipped ? ' · 이미 있거나 중복된 ' + res.skipped + '건은 건너뜀' : '');
    }
    res.events.slice(0, 12).forEach(function (ev) {
      var li = document.createElement('li');
      li.className = 'ics-item';
      var dt = parseISO(ev.date);
      var when = document.createElement('span');
      when.className = 'ics-item__date';
      when.textContent = (dt ? (dt.getMonth() + 1) + '.' + dt.getDate() : ev.date) + (ev.time ? ' ' + ev.time : ' 종일');
      li.appendChild(when);
      var tx = document.createElement('span');
      tx.className = 'ics-item__title';
      tx.textContent = ev.title + repeatText(ev);
      li.appendChild(tx);
      list.appendChild(li);
    });
    if (res.events.length > 12) {
      var more = document.createElement('li');
      more.className = 'ics-more';
      more.textContent = '… 외 ' + (res.events.length - 12) + '건';
      list.appendChild(more);
    }
    if (btn) btn.textContent = res.added + '건 달력에 추가';
    S.pending = res.events;
  }

  function handleFile(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setStatus('icsStatus', '.ics 파일이 너무 커요 (5MB 이하).', 'err');
      return;
    }
    setStatus('icsStatus', '파일을 읽는 중…', '');
    resetPreview();
    var reader = new FileReader();
    reader.onload = function () {
      S.fileName = file.name || 'calendar.ics';
      var res = previewFor(String(reader.result || ''), eventsNow());
      showPreview(res);
    };
    reader.onerror = function () { setStatus('icsStatus', '파일을 읽지 못했어요.', 'err'); };
    reader.readAsText(file, 'utf-8');
  }

  function doImport() {
    var list = S.pending.slice();
    if (!list.length) return;
    if (!window.FamilyCloud || typeof window.FamilyCloud.saveEvents !== 'function') {
      setStatus('icsStatus', '가족 달력에 연결된 뒤 다시 시도해 주세요.', 'err');
      return;
    }
    var btn = $('icsImportBtn');
    if (btn) btn.disabled = true;
    setStatus('icsStatus', list.length + '건을 달력에 넣는 중…', '');
    window.FamilyCloud.saveEvents(list).then(function (ids) {
      var n = Array.isArray(ids) ? ids.length : list.length;
      setStatus('icsStatus', n + '건을 달력에 넣었어요', 'ok');
      if (window.FamilyCalendar && typeof window.FamilyCalendar.toast === 'function') {
        window.FamilyCalendar.toast(n + '건을 달력에 넣었어요');
      }
      resetPreview();
      setTimeout(close, 900);
    }).catch(function (e) {
      if (btn) btn.disabled = false;
      setStatus('icsStatus', '넣지 못했어요 · ' + ((e && e.code) || (e && e.message) || '다시 시도해 주세요'), 'err');
    });
  }

  function doExport() {
    var list = eventsNow();
    if (!list.length) {
      setStatus('icsExportStatus', '내보낼 일정이 없어요.', 'warn');
      return '';
    }
    var text = buildIcs(list);
    var name = exportFileName();
    var res = downloadIcs(text, name);
    if (res.ok && res.via === 'android') {
      setStatus('icsExportStatus', '📤 저장했어요 · ' + res.path, 'ok');
    } else if (res.ok) {
      setStatus('icsExportStatus', '📤 ' + name + ' 파일로 저장했어요 (기기 다운로드 폴더).', 'ok');
    } else {
      setStatus('icsExportStatus', '파일로 저장하지 못했어요 · [텍스트로 공유]를 눌러 주세요.', 'warn');
    }
    return text;
  }

  function doShare() {
    var list = eventsNow();
    if (!list.length) { setStatus('icsExportStatus', '내보낼 일정이 없어요.', 'warn'); return; }
    var text = buildIcs(list);
    if (window.FamilyShare && typeof window.FamilyShare.share === 'function') {
      window.FamilyShare.share('우리 가족 달력 (.ics)', text);
      setStatus('icsExportStatus', '공유 창으로 .ics 내용을 보냈어요.', 'ok');
    } else {
      setStatus('icsExportStatus', '공유 기능을 쓸 수 없어요 · [📤 .ics 파일 저장]을 눌러 주세요.', 'warn');
    }
  }

  function open(mode) {
    bind();
    var modal = $('icsModal');
    if (!modal) return;
    resetPreview();
    setStatus('icsStatus', '', '');
    setStatus('icsExportStatus', '', '');
    if ($('icsImportBtn')) $('icsImportBtn').disabled = false;
    var count = eventsNow().length;
    if ($('icsEventCount')) $('icsEventCount').textContent = String(count);
    var title = $('icsTitle');
    if (title) title.textContent = mode === 'export' ? '📤 가족 달력 내보내기 (.ics)' : '📥 기존 캘린더 가져오기 (.ics)';
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    var tgt = mode === 'export' ? $('icsExportBlock') : $('icsImportBlock');
    if (tgt && tgt.scrollIntoView) { try { tgt.scrollIntoView({ block: 'start' }); } catch (e) { /* 무시 */ } }
  }

  function close() {
    var modal = $('icsModal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    resetPreview();
  }

  function bind() {
    if (S.bound) return;
    S.bound = true;
    var modal = $('icsModal');
    if (!modal) return;
    if ($('icsClose')) $('icsClose').addEventListener('click', close);
    var back = modal.querySelector('[data-close]');
    if (back) back.addEventListener('click', close);
    if ($('icsFileInput')) $('icsFileInput').addEventListener('change', function (e) {
      var f = e.target && e.target.files && e.target.files[0];
      handleFile(f);
    });
    if ($('icsImportBtn')) $('icsImportBtn').addEventListener('click', doImport);
    if ($('icsCancelBtn')) $('icsCancelBtn').addEventListener('click', function () {
      resetPreview();
      setStatus('icsStatus', '', '');
    });
    if ($('icsExportBtn')) $('icsExportBtn').addEventListener('click', doExport);
    if ($('icsShareBtn')) $('icsShareBtn').addEventListener('click', doShare);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal && !modal.hidden) close();
    });
  }

  document.addEventListener('DOMContentLoaded', bind);

  window.FamilyIcs = {
    open: open,
    close: close,
    parse: parseIcs,
    preview: previewFor,
    build: buildIcs,
    toEvents: function (text, existing) { return previewFor(text, existing); },
    _escape: escapeText,
    _parseDate: parseIcsDate,
    _repeatFromRrule: repeatFromRrule
  };
})();
