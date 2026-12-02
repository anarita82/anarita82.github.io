-- Security audit follow-up. No customer rows or stored documents are changed.
begin;
create or replace function gw_private.owner_approved(p_owner uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select p_owner is not null and (
 exists(select 1 from sm_private.operators where user_id=p_owner)
 or exists(select 1 from public.gw_verifications where user_id=p_owner and status='approved'));
$$;
revoke all on function gw_private.owner_approved(uuid) from public,anon,authenticated;
create or replace function public.gw_is_approved_or_operator() returns boolean
language sql stable security definer set search_path='' as $$
 select gw_private.owner_approved(auth.uid());
$$;
revoke all on function public.gw_is_approved_or_operator() from public,anon;
grant execute on function public.gw_is_approved_or_operator() to authenticated;

-- Preserve the live implementations and grants, adding an early approval guard.
do $patch$
declare signature text; oid_value oid; definition text; body text; patched text;
begin
 foreach signature in array array['public.gw_read(integer)','public.gw_create_store(text)','public.gw_pair_pc(text)'] loop
  oid_value:=signature::regprocedure;
  select prosrc,pg_get_functiondef(oid_value) into body,definition from pg_proc where oid=oid_value;
  if position('public.gw_is_approved_or_operator() is not true' in body)=0 then
   patched:=regexp_replace(body,'\mbegin\M',E'begin\n if public.gw_is_approved_or_operator() is not true then raise exception ''사업자 확인 승인 후 이용할 수 있습니다.'' using errcode=''42501'';end if;');
   if patched=body then raise exception 'Approval patch target missing: %',signature;end if;
   execute replace(definition,body,patched);
  end if;
 end loop;
 oid_value:='public.gw_upload(uuid,text,text,uuid,text,text,timestamptz,numeric,text,jsonb,jsonb)'::regprocedure;
 select prosrc,pg_get_functiondef(oid_value) into body,definition from pg_proc where oid=oid_value;
 if position('gw_private.owner_approved' in body)=0 then
  patched:=regexp_replace(body,'(if s is null then[^\n]+end if;)',E'\\1\n if gw_private.owner_approved((select owner_id from public.gw_stores where id=s)) is not true then raise exception ''사업자 확인 승인 후 업로드할 수 있습니다.'' using errcode=''42501'';end if;');
  if patched=body then raise exception 'Upload approval patch target missing';end if;
  execute replace(definition,body,patched);
 end if;
 -- A user must not replace a pending/approved verification or submit a nonexistent file.
 oid_value:='public.gw_submit_verification(text,text,text)'::regprocedure;
 select prosrc,pg_get_functiondef(oid_value) into body,definition from pg_proc where oid=oid_value;
 if position('security_audit_submission_guard' in body)=0 then
  patched:=regexp_replace(body,'\mbegin\M',E'begin\n -- security_audit_submission_guard\n perform 1 from auth.users where id=v_uid for update;\n select status into v_status from public.gw_verifications where user_id=v_uid for update;\n if v_status in (''pending'',''approved'') then raise exception ''이미 접수되었거나 승인된 신청입니다.'' using errcode=''42501'';end if;\n if not exists(select 1 from storage.objects where bucket_id=''biz-docs'' and name=v_path) then raise exception ''사업자등록증 파일을 확인해 주세요.'' using errcode=''22023'';end if;');
  execute replace(definition,body,patched);
 end if;
 -- Block account deletion while a document exists; deleting SQL metadata alone cannot remove storage bytes.
 oid_value:='public.gw_delete_account(boolean)'::regprocedure;
 select prosrc,pg_get_functiondef(oid_value) into body,definition from pg_proc where oid=oid_value;
 if position('security_audit_document_retention_guard' in body)=0 then
  patched:=regexp_replace(body,'\mbegin\M',E'begin\n -- security_audit_document_retention_guard\n if exists(select 1 from storage.objects where bucket_id=''biz-docs'' and split_part(name,''/'',1)=auth.uid()::text) then raise exception ''사업자등록증 삭제 처리가 먼저 필요합니다. 서울마우스 고객지원으로 요청해 주세요.'' using errcode=''42501'';end if;');
  execute replace(definition,body,patched);
 end if;
end $patch$;

alter function public.gw_submit_verification(text,text,text) set search_path='';
alter function public.gw_verification_status() set search_path='';
alter function public.gw_list_verifications() set search_path='';
alter function public.gw_review_verification(uuid,text,text,boolean) set search_path='';
-- Only RPCs may write approval state. RLS still controls owner/operator reads.
revoke all on public.gw_verifications from public,anon,authenticated;
grant select on public.gw_verifications to authenticated;
drop policy if exists biz_docs_owner_insert on storage.objects;
drop policy if exists biz_docs_owner_update on storage.objects;
create policy biz_docs_owner_insert on storage.objects for insert to authenticated with check(
 bucket_id='biz-docs' and name ~ ('^'||auth.uid()::text||'/biz-doc\.(jpg|jpeg|png|webp|pdf)$')
 and not exists(select 1 from public.gw_verifications where user_id=auth.uid() and status in ('pending','approved')));
create policy biz_docs_owner_update on storage.objects for update to authenticated using(
 bucket_id='biz-docs' and (storage.foldername(name))[1]=auth.uid()::text
 and not exists(select 1 from public.gw_verifications where user_id=auth.uid() and status in ('pending','approved')))
 with check(bucket_id='biz-docs' and name ~ ('^'||auth.uid()::text||'/biz-doc\.(jpg|jpeg|png|webp|pdf)$')
 and not exists(select 1 from public.gw_verifications where user_id=auth.uid() and status in ('pending','approved')));
notify pgrst,'reload schema';
commit;
