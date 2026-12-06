# 개발용 테스트 도구 (앱 동작에는 필요 없음)

- `node gas-test.js` : 실제 Code.gs를 가짜 구글 시트 위에서 돌려 읽기·저장·삭제·충돌·열 자동 추가를 확인
- `node serve.js` : 이 앱 + Code.gs를 로컬(http://localhost:8787)에서 실행. config.js의 API_URL은 자동으로 로컬 주소로 바뀜
- `python3 e2e.py` : serve.js 를 켠 상태에서, 휴대폰 크기 브라우저로 가족 2명 시나리오 전체 확인 (playwright 필요)
