# 낱말퀴즈 900

우리말 낱말 퍼즐 3개 판 · 각 300단계, 모두 900단계의 정적 웹 앱입니다.
설치 없이 폰·PC 브라우저에서 바로 하고, 브라우저 메뉴의 "홈 화면에 추가"로 앱처럼 쓸 수 있습니다.

## 판별 바로가기

| 판 | 난이도 | 링크 |
| --- | --- | --- |
| 기본 300 | 입문·일상 낱말 | https://sangjeoni64-boop.github.io/wordquiz900/ |
| 고수 300 | 어려운 낱말 | https://sangjeoni64-boop.github.io/wordquiz900/hard/ |
| 초고수 300 | 초고난도 낱말 | https://sangjeoni64-boop.github.io/wordquiz900/master/ |

각 판 안에서도 위쪽 판 선택 탭으로 오갈 수 있습니다.

## 구성

```
index.html, css/, js/, icons/, manifest.json, sw.js       기본 300
hard/index.html, hard/css/, hard/js/, ...                 고수 300
master/index.html, master/css/, master/js/, ...           초고수 300
```

- 순수 HTML·CSS·JavaScript 정적 파일 — 빌드 과정 없음, 외부 API·계정·키 없음
- 상대 경로만 사용해 어디서든 폴더째 열 수 있음
- PWA 매니페스트·서비스 워커로 오프라인 캐시 지원(글꼴만 Google Fonts 사용)

## 진행 기록

단계별 별점, 코인, 연속 출석, 실력 진단 결과는 브라우저의 `localStorage`에만 저장됩니다.

---

제작 기획 디자인 구성 이상전 01090614585 코딩 피클ai
