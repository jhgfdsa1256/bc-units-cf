# 냥코 캐릭터 목록 (한국판) — Cloudflare Pages 버전

bcsfe가 쓰는 게임 데이터 저장소(BCData, gitlab 미러)에서 한국판 최신 데이터를 받아
캐릭터 ID · 1진~4진 · 최대 레벨(기본+플러스) · 레어도를 보여줍니다.

- 요청이 오면 마지막 확인 후 10분이 지났을 때만 최신 버전을 확인
  - 같은 버전 → KV에 저장된 목록을 그대로 보여줌
  - 새 버전 → "최신버전을 감지하였습니다. 목록을 새로 불러옵니다." 표시,
    접속한 브라우저가 데이터를 받아 목록을 만들고 서버(KV)에 저장 → 이후 방문자는 저장된 목록을 봄
    (무료 플랜의 CPU 제한 때문에 압축 해제는 브라우저에서 합니다)
- 이름·ID 검색, 레어도 필터

## 폴더 구조
```
public/            정적 파일 (index.html, xz 압축 해제 라이브러리)
functions/api/     서버 코드 (login, units, archive)
lib/shared.js      공통 함수, 암호 해시
```

## Cloudflare 대시보드로 배포
1. 이 폴더 내용을 GitHub 저장소에 올립니다.
2. Cloudflare 대시보드 → **Workers 및 Pages** → **KV** → 네임스페이스 만들기 (이름 예: `bc-units`)
3. **Workers 및 Pages** → 만들기 → **Pages** → **Git에 연결** → 저장소 선택
   - 프레임워크: 없음 / 빌드 명령: 비워둠 / **빌드 출력 디렉터리: `public`**
4. 만들어진 프로젝트 → **설정** → **바인딩** → 추가 → KV 네임스페이스
   - 변수 이름: **`UNITS_KV`** / 네임스페이스: 2번에서 만든 것
5. (권장) **설정** → **변수 및 비밀** → 추가 → 유형 **비밀(Secret, 암호화됨)**
   - 이름 `AUTH_SECRET`, 값: 아무 긴 무작위 문자열 (로그인 쿠키 위조 방지)
6. **배포** 탭에서 다시 배포(Retry deployment) → `https://<프로젝트>.pages.dev` 접속

## 암호 바꾸기 (선택)
환경변수(비밀) `PASSWORD_HASHES`에 새 암호들의 SHA-256 해시를 쉼표로 넣으면 기본 암호 대신 사용됩니다.
해시 만들기: `printf '%s' '새암호' | sha256sum`

## 로컬 테스트
```
npx wrangler pages dev public --kv UNITS_KV
```
