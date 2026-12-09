# 🦢 키우기 타운 — 황금알 거위

나를 키우는 데일리 성장 앱입니다. 오늘의 원픽 하나를 끝내면 황금알이 쌓이고, 3D 마을이 자랍니다.

**배포 주소:** <https://rlooko.github.io/Raising-app/>

## 개인 정보는 코드에 없습니다

이 저장소는 공개입니다. 그래서 **이름, 일정, 목표 기관, 보유 스펙, 면접 답변, 원픽 문구, 행정 할 일, 금액 같은 개인 내용은 코드에 두지 않습니다.**

- 개인 내용은 Firestore 문서의 `profile` 필드(+ `profileUpdatedAt`)에 있습니다.
- 앱은 `js/profile.js`가 이 값을 기기에 캐시해서 씁니다. 처음 여는 기기는 빈 화면으로 열렸다가, 클라우드에서 프로필이 오면 한 번 새로고침됩니다.
- 기록(점수, 체크, 로그)은 이 기기 `localStorage`와 Firestore 형제 필드(`state`·`job`·`blog`·`goose`)에 저장됩니다.
- 녹음처럼 큰 파일은 이 기기에만 둡니다.

`profile`을 바꾸려면 Firestore 콘솔에서 값을 고치고 `profileUpdatedAt`을 현재 시각(epoch ms)으로 올리면 됩니다. 다음 실행부터 반영됩니다.

## 파일

```
index.html        화면 마크업(5탭: 오늘·취직·랩·블로그·타운) + 마을 SVG
manifest.json     PWA 매니페스트 · icon-180.png
css/              style.css(V1~V3) · v4.css · v5.css
js/profile.js     개인 프로필 로더 (Firestore profile → 기기 캐시)
js/core.js        유틸·소리·토스트·시트·EXP·행동 로그·CSV/백업
js/data.js        저장 스키마·레벨·퀘스트·돈/빚 계산·원픽 규칙
js/town.js        2.5D 마을·캐릭터 산책·건물 이동
js/roadmap.js     데이터 분석 코스·모의 테스트·면접 카드(V3)
js/sql-lab.js     SQLite(WASM) 랩·미션 채점·JS SQL 폴백·GitHub 잔디
js/sync.js        Firestore 동기화(state)
js/app.js         탭 렌더·원픽 타이머·참은 소비·가계부·대시보드·부팅
js/v5.js          황금알 거위·지원 파이프라인·목표 트랙·면접 카드·형제 필드 동기화
js/town3d.js      Three.js 3D 마을 — 실패하면 2D 마을
```

## 탭

| 탭 | 내용 |
|---|---|
| 🏠 오늘 | 거위 레벨 · 오늘의 원픽 1개 · D-day · 요약 |
| 💼 취직 | 지원 칸반 · 목표 트랙(기관·스펙·준비 항목) · 행정 할 일 |
| 🧪 랩 | 브라우저 SQLite SQL 미션 · 현금흐름 계산기 · 면접 카드 |
| 📝 블로그 | 성장 점수(0~100) · 주간 발행 리듬 · 방문자 추이 |
| 🏰 타운 | 3D 마을 · 황금알 둥지 · 내 데이터 CSV |

## 작업실 SQL 첫 수업

타운 → 작업실 → **SQL 첫 수업**, 또는 랩 → **SQL 첫 수업과 쪽지시험**에서 시작합니다. 출석 후 연습 두 문제와 숙제를 풀면 서울 시간으로 출석 다음 날부터 쪽지시험을 볼 수 있습니다. 학교 채점은 기존 랩의 SQLite WASM을 사용합니다.

첫 수업의 출석일과 완료 단계는 이 브라우저에 저장됩니다. 입력한 SQL 답안은 실행에만 사용합니다. 학교 전용 저장 키는 기존 타운의 Firestore 동기화 대상에서 제외됩니다.

## 오프라인·폴백

- CDN이나 WebGL이 없으면 2D SVG 마을, SQLite를 못 불러오면 가벼운 JS SELECT 폴백으로 동작합니다.
- 인터넷이 없으면 이 기기에만 저장하고, 연결되면 Firestore에 올립니다.

## 아이폰에서 열기

Safari에서 배포 주소 열기 → 공유 → 홈 화면에 추가.
