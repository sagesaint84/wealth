(() => {
  'use strict';
  const render = () => `  <section id="settingsSystemPanel" class="system-update" role="region" aria-labelledby="settingsSystemHeading" hidden>
    <h3 id="settingsSystemHeading">시스템 업데이트</h3>
    <div class="update-actions"><button id="updateCheck" type="button" class="button primary" disabled>업데이트 확인</button></div>
    <dl class="update-facts">
      <div><dt>현재 앱 버전</dt><dd id="updateVersion">확인 중</dd></div>
      <div><dt>실행 Git SHA</dt><dd id="updateCurrentSha">확인 전</dd></div>
      <div><dt>실행 이미지 digest</dt><dd id="updateCurrentDigest">확인 전</dd></div>
      <div id="updateRollbackRow" hidden><dt>롤백 이미지</dt><dd id="updateRollback">확인 전</dd></div>
    </dl>
    <a id="updateRelogin" href="/logout" hidden>다시 로그인</a>
    <p id="updateError" class="settings-error" role="alert" hidden></p>
    <dialog id="updateProgressDialog" class="dialog dialog--compact system-update-dialog" aria-labelledby="updateProgressTitle">
      <div class="dialog-head"><h2 id="updateProgressTitle">시스템 업데이트</h2></div>
    <section id="updateRelease" aria-label="최신 배포본" hidden>
      <h4>최신 검증 배포본</h4><dl class="update-facts">
        <div><dt>Git SHA</dt><dd id="updateLatestSha"></dd></div><div><dt>고정 digest</dt><dd id="updateLatestDigest"></dd></div>
        <div><dt>빌드 및 마지막 확인</dt><dd><a id="updateBuild" target="_blank" rel="noopener noreferrer">빌드 성공</a><span id="updateChecked"></span></dd></div>
        <div><dt>이미지 압축 크기 / 필요 여유 / 현재 여유</dt><dd id="updateSpace"></dd></div>
      </dl><ul id="updateChanges"></ul>
    </section>
      <p id="updateDialogError" class="settings-error" role="alert" hidden></p>
      <p id="updateProgressStatus" role="status" aria-live="polite"></p>
      <div class="dialog-actions"><button id="updateInstall" type="button" class="button primary" disabled>업데이트 설치</button><button id="updateProgressClose" type="button" class="button secondary">닫기</button></div>
    </dialog>

  </section>
`;
  window.WealthSettingsSystemPanel = Object.freeze({render});
})();
