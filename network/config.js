/* 게시 설정 — 사이트에 올린 뒤 바꿀 것은 이 파일뿐이다. 2026-12-17
 *
 *   sheetUrl     방문 기록을 쌓는 구글 Apps Script 웹 앱 주소(…/exec).
 *                비워 두면 기록을 보내지도 보여 주지도 않는다(쌓인 수 · 선 굵기 없이 내 길과 엽서만 보인다).
 *   home         "처음으로" 를 누르면 가는 곳. network/ 폴더에서 본 웹 체험판 자리.
 *   postcards    "나의 엽서" 단추를 보일지. false 면 단추가 없다(assets/postcards 폴더도 올리지 않아도 된다).
 *   idleHomeSec  아무도 만지지 않으면 이 초 뒤에 home 으로 돌아간다. 0 = 돌아가지 않음. 전시장 터치 모니터에 띄울 때만 쓴다.
 */
window.NET_CONFIG = {
  sheetUrl: '',
  home: '../play/',
  postcards: true,
  idleHomeSec: 0
};
