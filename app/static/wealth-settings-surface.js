/* Settings markup only. Layout creates it directly in its final page; no dialog or reparenting. */
(() => {
  'use strict';
  // Static display configuration. Credentials are populated by the existing controller.
  window.WealthSettingsSurfaceMarkup = () => `<div id="settingsSurface" class="settings-surface">
  <div id="settingsTabs" class="wealth-section-tabs settings-tabs" role="tablist" aria-label="설정 분류">
    <button id="settingsApiTab" type="button" role="tab" aria-selected="true" aria-controls="settingsApiPanel" data-settings-tab="api" tabindex="0">API 연결</button>
    <button id="settingsNotificationsTab" type="button" role="tab" aria-selected="false" aria-controls="settingsNotificationsPanel" data-settings-tab="notifications" tabindex="-1">알림 · 자동화</button>
    <button id="settingsDesignTab" type="button" role="tab" aria-selected="false" aria-controls="settingsDesignPanel" data-settings-tab="design" tabindex="-1">화면 디자인</button>
    <button id="settingsSystemTab" type="button" role="tab" aria-selected="false" aria-controls="settingsSystemPanel" data-settings-tab="system" tabindex="-1" hidden>시스템 업데이트</button>
  </div>
${window.WealthSettingsPanels.api()}
${window.WealthSettingsPanels.notifications()}
<section id="settingsDesignPanel" role="tabpanel" aria-labelledby="settingsDesignTab" data-settings-panel="design" hidden>
    <div class="settings-section">
      <h3>화면 테마</h3>
      <div class="design-options" id="designThemeOptions">
        <button type="button" data-design-theme="purple">Purple</button>
        <button type="button" data-design-theme="oled">OLED</button>
        <button type="button" data-design-theme="white">White</button>
      </div>
      <p class="settings-help">테마는 이 브라우저에 적용됩니다.</p>
    </div>
    <div class="settings-section">
      <h3>글꼴과 크기</h3>
      <fieldset class="design-type-group"><legend>제목</legend>
        <div class="design-options">
          <label>글꼴 <select id="designTitleFont"><option value="pretendard">Pretendard</option><option value="system">시스템 기본</option><option value="serif">명조</option></select></label>
          <label>크기 <select id="designTitleSize"><option value="small">작게</option><option value="normal">기본</option><option value="large">크게</option><option value="larger">아주 크게</option></select></label>
          <label>굵기 <select id="designTitleWeight"><option value="default">기존 유지</option><option value="regular">보통</option><option value="medium">중간</option><option value="semibold">약간 굵게</option><option value="bold">굵게</option></select></label>
        </div>
      </fieldset>
      <fieldset class="design-type-group"><legend>일반 글</legend>
        <div class="design-options">
          <label>글꼴 <select id="designBodyFont"><option value="pretendard">Pretendard</option><option value="system">시스템 기본</option><option value="serif">명조</option></select></label>
          <label>크기 <select id="designBodySize"><option value="small">작게</option><option value="normal">기본</option><option value="large">크게</option><option value="larger">아주 크게</option></select></label>
          <label>굵기 <select id="designBodyWeight"><option value="default">기존 유지</option><option value="regular">보통</option><option value="medium">중간</option><option value="semibold">약간 굵게</option><option value="bold">굵게</option></select></label>
          <label>줄 간격 <select id="designBodyLeading"><option value="default">기존 유지</option><option value="compact">좁게</option><option value="normal">보통</option><option value="relaxed">넓게</option></select></label>
        </div>
      </fieldset>
      <fieldset class="design-type-group"><legend>숫자·금액</legend>
        <div class="design-options">
          <label>글꼴 <select id="designNumberFont"><option value="body">일반 글과 동일</option><option value="pretendard">Pretendard</option><option value="system">시스템 기본</option><option value="serif">명조</option><option value="mono">고정폭</option></select></label>
          <label>크기 <select id="designNumberSize"><option value="inherit">일반 글과 동일</option><option value="small">작게</option><option value="normal">기본</option><option value="large">크게</option><option value="larger">아주 크게</option></select></label>
          <label>굵기 <select id="designNumberWeight"><option value="default">기존 유지</option><option value="regular">보통</option><option value="medium">중간</option><option value="semibold">약간 굵게</option><option value="bold">굵게</option></select></label>
          <label><input type="checkbox" id="designNumberTabular"> 숫자 폭 통일</label>
        </div>
      </fieldset>
      <div class="design-preview"><strong>자산 포트폴리오</strong><span>배당·이자 <b class="wealth-design-number">+123,456원</b></span><small>화면 디자인 미리보기</small></div>
      <div class="settings-actions"><button type="button" class="button primary" id="designSave">글꼴 설정 저장</button><button type="button" class="button secondary" id="designReset">글꼴 기본값 복원</button></div>
    </div>
    <div class="settings-section">
      <h3>공통 색상표</h3>
      <p class="settings-help">색상 변경은 저장하면 포트폴리오, 배당·이자와 관련 차트에 적용됩니다.</p>
      <div id="designColors" class="design-color-grid"></div>
    </div>
    <p id="designStatus" role="status" aria-live="polite"></p>
  </section>
${window.WealthSettingsPanels.system()}
</div>`;

})();
