/*
 * 메인 화면의 기능 목록 — 새 기능을 넣을 때 여기에 한 덩어리 추가해요.
 *  id    : 화면 이름 (index.html 의 view-<id> 와 같아야 함)
 *  ready : false 면 메인에서 "준비 중"으로 보이고 첫 화면으로 고를 수 없음
 *  icon  : 24x24 선 아이콘(SVG path)
 * SLOTS : 메인 화면 칸 수. 남는 칸은 "추가 예정" 빈 칸으로 보여요.
 */
self.FAMILY_APPS = {
  TITLE: '우리가족 어플',
  VERSION: '2.1.0',   // version.json 과 같게
  LEVELUP_URL: 'level-up.html',
  SLOTS: 6,
  LIST: [
    {
      id: 'schedule', name: '도율 시간표', desc: '학교·학원 주간 일정', color: '#3a6ff0', ready: true,
      icon: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M12 12.5v3l2 1.3"/>'
    },
    {
      id: 'budget', name: '가계부', desc: '월별 수입·지출', color: '#1f9d6a', ready: true,
      icon: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3"/><rect x="4" y="7.5" width="16.5" height="12" rx="2.5"/><path d="M15.5 13.5h2"/>'
    },
    {
      id: 'stock', name: '주식', desc: '연금계좌 현황', color: '#7c3aed', ready: true,
      icon: '<path d="M4 19.5h16"/><path d="M5 15.5l4.5-4.5 3.5 3 6-6.5"/><path d="M15 7.5h4v4"/>'
    },
    {
      id: 'levelup', name: '도율 LEVEL UP', desc: '미션 · 캐릭터 · 놀이', color: '#e5487a', ready: true,
      levels: [{ id: '', name: '도율이 + 부모님', desc: '놀이와 미션 확인·설정 모두' }, { id: 'child', name: '도율이만', desc: '부모님 화면은 안 보여요' }],   // 상세 권한. 권한 이름은 levelup, levelup:child
      icon: '<path d="M12 3.5l2.600 5.300 5.900.9-4.250 4.100 1 5.800L12 16.900l-5.250 2.700 1-5.800L3.500 9.700l5.900-.9z"/>'
    }
  ]
};
