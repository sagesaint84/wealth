# 문서 상태 점검과 정리 결과

## 문서별 역할

- 루트 README: 사용자 설치/사용 안내와 문서 진입점. 개발 단계 전체를 중복 나열하지 않는다.
- PROJECT_STATE: 현재 main·검증 결과·운영 확인·진행/보류 상태.
- ROADMAP: 우선순위와 보류 범위.
- NEXT_MODULARIZATION_PLAN: 현재 진행 순서와 검증 조건의 진입점. 완료된 단계별 계획은 아카이브에 보존한다.
- CHANGELOG/구현 기록: 실제 통합·릴리스·검증 이력. 완료했다고 삭제하지 않는다.
- 보안·금융·운영 계약: 기능이 완성되어도 계속 참조한다. 문서의 버전별 명령을 무조건 실행하지 않는다.

## 이번 정리

현재 상태/로드맵/다음 계획에 쌓인 이전 실패·대기·미병합 문구는 `archive/planning-history/`에 전체 보존하고 상대 링크를 새 위치 기준으로 조정했다. 현재 파일은 최신 상태와 다음 순서만 남겼다. 초기 설계/당시 검토 문서에는 이력 배너를 붙여 현재 실행 대상과 구분했다. 루트 README에 리밸런싱 사용법과 현재 문서 링크를 추가하고 docs/README에 상태별 진입점을 연결한다.

내용을 확인할 수 없는 문서를 임의 삭제하지 않았다. 기존 경로를 다른 문서·테스트·외부에서 참조할 수 있는 기술 문서는 원래 위치에 남겼다. 이번 점검은 루트 문서의 역할/최신 상태와 하위 문서 목록·링크를 점검한 것이며 모든 과거 금융 계약을 현 코드에 대해 동적으로 재검증한 것은 아니다.

## 실제 진행이 필요한 항목

| 상태 | 항목 | 다음 조치 |
| --- | --- | --- |
| 완료 | PR #491 리밸런싱, PR #492 M115~M129, 관련 사용자 검증/병합 | 구현 기록 보존, 동일 작업 재실행 안 함 |
| 진행 전 | M130~M144 | 사용자 운영 인수 결과 반영, 환율/제약 계약과 선별 모듈화 |
| 사용자 확인 대기 | PR #492 CI·이미지·최신 운영 앱과 실계좌 | 개발 테스트 PASS로 운영 확인을 대신하지 않음 |
| 보류 | OCR 전체 후보·200행 저장 | 재개/대량 저장 변경 시 검증 권장 |
| 보류 | AI 계좌 분석·상담 | 다음 기능으로 임의 구현하지 않음 |
| 별도 범위 | 과거 detached worktree·전체 저장소 테스트·오래된 개별 계약 | 삭제/정상 판정 전에 독립 변경과 현재 계약 확인 |

정리 작업 전 브랜치는 main만 남았다. 이번 정리는 문서-only이며 제품 코드·추가 테스트·CI·이미지 빌드는 실행하지 않았다. 문서 통합은 사용자 승인 범위다.

추가된 [증권 화면 지연 점검](../../SECURITIES_PERFORMANCE_REVIEW.md)은 진행 중 조사 문서다. 아래 문서 목록을 정리한 뒤 추가했으며 실제 성능 측정과 제품 수정은 미완료다.

이후 사용자 요청으로 제품 수정과 M130~M144 데이터·계산·출력 모듈화를 구현했다. [개정 계획](../planning-history/POST_M129_MODULARIZATION_PLAN.md), [구현 기록](MODULARIZATION_130_144_IMPLEMENTATION.md)이 현재 기준이며 동적 검증은 대기다. 원본 계획은 [보존본](../planning-history/POST_M129_MODULARIZATION_PLAN-original.md)과 번호 대응표로 유지한다. 기존 목록은 PR #493 당시 문서 분류 기록이며 이후 추가 문서는 이 항목에서 연결한다.

## 전체 Markdown 목록과 판정

각 항목은 현재 진행 여부를 판단하기 위한 문서 분류다. '단계별 기록'은 모든 테스트/운영 성공을 새로 보장한다는 뜻이 아니다.

| 문서 | 상태 | 유지/후속 조치 |
| --- | --- | --- |
| [ACCOUNT_REBALANCING_IMPLEMENTATION.md](../../ACCOUNT_REBALANCING_IMPLEMENTATION.md) | 통합/적용 결과 | 병합 근거 보존, 운영 확인과 개발 완료를 구분 |
| [ACCOUNT_REBALANCING_PLAN.md](../planning-history/ACCOUNT_REBALANCING_PLAN.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [archive/financial-json-hardening-10-9j.md](../financial-json-hardening-10-9j.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/home-three-tabs-2026-10/HOME_THREE_TABS_DIAGNOSIS.md](../home-three-tabs-2026-10/HOME_THREE_TABS_DIAGNOSIS.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/home-three-tabs-2026-10/HOME_THREE_TABS_VALIDATION.md](../home-three-tabs-2026-10/HOME_THREE_TABS_VALIDATION.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/hotfix-realized-period-invest-tab-state-10-9k.md](../hotfix-realized-period-invest-tab-state-10-9k.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/ipo-alice-index-followup-10-8k.md](../ipo-alice-index-followup-10-8k.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/ipo-interactive-refresh-10-8k.md](../ipo-interactive-refresh-10-8k.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/ledger-single-renderer-audit.md](../ledger-single-renderer-audit.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/linux-branch-install.md](../linux-branch-install.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/MODULARIZATION_PLAN_100_114.md](../MODULARIZATION_PLAN_100_114.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/MODULARIZATION_PLAN_40_54.md](../MODULARIZATION_PLAN_40_54.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/MODULARIZATION_PLAN_55_69.md](../MODULARIZATION_PLAN_55_69.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/MODULARIZATION_PLAN_70_84.md](../MODULARIZATION_PLAN_70_84.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/MODULARIZATION_PLAN_85_99.md](../MODULARIZATION_PLAN_85_99.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/PHASE_10_5D_DIVIDEND_INTELLIGENCE.md](../PHASE_10_5D_DIVIDEND_INTELLIGENCE.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/PHASE_10_5E_DIVIDEND_INTELLIGENCE_DESIGN_HIGH_DIVIDEND.md](../PHASE_10_5E_DIVIDEND_INTELLIGENCE_DESIGN_HIGH_DIVIDEND.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/PHASE_10_5F_DIVIDEND_UX_USD.md](../PHASE_10_5F_DIVIDEND_UX_USD.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/PHASE_10_5G_DIVIDEND_CASHFLOW_GOALS.md](../PHASE_10_5G_DIVIDEND_CASHFLOW_GOALS.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/PHASE_10_5H_MONTHLY_AFTER_TAX_ATTRIBUTION.md](../PHASE_10_5H_MONTHLY_AFTER_TAX_ATTRIBUTION.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/PHASE_10_5I_MONTHLY_ATTRIBUTION_DIAGNOSTICS.md](../PHASE_10_5I_MONTHLY_ATTRIBUTION_DIAGNOSTICS.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/PHASE_10_6A_ACCOUNTINFO_PDF_IMPORT.md](../PHASE_10_6A_ACCOUNTINFO_PDF_IMPORT.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/PHASE_10_6B_ACCOUNT_SECTION_SUMMARY.md](../PHASE_10_6B_ACCOUNT_SECTION_SUMMARY.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/planning-feature-notes.md](../planning-feature-notes.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/planning-history/NEXT_MODULARIZATION_PLAN.md](../planning-history/NEXT_MODULARIZATION_PLAN.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/planning-history/PROJECT_STATE.md](../planning-history/PROJECT_STATE.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/planning-history/ROADMAP.md](../planning-history/ROADMAP.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/roadmap-modularization-2026-11.md](../roadmap-modularization-2026-11.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/startup-render-audit-10-8i.md](../startup-render-audit-10-8i.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [archive/ui-shadow-audit.md](../ui-shadow-audit.md) | 보관 이력 | 현재 실행 지시로 사용하지 않음. 원본 증거 보존 |
| [BRANCH_CLEANUP_CURRENT.md](BRANCH_CLEANUP_CURRENT.md) | 과거 상태 기록 | 현재 기준은 PROJECT_STATE. 이전 대기 문구를 재실행 지시로 해석하지 않음 |
| [CNN_RELAY_V217.md](../../CNN_RELAY_V217.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [HOTFIX_02_SCREEN_REGRESSIONS.md](HOTFIX_02_SCREEN_REGRESSIONS.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [IMPLEMENTATION_REVIEW.md](IMPLEMENTATION_REVIEW.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [kb_generic_normalizer_contract_2026-09.md](../../kb_generic_normalizer_contract_2026-09.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [kb_realized_pnl_contract_2026-09.md](../../kb_realized_pnl_contract_2026-09.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [mockups/account-rebalancing/README.md](../../mockups/account-rebalancing/README.md) | 디자인 증거 | 실제 기능/운영 PASS와 구분하여 유지 |
| [mockups/m115-update-feedback/README.md](../../mockups/m115-update-feedback/README.md) | 디자인 증거 | 실제 기능/운영 PASS와 구분하여 유지 |
| [mockups/m117-rebalancing-polish/README.md](../../mockups/m117-rebalancing-polish/README.md) | 디자인 증거 | 실제 기능/운영 PASS와 구분하여 유지 |
| [modularization/01.md](../../modularization/01.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/02.md](../../modularization/02.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/03.md](../../modularization/03.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/04.md](../../modularization/04.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/05.md](../../modularization/05.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/06.md](../../modularization/06.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/07.md](../../modularization/07.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/08.md](../../modularization/08.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/09.md](../../modularization/09.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/10.md](../../modularization/10.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/100.md](../../modularization/100.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/101.md](../../modularization/101.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/102.md](../../modularization/102.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/103.md](../../modularization/103.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/104.md](../../modularization/104.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/105.md](../../modularization/105.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/106.md](../../modularization/106.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/107.md](../../modularization/107.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/108.md](../../modularization/108.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/109.md](../../modularization/109.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/11.md](../../modularization/11.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/110.md](../../modularization/110.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/111.md](../../modularization/111.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/112.md](../../modularization/112.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/113.md](../../modularization/113.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/114.md](../../modularization/114.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/115.md](../../modularization/115.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/116.md](../../modularization/116.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/117.md](../../modularization/117.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/118.md](../../modularization/118.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/119.md](../../modularization/119.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/12.md](../../modularization/12.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/120.md](../../modularization/120.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/121.md](../../modularization/121.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/122.md](../../modularization/122.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/123.md](../../modularization/123.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/124.md](../../modularization/124.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/125.md](../../modularization/125.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/126.md](../../modularization/126.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/127.md](../../modularization/127.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/128.md](../../modularization/128.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/129.md](../../modularization/129.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/13.md](../../modularization/13.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/14.md](../../modularization/14.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/15.md](../../modularization/15.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/16.md](../../modularization/16.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/17.md](../../modularization/17.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/18.md](../../modularization/18.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/19.md](../../modularization/19.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/20.md](../../modularization/20.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/21.md](../../modularization/21.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/22.md](../../modularization/22.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/23.md](../../modularization/23.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/24.md](../../modularization/24.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/25.md](../../modularization/25.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/26.md](../../modularization/26.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/27.md](../../modularization/27.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/28.md](../../modularization/28.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/29.md](../../modularization/29.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/30.md](../../modularization/30.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/31.md](../../modularization/31.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/32.md](../../modularization/32.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/33.md](../../modularization/33.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/34.md](../../modularization/34.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/35.md](../../modularization/35.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/36.md](../../modularization/36.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/37.md](../../modularization/37.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/38.md](../../modularization/38.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/39.md](../../modularization/39.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/40.md](../../modularization/40.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/41.md](../../modularization/41.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/42.md](../../modularization/42.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/43.md](../../modularization/43.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/44.md](../../modularization/44.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/45.md](../../modularization/45.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/46.md](../../modularization/46.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/47.md](../../modularization/47.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/48.md](../../modularization/48.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/49.md](../../modularization/49.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/50.md](../../modularization/50.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/51.md](../../modularization/51.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/52.md](../../modularization/52.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/53.md](../../modularization/53.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/54.md](../../modularization/54.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/55.md](../../modularization/55.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/56.md](../../modularization/56.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/57.md](../../modularization/57.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/58.md](../../modularization/58.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/59.md](../../modularization/59.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/60.md](../../modularization/60.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/61.md](../../modularization/61.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/62.md](../../modularization/62.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/63.md](../../modularization/63.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/64.md](../../modularization/64.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/65.md](../../modularization/65.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/66.md](../../modularization/66.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/67.md](../../modularization/67.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/68.md](../../modularization/68.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/69.md](../../modularization/69.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/70.md](../../modularization/70.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/71.md](../../modularization/71.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/72.md](../../modularization/72.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/73.md](../../modularization/73.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/74.md](../../modularization/74.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/75.md](../../modularization/75.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/76.md](../../modularization/76.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/77.md](../../modularization/77.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/78.md](../../modularization/78.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/79.md](../../modularization/79.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/80.md](../../modularization/80.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/81.md](../../modularization/81.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/82.md](../../modularization/82.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/83.md](../../modularization/83.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/84.md](../../modularization/84.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/85.md](../../modularization/85.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/86.md](../../modularization/86.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/87.md](../../modularization/87.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/88.md](../../modularization/88.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/89.md](../../modularization/89.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/90.md](../../modularization/90.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/91.md](../../modularization/91.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/92.md](../../modularization/92.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/93.md](../../modularization/93.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/94.md](../../modularization/94.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/95.md](../../modularization/95.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/96.md](../../modularization/96.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/97.md](../../modularization/97.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/98.md](../../modularization/98.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/99.md](../../modularization/99.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [modularization/README.md](../../modularization/README.md) | 단계별 구현/검증 기록 | 당시 제한·실패 기록 보존, 현재 후속은 M130~M144 |
| [MODULARIZATION_115_129_IMPLEMENTATION.md](MODULARIZATION_115_129_IMPLEMENTATION.md) | 통합/적용 결과 | 병합 근거 보존, 운영 확인과 개발 완료를 구분 |
| [national-pension-analysis.md](../../national-pension-analysis.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [national-pension-import.md](../../national-pension-import.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [national-pension-yearly-history.md](../../national-pension-yearly-history.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [NEXT_MODULARIZATION_PLAN.md](../../NEXT_MODULARIZATION_PLAN.md) | 현재 관리 | 현재 상태/계획 변경 시 갱신 |
| [ORACLE_RESIDUAL_IMAGES_ROLLOUT.md](../../ORACLE_RESIDUAL_IMAGES_ROLLOUT.md) | 통합/적용 결과 | 병합 근거 보존, 운영 확인과 개발 완료를 구분 |
| [ORACLE_SINGLE_IMAGE_POLICY.md](../../ORACLE_SINGLE_IMAGE_POLICY.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [ORACLE_UPDATER_PLAN.md](../planning-history/ORACLE_UPDATER_PLAN.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [ORACLE_UPDATER_RELIABILITY_CURRENT.md](../../ORACLE_UPDATER_RELIABILITY_CURRENT.md) | 과거 상태 기록 | 현재 기준은 PROJECT_STATE. 이전 대기 문구를 재실행 지시로 해석하지 않음 |
| [ORACLE_UPDATER_UPGRADE.md](../../ORACLE_UPDATER_UPGRADE.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [POST_M129_MODULARIZATION_PLAN.md](../planning-history/POST_M129_MODULARIZATION_PLAN.md) | 현재 관리 | 현재 상태/계획 변경 시 갱신 |
| [POST_REBALANCING_MODULARIZATION_PLAN.md](../planning-history/POST_REBALANCING_MODULARIZATION_PLAN.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [PR177_RELEASE.md](PR177_RELEASE.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [PROJECT_STATE.md](../../PROJECT_STATE.md) | 현재 관리 | 현재 상태/계획 변경 시 갱신 |
| [README.md](../../README.md) | 현재 관리 | 현재 상태/계획 변경 시 갱신 |
| [README_OPERATIONS_ARCHIVE.md](../../README_OPERATIONS_ARCHIVE.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [RELEASE_BUILD_EFFICIENCY.md](../../RELEASE_BUILD_EFFICIENCY.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [ROADMAP.md](../../ROADMAP.md) | 현재 관리 | 현재 상태/계획 변경 시 갱신 |
| [SECTION_EXPANDED_V216.md](SECTION_EXPANDED_V216.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [SECURITY_AND_CONFIG.md](../../SECURITY_AND_CONFIG.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [shared-color-system.md](../../shared-color-system.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [STALE_ROLLBACK_MAINTENANCE.md](../../STALE_ROLLBACK_MAINTENANCE.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [SYSTEM_UPDATE.md](../../SYSTEM_UPDATE.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [UI_UX_V218.md](UI_UX_V218.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [UI_UX_V219.md](UI_UX_V219.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [UPDATER_PERMISSIONS_V215.md](../../UPDATER_PERMISSIONS_V215.md) | 유효 계약/운영 참고 | 기능 완료와 무관하게 유지. 과거 설치 명령의 버전은 최신 상태와 대조 |
| [v2-ui-cleanup.md](../../v2-ui-cleanup.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [v2-wts-insurance-roi.md](../../v2-wts-insurance-roi.md) | 완료·대체된 설계/검토 이력 | 기존 경로·근거 유지, 현재 실행 계획에서 제외 |
| [validation/v214/README.md](../../validation/v214/README.md) | 현재 관리 | 현재 상태/계획 변경 시 갱신 |
| [validation/v215/README.md](../../validation/v215/README.md) | 현재 관리 | 현재 상태/계획 변경 시 갱신 |

| [DOCUMENT_STATUS.md](../../DOCUMENT_STATUS.md) | 현재 관리 | 문서 분류와 정리 결과 자체 |

## 링크 확인

이번에 변경/추가한 Markdown의 로컬 링크 대상 경로를 검사했다. 보존한 세 이력 문서도 상대 링크의 대상을 유지했다. 과거 운영 README에 남아 있던 루트 기준 상대 경로는 docs 위치에 맞춰 고쳤다. URL 원격 접근과 모든 문서의 앵커 제목까지 검증한 것은 아니다.
