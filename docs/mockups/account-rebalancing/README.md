# 계좌 리밸런싱 PNG 목업

## 최신 단일 화면

실제 구현의 `WealthRebalancingView`와 공통 글꼴·아이콘·입력·표 스타일을 재사용했다. 계산 결과는 목업용 합성 값이며 계산 엔진 테스트 통과 증거가 아니다. 모드 선택 없이 매수만 가능한 안과 매도·매수가 필요한 안을 표시한다.

| PNG | 추가 납입액 | 조정 수량 |
| --- | --- | --- |
| [unified-no-deposit.png](unified-no-deposit.png) | 0원 | 1번 10주 매도, 2번 10주 매수 |
| [unified-deposit-with-sales.png](unified-deposit-with-sales.png) | 100,000원 | 1번 4주 매도, 2번 14주 매수 |
| [unified-buy-only.png](unified-buy-only.png) | 200,000원 | 1번 2주 매수, 2번 18주 매수 |

각 시나리오는 주당 10,000원, 현재 70주/30주, 목표 60:40, 비용 0원 예시다. 원본은 [unified-preview.html](unified-preview.html)이며 `?deposit=0`, `100000`, `200000`으로 전환한다. 구현·제한·최종 검증은 [구현 기록](../../ACCOUNT_REBALANCING_IMPLEMENTATION.md)을 따른다.

[750px 모바일/펼친 화면 PNG](unified-mobile.png)도 보관한다. PC는 1440px이며, 실제 앱의 412px·750px·1280px 동작은 사용자 실행 Chrome 회귀 테스트의 별도 확인 대상이다.

## 이전 두 모드 시안 이력

주식 투자 안에 새 `리밸런싱` 탭을 추가하는 안이다. Pretendard와 기존 Tossface 공통 아이콘 파일을 재사용한 독립 HTML을 Chrome에서 1440×1440 PNG로 렌더링했다. 앱에 탭을 추가하거나 API·보유종목·주문을 변경하지 않았다. 모든 금액은 합성 예시이며 비용 0, 주문 단위 1주다.

| 파일 | 시나리오 | 결과 |
| --- | --- | --- |
| [sell-buy.png](sell-buy.png) | 현재 70:30, 목표 60:40, 추가금 0 | 1번 10주 매도, 2번 10주 매수. 이후 60주/40주 |
| [deposit-buy-only.png](deposit-buy-only.png) | 동일 잔고/목표, 추가 납입 200,000원 | 1번 2주/2번 18주 매수. 이후 72주/48주 |

종목별 가격 10,000원, 현재 1번 70주·2번 30주, 총평가 1,000,000원이다. 두 결과 모두 목표 60:40, 잔여 현금 0이다. 매도대금 사용 가능/납입 완료는 실제 조회가 아닌 예시 가정임을 표시했다.

원본은 [rebalancing-preview.html](rebalancing-preview.html)이며 `?mode=trade`/`?mode=deposit`으로 전환한다. 계산·목표 저장·계좌 선택은 실제 동작하지 않는 화면 시안이다. 이번 작업에서는 디자인 PNG 생성·잘림 확인만 수행했으며 금융 회귀·CI·이미지 빌드는 실행하지 않았다.
