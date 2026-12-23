/* 🔥 우리 가족 달력(유료 출시판) — Firebase 연결 설정 한 곳
 *
 * ⚠️ 출시 전에 아래 값을 **상용 전용 Firebase 프로젝트**의 값으로 바꿔 주세요.
 *    지금 값은 가족이 실사용 중인 기존 프로젝트(family-calendar-woo)라서
 *    판매할 앱과 데이터·무료 사용량을 같이 쓰게 됩니다(하루 읽기 한도 초과 주의).
 *
 * 바꾸는 곳: Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹 앱) → SDK 설정 및 구성.
 * 새 프로젝트에서 할 일:
 *   1) Authentication → 로그인 방법 → 익명(Anonymous) 켜기, (이메일·구글 로그인을 쓸 경우) 해당 방법도 켜기
 *   2) Firestore Database 만들기 → 보안 규칙은 `firestore.rules` 파일을 그대로 배포
 *   3) Authentication → Settings → 승인된 도메인에 웹 앱이 올라가는 주소 추가
 *      (예: anarita82.github.io)
 *   4) (권장) Google Cloud 콘솔에서 이 웹 API 키에 HTTP 리퍼러 제한
 *      (https://anarita82.github.io/family-calendar-app/*)과 Firebase App Check(reCAPTCHA Enterprise) 적용
 *
 * 값이 비어 있거나 잘못되면 앱은 "공유 연결 오류"로 표시하고 일정을 저장하지 못합니다.
 */
window.FAMILY_CALENDAR_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCutf-64Bl3sXtm-xZtr5vRZUqwpkNI6NY',
  authDomain: 'family-calendar-woo.firebaseapp.com',
  projectId: 'family-calendar-woo',
  storageBucket: 'family-calendar-woo.firebasestorage.app',
  messagingSenderId: '819610372929',
  appId: '1:819610372929:web:f250787e0e73d87fe32fc0'
};
