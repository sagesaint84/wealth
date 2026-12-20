(() => {
  'use strict';
  const DIVIDEND_PRESETS = [1e6, 5e6, 10e6];

  function presetMarkup() {
    return DIVIDEND_PRESETS.map(value => `
      <button type="button" class="fi-dividend-preset" data-dividend-preset="${value}">
        +${window.WealthFormat.roundGroupedKoKr(value / 10_000)}만
      </button>
    `).join('');
  }

  function panelMarkup() {
    return `
      <section id="financialIncomeWhatIfPanel" class="fi-what-if-panel" aria-label="배당 세금 대시보드" hidden>
        <div class="fi-what-if-head">
          <div>
            <span class="fi-what-if-kicker">DIVIDEND TAX DASHBOARD</span>
            <h3>배당 세금 대시보드</h3>
            <p>올해 예상 금융소득과 2천만원 기준까지의 여유를 보고, 배당을 더 받을 때 세전·원천징수 후 현금흐름이 어떻게 달라지는지 빠르게 확인합니다.</p>
          </div>
          <span class="fi-what-if-badge">자산관리용 · 저장 안 함</span>
        </div>

        <section id="dividendBenefitPreview" class="fi-benefits" aria-label="배당 이벤트 예상 혜택"></section>
        <form id="financialIncomeWhatIfForm" class="fi-what-if-form">
          <div class="fi-what-if-section fi-dividend-primary">
            <div class="fi-what-if-section-title">
              <strong>배당을 더 받는다면?</strong>
              <small>현재 보유자산의 실제 + 예상 금융소득을 기준으로 비교합니다.</small>
            </div>
            <div class="fi-dividend-input-row">
              <label class="fi-dividend-input">
                <span>추가 배당 가정</span>
                <input id="fiWhatIfExtraDividend" type="number" min="0" step="10000" value="0" inputmode="numeric" data-korean-currency />
                <small>세전 원화 기준 · 실제 자산이나 배당 기록은 변경하지 않습니다.</small>
              </label>
              <div class="fi-dividend-presets" aria-label="추가 배당 빠른 가정">
                ${presetMarkup()}
              </div>
            </div>
            <div class="fi-what-if-grid two">
              <label>
                <span>세후 현금흐름 기준</span>
                <select id="fiWhatIfAfterTaxAssetType">
                  <option value="">계산 안 함</option>
                  <option value="domestic_dividend_stock">일반 국내 배당주</option>
                  <option value="kr_listed_us_etf">국내상장 해외 ETF 분배금</option>
                  <option value="us_direct">미국주식 · 미국 ETF 직투 배당</option>
                </select>
                <small>배당 유형을 명시한 경우에만 기존 verified tax screening을 재사용합니다.</small>
              </label>
              <label>
                <span>투자금액 (선택)</span>
                <input id="fiWhatIfAfterTaxInvestment" type="number" min="0" step="100000" value="0" inputmode="numeric" data-korean-currency />
                <small>입력하면 원천징수 후 배당수익률을 함께 계산합니다.</small>
              </label>
            </div>
          </div>

          <details class="fi-what-if-details fi-secondary-scenarios">
            <summary>이자·매매 등 다른 가정도 추가하기</summary>
            <div class="fi-secondary-scenario-body">
              <div class="fi-what-if-grid two">
                <label>
                  <span>추가 이자 가정</span>
                  <input id="fiWhatIfExtraInterest" type="number" min="0" step="10000" value="0" inputmode="numeric" data-korean-currency />
                  <small>세전 원화 기준</small>
                </label>
                <label>
                  <span>국내상장 해외 ETF 과세기준금액</span>
                  <input id="fiWhatIfKrOverseasEtfTaxableGain" type="number" min="0" step="10000" value="0" data-korean-currency />
                  <small>배당소득 성격의 screening 금액으로 금융소득에 포함</small>
                </label>
              </div>
              <div class="fi-what-if-grid one">
                <label>
                  <span>해외주식 실현차익 가정</span>
                  <input id="fiWhatIfForeignShareGain" type="number" min="0" step="10000" value="0" data-korean-currency />
                  <small>금융소득 2천만원 판정에는 포함하지 않으며 이 입력만으로 양도소득세를 계산하지 않습니다.</small>
                </label>
              </div>
            </div>
          </details>

          <details class="fi-what-if-details fi-advanced-scenarios">
            <summary>고배당 특례 · 개인 vs 가족법인 등 고급 비교</summary>
            <div class="fi-advanced-scenario-body">
              <div class="fi-what-if-section fi-nested-section">
                <label class="fi-what-if-toggle">
                  <input id="fiWhatIfHighDividendEnabled" type="checkbox" />
                  <span>
                    <strong>2026 고배당기업 분리과세 특례 가정</strong>
                    <small>공식 공시 확인과 실제 신고 시 신청 가정을 별도로 입력합니다.</small>
                  </span>
                </label>
                <div id="fiWhatIfHighDividendFields" class="fi-what-if-investment-fields" hidden>
                  <div class="fi-what-if-grid three">
                    <label>
                      <span>특례 배당금액</span>
                      <input id="fiWhatIfHighDividendAmount" type="number" min="0" step="10000" value="0" data-korean-currency />
                      <small>추가 배당 가정 중 특례 대상이라고 가정할 금액</small>
                    </label>
                    <label class="fi-check">
                      <input id="fiWhatIfHighDividendConfirmed" type="checkbox" />
                      <span>공식 공시에서 고배당기업 확인함</span>
                    </label>
                    <label class="fi-check">
                      <input id="fiWhatIfHighDividendRequested" type="checkbox" />
                      <span>신고 시 분리과세 신청 가정</span>
                    </label>
                  </div>
                  <small>앱이 배당수익률로 적격 여부를 추정하지 않습니다. 공식 공시 확인이 전제입니다.</small>
                </div>
              </div>

              <div class="fi-what-if-section fi-nested-section">
                <label class="fi-what-if-toggle">
                  <input id="fiWhatIfInvestmentEnabled" type="checkbox" />
                  <span>
                    <strong>개인 vs 가족법인 투자방법도 비교</strong>
                    <small>국내 배당주 · 국내상장 미국 ETF · 미국직투</small>
                  </span>
                </label>

                <div id="fiWhatIfInvestmentFields" class="fi-what-if-investment-fields" hidden>
                  <label class="fi-check">
                    <input id="fiWhatIfUseQuickTrading" type="checkbox" checked />
                    <span>빠른 매매 가정을 비교 입력의 보조값으로 사용</span>
                  </label>
                  <small>수동 매매차익이 0이거나 ETF 과세대상 매매이익이 빈칸일 때만 위 값을 사용합니다.</small>
                  <div class="fi-what-if-grid three">
                    <label>
                      <span>투자 유형</span>
                      <select id="fiWhatIfAssetType">
                        <option value="domestic_dividend_stock">국내 배당주</option>
                        <option value="kr_listed_us_etf">국내상장 미국 ETF</option>
                        <option value="us_direct">미국주식 · 미국 ETF 직투</option>
                      </select>
                    </label>
                    <label>
                      <span>연간 배당·분배금</span>
                      <input id="fiWhatIfDistribution" type="number" min="0" step="10000" value="0" />
                    </label>
                    <label>
                      <span>연간 실현 매매차익</span>
                      <input id="fiWhatIfRealizedGain" type="number" min="0" step="10000" value="0" />
                    </label>
                  </div>

                  <div id="fiWhatIfEtfTaxGainWrap" class="fi-what-if-grid one" hidden>
                    <label>
                      <span>ETF 과세대상 매매이익</span>
                      <input id="fiWhatIfEtfTaxGain" type="number" min="0" step="10000" placeholder="모르면 비워두기" />
                      <small>비우면 실제 매매차익을 보수적 screening 값으로 사용합니다.</small>
                    </label>
                  </div>

                  <div class="fi-what-if-subhead">가족법인 가정</div>
                  <div class="fi-what-if-grid three">
                    <label>
                      <span>기존 법인 과세소득</span>
                      <input id="fiWhatIfCorporateBase" type="number" min="0" step="100000" value="0" />
                    </label>
                    <label>
                      <span>투자 관련 손금</span>
                      <input id="fiWhatIfCorporateExpense" type="number" min="0" step="10000" value="0" />
                    </label>
                    <label>
                      <span>법인 → 개인 배당 인출</span>
                      <input id="fiWhatIfOwnerDistribution" type="number" min="0" step="10000" value="0" />
                    </label>
                  </div>

                  <details class="fi-what-if-details">
                    <summary>고급 세법 가정</summary>
                    <div class="fi-what-if-grid three">
                      <label class="fi-check">
                        <input id="fiWhatIfDomesticExclusionEligible" type="checkbox" />
                        <span>국내 수입배당 익금불산입 적격</span>
                      </label>
                      <label>
                        <span>국내법인 지분율 (%)</span>
                        <input id="fiWhatIfDomesticOwnership" type="number" min="0" max="100" step="0.1" value="0" />
                      </label>
                      <label>
                        <span>국내법인 보유 개월</span>
                        <input id="fiWhatIfDomesticHoldingMonths" type="number" min="0" step="1" value="0" />
                      </label>
                      <label class="fi-check">
                        <input id="fiWhatIfUsTreatyQualified" type="checkbox" />
                        <span>한미조약 법인 10% 배당세율 적격</span>
                      </label>
                      <label class="fi-check">
                        <input id="fiWhatIfForeignSubsidiaryQualified" type="checkbox" />
                        <span>외국자회사 95% 익금불산입 적격</span>
                      </label>
                      <label>
                        <span>미국법인 지분율 (%)</span>
                        <input id="fiWhatIfForeignOwnership" type="number" min="0" max="100" step="0.1" value="0" />
                      </label>
                    </div>
                  </details>
                </div>
              </div>
            </div>
          </details>

          <div class="fi-what-if-actions">
            <button id="fiWhatIfRun" type="submit" class="button primary">배당 영향 계산</button>
            <span id="fiWhatIfStatus" class="fi-what-if-status" role="status"></span>
          </div>
        </form>

        <div id="financialIncomeWhatIfResult" class="fi-what-if-result" aria-live="polite">
          <div class="fi-what-if-placeholder">예상 배당 기준을 불러오면 현재 상태가 여기에 표시됩니다.</div>
        </div>
      </section>
    `;
  }

  window.WealthFinancialIncomeWhatIfFormView = Object.freeze({ panelMarkup });
})();
