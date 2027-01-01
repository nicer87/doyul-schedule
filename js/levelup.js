/* js/levelup.js */
/*
 * 도율 LEVEL UP — 따로 만든 앱을 그대로 불러와 보여 줘요. 여기 코드와 섞이지 않게 iframe 안에서 돌아가요.
 *  아티팩트: 아래쪽 <script id="lu-src"> 에 담긴 앱을 씀.  PWA: FAMILY_APPS.LEVELUP_URL = 'level-up/' 로 폴더를 씀
 *  기록 열쇠는 lu_* (시간표·가계부·재테크의 fam.* 과 겹치지 않음)
 */
(function () {
  'use strict';
  var box = document.getElementById('luBox'), src = document.getElementById('lu-src');
  /* 따로 쓰던 LEVEL UP 앱에서 고른 첫 캐릭터를 이어받음. 이 기기에 기록이 있으면 아무것도 하지 않음 */
  function carry() { try { if (localStorage.getItem('lu_data') == null) localStorage.setItem('lu_data', JSON.stringify({ main: { profile: { name: '도율', form: 'light', buddy: 'train_dragon', xp: 0, started: 1798466382216 } }, friends: { train_dragon: { xp: 0, ts: 1798609504911 } } })); } catch (e) { } }
  self.ViewHooks = self.ViewHooks || {};
  self.ViewHooks.levelup = function () {
    if (box.firstChild) return; if (!self.FAMILY_APPS.LEVELUP_URL) carry();   // 이어받기는 아티팩트 시험판만
    var f = document.createElement('iframe'); f.title = '도율 LEVEL UP'; f.setAttribute('allow', 'microphone; autoplay');
    if (self.FAMILY_APPS.LEVELUP_URL) f.src = self.FAMILY_APPS.LEVELUP_URL; else f.srcdoc = src.textContent.replace(/<\\\/script/g, '</scr' + 'ipt');
    box.appendChild(f);
  };
  self.LevelUp = { close: function () { box.textContent = ''; } };   // 나가면 음악과 놀이를 멈춤(기록은 그때그때 저장됨)
})();
