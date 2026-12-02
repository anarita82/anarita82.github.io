-- ============================================================================
-- 서울마우스 사업자등록증 확인 · 관리자 승인제 (서울마우스 owner.html)
-- Supabase 프로젝트: gtauxwbyuzmpbudsnozn (seoulmouse-operations)
-- 실행 위치: Supabase 대시보드 → SQL Editor → New query → 전체 붙여넣기 → Run
-- 이 파일은 여러 번 실행해도 안전합니다(idempotent).
--
-- 미리 있는 것(이 파일이 만들지 않음): public.sm_is_operator(), gw_read, gw_create_store,
--   sm_export_ledger 등 기존 서울마우스 함수. sm_is_operator()는 로그인한 사람이
--   운영자(우영화 님)일 때 true를 돌려주는 기존 함수입니다.
-- ============================================================================

-- 1) 승인 요청 테이블 ---------------------------------------------------------
create table if not exists public.gw_verifications (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  email          text,
  store_name     text,
  biz_no         text not null,                    -- 사업자등록번호 10자리(숫자만)
  doc_path       text,                             -- 비공개 버킷 biz-docs 안의 경로 {user_id}/biz-doc.ext
  status         text not null default 'pending'
                 check (status in ('pending', 'approved', 'rejected')),
  reject_reason  text,
  reviewed_at    timestamptz,
  reviewed_by    uuid,
  doc_deleted_at timestamptz,                      -- 승인·반려 후 서류 파일을 지운 시각
  notified_at    timestamptz,                      -- 알림 발송 중복 방지(엣지함수가 1회만 발송)
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on table public.gw_verifications is
  '서울마우스 사장님 가입 시 사업자등록증 확인·승인 상태. 사진은 비공개 버킷 biz-docs에만 보관하고 승인/반려 후 삭제합니다.';

create index if not exists gw_verifications_status_created_idx
  on public.gw_verifications (status, created_at desc);

-- 2) RLS: 본인 행 읽기 / 운영자 전체 읽기·수정. INSERT는 RPC(security definer)로만 ----
alter table public.gw_verifications enable row level security;

drop policy if exists gw_verifications_self_read on public.gw_verifications;
create policy gw_verifications_self_read on public.gw_verifications
  for select to authenticated
  using (user_id = auth.uid() or public.sm_is_operator());

drop policy if exists gw_verifications_operator_update on public.gw_verifications;
create policy gw_verifications_operator_update on public.gw_verifications
  for update to authenticated
  using (public.sm_is_operator())
  with check (public.sm_is_operator());

revoke all on public.gw_verifications from anon;

-- 3) 비공개 저장소 버킷 biz-docs --------------------------------------------
--    public = false → 서명된 URL(5분)로만 열람. 5MB, 사진·PDF만 허용.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'biz-docs', 'biz-docs', false, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 본인 폴더({auth.uid()}/...)에만 업로드·덮어쓰기·읽기
drop policy if exists biz_docs_owner_insert on storage.objects;
create policy biz_docs_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'biz-docs' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists biz_docs_owner_update on storage.objects;
create policy biz_docs_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'biz-docs' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'biz-docs' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists biz_docs_owner_select on storage.objects;
create policy biz_docs_owner_select on storage.objects
  for select to authenticated
  using (bucket_id = 'biz-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.sm_is_operator()));

-- 운영자는 모든 신청 서류 읽기·삭제(승인/반려 후 파일 삭제)
drop policy if exists biz_docs_operator_delete on storage.objects;
create policy biz_docs_operator_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'biz-docs' and public.sm_is_operator());

-- 4) 도우미 함수 --------------------------------------------------------------
--    승인된 사장님(또는 운영자)인지 확인. gw_read 등 기존 함수를 승인제로 조일 때 사용.
create or replace function public.gw_is_approved_or_operator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.sm_is_operator()
      or exists (
        select 1 from public.gw_verifications v
        where v.user_id = auth.uid() and v.status = 'approved'
      );
$$;

revoke all on function public.gw_is_approved_or_operator() from public;
grant execute on function public.gw_is_approved_or_operator() to authenticated;

-- 5) 신청 제출 (가입 직후 · 반려 후 재제출) ---------------------------------
create or replace function public.gw_submit_verification(
  p_store_name text,
  p_biz_no     text,
  p_doc_path   text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_email  text;
  v_store  text := nullif(btrim(coalesce(p_store_name, '')), '');
  v_biz    text := regexp_replace(coalesce(p_biz_no, ''), '\D', '', 'g');
  v_path   text := btrim(coalesce(p_doc_path, ''));
  v_status text;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;
  if v_store is null or char_length(v_store) > 60 then
    raise exception '매장 이름을 확인해 주세요.' using errcode = '22023';
  end if;
  if v_biz !~ '^[0-9]{10}$' then
    raise exception '사업자등록번호 10자리를 확인해 주세요.' using errcode = '22023';
  end if;
  if v_path = '' or v_path not like (v_uid::text || '/%') then
    raise exception '사업자등록증 파일 경로를 확인해 주세요.' using errcode = '22023';
  end if;

  select status into v_status from public.gw_verifications where user_id = v_uid;
  if v_status = 'approved' then
    raise exception '이미 승인된 계정입니다.' using errcode = '22023';
  end if;

  select email into v_email from auth.users where id = v_uid;

  insert into public.gw_verifications as g
    (user_id, email, store_name, biz_no, doc_path, status, reject_reason,
     reviewed_at, reviewed_by, doc_deleted_at, notified_at, created_at, updated_at)
  values
    (v_uid, v_email, v_store, v_biz, v_path, 'pending', null,
     null, null, null, null, now(), now())
  on conflict (user_id) do update
    set email          = excluded.email,
        store_name     = excluded.store_name,
        biz_no         = excluded.biz_no,
        doc_path       = excluded.doc_path,
        status         = 'pending',
        reject_reason  = null,
        reviewed_at    = null,
        reviewed_by    = null,
        doc_deleted_at = null,
        notified_at    = null,          -- 재제출이면 알림을 다시 한 번 보냅니다
        updated_at     = now();

  return jsonb_build_object(
    'status', 'pending',
    'store_name', v_store,
    'biz_no', v_biz,
    'submitted_at', now()
  );
end;
$$;

revoke all on function public.gw_submit_verification(text, text, text) from public;
grant execute on function public.gw_submit_verification(text, text, text) to authenticated;

-- 6) 내 승인 상태 조회 (로그인 화면이 항상 호출) ------------------------------
--    행이 없어도 항상 객체를 돌려줍니다(status = null). is_operator도 함께 전달.
create or replace function public.gw_verification_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_row  public.gw_verifications;
  v_ops  boolean := false;
begin
  if v_uid is null then
    return jsonb_build_object('status', null, 'is_operator', false);
  end if;

  begin
    v_ops := public.sm_is_operator();
  exception when others then
    v_ops := false;
  end;

  select * into v_row from public.gw_verifications where user_id = v_uid;
  if not found then
    return jsonb_build_object('status', null, 'is_operator', v_ops);
  end if;

  return jsonb_build_object(
    'status', v_row.status,
    'store_name', v_row.store_name,
    'biz_no', v_row.biz_no,
    'reject_reason', v_row.reject_reason,
    'submitted_at', v_row.created_at,
    'reviewed_at', v_row.reviewed_at,
    'has_doc', v_row.doc_path is not null,
    'is_operator', v_ops
  );
end;
$$;

revoke all on function public.gw_verification_status() from public;
grant execute on function public.gw_verification_status() to authenticated;

-- 7) 운영자: 승인 요청 목록 ---------------------------------------------------
create or replace function public.gw_list_verifications()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_items jsonb;
begin
  if not public.sm_is_operator() then
    raise exception '운영자만 볼 수 있습니다.' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(x.item order by x.is_pending desc, x.created_at desc), '[]'::jsonb)
    into v_items
  from (
    select jsonb_build_object(
             'user_id',       v.user_id,
             'email',         coalesce(v.email, u.email),
             'store_name',    v.store_name,
             'biz_no',        v.biz_no,
             'doc_path',      v.doc_path,
             'status',        v.status,
             'reject_reason', v.reject_reason,
             'created_at',    v.created_at,
             'reviewed_at',   v.reviewed_at,
             'doc_deleted_at', v.doc_deleted_at
           ) as item,
           (v.status = 'pending') as is_pending,
           v.created_at
    from public.gw_verifications v
    left join auth.users u on u.id = v.user_id
    order by (v.status = 'pending') desc, v.created_at desc
    limit 100
  ) x;

  return v_items;
end;
$$;

revoke all on function public.gw_list_verifications() from public;
grant execute on function public.gw_list_verifications() to authenticated;

-- 8) 운영자: 승인 / 반려 ------------------------------------------------------
--    p_doc_deleted = true 이면 화면에서 스토리지 파일을 지운 뒤 그 사실을 기록하고
--    doc_path를 비웁니다(파일이 실제로 지워졌을 때만 true로 보냅니다).
create or replace function public.gw_review_verification(
  p_user_id     uuid,
  p_status      text,
  p_reason      text default null,
  p_doc_deleted boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text;
begin
  if not public.sm_is_operator() then
    raise exception '운영자만 처리할 수 있습니다.' using errcode = '42501';
  end if;
  if p_status not in ('approved', 'rejected') then
    raise exception '승인 상태 값을 확인해 주세요.' using errcode = '22023';
  end if;

  v_reason := case
    when p_status = 'rejected'
      then left(coalesce(nullif(btrim(p_reason), ''), '사업자등록증 확인이 필요합니다.'), 200)
    else null
  end;

  update public.gw_verifications
     set status         = p_status,
         reject_reason  = v_reason,
         reviewed_at    = now(),
         reviewed_by    = auth.uid(),
         doc_path       = case when coalesce(p_doc_deleted, false) then null else doc_path end,
         doc_deleted_at = case when coalesce(p_doc_deleted, false) then now() else doc_deleted_at end,
         updated_at     = now()
   where user_id = p_user_id;

  if not found then
    raise exception '신청을 찾을 수 없습니다.' using errcode = '22023';
  end if;

  return jsonb_build_object('ok', true, 'user_id', p_user_id, 'status', p_status);
end;
$$;

revoke all on function public.gw_review_verification(uuid, text, text, boolean) from public;
grant execute on function public.gw_review_verification(uuid, text, text, boolean) to authenticated;

-- ============================================================================
-- 9) (선택) 기존 장부 함수에도 승인제를 적용하려면
--    gw_read는 이미 라이브에서 쓰이므로 서명(signature)을 바꾸지 말고, 함수 본문
--    맨 앞에 아래 한 줄만 넣으세요. 승인 전 사장님이 장부를 보지 못하게 됩니다.
--    (기존 계정 보호를 위해 기본은 "적용하지 않음"이며, 화면에서 승인 전 계정은
--     대시보드 자체를 보여주지 않는 방식으로 이미 막고 있습니다.)
--
--      if not public.gw_is_approved_or_operator() then
--        raise exception '사업자 확인 승인 후 이용할 수 있습니다.' using errcode = '42501';
--      end if;
-- ============================================================================

-- ============================================================================
-- 다음 단계: 엣지 함수 + 알림 (README.md 참고)
--   ① 02_edge_function_notify_push.ts 를 Edge Function 'notify-push'로 배포
--   ② Secrets: NTFY_TOPIC (필수), 필요하면 TELEGRAM_BOT_TOKEN·TELEGRAM_CHAT_ID
--   ③ Database Webhook: public.gw_verifications / INSERT → notify-push
--      HTTP header: Authorization: Bearer <service_role_key>
--   (웹훅을 만들지 않아도 화면에서 가입 직후 한 번 더 호출하므로 알림은 옵니다.)
-- ============================================================================
