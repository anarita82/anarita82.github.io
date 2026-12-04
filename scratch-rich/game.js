/* Scratch Rich — 1차 시제품 (모바일 웹) */
(function () {
'use strict';

/* =========================================================
   0. helpers
   ========================================================= */
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
var now = function () { return Date.now(); };

/* =========================================================
   1. i18n
   ========================================================= */
var STR = {
  ko: {
    appName: '스크래치 복권 부자 되기',
    balance: '보유 금액',
    lifetime: '누적 {v}',
    hint: '손가락으로 긁어 보세요',
    free: '무료',
    auto: '자동 긁기',
    rule: '가로 3개 일치 = 당첨 · ★ 와일드 ×2',
    watchAd: '광고 보고 2×',
    prestige: '환생',
    prestigeReady: '환생 +★{n}',
    upCoin: '동전 크기',
    upLuck: '행운',
    upBot: '자동 스크래처',
    upSpeed: '봇 속도',
    coinDesc: 'Lv.{lv} · 긁는 폭 {px}px',
    luckDesc: 'Lv.{lv} · 당첨 확률 +{pct}%',
    botDesc: '알아서 긁고 정산해요',
    botHired2: '고용됨 · 자동 긁기 ON',
    speedDesc: 'Lv.{lv} · {px}px/초',
    needBot: '봇을 먼저 고용하세요',
    maxed: '최대',
    hire: '고용',
    noMoney: '잔액이 부족해요',
    lockedToast: '누적 {n} 달성 시 해금!',
    nextTicketToast: '이번 복권을 마저 긁으면 적용됩니다',
    win: '당첨!',
    bigWin: '대박!',
    loseTitle: '아쉽지만 꽝!',
    loseSub: '다음 복권에 도전해 보세요',
    adTag: '보상형 광고 · AdMob 자리 (시뮬레이션)',
    adTitle: '황금 타임 2배 부스터',
    adPlaying: '광고 재생 중… {s}초 후 보상',
    adReady: '보상을 받을 준비가 됐어요!',
    adReward: '보상 받기',
    cancel: '취소',
    feverStart: '🔥 60초간 당첨금 2배!',
    feverLeft: '🔥 2× {s}초',
    feverOn: '이미 2배 피버 진행 중',
    offlineTitle: '자리 비운 동안 봇이 일했어요',
    offlineBody: '{time} 동안 <b>{amount}</b>를 벌었어요.',
    offlineExtra: '봇 수익률 {rate}/초 · 오프라인 효율 60%',
    collect: '받기',
    prestigeNeed: '누적 {need}를 더 벌면 환생할 수 있어요.',
    prestigeBody: '지금 환생하면 <b>★{stars}개</b>를 얻어요. 보유 금액과 업그레이드가 초기화되고, ★1개당 당첨금이 영구히 <b>+10%</b> 됩니다.',
    prestigeGo: '환생하기',
    prestigeDone: '환생 완료! ★{stars} 획득',
    botHired: '🤖 자동 스크래처 고용 완료!',
    foilTop: '행운을 긁어 보세요',
    foilSub: 'SCRATCH & WIN',
    tapNext: '탭하면 다음 복권',
    newUnlock: '🎉 새 복권 해금: {name}',
    statsTickets: '긁은 복권 {n}장',
    welcomeTitle: '🎫 스크래치 복권 부자 되기',
    welcomeBody: '카드를 손가락으로 긁어 당첨금을 확인하세요. 번 돈으로 동전·행운·자동 봇을 업그레이드하고, 5단계 복권을 모두 해금해 보세요.',
    start: '시작하기',
    sound: '소리',
    lang: '언어',
    jackpot: 'JACKPOT',
    tapCard: '카드를 탭하면 바로 다음 복권',
    freeTicket: '잔액 부족 → 무료 복권 지급'
  },
  en: {
    appName: 'Scratch Rich',
    balance: 'Balance',
    lifetime: 'Earned {v}',
    hint: 'Scratch with your finger',
    free: 'FREE',
    auto: 'AUTO',
    rule: 'Match 3 in a row · ★ is wild ×2',
    watchAd: 'Watch ad → 2×',
    prestige: 'Prestige',
    prestigeReady: 'Prestige +★{n}',
    upCoin: 'Coin Size',
    upLuck: 'Luck',
    upBot: 'Auto-Scratcher',
    upSpeed: 'Bot Speed',
    coinDesc: 'Lv.{lv} · {px}px brush',
    luckDesc: 'Lv.{lv} · win chance +{pct}%',
    botDesc: 'Scratches & settles for you',
    botHired2: 'Hired · AUTO on',
    speedDesc: 'Lv.{lv} · {px}px/s',
    needBot: 'Hire the bot first',
    maxed: 'MAX',
    hire: 'HIRE',
    noMoney: 'Not enough balance',
    lockedToast: 'Unlocks at {n} earned!',
    nextTicketToast: 'Applies after this ticket',
    win: 'WIN!',
    bigWin: 'BIG WIN!',
    loseTitle: 'No win…',
    loseSub: 'Try the next ticket',
    adTag: 'Rewarded ad · AdMob slot (simulated)',
    adTitle: 'Golden Time 2× Booster',
    adPlaying: 'Playing ad… reward in {s}s',
    adReady: 'Reward is ready!',
    adReward: 'Claim reward',
    cancel: 'Cancel',
    feverStart: '🔥 Double payouts for 60s!',
    feverLeft: '🔥 2× {s}s',
    feverOn: '2× fever already running',
    offlineTitle: 'Your bot worked while you were away',
    offlineBody: 'It earned <b>{amount}</b> in {time}.',
    offlineExtra: 'Bot rate {rate}/sec · offline efficiency 60%',
    collect: 'Collect',
    prestigeNeed: 'Earn {need} more to prestige.',
    prestigeBody: 'Prestige now for <b>★{stars}</b>. Money and upgrades reset; each star gives a permanent <b>+10%</b> payout.',
    prestigeGo: 'Prestige',
    prestigeDone: 'Prestige complete! ★{stars} earned',
    botHired: '🤖 Auto-Scratcher hired!',
    foilTop: 'SCRATCH YOUR LUCK',
    foilSub: 'SCRATCH & WIN',
    tapNext: 'Tap for the next ticket',
    newUnlock: '🎉 New ticket unlocked: {name}',
    statsTickets: '{n} tickets scratched',
    welcomeTitle: '🎫 Scratch Rich',
    welcomeBody: 'Scratch the card with your finger to reveal your prize. Spend winnings on coin size, luck and the auto-scratcher, and unlock all 5 ticket tiers.',
    start: 'Start',
    sound: 'Sound',
    lang: 'Language',
    jackpot: 'JACKPOT',
    tapCard: 'Tap the card for the next ticket',
    freeTicket: 'Out of cash → free ticket'
  }
};
var LANG = 'ko';
function t(k) { return (STR[LANG] && STR[LANG][k]) || STR.ko[k] || k; }
function tf(k, v) { return t(k).replace(/\{(\w+)\}/g, function (m, g) { return (v && v[g] !== undefined) ? v[g] : m; }); }

/* =========================================================
   2. config
   ========================================================= */
var START_MONEY = 2000;
var SCRATCH_GOAL = 0.65;
var PRESTIGE_REQ = 2000000;
var POOL = ['🍒', '🍋', '🔔', '🍀', '💎', '7️⃣'];
var MULT_SYM = { 1.2: '🍒', 2: '🍋', 4: '🔔', 8: '🍀', 20: '💎', 60: '7️⃣', 200: '★' };

var TIERS = [
  { key: 'corner', price: 500, unlock: 0, name: { ko: '동네 복권', en: 'Corner Ticket' }, label: { ko: '동네', en: 'Corner' }, foil: ['#3fe0b0', '#12a67c', '#0a5f49'], accent: '#48f0bd' },
  { key: 'silver', price: 5000, unlock: 8000, name: { ko: '실버 스크래치', en: 'Silver Scratch' }, label: { ko: '실버', en: 'Silver' }, foil: ['#f2f7ff', '#a9bcd2', '#61758c'], accent: '#e6f0ff' },
  { key: 'gold', price: 25000, unlock: 60000, name: { ko: '골드 잭팟', en: 'Gold Jackpot' }, label: { ko: '골드', en: 'Gold' }, foil: ['#ffe79a', '#e3a51f', '#8f5c08'], accent: '#ffd166' },
  { key: 'diamond', price: 150000, unlock: 400000, name: { ko: '다이아몬드 로열', en: 'Diamond Royal' }, label: { ko: '다이아', en: 'Diamond' }, foil: ['#b6f1ff', '#4aa8ff', '#2646b8'], accent: '#9ae6ff' },
  { key: 'vip', price: 1000000, unlock: 2500000, name: { ko: '블랙 VIP', en: 'Black VIP' }, label: { ko: 'VIP', en: 'VIP' }, foil: ['#5a4780', '#2a1f42', '#0a0714'], accent: '#c9a6ff' }
];

function UPGDEF(icon, nameKey, descKey, base, growth, max, req) {
  return {
    icon: icon, nameKey: nameKey, descKey: descKey, max: max, req: req || null,
    cost: function (lv) { return Math.round(base * Math.pow(growth, lv) / 10) * 10; }
  };
}
var UPG = {
  coin: UPGDEF('🪙', 'upCoin', 'coinDesc', 400, 2.35, 14),
  luck: UPGDEF('🍀', 'upLuck', 'luckDesc', 1200, 2.6, 12),
  bot: UPGDEF('🤖', 'upBot', 'botDesc', 6000, 1, 1),
  speed: UPGDEF('⚡', 'upSpeed', 'speedDesc', 3000, 2.4, 12, 'bot')
};
UPG.bot.cost = function () { return 6000; };
var UPG_ORDER = ['coin', 'luck', 'bot', 'speed'];

function brushR() { return 12 + 3 * S.up.coin; }
function botSpeed() { return 260 * Math.pow(1.42, S.up.speed); }
function luckPct() { return Math.round(S.up.luck * 1.25); }

/* =========================================================
   3. state
   ========================================================= */
var KEY = 'scratchRich.v1';
function fresh() {
  return {
    money: START_MONEY, lifetime: 0, stars: 0, tier: 0, maxTier: 0,
    up: { coin: 0, luck: 0, bot: 0, speed: 0 },
    sound: true, lang: 'ko', feverUntil: 0, incomeEma: 0,
    lastSeen: now(), scratched: 0, wins: 0, best: 0
  };
}
function loadState() {
  try {
    var raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    var o = JSON.parse(raw);
    var s = fresh();
    for (var k in o) { if (o.hasOwnProperty(k)) s[k] = o[k]; }
    var up = fresh().up;
    for (var u in up) { if (o.up && typeof o.up[u] === 'number') up[u] = o.up[u]; }
    s.up = up;
    s.money = Number(s.money) || 0;
    s.lifetime = Number(s.lifetime) || 0;
    s.stars = Math.max(0, Math.floor(Number(s.stars) || 0));
    s.maxTier = clamp(Math.floor(Number(s.maxTier) || 0), 0, TIERS.length - 1);
    s.tier = clamp(Math.floor(Number(s.tier) || 0), 0, s.maxTier);
    s.up.coin = clamp(s.up.coin, 0, UPG.coin.max);
    s.up.luck = clamp(s.up.luck, 0, UPG.luck.max);
    s.up.bot = clamp(s.up.bot, 0, 1);
    s.up.speed = clamp(s.up.speed, 0, UPG.speed.max);
    s.lang = (s.lang === 'en') ? 'en' : 'ko';
    return s;
  } catch (e) { return fresh(); }
}

var S = loadState();
LANG = S.lang;

var saveTimer = 0;
function save() {
  S.lastSeen = now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
}
function saveSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(function () { saveTimer = 0; save(); }, 400);
}

/* =========================================================
   4. formatting
   ========================================================= */
function groupNum(n) {
  n = Math.round(n);
  try { return n.toLocaleString(LANG === 'ko' ? 'ko-KR' : 'en-US'); } catch (e) { return String(n); }
}
function trim1(v) {
  var r = Math.round(v * 10) / 10;
  return (r % 1 === 0) ? String(r) : r.toFixed(1);
}
function short(n) {
  var a = Math.abs(n);
  if (LANG === 'ko') {
    if (a >= 1e12) return trim1(n / 1e12) + '조';
    if (a >= 1e8) return trim1(n / 1e8) + '억';
    if (a >= 1e7) return groupNum(n / 1e4) + '만';
    if (a >= 1e4) return trim1(n / 1e4) + '만';
    return groupNum(n);
  }
  if (a >= 1e12) return trim1(n / 1e12) + 'T';
  if (a >= 1e9) return trim1(n / 1e9) + 'B';
  if (a >= 1e6) return trim1(n / 1e6) + 'M';
  if (a >= 1e3) return trim1(n / 1e3) + 'K';
  return groupNum(n);
}
function money(n) { return (LANG === 'ko' ? '₩' : '$') + short(n); }
function moneyFull(n) { return (LANG === 'ko' ? '₩' : '$') + groupNum(n); }
function fmtDuration(sec) {
  sec = Math.max(0, Math.floor(sec));
  var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  if (LANG === 'ko') {
    if (h > 0) return h + '시간 ' + (m > 0 ? m + '분' : '');
    return m + '분';
  }
  if (h > 0) return h + 'h ' + (m > 0 ? m + 'm' : '');
  return m + 'm';
}

/* =========================================================
   5. audio
   ========================================================= */
var AC = null, noiseBuf = null;
function ensureAudio() {
  if (AC) return AC;
  try {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    AC = new C();
  } catch (e) { AC = null; }
  return AC;
}
function resumeAudio() {
  var ac = ensureAudio();
  if (ac && ac.state === 'suspended' && ac.resume) { try { ac.resume(); } catch (e) { } }
}
function noiseBuffer() {
  if (noiseBuf || !AC) return noiseBuf;
  var len = Math.floor(AC.sampleRate * 0.5);
  noiseBuf = AC.createBuffer(1, len, AC.sampleRate);
  var d = noiseBuf.getChannelData(0);
  var last = 0;
  for (var i = 0; i < len; i++) {
    var white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    d[i] = last * 3.2;
  }
  return noiseBuf;
}
var lastScratch = 0;
function sfxScratch() {
  if (!S.sound) return;
  var ac = ensureAudio(); if (!ac) return;
  var buf = noiseBuffer(); if (!buf) return;
  var t0 = ac.currentTime;
  var src = ac.createBufferSource(); src.buffer = buf;
  var bp = ac.createBiquadFilter(); bp.type = 'bandpass';
  bp.frequency.value = 1400 + Math.random() * 1600; bp.Q.value = 0.8;
  var g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.085);
  src.connect(bp); bp.connect(g); g.connect(ac.destination);
  src.start(t0); src.stop(t0 + 0.1);
}
function tone(freq, delay, dur, type, vol) {
  if (!S.sound) return;
  var ac = ensureAudio(); if (!ac) return;
  var t0 = ac.currentTime + delay;
  var o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'triangle';
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol || 0.1, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(ac.destination);
  o.start(t0); o.stop(t0 + dur + 0.03);
}
function sfxWin(big) {
  if (big) {
    [523, 659, 784, 1047, 1319, 1568].forEach(function (f, i) { tone(f, i * 0.07, 0.5, 'triangle', 0.11); });
    tone(2093, 0.5, 0.8, 'sine', 0.07);
  } else {
    tone(659, 0, 0.16, 'triangle', 0.1);
    tone(880, 0.07, 0.22, 'triangle', 0.09);
  }
}
function sfxLose() {
  tone(233, 0, 0.16, 'sine', 0.07);
  tone(175, 0.09, 0.22, 'sine', 0.06);
}
function sfxBuy() {
  tone(1046, 0, 0.08, 'square', 0.05);
  tone(1568, 0.06, 0.12, 'square', 0.04);
}
function sfxDeny() {
  tone(180, 0, 0.12, 'square', 0.05);
}

/* =========================================================
   6. DOM refs
   ========================================================= */
var elCard, elGrid, elGridWrap, cv, ctx, fx, fctx, elBanner, elHint, elBotChip, elFreeChip;
var elProgFill, elProgLabel, elTierName, elTierPrice, elShop, elTiers, elBoost, elPrestige;

var dpr = 1, cw = 0, ch = 0;
var samp = document.createElement('canvas'); samp.width = 56; samp.height = 56;
var sctx = samp.getContext('2d', { willReadFrequently: true });

/* =========================================================
   7. card logic
   ========================================================= */
var card = null;
var cov = 0;
var botState = { path: null, seg: 0, t: 0, last: null, active: false };
var nextTimer = null;
var drawing = false;
var lastPt = null;

function shuffle(a) {
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function hasAnyMatch(g) {
  for (var r = 0; r < 3; r++) {
    var i = r * 3;
    if (g[i] && g[i] === g[i + 1] && g[i] === g[i + 2]) return true;
  }
  return false;
}
function fillNoMatch(g) {
  var empties = [];
  for (var i = 0; i < 9; i++) if (!g[i]) empties.push(i);
  for (var attempt = 0; attempt < 80; attempt++) {
    for (var e = 0; e < empties.length; e++) {
      g[empties[e]] = POOL[Math.floor(Math.random() * POOL.length)];
    }
    if (!hasAnyMatch(g)) return;
  }
}

function makeOutcome(mult) {
  var g = ['', '', '', '', '', '', '', '', ''];
  if (mult === 0) {
    fillNoMatch(g);
    return { mult: 0, wild: false, row: -1, grid: g };
  }
  if (mult >= 200) {
    for (var i = 0; i < 9; i++) g[i] = '★';
    return { mult: 200, wild: false, row: -1, grid: g, jackpot: true };
  }
  var wild = Math.random() < 0.32;
  var sym = MULT_SYM[mult];
  var row = Math.floor(Math.random() * 3);
  var cells = shuffle([sym, sym, wild ? '★' : sym]);
  for (var c = 0; c < 3; c++) g[row * 3 + c] = cells[c];
  fillNoMatch(g);
  return { mult: mult, wild: wild, row: row, grid: g };
}

function rollOutcome() {
  var luck = S.up.luck;
  var p0 = Math.max(0.34, 0.66 - luck * 0.0125);
  var boost = 1 + luck * 0.07;
  var table = [
    [1.2, 0.15], [2, 0.09], [4, 0.05], [8, 0.04],
    [20, 0.0078 * boost], [60, 0.002 * boost], [200, 0.0002 * boost]
  ];
  var total = 0, i;
  for (i = 0; i < table.length; i++) total += table[i][1];
  var r = Math.random();
  if (r < p0) return makeOutcome(0);
  var acc = p0;
  for (i = 0; i < table.length; i++) {
    acc += (table[i][1] / total) * (1 - p0);
    if (r < acc) return makeOutcome(table[i][0]);
  }
  return makeOutcome(table[table.length - 1][0]);
}

function prestigeGain() {
  return Math.floor(Math.sqrt(Math.max(0, S.lifetime) / PRESTIGE_REQ));
}

function calcPayout() {
  if (!card || !card.outcome || !card.outcome.mult) return 0;
  var o = card.outcome;
  var v = card.price * o.mult;
  v *= 1 + 0.07 * card.tierIdx;
  v *= 1 + 0.10 * S.stars;
  if (o.wild) v *= 2;
  if (now() < S.feverUntil) v *= 2;
  if (v >= 100000) v = Math.round(v / 1000) * 1000;
  else if (v >= 1000) v = Math.round(v / 100) * 100;
  else v = Math.round(v / 10) * 10;
  return Math.max(0, v);
}

/* ---------- canvas sizing & foil ---------- */
function sizeCanvases() {
  var w = elGridWrap.clientWidth, h = elGridWrap.clientHeight;
  if (w < 20 || h < 20) return false;
  var newDpr = Math.min(window.devicePixelRatio || 1, 2.5);
  var W = Math.round(w * newDpr), H = Math.round(h * newDpr);
  cw = w; ch = h;
  if (cv.width === W && cv.height === H && dpr === newDpr) return 'same'; // keep the scratch progress
  // preserve what is already scratched by stretching the old bitmap
  var tmp = null;
  if (cv.width > 0 && cv.height > 0 && card && !card.revealed) {
    tmp = document.createElement('canvas');
    tmp.width = cv.width; tmp.height = cv.height;
    tmp.getContext('2d').drawImage(cv, 0, 0);
  }
  dpr = newDpr;
  cv.width = W; cv.height = H;
  fx.width = W; fx.height = H;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
  fctx.setTransform(1, 0, 0, 1, 0, 0); fctx.clearRect(0, 0, W, H);
  if (tmp) ctx.drawImage(tmp, 0, 0, W, H);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return 'changed';
}

function drawFoil() {
  if (!card) return;
  var tier = TIERS[card.tierIdx];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = 'source-over';

  var g = ctx.createLinearGradient(0, 0, cw, ch);
  g.addColorStop(0, tier.foil[0]);
  g.addColorStop(0.42, tier.foil[1]);
  g.addColorStop(1, tier.foil[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);

  // diagonal gloss bands
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, cw, ch); ctx.clip();
  var gl = ctx.createLinearGradient(0, 0, cw * 0.9, ch);
  gl.addColorStop(0, 'rgba(255,255,255,0)');
  gl.addColorStop(0.35, 'rgba(255,255,255,.42)');
  gl.addColorStop(0.5, 'rgba(255,255,255,0)');
  gl.addColorStop(0.72, 'rgba(255,255,255,.18)');
  gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl;
  ctx.fillRect(0, 0, cw, ch);

  ctx.globalAlpha = 0.13;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  for (var x = -ch; x < cw + ch; x += 14) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + ch, ch); ctx.stroke();
  }
  ctx.restore();

  // sparkles
  ctx.save();
  for (var i = 0; i < 26; i++) {
    var sx = Math.random() * cw, sy = Math.random() * ch;
    var sr = Math.random() * 1.9 + 0.5;
    ctx.globalAlpha = 0.25 + Math.random() * 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // center title
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  var fs = Math.max(17, Math.min(34, cw * 0.115));
  ctx.font = '900 ' + fs + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.fillText('SCRATCH', cw / 2, ch * 0.44 + 2);
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.fillText('SCRATCH', cw / 2, ch * 0.44);

  ctx.font = '800 ' + Math.max(9, Math.min(13, cw * 0.037)) + 'px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,.30)';
  ctx.fillText(t('foilTop'), cw / 2, ch * 0.44 + fs * 0.95 + 1);
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.fillText(t('foilTop'), cw / 2, ch * 0.44 + fs * 0.95);

  ctx.font = '700 ' + Math.max(8, Math.min(10.5, cw * 0.028)) + 'px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.fillText(t('foilSub'), cw / 2, ch - Math.max(14, ch * 0.07));
  ctx.restore();

}

/* ---------- scratch ---------- */
function stampAt(x, y, r) {
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function stampLine(a, b, r) {
  var d = Math.hypot(b.x - a.x, b.y - a.y);
  var step = Math.max(1, r * 0.34);
  var n = Math.max(1, Math.ceil(d / step));
  for (var i = 0; i <= n; i++) {
    stampAt(a.x + (b.x - a.x) * (i / n), a.y + (b.y - a.y) * (i / n), r);
  }
}
function scratchSfx() {
  var n = now();
  if (n - lastScratch > 55) { lastScratch = n; sfxScratch(); }
}

function measure() {
  if (!card || card.revealed) return 1;
  try {
    sctx.clearRect(0, 0, 56, 56);
    sctx.drawImage(cv, 0, 0, 56, 56);
    var d = sctx.getImageData(0, 0, 56, 56).data;
    var n = 0;
    for (var i = 3; i < d.length; i += 4) if (d[i] < 40) n++;
    return n / (56 * 56);
  } catch (e) { return 0; }
}

function setProgress(p) {
  var pct = clamp(p, 0, 1);
  elProgFill.style.width = (pct * 100).toFixed(1) + '%';
  elProgLabel.textContent = Math.round(pct * 100) + '%';
}

function hideHint() { if (elHint) elHint.classList.add('gone'); }
function showHint() { if (elHint) elHint.classList.remove('gone'); }

/* ---------- deal / finish ---------- */
function buildGrid() {
  elGrid.innerHTML = '';
  for (var i = 0; i < 9; i++) {
    var d = document.createElement('div');
    d.className = 'cell';
    d.dataset.i = i;
    var s = document.createElement('span');
    s.className = 'sym';
    s.textContent = (card && card.outcome) ? card.outcome.grid[i] : '';
    d.appendChild(s);
    elGrid.appendChild(d);
  }
}

function updateCardHeader() {
  if (!card) return;
  var tier = TIERS[card.tierIdx];
  elTierName.textContent = tier.name[LANG] || tier.name.ko;
  elTierName.style.color = tier.accent;
  elTierPrice.textContent = card.free ? t('free') : moneyFull(tier.price);
  elCard.style.boxShadow = '0 10px 30px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.14), 0 0 26px ' + tier.accent + '22';
  elFreeChip.hidden = !card.free;
}

function deal(tierIdx, free) {
  tierIdx = clamp(tierIdx | 0, 0, TIERS.length - 1);
  var tier = TIERS[tierIdx];
  if (!free) {
    if (S.money < tier.price) return false;
    S.money -= tier.price;
  }
  card = {
    tierIdx: tierIdx,
    price: tier.price,
    free: !!free,
    outcome: rollOutcome(),
    active: true,
    revealed: false,
    startedAt: now(),
    finishedAt: 0
  };
  cov = 0;
  drawing = false; lastPt = null;
  botState.path = null; botState.seg = 0; botState.t = 0; botState.last = null;
  nextTimer && (clearTimeout(nextTimer), nextTimer = null);

  cv.classList.remove('cleared');
  hideBanner();
  buildGrid();
  if (!sizeCanvases()) {
    requestAnimationFrame(function () {
      if (card && !card.revealed) { sizeCanvases(); drawFoil(); }
    });
  }
  drawFoil();
  setProgress(0);
  updateCardHeader();
  showHint();
  elBotChip.hidden = !(S.up.bot > 0);

  elCard.classList.remove('enter');
  void elCard.offsetWidth;
  elCard.classList.add('enter');

  renderHUD(); renderTiers(); renderShop();
  saveSoon();
  return true;
}

function highlightGrid(o) {
  var cells = $$('.cell', elGrid);
  if (!o || !o.mult) return;
  if (o.jackpot) {
    cells.forEach(function (c, i) {
      setTimeout(function () {
        c.classList.add('win');
        if (o.grid[i] === '★') c.classList.add('wild');
      }, i * 45);
    });
    return;
  }
  for (var i = 0; i < 3; i++) {
    (function (idx) {
      var cell = cells[o.row * 3 + idx];
      setTimeout(function () {
        cell.classList.add('win');
        if (o.grid[o.row * 3 + idx] === '★') cell.classList.add('wild');
      }, idx * 90);
    })(i);
  }
}

function subFor(o) {
  var parts = [];
  if (o.jackpot) parts.push('★ ×200');
  else parts.push((MULT_SYM[o.mult] || '') + ' ×' + o.mult);
  if (o.wild && !o.jackpot) parts.push('★ ×2');
  if (now() < S.feverUntil) parts.push('🔥 ×2');
  if (S.stars > 0) parts.push('★+' + (S.stars * 10) + '%');
  return parts.join(' · ');
}

function showBanner(o, amount) {
  elBanner.hidden = false;
  elBanner.className = 'banner show';
  if (amount <= 0) {
    elBanner.className += ' lose';
    elBanner.innerHTML = '<div class="b-inner">' +
      '<div class="b-title">' + t('loseTitle') + '</div>' +
      '<div class="b-sub">' + t('loseSub') + '</div></div>';
    return;
  }
  var jack = o.jackpot || o.mult >= 200;
  var big = o.mult >= 20;
  elBanner.innerHTML = '<div class="b-inner">' +
    (jack ? '<div class="b-jackpot">' + t('jackpot') + '</div>' : '') +
    '<div class="b-title">' + (jack ? 'JACKPOT!' : (big ? t('bigWin') : t('win'))) + '</div>' +
    '<div class="b-amount">+' + (amount >= 1e9 ? money(amount) : moneyFull(amount)) + '</div>' +
    '<div class="b-sub">' + subFor(o) + '</div></div>';
}
function hideBanner() {
  elBanner.hidden = true;
  elBanner.className = 'banner';
  elBanner.innerHTML = '';
}

function finish() {
  if (!card || card.revealed) return;
  card.revealed = true;
  card.finishedAt = now();
  cov = 1;
  setProgress(1);
  var o = card.outcome;
  var amount = calcPayout();

  highlightGrid(o);
  cv.classList.add('cleared');
  hideHint();

  if (amount > 0) {
    showBanner(o, amount);
    S.money += amount;
    S.lifetime += amount;
    S.wins++;
    if (amount > S.best) S.best = amount;
    burst(o.jackpot || o.mult >= 40);
    sfxWin(o.jackpot || o.mult >= 20);

    moneyPop('+' + moneyFull(amount));
  } else {
    showBanner(o, 0);
    sfxLose();
  }

  S.scratched++;

  var elapsed = Math.max(0.7, (now() - card.startedAt) / 1000);
  var net = amount - (card.free ? 0 : card.price);
  S.incomeEma = S.incomeEma > 0 ? (S.incomeEma * 0.75 + (net / elapsed) * 0.25) : (net / elapsed);

  maybeUnlock();
  renderHUD(); renderTiers(); renderShop(); updatePrestigeBtn();
  scheduleNext();
  saveSoon();
}

function scheduleNext() {
  if (nextTimer) { clearTimeout(nextTimer); nextTimer = null; }
  var delay;
  if (S.up.bot > 0) delay = 1000;
  else if (card.outcome.jackpot || card.outcome.mult >= 40) delay = 2700;
  else if (card.outcome.mult > 0) delay = 2000;
  else delay = 1300;
  nextTimer = setTimeout(function () {
    nextTimer = null;
    nextCard();
  }, delay);
}

function pickTier() {
  var sel = S.tier <= S.maxTier ? S.tier : 0;
  if (S.money >= TIERS[sel].price) return sel;
  for (var i = S.maxTier; i >= 0; i--) if (S.money >= TIERS[i].price) return i;
  return -1;
}

function nextCard() {
  if (!card || !card.revealed) return;
  var i = pickTier();
  if (i >= 0) { if (i !== S.tier) { S.tier = i; renderTiers(); } deal(i, false); return; }
  deal(0, true);
}

function maybeUnlock(silent) {
  var got = -1;
  while (S.maxTier < TIERS.length - 1 && S.lifetime >= TIERS[S.maxTier + 1].unlock) {
    S.maxTier++; got = S.maxTier;
  }
  if (got >= 0) {
    renderTiers();
    if (!silent) {
      toast(tf('newUnlock', { name: TIERS[got].name[LANG] || TIERS[got].name.ko }), 2600);
      sfxWin(false);
    }
    saveSoon();
  }
}

/* ---------- bot ---------- */
function buildBotPath() {
  var r = brushR(), w = cw, h = ch;
  var gap = Math.max(12, r * 1.45);
  var pts = [];
  var left = true;
  for (var y = Math.max(8, r * 0.55); y <= h - r * 0.25; y += gap) {
    pts.push({ x: left ? r * 0.6 : w - r * 0.6, y: y });
    pts.push({ x: left ? w - r * 0.6 : r * 0.6, y: y });
    left = !left;
  }
  if (!pts.length) pts.push({ x: w / 2, y: h / 2 });
  return pts;
}

function stepBot(dt) {
  if (!card || !card.active || card.revealed) return;
  if (!botState.path) {
    botState.path = buildBotPath();
    botState.seg = 0; botState.t = 0; botState.last = null;
    elBotChip.hidden = false;
    hideHint();
  }
  var path = botState.path;
  if (path.length < 2) return;
  var dist = botSpeed() * dt;

  while (dist > 0) {
    if (botState.seg >= path.length - 1) {
      // one pass done — restart with a slightly shifted pass if still covered
      botState.path = buildBotPath();
      botState.seg = 0; botState.t = 0;
      break;
    }
    var a = path[botState.seg], b = path[botState.seg + 1];
    var len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    var remain = (1 - botState.t) * len;
    if (dist < remain) { botState.t += dist / len; dist = 0; }
    else { dist -= remain; botState.seg++; botState.t = 0; }
  }

  var pa = path[botState.seg];
  var pb = path[Math.min(botState.seg + 1, path.length - 1)];
  var px = pa.x + (pb.x - pa.x) * botState.t;
  var py = pa.y + (pb.y - pa.y) * botState.t;
  var last = botState.last || { x: px, y: py };
  stampLine(last, { x: px, y: py }, brushR());
  botState.last = { x: px, y: py };
  scratchSfx();
}

/* ---------- particles ---------- */
var parts = [], fxOn = false;
function burst(big) {
  var n = big ? 80 : 30;
  for (var i = 0; i < n; i++) {
    parts.push({
      x: cw * 0.5 + (Math.random() - 0.5) * cw * 0.35,
      y: ch * 0.52,
      vx: (Math.random() - 0.5) * cw * 1.7,
      vy: -ch * (0.9 + Math.random() * 1.4),
      g: ch * 2.4,
      life: 1,
      size: 2.5 + Math.random() * 4.5,
      spin: (Math.random() - 0.5) * 8,
      rot: Math.random() * 6.28,
      gold: Math.random() < 0.65
    });
  }
  fxOn = true;
}
function stepParticles(dt) {
  fctx.setTransform(1, 0, 0, 1, 0, 0);
  fctx.clearRect(0, 0, fx.width, fx.height);
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
    p.life -= dt * 0.85;
    if (p.life <= 0) continue;
    fctx.save();
    fctx.globalAlpha = clamp(p.life, 0, 1);
    fctx.translate(p.x, p.y);
    fctx.rotate(p.rot);
    if (p.gold) {
      fctx.fillStyle = '#ffd166';
      fctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.6);
      fctx.fillStyle = 'rgba(255,255,255,.55)';
      fctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.5);
    } else {
      fctx.fillStyle = '#ff6fae';
      fctx.beginPath(); fctx.arc(0, 0, p.size * 0.8, 0, Math.PI * 2); fctx.fill();
    }
    fctx.restore();
  }
  parts = parts.filter(function (p) { return p.life > 0 && p.y < ch + 40; });
  if (!parts.length) {
    fxOn = false;
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.clearRect(0, 0, fx.width, fx.height);
  }
}

/* =========================================================
   8. UI render
   ========================================================= */
var shownMoney = 0, moneyRAF = 0, moneyFrom = 0, moneyTo = 0, moneyT0 = 0;
function stepMoney(ts) {
  var k = clamp((ts - moneyT0) / 450, 0, 1);
  var e = 1 - Math.pow(1 - k, 3);
  shownMoney = moneyFrom + (moneyTo - moneyFrom) * e;
  $('#money').textContent = money(shownMoney);
  if (k < 1) moneyRAF = requestAnimationFrame(stepMoney);
  else { moneyRAF = 0; shownMoney = moneyTo; $('#money').textContent = money(moneyTo); }
}
function setMoney(v, instant) {
  var el = $('#money');
  if (instant || !isFinite(shownMoney)) { shownMoney = v; el.textContent = money(v); return; }
  if (Math.abs(v - shownMoney) < 1) { shownMoney = v; el.textContent = money(v); return; }
  moneyFrom = shownMoney; moneyTo = v; moneyT0 = performance.now();
  if (!moneyRAF) moneyRAF = requestAnimationFrame(stepMoney);
}

function renderHUD() {
  setMoney(S.money);
  $('#lifetime').textContent = tf('lifetime', { v: money(S.lifetime) });
  var sc = $('#starChip');
  if (S.stars > 0) {
    sc.hidden = false;
    sc.textContent = '★ ' + S.stars + ' · +' + (S.stars * 10) + '%';
  } else sc.hidden = true;
}

function renderTiers() {
  $$('.tier', elTiers).forEach(function (b, i) {
    var tier = TIERS[i];
    var unlocked = i <= S.maxTier;
    b.classList.toggle('locked', !unlocked);
    b.classList.toggle('active', i === S.tier && unlocked);
    b.classList.toggle('cant', unlocked && S.money < tier.price);
    $('.tl', b).textContent = tier.label[LANG] || tier.label.ko;
    $('.tp', b).textContent = unlocked ? money(tier.price) : money(tier.unlock);
    $('.bar-fill', b).style.background = 'linear-gradient(90deg,' + tier.foil[0] + ',' + tier.foil[1] + ')';
    b.setAttribute('aria-label', (tier.name[LANG] || tier.name.ko) + ' ' + money(tier.price));
  });
}

function upgDesc(k) {
  var lv = S.up[k];
  if (k === 'coin') return tf('coinDesc', { lv: lv, px: brushR() });
  if (k === 'luck') return tf('luckDesc', { lv: lv, pct: luckPct() });
  if (k === 'bot') return lv > 0 ? t('botHired2') : t('botDesc');
  if (k === 'speed') return tf('speedDesc', { lv: lv, px: Math.round(botSpeed()) });
  return '';
}

function renderShop() {
  UPG_ORDER.forEach(function (k) {
    var b = $('.upg[data-k="' + k + '"]', elShop);
    if (!b) return;
    var u = UPG[k], lv = S.up[k], maxed = lv >= u.max;
    var locked = u.req && S.up[u.req] < 1;
    var cost = maxed ? 0 : u.cost(lv);
    b.className = 'upg' + (maxed ? ' max' : '') + (locked ? ' dis' : '') +
      (!maxed && !locked && S.money >= cost ? ' afford' : '');
    $('.ui', b).textContent = u.icon;
    $('.un', b).textContent = t(u.nameKey);
    $('.ul', b).textContent = locked ? t('needBot') : upgDesc(k);
    var uc = $('.uc', b);
    if (maxed) { uc.textContent = t('maxed'); uc.className = 'uc'; }
    else if (k === 'bot' && lv === 0) { uc.textContent = money(cost); uc.className = 'uc' + (S.money < cost ? ' cant' : ''); }
    else { uc.textContent = money(cost); uc.className = 'uc' + (S.money < cost ? ' cant' : ''); }
  });
}

function updatePrestigeBtn() {
  var stars = prestigeGain();
  if (stars > 0) {
    elPrestige.classList.add('ready');
    $('.txt', elPrestige).textContent = tf('prestigeReady', { n: stars });
  } else {
    elPrestige.classList.remove('ready');
    $('.txt', elPrestige).textContent = t('prestige');
  }
}

function renderAll() {
  renderHUD(); renderTiers(); renderShop(); updatePrestigeBtn(); updateCardHeader();
  updateSoundBtn();
}

function updateSoundBtn() {
  var b = $('#soundBtn');
  b.textContent = S.sound ? '🔊' : '🔇';
  b.classList.toggle('off', !S.sound);
  b.setAttribute('aria-pressed', S.sound ? 'true' : 'false');
}

function applyI18n() {
  document.documentElement.lang = LANG === 'ko' ? 'ko' : 'en';
  $$('[data-i18n]').forEach(function (n) {
    var k = n.getAttribute('data-i18n');
    n.textContent = t(k);
  });
  $('#langBtn').textContent = LANG === 'ko' ? 'EN' : 'KR';
  $('#rule').textContent = t('rule');
  document.title = LANG === 'ko' ? '스크래치 복권 부자 되기 — Scratch Rich' : 'Scratch Rich — 스크래치 복권 부자 되기';
}

/* ---------- toast & money pop ---------- */
var toastTimer = 0;
function toast(msg, ms) {
  var el = $('#toast');
  el.hidden = false;
  el.textContent = msg;
  el.className = 'toast';
  try {
    var anchor = elBoost.getBoundingClientRect().top;
    el.style.top = Math.max(8, anchor - 46) + 'px';
  } catch (e) { }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    el.className = 'toast out';
    setTimeout(function () { el.hidden = true; }, 300);
  }, ms || 1700);
}
function moneyPop(txt) {
  var el = document.createElement('div');
  el.textContent = txt;
  el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);z-index:70;' +
    'font:900 15px/1 system-ui;color:#ffe08a;text-shadow:0 2px 10px rgba(0,0,0,.7);pointer-events:none;' +
    'top:' + (elCard.getBoundingClientRect().top + 6) + 'px;transition:opacity .9s,transform .9s;';
  document.body.appendChild(el);
  requestAnimationFrame(function () { el.style.opacity = '0'; el.style.transform = 'translate(-50%,-26px)'; });
  setTimeout(function () { el.remove(); }, 950);
}

/* =========================================================
   9. modal
   ========================================================= */
var modalOnOk = null;
function openModal(opt) {
  $('#modalTitle').textContent = opt.title || '';
  $('#modalBody').innerHTML = opt.body || '';
  $('#modalExtra').innerHTML = opt.extra || '';
  var ok = $('#modalOk'), cancel = $('#modalCancel');
  if (opt.ok) { ok.hidden = false; ok.textContent = opt.ok; } else { ok.hidden = true; }
  if (opt.cancel) { cancel.hidden = false; cancel.textContent = opt.cancel; } else { cancel.hidden = true; }
  modalOnOk = opt.onOk || null;
  $('#modalBack').hidden = false;
}
function closeModal() {
  $('#modalBack').hidden = true;
  modalOnOk = null;
}

/* =========================================================
   10. features: fever, prestige, offline
   ========================================================= */
function feverLeft() { return Math.max(0, S.feverUntil - now()); }
var feverCache = '';
function updateFeverUI() {
  var left = feverLeft();
  var chip = $('#feverChip');
  var txt = left > 0 ? tf('feverLeft', { s: Math.ceil(left / 1000) }) : '';
  if (txt !== feverCache) {
    feverCache = txt;
    if (left > 0) { chip.hidden = false; chip.textContent = txt; elCard.classList.add('fever'); }
    else { chip.hidden = true; elCard.classList.remove('fever'); }
    if (left > 0) { elBoost.disabled = true; $('.txt', elBoost).textContent = tf('feverLeft', { s: Math.ceil(left / 1000) }); }
    else { elBoost.disabled = false; $('.txt', elBoost).textContent = t('watchAd'); }
  }
}

var adTimer = null;
function openAd() {
  if (feverLeft() > 0) { toast(t('feverOn')); return; }
  $('#adModal').hidden = false;
  $('#adReward').disabled = true;
  $('#adReward').textContent = t('adReward');
  $('#adBody').textContent = tf('adPlaying', { s: 3 });
  $('#adCount').textContent = '3';
  $('.ad-screen').classList.add('play');
  var n = 3;
  clearInterval(adTimer);
  adTimer = setInterval(function () {
    n--;
    if (n > 0) {
      $('#adCount').textContent = String(n);
      $('#adBody').textContent = tf('adPlaying', { s: n });
    } else {
      clearInterval(adTimer); adTimer = null;
      $('#adCount').textContent = '🎉';
      $('.ad-screen').classList.remove('play');
      $('#adBody').textContent = t('adReady');
      $('#adReward').disabled = false;
    }
  }, 1000);
}
function closeAd() {
  if (adTimer) { clearInterval(adTimer); adTimer = null; }
  $('#adModal').hidden = true;
}
function claimAd() {
  closeAd();
  S.feverUntil = now() + 60000;
  feverCache = '';
  updateFeverUI();
  toast(t('feverStart'), 2200);
  sfxWin(false);
  saveSoon();
}

function openPrestige() {
  var stars = prestigeGain();
  if (stars < 1) {
    openModal({
      title: t('prestige'),
      body: tf('prestigeNeed', { need: moneyFull(Math.max(0, PRESTIGE_REQ - S.lifetime)) }),
      ok: null,
      extra: tf('statsTickets', { n: S.scratched })
    });
    return;
  }
  openModal({
    title: t('prestige'),
    body: tf('prestigeBody', { stars: stars }),
    ok: t('prestigeGo'),
    cancel: t('cancel'),
    extra: tf('statsTickets', { n: S.scratched }) + ' · ★' + (S.stars + stars) + ' → +' + ((S.stars + stars) * 10) + '%',
    onOk: doPrestige
  });
}
function doPrestige() {
  var gain = prestigeGain();
  if (gain < 1) return;
  S.stars += gain;
  S.lifetime = 0;
  S.money = START_MONEY;
  S.up = { coin: 0, luck: 0, bot: 0, speed: 0 };
  S.tier = 0;
  S.feverUntil = 0;
  S.incomeEma = 0;
  botState.path = null;
  save();
  renderAll();
  deal(0, false);
  toast(tf('prestigeDone', { stars: gain }), 2600);
  sfxWin(true);
}

function checkOffline() {
  var elapsed = Math.min((now() - (Number(S.lastSeen) || now())) / 1000, 8 * 3600);
  if (S.up.bot > 0 && S.incomeEma > 0 && elapsed > 60) {
    var gain = Math.floor(S.incomeEma * elapsed * 0.6);
    if (gain > 0) {
      S.money += gain;
      S.lifetime += gain;
      maybeUnlock(true);
      openModal({
        title: t('offlineTitle'),
        body: tf('offlineBody', { time: fmtDuration(elapsed), amount: moneyFull(gain) }),
        ok: t('collect'),
        extra: tf('offlineExtra', { rate: moneyFull(Math.round(S.incomeEma)) })
      });
      sfxWin(false);
    }
  }
  S.lastSeen = now();
}

/* =========================================================
   11. main loop
   ========================================================= */
var lastT = 0, lastMeasure = 0;
function loop(ts) {
  var dt = lastT ? Math.min(0.06, (ts - lastT) / 1000) : 0;
  lastT = ts;

  if (card && !card.revealed) {
    if (S.up.bot > 0 && !drawing) stepBot(dt);
    if (ts - lastMeasure > 150) {
      lastMeasure = ts;
      cov = measure();
      setProgress(cov);
      if (cov >= SCRATCH_GOAL) finish();
    }
  }
  if (fxOn) stepParticles(dt);
  updateFeverUI();
  requestAnimationFrame(loop);
}

/* =========================================================
   12. input wiring
   ========================================================= */
function canvasPoint(e) {
  var r = cv.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function bindScratch() {
  cv.addEventListener('pointerdown', function (e) {
    if (!card || card.revealed) return;
    e.preventDefault();
    resumeAudio();
    drawing = true;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    lastPt = canvasPoint(e);
    stampAt(lastPt.x, lastPt.y, brushR());
    scratchSfx();
    hideHint();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drawing || !card || card.revealed) return;
    e.preventDefault();
    var p = canvasPoint(e);
    stampLine(lastPt, p, brushR());
    lastPt = p;
    scratchSfx();
  });
  ['pointerup', 'pointercancel'].forEach(function (ev) {
    cv.addEventListener(ev, function () { drawing = false; lastPt = null; });
  });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
}

function onTierClick(i) {
  if (i > S.maxTier) { toast(tf('lockedToast', { n: moneyFull(TIERS[i].unlock) }), 1900); return; }
  S.tier = i;
  if (card && card.revealed) {
    if (!deal(i, false)) toast(t('noMoney'));
  } else if (card && !card.free && cov < 0.005) {
    S.money += card.price; // refund untouched ticket
    deal(i, false);
  } else if (card) {
    toast(t('nextTicketToast'));
  } else {
    if (!deal(i, false)) toast(t('noMoney'));
  }
  renderTiers();
  saveSoon();
}

function buy(k) {
  var u = UPG[k], lv = S.up[k];
  if (u.req && S.up[u.req] < 1) { toast(t('needBot')); sfxDeny(); return; }
  if (lv >= u.max) { toast(t('maxed')); return; }
  var cost = u.cost(lv);
  if (S.money < cost) { toast(t('noMoney')); sfxDeny(); return; }
  S.money -= cost;
  S.up[k] = lv + 1;
  sfxBuy();
  if (k === 'bot') {
    elBotChip.hidden = false;
    toast(t('botHired'), 2200);
    renderHUD();
  }
  renderShop(); renderTiers(); renderHUD();
  saveSoon();
}

function bindUI() {
  elTiers.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.tier') : null;
    if (!b) return;
    onTierClick(Number(b.dataset.i));
  });
  elShop.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.upg') : null;
    if (!b) return;
    buy(b.dataset.k);
  });
  elBoost.addEventListener('click', openAd);
  elPrestige.addEventListener('click', openPrestige);

  $('#adClose').addEventListener('click', closeAd);
  $('#adReward').addEventListener('click', function () { if (!$('#adReward').disabled) claimAd(); });
  $('#adModal').addEventListener('click', function (e) { if (e.target === $('#adModal')) closeAd(); });

  $('#modalOk').addEventListener('click', function () {
    var fn = modalOnOk;
    closeModal();
    if (fn) fn();
  });
  $('#modalCancel').addEventListener('click', closeModal);
  $('#modalBack').addEventListener('click', function (e) { if (e.target === $('#modalBack')) closeModal(); });

  $('#soundBtn').addEventListener('click', function () {
    S.sound = !S.sound;
    updateSoundBtn();
    if (S.sound) { resumeAudio(); sfxBuy(); }
    save();
  });
  $('#langBtn').addEventListener('click', function () {
    LANG = LANG === 'ko' ? 'en' : 'ko';
    S.lang = LANG;
    applyI18n();
    renderAll();
    updateCardHeader();
    save();
  });

  elCard.addEventListener('click', function (e) {
    if (!card || !card.revealed) return;
    if (now() - card.finishedAt < 850) return;
    if (nextTimer) { clearTimeout(nextTimer); nextTimer = null; }
    nextCard();
  });

  document.addEventListener('pointerdown', function () { resumeAudio(); }, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) save();
    else { S.lastSeen = now(); lastT = 0; }
  });
  window.addEventListener('pagehide', save);
  window.addEventListener('blur', save);
}

/* =========================================================
   13. init
   ========================================================= */
function buildTiersDom() {
  elTiers.innerHTML = '';
  TIERS.forEach(function (tier, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'tier';
    b.dataset.i = i;
    b.innerHTML = '<span class="tl"></span><span class="tp"></span><i class="bar-fill"></i>';
    elTiers.appendChild(b);
  });
}

function buildShopDom() {
  elShop.innerHTML = '';
  UPG_ORDER.forEach(function (k) {
    var u = UPG[k];
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'upg';
    b.dataset.k = k;
    b.innerHTML = '<span class="ui">' + u.icon + '</span>' +
      '<span class="umain"><span class="un"></span><span class="ul"></span></span>' +
      '<span class="uc"></span>';
    elShop.appendChild(b);
  });
}

function init() {
  elCard = $('#card');
  elGrid = $('#grid');
  elGridWrap = $('#gridwrap');
  cv = $('#scratch'); ctx = cv.getContext('2d');
  fx = $('#fx'); fctx = fx.getContext('2d');
  elBanner = $('#banner'); elHint = $('#hint'); elBotChip = $('#botchip'); elFreeChip = $('#freechip');
  elProgFill = $('#progfill'); elProgLabel = $('#proglabel');
  elTierName = $('#tierName'); elTierPrice = $('#tierPrice');
  elShop = $('#shop'); elTiers = $('#tiers');
  elBoost = $('#boostBtn'); elPrestige = $('#prestigeBtn');

  applyI18n();
  buildTiersDom();
  buildShopDom();
  bindScratch();
  bindUI();
  updateSoundBtn();

  checkOffline();
  maybeUnlock(true);

  sizeCanvases();
  var idx = (S.tier <= S.maxTier && S.money >= TIERS[S.tier].price) ? S.tier : 0;
  if (!deal(idx, S.money < TIERS[idx].price)) deal(0, true);

  setMoney(S.money, true);
  renderAll();
  setProgress(0);

  if (window.ResizeObserver) {
    var ro = new ResizeObserver(function () {
      var res = sizeCanvases();
      if (res === 'changed' && card && !card.revealed && measure() > 0.97) {
        drawFoil();      // canvas was blank (sized before the first paint)
        cov = 0; setProgress(0);
      }
    });
    ro.observe(elGridWrap);
  } else {
    window.addEventListener('resize', function () {
      if (sizeCanvases() === 'changed' && card && !card.revealed) { drawFoil(); cov = 0; setProgress(0); }
    });
  }

  setInterval(save, 5000);
  requestAnimationFrame(loop);

  // expose a tiny debug hook for QA (harmless in production)
  window.__scratchRich = {
    state: function () { return S; },
    card: function () { return card; },
    coverage: function () { return cov; },
    finish: finish
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
})();
