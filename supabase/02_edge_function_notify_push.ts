// ============================================================================
// 서울마우스 — 새 사업자 가입 승인 요청 즉시 알림 (Supabase Edge Function)
//
// 파일 이름: 02_edge_function_notify_push.ts
// 배포 이름: notify-push
//   supabase functions deploy notify-push --project-ref gtauxwbyuzmpbudsnozn
//
// 알림 채널
//   1) ntfy.sh (기본 · 무료 · 앱 설치만 하면 폰으로 즉시 푸시)
//        NTFY_TOPIC   = 비밀스러운 토픽 이름 (필수, 예: seoulmouse-owner-8f3k1q)
//        NTFY_SERVER  = 기본 https://ntfy.sh (선택)
//        NTFY_TOKEN   = 보호 토픽일 때만 (선택, Bearer 토큰)
//   2) 텔레그램 (선택 · 환경변수가 있으면 함께 발송)
//        TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
//   3) 아무 것도 없으면 조용히 건너뜁니다(가입은 정상 처리).
//
// 호출 경로
//   - Database Webhook: public.gw_verifications INSERT → 이 함수 (권장 · 가장 확실)
//   - 화면(owner.js)에서 가입 직후 client.functions.invoke('notify-push', {body:{user_id}})
//   두 경로가 모두 켜져 있어도 notified_at 으로 1회만 발송합니다.
// ============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const ADMIN_URL = Deno.env.get('ADMIN_URL') ?? 'https://anarita82.github.io/owner.html';
const NTFY_SERVER = (Deno.env.get('NTFY_SERVER') ?? 'https://ntfy.sh').replace(/\/+$/, '');
const NTFY_TOPIC = (Deno.env.get('NTFY_TOPIC') ?? '').trim();
const NTFY_TOKEN = (Deno.env.get('NTFY_TOKEN') ?? '').trim();
const TELEGRAM_BOT_TOKEN = (Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '').trim();
const TELEGRAM_CHAT_ID = (Deno.env.get('TELEGRAM_CHAT_ID') ?? '').trim();

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

type Row = {
  user_id: string;
  email: string | null;
  store_name: string | null;
  biz_no: string | null;
  status: string;
  created_at: string;
  notified_at: string | null;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'content-type': 'application/json; charset=utf-8' },
  });
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function bizNoText(raw: string | null): string {
  const d = String(raw ?? '').replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : (raw ?? '-');
}

function kst(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '-';
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(t));
}

function buildMessage(row: Row) {
  const store = (row.store_name ?? '').trim() || '이름 없는 매장';
  const title = '🏪 서울마우스 · 새 가입 승인 요청';
  const lines = [
    `매장: ${store}`,
    `사업자번호: ${bizNoText(row.biz_no)}`,
    `이메일: ${row.email ?? '-'}`,
    `신청: ${kst(row.created_at)}`,
    '',
    '사업자등록증을 확인하고 승인 또는 반려해 주세요.',
    ADMIN_URL,
  ];
  return { title, body: lines.join('\n') };
}

// ---------------------------------------------------------------- ntfy.sh
async function sendNtfy(title: string, body: string): Promise<string> {
  if (!NTFY_TOPIC) throw new Error('NTFY_TOPIC 없음');
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (NTFY_TOKEN) headers.authorization = `Bearer ${NTFY_TOKEN}`;

  const res = await fetch(NTFY_SERVER, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      topic: NTFY_TOPIC,
      title,
      message: body,
      priority: 4,               // high — 화면이 꺼져 있어도 바로 울리도록
      tags: ['bell', 'computer'],
      click: ADMIN_URL,          // 알림을 누르면 승인 화면이 열립니다
      markdown: false,
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`ntfy ${res.status}: ${text.slice(0, 300)}`);
  return text.slice(0, 200);
}

// ------------------------------------------------------------- telegram
async function sendTelegram(title: string, body: string): Promise<string> {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) throw new Error('텔레그램 설정 없음');
  const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: TELEGRAM_CHAT_ID,
      text: `<b>${esc(title)}</b>\n<pre>${esc(body)}</pre>`,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`telegram ${res.status}: ${text.slice(0, 300)}`);
  return text.slice(0, 200);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST만 받습니다.' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) return json({ ok: false, error: '서버 설정이 없습니다.' }, 500);
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const payload = await req.json().catch(() => null) as Record<string, unknown> | null;
  const record = (payload?.record ?? null) as Record<string, unknown> | null;
  const userId = String(
    record?.user_id ?? payload?.user_id ?? payload?.p_user_id ?? '',
  ).trim();
  if (!userId) return json({ ok: false, error: 'user_id가 없습니다.' }, 400);

  // 호출자 확인: 서비스 키(웹훅) 또는 본인 JWT(화면)만 허용
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  let trusted = Boolean(token) && token === serviceKey;
  if (!trusted && token) {
    const { data } = await admin.auth.getUser(token);
    trusted = Boolean(data?.user?.id) && data!.user!.id === userId;
  }
  if (!trusted) return json({ ok: false, error: '권한이 없습니다.' }, 403);

  const { data: row, error } = await admin
    .from('gw_verifications')
    .select('user_id,email,store_name,biz_no,status,created_at,notified_at')
    .eq('user_id', userId)
    .maybeSingle<Row>();
  if (error) return json({ ok: false, error: '신청을 읽지 못했습니다.', detail: error.message }, 500);
  if (!row) return json({ ok: false, error: '신청이 없습니다.' }, 404);
  if (row.status !== 'pending') return json({ ok: true, skipped: '이미 처리된 신청입니다.' });
  if (row.notified_at) return json({ ok: true, skipped: '이미 알림을 보냈습니다.' });

  const channels: string[] = [];
  if (NTFY_TOPIC) channels.push('ntfy');
  if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) channels.push('telegram');
  if (!channels.length) {
    return json({ ok: false, skipped: '알림 설정이 없습니다(NTFY_TOPIC 또는 텔레그램).' });
  }

  // 중복 발송 방지: notified_at 을 먼저 선점한 호출만 보냅니다.
  const claimed = await admin
    .from('gw_verifications')
    .update({ notified_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('notified_at', null)
    .select('user_id');
  if (claimed.error) return json({ ok: false, error: '알림 상태를 저장하지 못했습니다.', detail: claimed.error.message }, 500);
  if (!claimed.data?.length) return json({ ok: true, skipped: '이미 알림을 보냈습니다.' });

  const { title, body } = buildMessage(row);
  const sent: Record<string, string> = {};
  const failed: Record<string, string> = {};

  await Promise.all(channels.map(async (channel) => {
    try {
      sent[channel] = channel === 'ntfy'
        ? await sendNtfy(title, body)
        : await sendTelegram(title, body);
    } catch (e) {
      failed[channel] = e instanceof Error ? e.message : String(e);
    }
  }));

  // 모든 채널이 실패하면 다음 시도에서 다시 보낼 수 있게 선점을 풉니다.
  if (!Object.keys(sent).length) {
    await admin.from('gw_verifications').update({ notified_at: null }).eq('user_id', userId);
    return json({ ok: false, error: '알림 발송에 실패했습니다.', failed }, 502);
  }

  return json({ ok: true, channels: Object.keys(sent), failed, sent });
});
