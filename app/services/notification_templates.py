"""Editable notification templates. Values are plain text with named placeholders."""
from html import escape
from string import Formatter

# Samples are synthetic and are never used to generate real notifications.
CATALOG = {
    "ipo_sub_tomorrow": ("공모주 내일 청약 시작", "📅 [공모주 내일 청약 시작] {name}\n• 청약일: {start} ~ {end}\n• 확정공모가: {price}\n• 주관사: {managers}{score_line}"),
    "ipo_sub_start": ("공모주 오늘 청약 시작", "🔔 [공모주 오늘 청약 1일차] {name}\n• 청약일: {start} ~ {end}\n• 확정공모가: {price}\n• 주관사: {managers}{score_line}"),
    "ipo_sub_end": ("공모주 청약 마감", "⏰ [공모주 오늘 청약 마감!] {name}\n• 마감시간 확인 필수 (보통 16:00)\n• 확정공모가: {price}\n• 주관사: {managers}\n{family_status}"),
    "ipo_listing_tomorrow": ("공모주 내일 상장", "🚀 [공모주 내일 상장] {name}\n• 상장일: {listing}\n• 공모가: {price}\n• 주관사: {managers}"),
    "ipo_listing_today": ("공모주 오늘 상장", "🎉 [공모주 오늘 상장!] {name}\n• 상장일: {listing}\n• 공모가: {price}\n• 장 시작 전 호가 확인 및 매도 준비"),
    "ipo_score": ("공모주 점수 변경", "📊 [공모주 Score {action}] {name}\n• 평가 등급: {grade}등급 ({score}점)\n• 확정공모가: {price}\n• 청약일: {start} ~ {end}"),
    "ipo_schedule": ("공모주 일정·가격 변경", "📢 [공모주 {label} 변동 알림] {name}\n• 변동 항목: {label}\n• 기존값: {old}\n• 신규값: {new}"),
    "ipo_subscription_reminder": ("공모주 미청약 알림", "📌 공모주 {phase} — {slot}\n{name}\n• 청약: {start} ~ {end}\n• 주관사: {managers}\n⚠️ 아직 신청하지 않음: {missing}\n{guidance}"),
    "ipo_listing_reminder": ("공모주 상장일 확인", "{title}\n{name}\n• 상장일: {listing}\n• 공모가: {price}\n• 주관사: {managers}\n\n{owners}\n\n{guidance}"),
    "ipo_application_confirmed": ("공모주 청약 완료 확인", "✅ 공모주 청약 확인\n{name}\n• 신청자: {owner}\n• 청약 완료로 기록했습니다."),
    "daily_close": ("일일 마감", "{body}"),
    "dividend_confirmed": ("배당 예상 반영", "{name} ({code}) 공식 배당/분배금 근거가 예상금액에 반영됐습니다.\n현재 보유수량 기준 예상: {amount}\n{payment_line}\n현재 보유수량 기준 계산이며 배당 권리 확정 의미는 아닙니다."),
    "dividend_disclosure": ("배당 공시 확인", "{name} ({code})의 최근 배당결정 공시가 확인됐습니다.\n공시 존재 확인과 미래 확정금액 반영은 별개입니다."),
    "financial_watch": ("금융소득 주의", "{owner} 예상 금융소득이 주의 기준 {threshold}에 도달했습니다.\n예상 금융소득: {projected}\n종합과세 기준까지 남은 금액: {remaining}\n개인별 자산관리 참고용입니다."),
    "financial_reached": ("금융소득 기준 도달", "{owner} 예상 금융소득이 {threshold} 기준에 도달했습니다.\n예상 금융소득: {projected}\n남은 금액: {remaining}\n개인별 자산관리 참고용입니다."),
    "financial_exceeded": ("금융소득 기준 초과", "{owner} 예상 금융소득이 {threshold} 기준을 초과했습니다.\n예상 금융소득: {projected}\n남은 금액: {remaining}\n개인별 자산관리 참고용입니다."),
}
SAMPLES = {
    "name": "예시기업", "start": "2026-10-26", "end": "2026-10-27",
    "price": "12,000원", "managers": "예시증권", "listing": "2026-11-05",
    "score_line": "\n• Wealth Score: 85점 (A등급)", "family_status": "✅ 가족 전원 신청 완료: 예시",
    "action": "산정 완료", "grade": "A", "score": "85", "label": "청약시작일",
    "old": "2026-10-25", "new": "2026-10-26", "phase": "청약 1일차",
    "slot": "09:00", "missing": "예시", "guidance": "일정을 확인하세요.",
    "title": "🚀 공모주 오늘 상장", "owners": "예시 · 배정 10주", "owner": "예시",
    "body": "Wealth 일일 마감\n순자산: 120,000,000원\n주식 기록: 저장 완료\n순자산 기록: 저장 완료",
    "code": "000000", "amount": "125,000원", "payment_line": "지급예정일: 2026-11-20",
    "threshold": "20,000,000원", "projected": "20,100,000원", "remaining": "0원",
}
FORMATTER = Formatter()


def fields_for(key):
    return {name for _, name, _, _ in FORMATTER.parse(CATALOG[key][1]) if name}


def validate_templates(values):
    if not isinstance(values, dict) or set(values) != set(CATALOG):
        raise ValueError("INVALID_NOTIFICATION_TEMPLATES")
    for key, value in values.items():
        if not isinstance(value, str) or len(value) > 2000 or "\x00" in value:
            raise ValueError("INVALID_NOTIFICATION_TEMPLATE")
        try:
            for _, name, spec, conversion in FORMATTER.parse(value):
                if name is not None and (name not in fields_for(key) or spec or conversion):
                    raise ValueError("INVALID_NOTIFICATION_TEMPLATE_FIELD")
        except (ValueError, KeyError) as exc:
            raise ValueError("INVALID_NOTIFICATION_TEMPLATE_FIELD") from exc
        if value and not value.strip():
            raise ValueError("INVALID_NOTIFICATION_TEMPLATE")
        if value and fields_for(key) == {"body"} and "{body}" not in value:
            raise ValueError("NOTIFICATION_BODY_REQUIRED")


def catalog_for_ui():
    return {key: {"label": label, "template": template,
                  "samples": {name: SAMPLES.get(name, "") for name in sorted(fields_for(key))}}
            for key, (label, template) in CATALOG.items()}


def render_template(key, values, overrides, *, html=False):
    template = (overrides or {}).get(key)
    if not template or key not in CATALOG:
        return None
    result = []
    for literal, name, spec, conversion in FORMATTER.parse(template):
        result.append(escape(literal) if html else literal)
        if name is not None:
            if name not in fields_for(key) or spec or conversion:
                return None
            value = str(values.get(name, ""))
            # The generated body may contain trusted transport formatting.
            result.append(value if name == "body" or not html else escape(value))
    return "".join(result)


def render_ipo_override(username, key, values, original):
    if not username:
        return original
    try:
        from app.services.settings import get_effective_settings
        overrides = get_effective_settings(username, include_automation_status=False)["automation"]["notification_templates"]
        rendered = render_template(key, values, overrides, html=True)
        return original if rendered is None else rendered
    except Exception:
        return original
