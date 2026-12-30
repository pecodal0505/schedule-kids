/* ============================================================
   아이들 일정 · 비스킷 — PWA 설정 (config.js)
   ------------------------------------------------------------
   기본값은 "로컬 전용 모드"입니다.
   - 아무것도 채우지 않으면 네트워크 요청 없이 이 기기의
     localStorage에만 저장됩니다. (테스트/로컬 실행에 안전)
   - Supabase를 연결하려면 아래 3개 값만 채우고 다시 배포하세요.
       supabaseUrl      : 예) https://abcdefghijklm.supabase.co
       supabaseAnonKey  : Supabase → Project Settings → API → anon public 키
       familyId         : 가족끼리만 아는 공유 문자열 (예: bae-family-7f3k9q)
     자세한 순서는 같은 폴더의 DEPLOY.md 를 보세요.
   ============================================================ */
window.PWA_CONFIG = {
  /* --- 가족 클라우드 동기화 (Supabase REST, app_kv 테이블) --- */
  supabaseUrl: 'https://ulcwtwmmllbmikfzknmg.supabase.co',   // 비워 두면 로컬 전용 모드
  supabaseAnonKey: 'sb_publishable_Uh8AQqVGPqzoKL5F_baTPg_JKKCBaUY',   // 비워 두면 로컬 전용 모드
  familyId: 'bae-family-m7juc4s0e012',   // 비워 두면 로컬 전용 모드
  syncTable: 'app_kv',    // supabase_schema.sql 의 테이블 이름

  /* --- 동기화 동작 --- */
  pollMs: 10000,          // 화면이 보이는 동안 가볍게 확인하는 주기(ms). 최소 10000
  pushDebounceMs: 700,    // 변경 후 서버로 보내기까지 기다리는 시간(ms)

  /* --- 가벼운 가족 PIN 잠금 (선택) --- */
  requirePin: false,      // true 로 바꾸면 앱을 열 때 4자리 PIN 화면이 먼저 나옵니다
  familyPin: ''           // 4자리 PIN을 여기 적으면 그 값으로 고정됩니다.
                          // 비워 두면 requirePin=true 일 때 처음 한 번 정하고
                          // 이 기기의 localStorage(pwasync_pin)에 저장됩니다.
};
