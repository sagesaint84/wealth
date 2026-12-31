/* Settings markup only. Layout creates it directly in its final page; no dialog or reparenting. */
(() => {
  'use strict';
  // Static display configuration. Credentials are populated by the existing controller.
  window.WealthSettingsSurfaceMarkup = () => `<div id="settingsSurface" class="settings-surface">
  <div id="settingsTabs" class="wealth-section-tabs settings-tabs" role="tablist" aria-label="설정 분류">
    <button id="settingsApiTab" type="button" role="tab" aria-selected="true" aria-controls="settingsApiPanel" data-settings-tab="api" tabindex="0">API 연결</button>
    <button id="settingsNotificationsTab" type="button" role="tab" aria-selected="false" aria-controls="settingsNotificationsPanel" data-settings-tab="notifications" tabindex="-1">알림 · 자동화</button>
    <button id="settingsDesignTab" type="button" role="tab" aria-selected="false" aria-controls="settingsDesignPanel" data-settings-tab="design" tabindex="-1">화면 디자인</button>
    <button id="settingsAccountTab" type="button" role="tab" aria-selected="false" aria-controls="settingsAccountPanel" data-settings-tab="account" tabindex="-1">계정과 데이터</button>
    <button id="settingsSystemTab" type="button" role="tab" aria-selected="false" aria-controls="settingsSystemPanel" data-settings-tab="system" tabindex="-1" hidden>시스템 업데이트</button>
  </div>
${window.WealthSettingsPanels.api()}
${window.WealthSettingsPanels.notifications()}
<section id="settingsDesignPanel" role="tabpanel" aria-labelledby="settingsDesignTab" data-settings-panel="design" hidden>
    <div class="settings-section">
      <h3>화면 테마</h3>
      <div class="theme-switcher-wrap">
        <div class="theme-switcher-tabs" id="designThemeOptions">
          <button type="button" class="theme-tab" data-design-theme="purple">🟣 퍼플 (시그니처 기본)</button>
          <button type="button" class="theme-tab" data-design-theme="oled">🖤 클래식 다크 (OLED BLACK)</button>
          <button type="button" class="theme-tab" data-design-theme="white">⚪ 모던 화이트 (CLEAN WHITE)</button>
        </div>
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
      <fieldset class="design-type-group"><legend>보조 설명</legend>
        <div class="design-options">
          <label>글꼴 <select id="designCaptionFont"><option value="inherit">일반 글과 동일</option><option value="pretendard">Pretendard</option><option value="system">시스템 기본</option><option value="serif">명조</option></select></label>
          <label>크기 <select id="designCaptionSize"><option value="inherit">기존 크기 · 일반 글 배율</option><option value="small">작게</option><option value="normal">기본</option><option value="large">크게</option><option value="larger">아주 크게</option></select></label>
        </div>
        <p class="settings-help">도움말과 입력 안내에 적용됩니다.</p>
      </fieldset>
      <details class="design-type-group"><summary>세부 글꼴 설정</summary>
        <p class="settings-help">기존 설정을 유지하거나 컨트롤·표·차트의 글꼴과 크기를 별도로 지정합니다.</p>
        ${[['Control','버튼·입력'],['Table','표 텍스트'],['Chart','차트 축·범례']].map(([key,label])=>`
          <fieldset class="design-type-group"><legend>${label}</legend><div class="design-options">
            <label>글꼴 <select id="design${key}Font"><option value="inherit">기존 유지</option><option value="pretendard">Pretendard</option><option value="system">시스템 기본</option><option value="serif">명조</option></select></label>
            <label>크기 <select id="design${key}Size"><option value="inherit">기존 유지</option><option value="small">작게</option><option value="normal">기본</option><option value="large">크게</option><option value="larger">아주 크게</option></select></label>
          </div></fieldset>`).join('')}
        <fieldset class="design-type-group"><legend>코드·식별자</legend><div class="design-options">
          <label>글꼴 <select id="designCodeFont"><option value="inherit">기존 유지</option><option value="mono">고정폭</option><option value="pretendard">Pretendard</option><option value="system">시스템 기본</option><option value="serif">명조</option></select></label>
          <label>크기 <select id="designCodeSize"><option value="inherit">기존 유지</option><option value="small">작게</option><option value="normal">기본</option><option value="large">크게</option><option value="larger">아주 크게</option></select></label>
        </div></fieldset>
        <fieldset class="design-type-group"><legend>아이콘·이모지</legend><div class="design-options">
          <label>크기 <select id="designIconSize"><option value="inherit">기존 유지</option><option value="small">작게</option><option value="normal">기본</option><option value="large">크게</option><option value="larger">아주 크게</option></select></label>
        </div></fieldset>
        <p class="settings-help">아이콘·이모지 글꼴은 기호 표시를 위해 전용 글꼴을 유지합니다.</p>
      </details>
      <fieldset class="design-type-group"><legend>숫자·금액</legend>
        <div class="design-options">
          <label>글꼴 <select id="designNumberFont"><option value="body">일반 글과 동일</option><option value="pretendard">Pretendard</option><option value="system">시스템 기본</option><option value="serif">명조</option><option value="mono">고정폭</option></select></label>
          <label>크기 <select id="designNumberSize"><option value="inherit">일반 글과 동일</option><option value="small">작게</option><option value="normal">기본</option><option value="large">크게</option><option value="larger">아주 크게</option></select></label>
          <label>굵기 <select id="designNumberWeight"><option value="default">기존 유지</option><option value="regular">보통</option><option value="medium">중간</option><option value="semibold">약간 굵게</option><option value="bold">굵게</option></select></label>
          <label><input type="checkbox" id="designNumberTabular"> 숫자 폭 통일</label>
        </div>
      </fieldset>
      <div class="design-preview">
        <strong class="design-preview-title">자산 포트폴리오</strong>
        <div>배당·이자 <b class="wealth-design-number">+123,456원</b></div>
        <p class="design-preview-body">일반 글 · 보유 자산의 수익을 확인합니다.</p>
        <small class="wealth-caption">보조 설명 · 금액은 예시 자료입니다.</small>
        <div class="design-preview-examples">
          <div><small>버튼·입력</small><input class="wealth-ui-input" data-ui="input" readonly aria-label="입력 글꼴 예시" value="종목 검색 예시">
            <button type="button" class="button primary wealth-ui-button" data-ui="button" disabled>저장 예시</button></div>
          <div><small>표 텍스트</small><table><tbody><tr><th>종목</th><td>예시 종목</td></tr></tbody></table></div>
          <div><small>차트 축·범례</small><svg class="design-preview-chart" viewBox="0 0 160 48" role="img" aria-label="차트 글꼴 예시">
            <path d="M8 32 L48 20 L84 25 L122 8" fill="none" stroke="var(--purple)" stroke-width="2"/>
            <text x="8" y="45">1월</text><text x="108" y="45">2월</text>
          </svg></div>
          <div><small>코드·아이콘</small><code>ABC123</code> <span class="wealth-ui-icon" data-icon="portfolio" aria-label="포트폴리오"></span></div>
        </div>
      </div>
      <div class="settings-actions"><button type="button" class="button primary" id="designSave">글꼴 설정 저장</button><button type="button" class="button secondary" id="designReset">글꼴 기본값 복원</button></div>
    </div>
    <div class="settings-section">
      <h3>공통 색상표</h3>
      <p class="settings-help">색상 변경은 저장하면 포트폴리오, 배당·이자와 관련 차트에 적용됩니다.</p>
      <div id="designColors" class="design-color-grid"></div>
    </div>
    <p id="designStatus" role="status" aria-live="polite"></p>
  </section>
<section id="settingsAccountPanel" role="tabpanel" aria-labelledby="settingsAccountTab" data-settings-panel="account" hidden></section>
${window.WealthSettingsPanels.system()}
</div>`;

})();
