# 서울마우스 사업자등록증 승인제 · 즉시 알림 — 설치 안내

사장님(`https://anarita82.github.io/owner.html`) 가입을 **사업자등록증 확인 + 관리자 승인** 방식으로 바꾸고,
새 신청이 들어오면 **폰으로 즉시 무료 푸시(ntfy.sh)** 가 오게 하는 작업의 서버 쪽 준비물입니다.
화면(owner.html · owner.js · owner.css · owner-privacy.html)은 이미 사이트에 반영되어 있습니다.

- 알림은 **ntfy.sh 무료 푸시**가 기본입니다. 봇 만들기·가입·결제 없이, 앱 설치 + 비밀 토픽 이름만 정하면 됩니다.
- 텔레그램은 **선택**입니다. 환경변수를 넣으면 ntfy와 함께 발송합니다.

---

## 0. 준비물

| 항목 | 내용 |
|---|---|
| Supabase 대시보드 | `gtauxwbyuzmpbudsnozn` (seoulmouse-operations) — 우영화 님 계정으로 로그인 |
| ntfy 앱 | 폰에 무료 설치 (Android: Play 스토어 `ntfy` / iPhone: App Store `ntfy`) |
| (선택) Supabase CLI | 3단계에서 엣지 함수를 올릴 때. 대시보드에서 파일 편집으로도 가능 |

> Supabase 프로젝트가 "일시정지(Paused)" 상태면 대시보드에서 **Restore project** 를 먼저 눌러 주세요.
> (2026-12-03 확인 시 정상 동작 중이며, `gw_verification_status` 함수만 아직 없는 상태 = 아래 1단계 전)

---

## 1단계. ntfy 토픽 정하기 (2분)

1. 폰에 **ntfy** 앱을 설치합니다.
2. 앱에서 `+` → **Subscribe to topic** → 아래처럼 **남이 추측할 수 없는 긴 이름**을 넣습니다.
   - 예: `seoulmouse-owner-8f3k1q7m2x`
   - 이 이름을 아는 사람은 알림을 볼 수 있고 보낼 수도 있으니 **비밀번호처럼** 다루고, 화면 캡처·블로그에 올리지 마세요.
3. 앱에서 그 토픽을 열어 두면 구독 완료입니다. (알림 권한 허용 필요)

같은 토픽을 폰 두 대(사장님 폰·매장 폰)에서 구독하면 둘 다 울립니다.

테스트(선택): PC 브라우저에서 `https://ntfy.sh/<정한토픽>` 을 열어 두고, 아래 명령을 실행하면 바로 울립니다.

```bash
curl -d "서울마우스 알림 테스트" https://ntfy.sh/<정한토픽>
```

---

## 2단계. 데이터베이스 설정 (Supabase SQL Editor)

1. Supabase 대시보드 → **SQL Editor** → **New query**
2. `01_supabase_setup.sql` **전체를 붙여넣고** → **Run**
3. 반드시 `03_security_hardening.sql`도 실행하세요. 승인 검사는 화면이 아니라 장부 API와 PC 업로드에서 강제합니다. 초기 SQL을 다시 실행했다면 보안 SQL도 다시 적용하세요.
3. 성공 메시지(`Success. No rows returned`) 확인

이 파일이 만드는 것:

- `public.gw_verifications` 표 (신청·승인·반려 상태, 서류 경로, 알림 발송 시각)
- 비공개 저장소 버킷 `biz-docs` (5MB, JPG·PNG·WEBP·PDF만, `public=false`)
- 함수 5개
  - `gw_submit_verification(매장명, 사업자번호, 서류경로)` — 신청·재제출
  - `gw_verification_status()` — 내 상태(승인 대기/반려/승인), 운영자 여부
  - `gw_list_verifications()` — 운영자용 신청 목록
  - `gw_review_verification(대상, 승인/반려, 사유, 서류삭제여부)` — 승인·반려
  - `gw_is_approved_or_operator()` — (선택) 기존 장부 함수에 승인제를 걸 때 쓰는 도우미
- RLS 정책: 본인 행만 읽기, 운영자(`sm_is_operator()`)는 전체 읽기·수정, 서류는 본인 폴더 업로드 / 운영자 열람·삭제

> 여러 번 실행해도 안전합니다. 기존 `gw_read`, `gw_create_store`, `sm_is_operator` 는 **건드리지 않습니다.**

---

## 3단계. 알림 엣지 함수 배포

파일: `02_edge_function_notify_push.ts` · 함수 이름: **`notify-push`**

### 방법 A — Supabase CLI

```bash
supabase login
supabase link --project-ref gtauxwbyuzmpbudsnozn

mkdir -p supabase/functions/notify-push
cp 02_edge_function_notify_push.ts supabase/functions/notify-push/index.ts

supabase functions deploy notify-push --project-ref gtauxwbyuzmpbudsnozn
```

### 방법 B — 대시보드

1. **Edge Functions** → **Create a new function** → 이름 `notify-push`
2. 생성된 `index.ts` 내용을 지우고 `02_edge_function_notify_push.ts` 전체를 붙여넣기 → **Deploy**

### 함수 설정(Secrets)

**Edge Functions → notify-push → Settings → Secrets** (또는 `supabase secrets set ...`)

| 이름 | 필수 | 값 |
|---|---|---|
| `NTFY_TOPIC` | **필수** | 1단계에서 정한 토픽 이름 (예: `seoulmouse-owner-8f3k1q7m2x`) |
| `NTFY_SERVER` | 선택 | 기본 `https://ntfy.sh` |
| `NTFY_TOKEN` | 선택 | ntfy 유료/보호 토픽일 때만 |
| `TELEGRAM_BOT_TOKEN` | 선택 | 텔레그램도 받고 싶을 때 |
| `TELEGRAM_CHAT_ID` | 선택 | 텔레그램도 받고 싶을 때 |
| `ADMIN_URL` | 선택 | 기본 `https://anarita82.github.io/owner.html` |

> `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` 는 Supabase가 자동으로 넣어 주므로 따로 넣지 않습니다.
> **`TELEGRAM_*` 은 넣지 않아도 됩니다.** ntfy만으로 충분합니다.

---

## 4단계. (권장·선택) Database Webhook — 앱을 꺼도 알림

화면(owner.js)이 가입 직후 한 번 알림을 호출하므로 **웹훅 없이도 알림은 옵니다.**
다만 신청자가 창을 바로 닫거나 업로드만 되고 화면이 끊기면 알림이 빠질 수 있어, 아래 웹훅을 걸면 DB에 행이 생기는 순간 무조건 발송됩니다.

1. Supabase 대시보드 → **Database** → **Webhooks** → **Create a new hook**
2. 설정
   - Name: `notify-push-on-signup`
   - Table: `public.gw_verifications`
   - Events: **Insert** 만 체크
   - Type: **Supabase Edge Function** → `notify-push`
   - HTTP header: `Authorization: Bearer <service_role_key>` (Settings → API → `service_role` 키)
3. Save

두 경로가 동시에 켜져 있어도 `notified_at` 으로 **한 번만** 발송합니다(중복 알림 없음).
반려 후 재제출하면 `notified_at` 이 비워져 다시 한 번 알림이 옵니다.

---

## 5단계. 확인 (5분)

1. `https://anarita82.github.io/owner.html` → **회원가입** 탭
2. 이메일·비밀번호(12자 이상)·매장 이름·**사업자등록번호 10자리**·**사업자등록증 사진**을 넣고 동의 → **가입하고 사업자 확인 요청**
3. 기대 결과
   - 화면: **"사업자 확인 승인 대기 중입니다"** (매장명·사업자번호·제출 시각 표시). 장부 화면은 열리지 않습니다.
   - 폰: ntfy 알림 `서울마우스 · 새 가입 승인 요청` (신청 도착 안내만, 신청자 정보 제외). 알림을 누르면 owner.html 이 열립니다.
4. 사장님 계정(`sm_is_operator() === true`)으로 로그인 → **사업자 가입 승인** 칸
   - `대기 1건` 배지, 신청 목록, **서류 보기**(5분 유효 링크), **승인** / **반려**(사유 입력)
   - 승인 → 신청자 화면은 1분 안에 자동으로 장부 화면으로 바뀝니다(새로고침 버튼도 있음)
   - 반려 → 신청자 화면에 **반려 사유 + 재제출 폼**이 나타납니다
5. 승인·반려 후 `서류 삭제`(기본 켜짐)로 저장소 파일이 지워졌는지: **Storage → biz-docs** 에서 확인

### 문제가 생기면

| 증상 | 원인 / 조치 |
|---|---|
| 승인 칸에 "SQL이 아직 적용되지 않았습니다" | 2단계 SQL 미실행 → `01_supabase_setup.sql` 실행 |
| "서류 저장소가 아직 준비되지 않았습니다" | 버킷 `biz-docs` 없음 → 2단계 SQL 재실행 |
| 알림이 안 옴 | 함수 Secrets의 `NTFY_TOPIC` 확인, 함수 **Logs** 확인, ntfy 앱에서 토픽 구독 확인 |
| 알림이 두 번 옴 | 웹훅과 화면 호출이 거의 동시에 온 경우. `notified_at` 로 막지만, 계속 겹치면 웹훅만 남기고 화면 호출은 무시(현재 코드는 자동으로 1회만 발송) |
| 신청자가 승인 후에도 대기 화면 | 새로고침 1분 대기 또는 `승인 상태 새로고침` 탭 |

---

## 롤백 (문제가 생기면)

사이트 화면은 이전 커밋으로 되돌리면 됩니다.
서버는 아래로 승인제를 끕니다(데이터는 남김).

```sql
-- 승인제 잠금 해제: 모든 신청을 승인 상태로 (기존처럼 장부 사용)
-- 일괄 승인으로 접근 통제를 해제하지 마세요. 검토한 계정만 관리자 화면에서 승인하세요.
-- 완전 제거하려면
-- drop function if exists public.gw_review_verification(uuid, text, text, boolean);
-- drop function if exists public.gw_list_verifications();
-- drop function if exists public.gw_verification_status();
-- drop function if exists public.gw_submit_verification(text, text, text);
-- drop function if exists public.gw_is_approved_or_operator();
-- drop table if exists public.gw_verifications;
-- delete from storage.buckets where id = 'biz-docs';
```

---

## 파일

| 파일 | 용도 |
|---|---|
| `01_supabase_setup.sql` | 표·버킷·RLS·함수 (SQL Editor에 붙여넣기) |
| `02_edge_function_notify_push.ts` | ntfy(기본)·텔레그램(선택) 알림 엣지 함수 `notify-push` |
| `README.md` | 이 안내 |


## 2026-12-03 보안 보완

- `03_security_hardening.sql`은 운영 서버에 적용하고 미승인 가상 사용자 조회 거부를 확인했습니다. 실제 고객 행·서류는 변경하지 않습니다.
- 일반 회원은 승인 전 장부 조회·매장 생성·PC 연결·업로드가 불가능합니다. 수리 운영자는 기존 승인 권한을 유지합니다.
- 접수·승인된 서류는 신청자가 덮어쓸 수 없습니다. 없는 파일 경로의 접수와 처리 중 중복 재제출도 거부합니다.
- 서류가 저장소에 남은 계정은 삭제 전에 고객지원에서 실제 파일 삭제를 완료해야 합니다. SQL 메타데이터 삭제만으로 저장 파일을 지우지 마세요.
- `02_edge_function_notify_push.ts`는 아직 운영 배포 전입니다. 보완본은 외부에 신청 도착 사실만 보내며 이메일·사업자번호·매장명·사용자 ID를 보내지 않습니다. 발송 서버의 원문 응답이나 비밀 토픽도 신청자에게 반환하지 않습니다.
- 실제 알림 발송 시험은 수행하지 않았습니다. 토픽·토큰은 공개 저장소·웹 코드에 쓰지 마세요.
