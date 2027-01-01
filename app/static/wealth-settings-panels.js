(() => {
  'use strict';
  const brokerCards = [
    {
      broker: "toss", title: "🟦 토스증권 (Toss)", color: "#60a5fa",
      badgeId: "openapiTossBadge", deleteId: "openapiTossDeleteBtn", deleteTitle: "토스증권 연결 삭제",
      key: {"id": "openapiTossKey", "label": "Client ID (App Key)", "placeholder": "Client ID 입력"},
      secret: {"id": "openapiTossSecret", "label": "Client Secret", "placeholder": "Client Secret 입력"},
    },
    {
      broker: "kb", title: "🟨 KB증권", color: "#facc15",
      badgeId: "openapiKbBadge", deleteId: "openapiKbDeleteBtn", deleteTitle: "KB증권 연결 삭제",
      key: {"id": "openapiKbKey", "label": "App Key", "placeholder": "KB App Key 입력"},
      secret: {"id": "openapiKbSecret", "label": "App Secret", "placeholder": "KB App Secret 입력"},
      account: {"id": "openapiKbAccountNo", "label": "KB증권 계좌번호 (11자리)", "placeholder": "하이픈 없이 11자리 계좌번호를 입력하세요.", "note": "하이픈 없이 11자리 계좌번호를 입력하세요."},
    },
    {
      broker: "nh", title: "🟩 NH투자증권 (나무)", color: "#4ade80",
      badgeId: "openapiNhBadge", deleteId: "openapiNhDeleteBtn", deleteTitle: "나무증권 연결 삭제",
      key: {"id": "openapiNhKey", "label": "App Key", "placeholder": "나무 App Key 입력"},
      secret: {"id": "openapiNhSecret", "label": "App Secret", "placeholder": "나무 App Secret 입력"},
    },
    {
      broker: "kis", title: "🟧 한국투자증권 (KIS)", color: "#f97316",
      badgeId: "openapiKisBadge", deleteId: "openapiKisDeleteBtn", deleteTitle: "한국투자증권 연결 삭제",
      key: {"id": "openapiKisKey", "label": "App Key", "placeholder": "한투 App Key 입력"},
      secret: {"id": "openapiKisSecret", "label": "App Secret", "placeholder": "한투 App Secret 입력"},
      account: {"id": "openapiKisAccountNo", "label": "계좌번호 (CANO 8자리 또는 8자리-01)", "placeholder": "예: 12345678-01 또는 12345678"},
    },
    {
      broker: "kiwoom", title: "🟪 키움증권 (Kiwoom)", color: "#c084fc",
      badgeId: "openapiKiwoomBadge", deleteId: "openapiKiwoomDeleteBtn", deleteTitle: "키움증권 연결 삭제",
      key: {"id": "openapiKiwoomKey", "label": "App Key", "placeholder": "키움 App Key 입력"},
      secret: {"id": "openapiKiwoomSecret", "label": "App Secret", "placeholder": "키움 App Secret 입력"},
      account: {"id": "openapiKiwoomAccountNo", "label": "계좌번호 (선택 · API에서 자동 조회)", "placeholder": "입력하지 않아도 됩니다"},
    },
  ];

  function renderBrokerField({ id, label, placeholder }, type, autocomplete) {
    return `<label class="openapi-label" style="display:block;margin-bottom:4px;" for="${id}">${label}</label>
      <input id="${id}" class="openapi-input" type="${type}" placeholder="${placeholder}" autocomplete="${autocomplete}" style="width:100%;box-sizing:border-box;padding:7px 10px;border-radius:6px;font-size:calc(12.5px * var(--wealth-font-scale,1));" />`;
  }

  function renderBrokerCard(card) {
    const { account } = card;
    const accountMarkup = account ? `<div>
            ${renderBrokerField(account, 'text', 'off')}
            ${account.note ? `<div style="font-size:calc(11px * var(--wealth-font-scale,1));color:#94a3b8;margin-top:4px;">${account.note}</div>` : ''}
          </div>` : '';
    return `<div class="openapi-broker-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span style="font-weight:var(--wealth-body-weight,700);color:${card.color};font-size:calc(13.5px * var(--wealth-font-scale,1));display:flex;align-items:center;gap:6px;">
              ${card.title}
            </span>
            <div style="display:flex;align-items:center;gap:6px;">
              <span id="${card.badgeId}" class="openapi-badge disconnected">확인 중...</span>
              <button id="${card.deleteId}" type="button" class="button secondary compact" onclick="handleDeleteBrokerApi('${card.broker}')" style="display:none;font-size:calc(11px * var(--wealth-font-scale,1));padding:2px 7px;border-radius:6px;color:#ff718c;border:1px solid rgba(255,113,140,0.3);background:rgba(255,113,140,0.08);cursor:pointer;" title="${card.deleteTitle}">🗑️ 삭제</button>
            </div>
          </div>
          <div class="settings-api-fields">
            <div>${renderBrokerField(card.key, 'text', 'off')}</div>
            <div>${renderBrokerField(card.secret, 'password', 'new-password')}</div>
          </div>
          ${accountMarkup}
        </div>`;
  }

  function renderSecretCard({ title, statusId, inputId, label, clearId }) {
    return `<div class="settings-secret-card">
              <div><strong>${title}</strong><span id="${statusId}" class="settings-source">미설정</span></div>
              <input id="${inputId}" type="password" autocomplete="new-password" placeholder="변경할 때만 새 값을 입력하세요" aria-label="${label}">
              <button id="${clearId}" type="button" class="button secondary compact settings-clear">저장된 값 삭제</button>
            </div>`;
  }

  const api = () => `  <section id="settingsApiPanel" role="tabpanel" aria-labelledby="settingsApiTab" data-settings-panel="api">
    <div id="settingsAccountIdentity"><article class="wealth-settings-card"><h3>계정과 데이터</h3><p class="wealth-help">가족 구성원과 비밀번호를 관리합니다.</p><div class="wealth-settings-actions"><button id="topbarFamilyBtn" class="button secondary compact" type="button" title="가족 구성원 관리" style="font-size:calc(11.5px * var(--wealth-font-scale,1));padding:5px 9px;border-radius:8px;color:#cbd5e1;border-color:#334155;">👨‍👩‍👧‍👦 가족</button></div></article>${window.WealthSettingsSystemPanel.render()}</div>
    <p id="settingsApiLoading" class="settings-loading" role="status" hidden>연결 설정을 불러오는 중…</p>
    <p id="settingsApiError" class="settings-error" role="alert" hidden></p>
    <button type="button" class="button secondary compact settings-retry" data-settings-retry="api" hidden>연결 설정 다시 불러오기</button>
    <fieldset id="settingsApiFields" class="settings-panel-fields" disabled>
      <h3 class="settings-group-title">증권사 OpenAPI ${window.WealthUiHelp.markup("각 증권사에서 발급받은 인증정보를 등록합니다. 저장된 비밀정보는 다시 표시하지 않습니다.","")}</h3>
    <form id="userOpenApiForm" onsubmit="handleSaveUserOpenApi(event)">
      <div class="settings-api-grid">${brokerCards.map(renderBrokerCard).join('')}</div>

      <div id="openapiStatusMsg" class="settings-error" role="alert" style="display:none;"></div>
      <div class="settings-actions"><button id="saveUserOpenApiBtn" class="button primary" type="submit">💾 설정 저장</button></div>
    </form>
    <h3 class="settings-group-title">데이터 소스</h3>
    <div class="settings-api-grid"><section id="openapiKrxSection" class="openapi-broker-card settings-data-source" aria-labelledby="openapiKrxTitle">
        <div class="settings-data-source-header">
          <strong id="openapiKrxTitle">🏛️ KRX Data Marketplace</strong>${window.WealthUiHelp.markup("과거 공모주 전체 조회용 로그인입니다. 인증정보는 사용자별 secrets에 저장되며 저장된 비밀번호는 다시 표시되지 않습니다.","openapiKrxDescription")}
          <span id="openapiKrxBadge" class="openapi-badge disconnected">미설정</span>
        </div>

        <div class="settings-data-source-fields">
          <label class="openapi-label" for="openapiKrxLoginId">아이디<input class="openapi-input" id="openapiKrxLoginId" type="text" autocomplete="off" placeholder="KRX 아이디" aria-describedby="openapiKrxDescription" /></label>
          <label class="openapi-label" for="openapiKrxPassword">비밀번호<input class="openapi-input" id="openapiKrxPassword" type="password" autocomplete="new-password" placeholder="저장된 비밀번호는 표시하지 않음" aria-describedby="openapiKrxDescription" /></label>
        </div>
        <p id="openapiKrxMessage" class="settings-help" role="status" aria-live="polite"></p>
        <div class="settings-data-source-actions">
          <button type="button" class="button primary compact" onclick="saveKrxMarketplaceConfig()">저장</button>
          <button type="button" class="button secondary compact" onclick="testKrxMarketplaceConfig()">연결 확인</button>
          <button type="button" id="openapiKrxDeleteBtn" class="button secondary compact" onclick="deleteKrxMarketplaceConfig()" style="display:none;">삭제</button>
        </div>
      </section><section id="openapiDartSection" class="openapi-broker-card settings-data-source" aria-labelledby="openapiDartTitle">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span id="openapiDartTitle" style="font-weight:var(--wealth-body-weight,700);color:#fbbf24;font-size:calc(13.5px * var(--wealth-font-scale,1));display:flex;align-items:center;gap:6px;">📊 시장 데이터 API · OpenDART</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <span id="openapiDartBadge" class="openapi-badge disconnected">확인 중...</span>
              <button id="openapiDartDeleteBtn" type="button" class="button secondary compact" onclick="handleDeleteDartApi()" style="display:none;font-size:calc(11px * var(--wealth-font-scale,1));padding:2px 7px;border-radius:6px;color:#ff718c;border:1px solid rgba(255,113,140,0.3);background:rgba(255,113,140,0.08);cursor:pointer;" title="OpenDART 연결 삭제">🗑️ 삭제</button>
            </div>
          </div>
          <p style="font-size:calc(11.5px * var(--wealth-font-scale,1));line-height:var(--wealth-body-leading,1.5);margin:0 0 9px;color:var(--muted,#94a3b8);">공모주 증권신고서 분석 및 의무보유확약·기관경쟁률 수집에 사용됩니다. 저장된 키는 다시 표시되지 않습니다.</p>
          <label class="openapi-label" style="display:block;margin-bottom:4px;" for="openapiDartKey">DART API Key</label>
          <input id="openapiDartKey" class="openapi-input" type="password" placeholder="40자리 OpenDART 인증키 입력" autocomplete="new-password" style="width:100%;box-sizing:border-box;padding:7px 10px;border-radius:6px;font-size:calc(12.5px * var(--wealth-font-scale,1));" />
          <div class="settings-data-source-actions">
            <button id="openapiDartTestBtn" type="button" class="button secondary compact" onclick="handleTestDartApi()">연결 확인</button>
            <button id="openapiDartSaveBtn" type="button" class="button primary compact" onclick="handleSaveDartApi()">저장/교체</button>
          </div>
        </section><section class="openapi-broker-card settings-data-source" aria-labelledby="stockRightsTitle">
        <div class="settings-data-source-header">
          <strong id="stockRightsTitle">금융위원회 · 주식권리일정정보</strong>${window.WealthUiHelp.markup("공공데이터포털 인증키는 사용자별 secrets에 저장됩니다. 저장된 키는 다시 표시하지 않습니다.","")}
          <span id="stockRightsBadge" class="openapi-badge disconnected">미설정</span>
        </div>

        <div class="settings-data-source-fields">
          <label class="openapi-label" for="stockRightsEndpoint">Endpoint
            <input id="stockRightsEndpoint" class="openapi-input" type="text" autocomplete="off" />
          </label>
          <label class="openapi-label" for="stockRightsKey">일반 인증키
            <input id="stockRightsKey" class="openapi-input" type="password" autocomplete="new-password" placeholder="일반 인증키 입력" />
          </label>
        </div>
        <p id="stockRightsMessage" class="settings-help" role="status" aria-live="polite"></p>
        <div class="settings-data-source-actions">
          <button type="button" class="button primary compact" onclick="saveStockRightsConfig()">저장</button>
          <button type="button" class="button secondary compact" onclick="testStockRightsConfig()">연결 확인</button>
          <button type="button" id="stockRightsDelete" class="button secondary compact" onclick="deleteStockRightsConfig()" hidden>삭제</button>
        </div>
      </section></div>
    <h3 class="settings-group-title">데스크톱 / 실행 연동</h3><div id="settingsTossSessionSection" class="settings-section" aria-labelledby="tossSessionTitle">
            <h4 id="tossSessionTitle">내 Toss WTS 연결 ${window.WealthUiHelp.markup("남은 세션 시간이 기준값 이내이면 Wealth가 Toss 세션 연장을 요청합니다. Toss 모바일 앱 승인이 필요할 수 있습니다.","")}</h4>
            <div class="settings-status-grid">
              <div><strong>설정 / 예상 버전</strong><span id="settingsTossConfigured">확인 중</span></div>
              <div><strong>세션 파일</strong><span id="settingsTossSessionPresent">확인 중</span></div>
              <div><strong>실시간 세션</strong><span id="settingsTossLiveStatus">확인하지 않음</span></div>
              <div><strong>서버 만료 / 남은 시간</strong><span id="settingsTossExpiry">확인하지 않음</span></div>
              <div><strong>마지막 상태 확인</strong><span id="settingsTossCheckedAt">확인하지 않음</span></div>
            </div>
            <div class="settings-fields">
              <label><input id="settingsTossSessionEnabled" type="checkbox"> 세션 자동 점검</label>
            </div>
            <div class="settings-management-actions">
              <button id="settingsCheckTossSession" type="button" class="button secondary compact">세션 상태 확인</button>
              <button id="settingsExtendTossSession" type="button" class="button secondary wealth-ui-button" data-ui="button" aria-describedby="settingsTossExtensionStatus">세션 연장 요청</button>
              <button id="settingsSaveTossSession" type="button" class="button secondary compact">Toss 세션 설정 저장</button>
            </div>
            <p id="settingsTossExtensionStatus" class="settings-help" role="status" aria-live="polite">세션 상태 확인 전 · 연장은 만료 임계시간 이내에서만 요청합니다.</p>
            <div id="settingsTossLoginSection" class="settings-subsection">
              <h5>초기 인증 / 재인증 (QR)</h5>
              ${window.WealthUiHelp.markup("세션이 없거나 만료된 경우 내 Toss WTS 계정을 QR 코드로 인증하거나 재인증할 수 있습니다.","")}
              <div id="settingsTossLoginQrArea" hidden>
                <img id="settingsTossLoginQr" src="" alt="Toss WTS QR 코드" style="max-width:220px;display:block;margin:8px 0;">
                <p id="settingsTossLoginStatus" class="settings-help" aria-live="polite"></p>
              </div>
              <div class="settings-management-actions">
                <button id="settingsTossLoginStart" type="button" class="button secondary compact">인증 시작 (QR 발급)</button>
                <button id="settingsTossLoginCancel" type="button" class="button secondary compact" hidden>취소</button>
              </div>
            </div>
          <p id="settingsTossError" class="settings-error" role="alert" hidden></p></div>
  </fieldset>
    <div id="settingsAccountSection" class="settings-section" aria-label="데이터 관리"></div>
      </section>
`;
  const notifications = () => `  <section id="settingsNotificationsPanel" role="tabpanel" aria-labelledby="settingsNotificationsTab" data-settings-panel="notifications" hidden>
    ${window.WealthUiHelp.markup("Telegram·Discord·카카오 알림과 Wealth 자동 실행 시간을 관리합니다.","")}
    <p id="settingsLoading" class="settings-loading" role="status" hidden>설정을 불러오는 중…</p>
    <p id="settingsNotificationsError" class="settings-error" role="alert" hidden></p>
    <button type="button" class="button secondary compact settings-retry" data-settings-retry="notifications" hidden>알림 설정 다시 불러오기</button><fieldset id="settingsNotificationsFields" class="settings-panel-fields" disabled>
      <div id="settingsContent" class="settings-content">
        <section class="settings-section" aria-labelledby="telegramSettingsTitle">
          <div class="settings-section-title">
            <div><h3 id="telegramSettingsTitle">Telegram 알림</h3><p>설정 여부만 표시하며 실제 연결 상태는 확인하지 않습니다.</p></div>
            <label class="settings-switch"><input id="settingsTelegramEnabled" type="checkbox"><span>사용</span></label>
          </div>
          <div class="settings-secret-grid">
            ${renderSecretCard({
              title: 'Bot Token',
              statusId: 'settingsBotStatus',
              inputId: 'settingsBotToken',
              label: '새 Telegram Bot Token',
              clearId: 'settingsClearBot',
            })}
            ${renderSecretCard({
              title: 'Webhook Secret',
              statusId: 'settingsWebhookStatus',
              inputId: 'settingsWebhookSecret',
              label: '새 Telegram Webhook Secret',
              clearId: 'settingsClearWebhook',
            })}
          </div>
          <div class="settings-fields">
            <label>Chat ID<input id="settingsChatId" type="text" inputmode="numeric" autocomplete="off"></label>
            <label>Allowed User ID<input id="settingsAllowedUserId" type="text" inputmode="numeric" autocomplete="off"></label>
            <label>Allowed Chat ID<input id="settingsAllowedChatId" type="text" inputmode="numeric" autocomplete="off"></label>
          </div>
          <div class="settings-management" aria-labelledby="telegramManagementTitle">
            <h4 id="telegramManagementTitle">Telegram 관리</h4>
            <label>Public URL<input id="settingsPublicBaseUrl" type="url" autocomplete="url" placeholder="https://wealth.example.com"></label>
            <p id="settingsPublicUrlSource" class="settings-source">미설정</p>
            <div class="settings-management-actions">
              <button id="settingsSaveSystem" type="button" class="button secondary compact">Public URL 저장 · 현재 사용자 연결</button>
              <button id="settingsCheckTelegram" type="button" class="button secondary compact">Telegram 상태 확인</button>
              <button id="settingsSendTest" type="button" class="button secondary compact">테스트 메시지 보내기</button>
            </div>
            <div class="settings-status-grid">
              <div><strong>Bot 상태</strong><span id="settingsBotApiStatus">확인하지 않음</span></div>
              <div><strong>Webhook 상태</strong><span id="settingsWebhookApiStatus">확인하지 않음</span></div>
            </div>
            <div id="settingsWebhookDetails" class="settings-webhook-details" hidden>
              <span>URL</span><strong id="settingsWebhookUrl"></strong>
              <span>대기 업데이트</span><strong id="settingsPendingUpdates">0</strong>
              <span>최근 오류</span><strong id="settingsWebhookLastError">없음</strong>
            </div>
            <div class="settings-management-actions">
              <button id="settingsConnectWebhook" type="button" class="button primary compact">Webhook 연결</button>
              <button id="settingsDisconnectWebhook" type="button" class="button secondary compact">Webhook 연결 해제</button>
            </div>
          </div>
          <p id="settingsTelegramError" class="settings-error" role="alert" hidden></p>
          <div class="settings-actions"><button id="settingsSaveTelegram" type="button" class="button primary">Telegram 설정 저장</button></div>
        </section>

        <section class="settings-section" aria-labelledby="discordSettingsTitle">
          <div class="settings-section-title">
            <div>
              <h3 id="discordSettingsTitle">Discord 알림</h3>
              <p>현재 Wealth 사용자 전용 Discord Webhook을 저장하고 테스트합니다.</p>
            </div>
            <label class="settings-switch"><input id="settingsDiscordEnabled" type="checkbox"><span>사용</span></label>
          </div>
          <div class="settings-secret-grid">
            ${renderSecretCard({
              title: 'Webhook URL',
              statusId: 'settingsDiscordWebhookStatus',
              inputId: 'settingsDiscordWebhookUrl',
              label: '새 Discord Webhook URL',
              clearId: 'settingsClearDiscordWebhook',
            })}
          </div>
          <div class="settings-management-actions">
            <button id="settingsDiscordTest" type="button" class="button secondary compact">테스트 메시지 보내기</button>
          </div>
          <p id="settingsDiscordError" class="settings-error" role="alert" hidden></p>
          <div class="settings-actions"><button id="settingsSaveDiscord" type="button" class="button primary">Discord 설정 저장</button></div>
        </section>

        <section class="settings-section" aria-labelledby="kakaoSettingsTitle">
          <div class="settings-section-title">
            <div>
              <h3 id="kakaoSettingsTitle">카카오톡 나에게 보내기</h3>
              <p>카카오 로그인으로 현재 Wealth 사용자와 본인의 카카오톡을 연결합니다.</p>
            </div>
            <label class="settings-switch"><input id="settingsKakaoEnabled" type="checkbox"><span>사용</span></label>
          </div>
          <div class="settings-secret-grid">
            ${renderSecretCard({
              title: 'REST API Key',
              statusId: 'settingsKakaoRestApiKeyStatus',
              inputId: 'settingsKakaoRestApiKey',
              label: '새 Kakao REST API Key',
              clearId: 'settingsClearKakaoRestApiKey',
            })}
            ${renderSecretCard({
              title: 'Client Secret',
              statusId: 'settingsKakaoClientSecretStatus',
              inputId: 'settingsKakaoClientSecret',
              label: '새 Kakao Client Secret',
              clearId: 'settingsClearKakaoClientSecret',
            })}
          </div>
          <div class="settings-status-grid">
            <div><strong>카카오 앱 설정</strong><span id="settingsKakaoAppStatus">확인 중</span></div>
            <div><strong>내 계정 연결</strong><span id="settingsKakaoConnectionStatus">확인 중</span></div>
            <div><strong>Access Token 만료</strong><span id="settingsKakaoAccessExpiry">없음</span></div>
            <div><strong>Refresh Token 만료</strong><span id="settingsKakaoRefreshExpiry">없음</span></div>
          </div>
          <div class="settings-management">
            <h4>OAuth 설정 ${window.WealthUiHelp.markup("Kakao Developers에 아래 Redirect URI를 등록하고, 카카오 로그인·카카오톡 메시지 전송(talk_message) 동의항목을 활성화하며, Wealth Public URL 도메인을 제품 링크의 웹 도메인으로 등록해야 합니다.","")}</h4>
            <div class="settings-webhook-details">
              <span>Redirect URI</span><strong id="settingsKakaoRedirectUri">Public URL 설정 필요</strong>
            </div>
            <div class="settings-management-actions">
              <button id="settingsKakaoConnect" type="button" class="button primary compact">카카오 연결</button>
              <button id="settingsKakaoTest" type="button" class="button secondary compact">나에게 테스트 보내기</button>
              <button id="settingsKakaoDisconnect" type="button" class="button secondary compact">연결 정보 삭제</button>
            </div>
          </div>
          <p id="settingsKakaoError" class="settings-error" role="alert" hidden></p>
          <div class="settings-actions"><button id="settingsSaveKakaoSecrets" type="button" class="button primary">Kakao 앱 키 저장</button></div>
        </section>

        <section class="settings-section" aria-labelledby="notificationHistoryTitle">
          <div class="settings-section-title">
            <div>
              <h3 id="notificationHistoryTitle">최근 알림 전송</h3>
              <p>최근 최대 100건의 이벤트 종류와 provider별 성공·실패만 저장합니다. 메시지 본문과 비밀정보는 저장하지 않습니다.</p>
            </div>
            <div class="settings-management-actions settings-history-actions">
              <button id="settingsNotificationHistoryToggle" type="button" class="button secondary compact" aria-expanded="false" aria-controls="settingsNotificationHistoryList">펼치기</button>
              <button id="settingsNotificationHistoryRefresh" type="button" class="button secondary compact">새로고침</button>
              <button id="settingsNotificationHistoryClear" type="button" class="button secondary compact">이력 비우기</button>
            </div>
          </div>
          <p id="settingsNotificationHistorySummary" class="settings-history-summary">최근 이력을 불러오는 중…</p>
          <div id="settingsNotificationHistoryList" class="settings-history-list" aria-live="polite" hidden></div>
          <p id="settingsNotificationHistoryError" class="settings-error" role="alert" hidden></p>
        </section>

        <section class="settings-section" aria-labelledby="automationSettingsTitle">
          <div class="settings-section-title"><div><h3 id="automationSettingsTitle">자동화</h3><p>시간대: <strong id="settingsTimezone">Asia/Seoul</strong></p></div></div>
          <h4>개별 갱신</h4>
          <div class="settings-management-actions"><button id="refreshButton" title="시세를 갱신합니다. 증권사 잔고 동기화와 별개입니다." class="button secondary wealth-ui-button" data-ui="button" type="button">시세 갱신</button><button id="syncAccountsButton" title="설정된 증권사에서 잔고와 보유종목을 가져옵니다." class="button secondary wealth-ui-button" data-ui="button" type="button">계좌 동기화</button></div>
          <h4>접속 및 화면 갱신</h4>
          <p>로그인과 기본 대시보드는 항상 불러옵니다. 선택한 계좌 내역을 먼저 수집합니다. 일부 동기화가 실패하면 당일 자동 기록을 보류합니다. 주식기록과 순자산 저장에는 시세 갱신이 필요합니다.</p>
          <h4>접속 시 계좌 동기화</h4>
          <div class="settings-task"><label><input id="settingsStartupHoldings" type="checkbox"> 보유종목·잔고</label></div>
          <div class="settings-task"><label><input id="settingsStartupTrades" type="checkbox"> 매매내역 (토스 매매일지 자동 기록 필요)</label></div>
          <div class="settings-task"><label><input id="settingsStartupRealized" type="checkbox"> 실현손익 (연결된 토스)</label></div>
          <div class="settings-task"><label><input id="settingsStartupIncome" type="checkbox"> 배당·이자 (연결된 토스 WTS)</label></div>
          <div class="settings-task"><label><input id="settingsStartupPrices" type="checkbox"> 접속 시 시세·환율 갱신</label></div>
          <div class="settings-task"><label><input id="settingsStartupStock" type="checkbox"> 접속 시 주식기록 자동 저장</label></div>
          <div class="settings-task"><label><input id="settingsStartupSnapshot" type="checkbox"> 접속 시 순자산 자동 기록</label></div>
          <div class="settings-task"><label><input id="settingsStartupFocus" type="checkbox"> 탭 복귀 시 열린 화면 새로고침</label></div>
          <h4>보유종목 기술적 신호</h4>
          <p>시장별 마감 후 확정된 신호를 거래일마다 한 번 알립니다. 시간은 한국 기준입니다.</p>
          <div class="settings-management-actions">
            <label>국내 <input type="time" id="technicalKrTime" value="16:30"></label>
            <label>미국 <input type="time" id="technicalUsTime" value="07:00"></label>
          </div>
          <div id="technicalPreferences"></div>
          <p>일봉 알림에 최근 확정된 주봉·월봉 추세를 함께 표시합니다.</p>
          <div class="settings-task"><label><input type="checkbox" id="technicalWeeklyAlert"> 주봉 알림 · 20주선 돌파·이탈 및 확정 패턴</label></div>
          <div class="settings-task"><label><input type="checkbox" id="technicalMonthlyAlert"> 월봉 알림 · 12개월선 돌파·이탈 및 확정 패턴</label></div>
          <h4>예약 작업 및 알림</h4>
          <p>체크를 해제하고 저장하면 중지됩니다. 다시 체크하고 저장하면 재개합니다. IPO 오전·장후 갱신은 전역 실행 사용자 기준입니다.</p>
          <div class="settings-task"><label><input id="settingsMorningEnabled" type="checkbox"> IPO 오전 갱신</label><input id="settingsMorningTime" class="settings-time" type="text" inputmode="numeric" placeholder="07:30" aria-label="IPO 오전 갱신 시간"></div>
          <div class="settings-task settings-reminders"><label><input id="settingsRemindersEnabled" type="checkbox"> 공모주 청약 알림</label><div><div id="settingsReminderTimes" class="settings-reminder-list"></div><button id="settingsAddReminder" type="button" class="button secondary compact">+ 알림 시간 추가</button></div></div>
          <div class="settings-task settings-reminders"><label><input id="settingsListingRemindersEnabled" type="checkbox"> 공모주 상장일 알림</label><div><div id="settingsListingReminderTimes" class="settings-reminder-list"></div><button id="settingsAddListingReminder" type="button" class="button secondary compact">+ 알림 시간 추가</button></div></div>
          <div class="settings-task"><label><input id="settingsEveningEnabled" type="checkbox"> IPO 장후 갱신</label><input id="settingsEveningTime" class="settings-time" type="text" inputmode="numeric" placeholder="18:30" aria-label="IPO 장후 갱신 시간"></div>
          <div class="settings-task"><label><input id="settingsDailyCloseEnabled" type="checkbox"> 일일 마감</label><input id="settingsDailyCloseTime" class="settings-time" type="text" inputmode="numeric" placeholder="21:00" aria-label="일일 마감 시간"></div>
          <p>일일 마감에는 10분 전 계좌 사전 동기화가 포함됩니다. 매매일지 수집과 토스 WTS 세션 확인은 각 기능의 설정을 따릅니다.</p>
          <div class="settings-task"><label><input id="settingsDividendAlerts" type="checkbox"> 배당·금융소득 알림</label></div>
          <h4>알림 문구</h4>
          <p>유형별 기본 발송 문구를 수정할 수 있습니다. 중괄호 항목은 발송 시 실제 값으로 바뀝니다. 미리보기는 예시 자료입니다.</p>
          <div id="settingsNotificationTemplates" class="settings-notification-texts"></div>
          <h4>알림 공통 앞뒤 문구</h4>
          <p>각 유형의 발송 문구 앞뒤에 추가됩니다. 비워 두면 추가하지 않습니다.</p>
          <div class="settings-notification-texts">
            ${[['daily_close','일일 마감'],['ipo','공모주'],['dividend','배당 공시'],['financial_income','금융소득']].map(([key,label])=>
              `<details class="settings-management"><summary>${label} 문구</summary>
                <label>앞 문구<textarea id="settingsText-${key}-before" maxlength="500" rows="2"></textarea></label>
                <label>뒤 문구<textarea id="settingsText-${key}-after" maxlength="500" rows="2"></textarea></label>
              </details>`).join('')}
          </div>
          <div id="settingsAutomationStatusPanel" class="automation-status-panel">
            <div class="automation-status-head"><div><h4>자동화 실행 상태</h4><p>예약, 연동 및 이벤트 작업의 관리 위치와 실행 상태를 표시합니다. 원문 오류·비밀정보는 표시하지 않습니다.</p></div>
              <button id="settingsAutomationStatusRefresh" type="button" class="button secondary compact">새로고침</button></div>
            <div id="settingsAutomationStatusSummary" class="automation-status-summary"></div>
            <div id="settingsAutomationStatusGrid" class="automation-status-grid"></div>
            <details class="automation-status-recent"><summary>최근 실행 기록</summary><div id="settingsAutomationStatusRecent" class="automation-status-recent-list"></div></details>
            <p id="settingsAutomationStatusError" class="settings-error" role="alert" hidden></p>
          </div>
          <div id="settingsAutomationOwnerSection" class="settings-management" aria-labelledby="automationOwnerTitle" hidden>
            <h4 id="automationOwnerTitle">전역 자동화 실행 사용자 ${window.WealthUiHelp.markup("IPO 시장 갱신처럼 전체 Wealth에서 한 번만 실행되는 자동화의 기준 사용자를 지정합니다.","")}</h4>
            <div class="settings-status-grid">
              <div><strong>현재 실행 사용자</strong><span id="settingsAutomationOwnerName">미설정</span></div>
              <div><strong>설정 출처</strong><span id="settingsAutomationOwnerSource">없음</span></div>
            </div>
            <div class="settings-management-actions">
              <button id="settingsSetAutomationOwner" type="button" class="button secondary compact">현재 사용자를 실행 사용자로 지정</button>
              <button id="settingsClearAutomationOwner" type="button" class="button secondary compact">전역 자동화 사용자 해제</button>
            </div>
          </div>

          <p id="settingsAutomationError" class="settings-error" role="alert" hidden></p>
          <div class="settings-actions"><button id="settingsSaveAutomation" type="button" class="button primary">자동화 설정 저장</button></div>
        </section>
      </div>
  </fieldset>
      </section>
`;
  const system = () => window.WealthSettingsSystemPanel.render();
  window.WealthSettingsPanels = Object.freeze({api,notifications,system});
})();
