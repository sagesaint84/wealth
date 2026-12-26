(() => {
  "use strict";

  function create(app) {
    let rawInsuranceAccounts = [];

    const INSURANCE_TYPE_LABELS = {
      protection: "보장성보험",
      savings: "저축성보험",
      national_pension: "국민연금",
      yellow_umbrella: "노란우산공제",
      irp: "개인연금 / IRP",
      etc: "기타 공제",
    };

    const PAYMENT_STATUS_LABELS = {
      paying: "납입중",
      completed: "납입완료",
      deferred: "거치중",
    };

    function umbrellaTaxMarkup(ins) {
      let yuYearlyRowsHtml = '';
          const monthly = Number(ins.monthly_premium) || 0;
          const bracket = ins.income_bracket || '40m_to_100m';
          const rate = Number(ins.marginal_tax_rate) || 26.4;
          const limits = { under_40m: 5000000, "40m_to_100m": 3000000, over_100m: 2000000 };
          const limit = limits[bracket] || 3000000;
          const deduction = Math.min(monthly * 12, limit);
          const taxSaved = Math.floor(deduction * (rate / 100));

          const yuYearlyList = Array.isArray(ins.yearly_contributions) ? ins.yearly_contributions : [];
          let yuCumulativeSaved = 0;

          if (yuYearlyList.length > 0) {
            const rows = window.WealthInsuranceFormModel.sortYellowYearsForDisplay(yuYearlyList).map(yc => {
              const yYear = String(yc.year || '').trim();
              const yDep = Number(yc.deposit || 0);
              const yDeductible = yc.is_deductible !== false && String(yc.is_deductible) !== 'false';
              const yTarget = yDeductible ? Math.min(yDep, limit) : 0;
              const ySaved = yDeductible ? Math.floor(yTarget * (rate / 100)) : 0;
              if (yDeductible) yuCumulativeSaved += ySaved;

              return insuranceView.umbrellaYearRow({ yYear, yDep, yDeductible, ySaved });
            }).join('');

            yuYearlyRowsHtml = `
          <div class="insurance-yearly-history" style="margin-top:10px;padding:8px 10px;border:1px solid rgba(234,179,8,0.3);border-radius:6px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:11.5px;">
              <span style="font-weight:700;color:#facc15;">📅 연도별 소득공제 이력</span>
              <span style="font-weight:700;color:#4ade80;font-size:12px;">누적 절세액: ₩${app.number(yuCumulativeSaved, 0)}</span>
            </div>
            ${rows}
          </div>
        `;
          } else {
            yuCumulativeSaved = taxSaved;
          }

          return `
        <div class="saving-interest-box" style="background:rgba(234,179,8,0.08);border-color:rgba(234,179,8,0.35);margin-top:8px;">
          <div class="saving-interest-row">
            <span style="color:#facc15;">연간 소득공제 대상</span>
            <span class="saving-detail-val" style="font-weight:600;">₩${app.number(deduction, 0)} (한도 ₩${app.number(limit, 0)})</span>
          </div>
          <div class="saving-interest-row maturity-row" style="border-top:1px dashed rgba(234,179,8,0.3);padding-top:4px;margin-top:4px;">
            <span style="color:#facc15;">예상 세금 절감(환급)액</span>
            <span style="color:#4ade80;font-size:14px;font-weight:700;">+₩${app.number(taxSaved, 0)} (${rate}%)</span>
          </div>
        </div>
        ${yuYearlyRowsHtml}
      `;
    }

    function renderAssetTaxInformation() {
      const panel=document.getElementById('catPanelTax');if(!panel)return;
      let information=panel.querySelector('#assetTaxInformation');
      if(!information){
        information=document.createElement('div');information.id='assetTaxInformation';
        panel.prepend(information);
      }
      // This renderer owns product information only, not the independent tax tools.
      information.replaceChildren();
      const intro=document.createElement('p');intro.className='dialog-description';
      intro.textContent='소득공제와 세액공제는 서로 다른 제도입니다. 확인된 입력과 기존 계산 화면을 구분하여 확인하세요. 이 화면은 세금을 새로 계산하지 않습니다.';information.append(intro);
      const accounts=(app.rawDashboard?.accounts||[]).filter(item=>app.isTaxAdvantagedAccount(item));
      const insurances=rawInsuranceAccounts.filter(item=>['national_pension','yellow_umbrella','pension','irp'].includes(item.insurance_type));
      [...insurances,...accounts].filter(item=>app.currentOwner==='모두'||(item.owner||'모두')===app.currentOwner).forEach(item=>{
        const card=document.createElement('article');card.className='np-tax-card';
        const title=document.createElement('h3');title.textContent=item.product_name||item.name||'연금 상품';card.append(title);
        const text=document.createElement('p');
        const national=item.insurance_type==='national_pension', umbrella=item.insurance_type==='yellow_umbrella';
        text.textContent=national?'국민연금: 연금보험료 소득공제. 실제 본인 인정액과 해당 연도 과세표준이 필요합니다.':umbrella?'노란우산: 소득공제. 기존 소유자별 공제 한도·세금 계산을 유지합니다.':'연금저축·IRP: 세액공제. 국민연금 소득공제와 합산하지 않습니다. ISA는 별도 비과세·분리과세 제도입니다.';card.append(text);
        if(umbrella){
          const detail=document.createElement("div");detail.innerHTML=umbrellaTaxMarkup(item);card.append(detail);
        }
        if(!national&&!umbrella){
          const note=document.createElement('p');
          note.textContent=`공제 설정: ${item.tax_deductible===false?'비공제':item.tax_deductible===true?'공제 대상 설정':'확인 필요'} · 연간 납입 참고값 ${item.annual_deposit==null?'미확인':app.number(item.annual_deposit,0)+'원'}`;card.append(note);
          (item.yearly_contributions||[]).forEach(row=>{const line=document.createElement('p');line.textContent=`${row.year}년 납부액 ${row.deposit==null?'미확인':app.number(row.deposit,0)+'원'} · ${row.is_deductible===false?'비공제':'개별 인정 한도·신고 자료 확인 필요'}`;card.append(line);});
        }
        if(national){
          const button=document.createElement('button');button.type='button';button.className='button secondary compact';
          button.dataset.nationalAnalysisId=item.id;button.textContent='가입유형·세금·수익 분석';card.append(button);
          (item.national_pension_analysis?.tax_years||[]).forEach(row=>{
            const note=document.createElement('p');note.textContent=`${row.year}년 · 인정 공제액 ${row.allowed_deduction==null?'미확인':app.number(row.allowed_deduction,0)+'원'} · ${row.source==='tax_return'&&row.verified?'신고 자료 확인':'신고 확인 미완료'}`;card.append(note);
          });
        }
        information.append(card);
      });
      if(!information.querySelector('article')){const empty=document.createElement('p');empty.textContent='등록된 연금·공제 상품이 없습니다.';information.append(empty);}
    }

    const history = window.WealthNationalPensionHistoryController.create(app, renderInsuranceWithOwner);
    const { nationalPensionHistoryMarkup, addNationalPensionHistoryRow, openNationalPensionHistory,
      readNationalPensionHistoryRows, hasUnsavedNationalPensionHistory, bindPensionHistory } = history;

    const insuranceView = window.WealthInsuranceView.create({ $: app.$, html: app.html, number: app.number });

    function replaceData(insuranceList) {
      rawInsuranceAccounts = insuranceList || [];
    }

    function renderInsurance(insuranceList, owner = '모두', paint = true) {
      replaceData(insuranceList);
      if (paint) renderInsuranceWithOwner(owner);
    }

    function renderInsuranceWithOwner(owner = '모두') {
      if(app.currentAccountCategory==='tax')renderAssetTaxInformation();
      const o = owner || app.currentOwner || '모두';
      const filtered = window.WealthDashboardOwnerModel.selectOwnedAccounts(rawInsuranceAccounts, o);

      const totalMonthly = filtered.reduce((sum, i) => sum + (Number(i.monthly_premium) || 0), 0);
      const totalPaid = filtered.reduce((sum, i) => sum + (Number(i.total_paid_amount) || 0), 0);
      const totalExpected = filtered.reduce((sum, i) => sum + (Number(i.expected_amount) || 0), 0);

      insuranceView.updateContributionSummary({ totalMonthly, totalPaid, totalExpected });

      const grid = app.$("#insuranceGrid");
      if (!grid) return;

      // 상단 절세 요약 배너 업데이트
      let totalCumulativeYuTaxSaved = 0;
      const yuTaxSaved = filtered.filter(i => (i.insurance_type === 'yellow_umbrella' || (i.product_name || '').includes('노란우산'))).reduce((sum, i) => {
        const monthly = Number(i.monthly_premium) || 0;
        const bracket = i.income_bracket || '40m_to_100m';
        const rate = Number(i.marginal_tax_rate) || 26.4;
        const limits = { under_40m: 5000000, "40m_to_100m": 3000000, over_100m: 2000000 };
        const limit = limits[bracket] || 3000000;
        const deduction = Math.min(monthly * 12, limit);
        const saved = Math.floor(deduction * (rate / 100));

        // 누적 절세액 합산
        const yuList = Array.isArray(i.yearly_contributions) ? i.yearly_contributions : [];
        if (yuList.length > 0) {
          yuList.forEach(y => {
            const isDed = y.is_deductible !== false && String(y.is_deductible) !== 'false';
            if (isDed) {
              totalCumulativeYuTaxSaved += Math.floor(Math.min(Number(y.deposit || 0), limit) * (rate / 100));
            }
          });
        } else {
          totalCumulativeYuTaxSaved += saved;
        }

        return sum + saved;
      }, 0);

      // 증권 계좌 연금/IRP 절세액 합산
      const secAccounts = (app.dashboard?.accounts || []).filter(a => o === '모두' || (a.owner || '모두') === o);
      const pensionTaxBenefits = app.calculateOwnerYearPensionTaxBenefits(secAccounts);
      const pensionTaxSaved = pensionTaxBenefits.current.taxSaved;
      const totalCumulativePensionTaxSaved = pensionTaxBenefits.cumulative.taxSaved;

      const grandTotalTax = yuTaxSaved + pensionTaxSaved;
      const grandCumulativeTax = totalCumulativeYuTaxSaved + totalCumulativePensionTaxSaved;
      insuranceView.updateTaxSummary({ grandTotalTax, grandCumulativeTax });

      // 증권 계좌 연금저축 & IRP 카드 생성
      const secPensionAccounts = (app.dashboard?.accounts || []).filter(a => {
        if (o !== '모두' && (a.owner || '모두') !== o) return false;
        return app.isTaxAdvantagedAccount(a) && app.getTaxCategory(a) !== 'isa';
      });

      const pensionCardsHtml = secPensionAccounts.map(a => {
        const aType = app.getTaxCategory(a);
        const isTaxDeductible = app.isAccountTaxDeductible(a);
        const dep = Number(a.annual_deposit) || 0;
        const rate = a.income_level === 'high' ? 13.2 : 16.5;
        const ownerKey = String(a.owner || '모두');
        const ownerCurrent = pensionTaxBenefits.current.byOwner[ownerKey] || { eligibleContribution: 0, isaDeductionTarget: 0, taxSaved: 0 };
        const ownerCumulative = pensionTaxBenefits.cumulative.byOwner[ownerKey] || { taxSaved: 0 };
        const totalTarget = ownerCurrent.eligibleContribution + ownerCurrent.isaDeductionTarget;
        const refund = ownerCurrent.taxSaved;

        const typeLabel = aType === 'pension_savings' ? '연금저축' : '개인형 IRP';
        const badgeClass = isTaxDeductible ? 'pension' : 'non-deductible';
        const statusLabel = isTaxDeductible ? '세액공제 신청' : '세액공제 제외(비공제)';

        const yearlyContributions = Array.isArray(a.yearly_contributions) ? a.yearly_contributions : [];
        let yearlyHistoryHtml = '';

        if (yearlyContributions.length > 0) {
          const yearlyRows = yearlyContributions.map(yc => {
            const yYear = String(yc.year || '').trim();
            const yDep = Number(yc.deposit || 0);
            const yDeductible = isTaxDeductible && app.isContributionTaxDeductible(yc.is_deductible);
            const ownerYear = pensionTaxBenefits.cumulative.byOwnerYear[`${ownerKey}\u0000${yYear}`] || { taxSaved: 0 };
            const ySaved = yDeductible ? ownerYear.taxSaved : 0;

            return insuranceView.pensionYearRow({ yYear, yDep, yDeductible, ySaved });
          }).join('');

          yearlyHistoryHtml = `
        <div class="insurance-yearly-history" style="margin-top:10px;padding:8px 10px;border:1px solid ${isTaxDeductible ? 'rgba(56,189,248,0.25)' : 'rgba(16,185,129,0.25)'};border-radius:6px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:11.5px;">
            <span style="font-weight:700;color:${isTaxDeductible ? '#38bdf8' : '#34d399'};">📅 연도별 절세 이력</span>
            <span style="font-weight:700;color:#4ade80;font-size:12px;">소유자 합산 누적: ₩${app.number(ownerCumulative.taxSaved, 0)}</span>
          </div>
          ${yearlyRows}
        </div>
      `;
        }

        return insuranceView.pensionCard({ a, isTaxDeductible, badgeClass, typeLabel, statusLabel, dep, rate, totalTarget, ownerCurrent, refund, yearlyHistoryHtml });
      }).join('');

      const insuranceCardsHtml = filtered.map(ins => {
        const typeKey = ins.insurance_type || 'protection';
        const typeLabel = INSURANCE_TYPE_LABELS[typeKey] || '보험/공제';
        const statusKey = ins.payment_status || 'paying';
        const statusLabel = PAYMENT_STATUS_LABELS[statusKey] || '납입중';

        const periodText = typeKey === 'national_pension'
          ? `가입 ${ins.start_date || '미지정'} · 연금개시 예정 ${ins.maturity_date || '미지정'}`
          : (ins.start_date || ins.maturity_date)
          ? `${ins.start_date || '가입'} ~ ${ins.maturity_date || '만기'}`
          : '기간 미지정';

        const isYU = typeKey === 'yellow_umbrella' || (ins.product_name || '').includes('노란우산');
        const yuTaxBox = isYU ? umbrellaTaxMarkup(ins) : '';

        return insuranceView.productCard(insuranceView.productStart({ ins, isYU, typeKey, typeLabel, statusKey, statusLabel, periodText, yuTaxBox }), typeKey === 'national_pension' ? nationalPensionHistoryMarkup(ins) : '', insuranceView.productEnd({ ins, isYU }));
      }).join('');

      const cards = pensionCardsHtml + insuranceCardsHtml;
      if (cards) grid.innerHTML = cards;
      else window.WealthOperationFeedback.renderEmpty(grid, '등록된 보험/연금 상품이 없습니다.', { markState: false });
    }

    function updatePensionPayoutFields() {
      const isPension = app.$("#payoutTypeMonthlyPension")?.checked;
      const lumpSumGroup = app.$("#lumpSumAmountGroup");
      const pensionGroup = app.$("#pensionPayoutGroup");

      if (lumpSumGroup) lumpSumGroup.style.display = isPension ? "none" : "block";
      if (pensionGroup) pensionGroup.style.display = isPension ? "block" : "none";

      if (isPension) {
        const monthly = Number(app.$("#pensionMonthlyPayout")?.value) || 0;
        const years = Number(app.$("#pensionDurationSelect")?.value) || 20;
        const totalMonths = Math.round(years * 12);
        const converted = Math.round(monthly * totalMonths);

        if (app.$("#pensionDurationText")) {
          app.$("#pensionDurationText").textContent = `${years}년 (${totalMonths}개월)`;
        }
        if (app.$("#pensionConvertedTotalText")) {
          app.$("#pensionConvertedTotalText").textContent = `₩${app.number(converted, 0)}`;
        }
        // 일시금 필드에도 동기화하여 안전자산 및 호환성 보장
        if (app.$("#insuranceExpectedAmount")) {
          app.$("#insuranceExpectedAmount").value = converted > 0 ? converted : "";
        }
      }
    }

    let yuCurrentYearlyList = [];

    function renderYuYearlyFormRows(form = document.getElementById("insuranceAccountForm")) {
      const container = form?.querySelector("#yuYearlyList");
      if (!container) return;

      const bracket = form.querySelector("#yuIncomeBracket")?.value || "40m_to_100m";
      const rate = Number(form.querySelector("#yuMarginalRate")?.value) || 26.4;
      const { rows, cumulativeSaved } = window.WealthInsuranceFormModel.yellowYearRows(yuCurrentYearlyList, bracket, rate);
      app.accountYearlyView.renderYellowUmbrella(form, container, [...rows].sort((a,b)=>(Number(b.yr)||0)-(Number(a.yr)||0)), cumulativeSaved);
    }

    function updateYellowUmbrellaFields() {
      const type = app.$("#insuranceTypeSelect")?.value;
      const taxGroup = app.$("#yellowUmbrellaTaxGroup");
      const isYU = type === "yellow_umbrella";
      if (taxGroup) taxGroup.style.display = isYU ? "block" : "none";

      if (isYU) {
        const monthly = Number(app.$("#insuranceAccountForm [name='monthly_premium']")?.value) || 0;
        const bracket = app.$("#yuIncomeBracket")?.value || "40m_to_100m";
        const rate = Number(app.$("#yuMarginalRate")?.value) || 26.4;

        const maxLimit = window.WealthInsuranceFormModel.yellowLimit(bracket);
        const annualPaid = monthly * 12;
        const deduction = Math.min(annualPaid, maxLimit);
        const taxSaved = Math.floor(deduction * (rate / 100));

        if (app.$("#yuDeductionAmountText")) app.$("#yuDeductionAmountText").textContent = `₩${app.number(deduction, 0)} (한도 ₩${app.number(maxLimit, 0)})`;
        if (app.$("#yuTaxSavedText")) app.$("#yuTaxSavedText").textContent = `₩${app.number(taxSaved, 0)} (${rate}%)`;

        const { rows, cumulativeSaved } = window.WealthInsuranceFormModel.yellowYearRows(yuCurrentYearlyList, bracket, rate);
        app.accountYearlyView.updateYellowTotals(app.$("#insuranceAccountForm"), rows, cumulativeSaved);
      }
    }

    function openInsuranceAccountDialog(item = null) {
      const dialog = app.$("#insuranceAccountDialog");
      const form = app.$("#insuranceAccountForm");
      if (!window.WealthDialogShell.prepareForm(dialog, form, item ? item.id : "")) return;
      window.WealthDialogShell.setTitle(app.$("#insuranceAccountDialogTitle"), item ? "보험 / 연금 / 공제 상품 수정" : "보험 / 연금 / 공제 상품 추가");
      if (item) {
        const initial = window.WealthInsuranceFormModel.editValues(item);
        for (const [name, value] of Object.entries(initial.fields)) {
          form.querySelector(`[name='${name}']`).value = value;
        }

        const isMonthlyPension = item.payout_type === "monthly_pension" || (Number(item.monthly_payout) || 0) > 0 || item.insurance_type === "national_pension";
        if (isMonthlyPension) {
          if (app.$("#payoutTypeMonthlyPension")) app.$("#payoutTypeMonthlyPension").checked = true;
          if (app.$("#pensionMonthlyPayout")) app.$("#pensionMonthlyPayout").value = initial.monthlyPayout;
          if (app.$("#pensionDurationSelect")) app.$("#pensionDurationSelect").value = initial.payoutDuration;
        } else {
          if (app.$("#payoutTypeLumpSum")) app.$("#payoutTypeLumpSum").checked = true;
        }

        for (const [name, value] of Object.entries(initial.datesAndMemo)) {
          form.querySelector(`[name='${name}']`).value = value;
        }

        yuCurrentYearlyList = Array.isArray(item.yearly_contributions)
          ? JSON.parse(JSON.stringify(item.yearly_contributions))
          : [];
      } else {
        form.querySelector("[name='owner']").value = app.currentOwner !== "모두" ? app.currentOwner : "모두";
        if (app.$("#payoutTypeLumpSum")) app.$("#payoutTypeLumpSum").checked = true;
        if (app.$("#pensionDurationSelect")) app.$("#pensionDurationSelect").value = "20";
        yuCurrentYearlyList = [];
      }
      updateYellowUmbrellaFields();
      updatePensionPayoutFields();
      renderYuYearlyFormRows(form);
      dialog.querySelector('[data-np-edit-entry]')?.remove();
      if(item?.id&&item.insurance_type==='national_pension'){
        const initial=JSON.stringify([...new FormData(form).entries()]);
        const entry=document.createElement('button');entry.type='button';entry.className='button secondary compact';
        entry.dataset.npEditEntry='';entry.textContent='가입유형·세금·수익 분석 / 자료 가져오기';
        entry.onclick=()=>{
          if(JSON.stringify([...new FormData(form).entries()])!==initial){app.toast('수정 중인 기본 정보를 먼저 저장하거나 취소해 주세요.',true);return;}
          app.closeDialog('insuranceAccountDialog');openNationalPensionHistory(item);
        };
        form.append(entry);
      }
      window.WealthDialogShell.openForm(dialog, element => app.refreshDialogKoreanHints(element));
    }

    function bindForm(bindSecuritiesYearlyForm) {
      const insForm = app.$("#insuranceAccountForm");
      if (insForm) {
        insuranceView.bindFormInputs({ $: app.$, insForm, updateYellowUmbrellaFields, updatePensionPayoutFields });

        insForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(insForm);
          const yu_yearly_contributions = [];
          document.querySelectorAll("#yuYearlyList .yu-yearly-row").forEach(row => {
            const yr = (row.querySelector(".yu-yearly-year")?.value || "").trim();
            const dep = Number(row.querySelector(".yu-yearly-deposit")?.value) || 0;
            const ded = row.querySelector(".yu-yearly-deductible")?.value === "true";
            if (yr) {
              yu_yearly_contributions.push({ year: yr, deposit: dep, is_deductible: ded });
            }
          });

          let contributions = yu_yearly_contributions;
          if (fd.get("insurance_type") === "yellow_umbrella") {
            const rows = [...insForm.querySelectorAll("#yuYearlyList .yu-yearly-row")].map(row => ({
              year: row.querySelector(".yu-yearly-year").value,
              deposit: row.querySelector(".yu-yearly-deposit").value,
              is_deductible: row.querySelector(".yu-yearly-deductible").value === "true",
            }));
            try { contributions = window.WealthInsuranceFormModel.validateYellowYears(rows); }
            catch (error) { app.toast(error.message, true); return; }
          }
          const payload = window.WealthInsuranceFormModel.buildPayload(fd, contributions);

          await window.WealthOperationFeedback.saveJsonForm(app, payload, {
            endpoint: "/api/insurance-accounts",
            dialogId: "insuranceAccountDialog",
            successMessage: "보험/연금/공제 상품이 저장되었습니다.",
            errorFallback: "보험/연금 상품 저장 실패",
          });
        });

        bindSecuritiesYearlyForm();

        // 노란우산공제 연도별 이력 관리 이벤트
        document.getElementById("addYuYearlyBtn")?.addEventListener("click", () => {
          const nextYear = window.WealthInsuranceFormModel.nextYellowYear(yuCurrentYearlyList);
          if (nextYear > 9999) { app.toast('연도를 4자리로 입력해 주세요.', true); return; }
          const idx = yuCurrentYearlyList.push({ year: nextYear, deposit: 2400000, is_deductible: true }) - 1;
          renderYuYearlyFormRows();
          const added=document.querySelector(`.yu-yearly-row[data-index="${idx}"]`);
          added?.scrollIntoView({block:"nearest"});
          added?.querySelector(".yu-yearly-year")?.focus();
        });

        const handleYuYearlyRowChange = (event) => {
          const row = event.target.closest(".yu-yearly-row");
          if (!row) return;
          const record = yuCurrentYearlyList[Number(row.dataset.index)];
          if (!record) return;
          record.year = row.querySelector(".yu-yearly-year").value;
          record.deposit = row.querySelector(".yu-yearly-deposit").value;
          record.is_deductible = row.querySelector(".yu-yearly-deductible").value === "true";
          const form = document.getElementById("insuranceAccountForm");
          const bracket = form.querySelector("#yuIncomeBracket")?.value || "40m_to_100m";
          const rate = Number(form.querySelector("#yuMarginalRate")?.value) || 26.4;
          const { rows, cumulativeSaved } = window.WealthInsuranceFormModel.yellowYearRows(yuCurrentYearlyList, bracket, rate);
          app.accountYearlyView.updateYellowTotals(form, rows, cumulativeSaved);
        };
        document.getElementById("yuYearlyList")?.addEventListener("input", handleYuYearlyRowChange);
        document.getElementById("yuYearlyList")?.addEventListener("change", handleYuYearlyRowChange);

        document.getElementById("yuYearlyList")?.addEventListener("click", (e) => {
          const delBtn = e.target.closest(".yu-yearly-del-btn");
          if (!delBtn) return;
          const idx = Number(delBtn.dataset.index);
          if (!isNaN(idx)) {
            yuCurrentYearlyList.splice(idx, 1);
            renderYuYearlyFormRows();
          }
        });
      }
    }

    function openNationalPensionTool(analysisButton, importButton) {
      const id=analysisButton?.dataset.nationalAnalysisId||importButton.dataset.nationalImportId;
      const item=rawInsuranceAccounts.find(row=>row.id===id&&row.insurance_type==='national_pension');
      if (!item) return;
      openNationalPensionHistory(item, { showImport: Boolean(importButton) });
      if (!importButton) document.getElementById('npAnalysisPanel')?.scrollIntoView({block:'start'});
    }

    function openNationalPensionHistoryFromRow(historyButton) {
      const item = rawInsuranceAccounts.find(item => item.id === historyButton.dataset.nationalHistoryId && item.insurance_type === 'national_pension');
      if (item) openNationalPensionHistory(item);
    }

    function editInsuranceAccount(insEditBtn) {
      const iid = insEditBtn.dataset.insuranceEditId;
      const ins = rawInsuranceAccounts.find(i => i.id === iid);
      if (ins) openInsuranceAccountDialog(ins);
    }

    async function deleteInsuranceAccount(insDelBtn) {
      const iid = insDelBtn.dataset.insuranceDelId;
      await window.WealthOperationFeedback.confirmAndDelete(app, {
        confirmMessage: '이 보험/연금 상품을 삭제하시겠습니까?',
        request: () => app.api(`/api/insurance-accounts/${iid}`, { method: 'DELETE' }),
        successMessage: '보험/연금 상품이 삭제되었습니다.',
      });
    }

    return {
      publicActions: {
        renderAssetTaxInformation,
        nationalPensionHistoryMarkup,
        addNationalPensionHistoryRow,
        openNationalPensionHistory,
        readNationalPensionHistoryRows,
        hasUnsavedNationalPensionHistory,
        renderInsurance,
        renderInsuranceWithOwner,
        updatePensionPayoutFields,
        renderYuYearlyFormRows,
        updateYellowUmbrellaFields,
        openInsuranceAccountDialog,
      },
      actions: {
        bindForm,
        bindPensionHistory,
        openNationalPensionTool,
        openNationalPensionHistoryFromRow,
        editInsuranceAccount,
        deleteInsuranceAccount,
      },
      get rawInsuranceAccounts() { return rawInsuranceAccounts; },
      replaceData,
    };
  }

  window.WealthInsurancePensionFeatureController = { create };
})();
