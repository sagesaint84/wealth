"""User-editable startup switches and text around generated notifications."""
from dataclasses import replace
from html import escape

STARTUP_DEFAULTS = {"holdings": False, "trades": False, "realized": False, "income": False,
                    "prices": True, "stock_record": True, "snapshot": True, "focus_refresh": True}
MESSAGE_TYPES = ("daily_close", "ipo", "dividend", "financial_income")
TEXT_DEFAULTS = {key: {"before": "", "after": ""} for key in MESSAGE_TYPES}


def validate_preferences(startup, messages):
    if (not isinstance(startup, dict) or set(startup) != set(STARTUP_DEFAULTS)
            or any(type(value) is not bool for value in startup.values())):
        raise ValueError("INVALID_STARTUP_PREFERENCES")
    if not isinstance(messages, dict) or set(messages) != set(MESSAGE_TYPES):
        raise ValueError("INVALID_NOTIFICATION_TEXT")
    for value in messages.values():
        if (not isinstance(value, dict) or set(value) != {"before", "after"}
                or any(not isinstance(text, str) or len(text) > 500 or "\x00" in text
                       for text in value.values())):
            raise ValueError("INVALID_NOTIFICATION_TEXT")


def message_type(event_type):
    if event_type == "daily_close_summary":
        return "daily_close"
    if event_type in ("ipo_alert", "ipo_application_confirmed"):
        return "ipo"
    if event_type in ("dividend_confirmed_forecast", "dividend_official_disclosure"):
        return "dividend"
    if event_type in ("financial_income_threshold_exceeded", "financial_income_threshold_reached",
                      "financial_income_watch_reached"):
        return "financial_income"
    return None


def apply_notification_text(event, messages):
    kind = message_type(event.event_type)
    if not kind:
        return event
    config = messages.get(kind) or {}
    before, after = config.get("before", "").strip(), config.get("after", "").strip()
    if not before and not after:
        return event
    # User text is plain text even when the generated body uses Telegram HTML.
    if str(event.parse_mode or "").upper() == "HTML":
        before, after = escape(before), escape(after)
    def wrap(body):
        return "\n".join(part for part in (before, body, after) if part)
    metadata = dict(event.metadata)
    if isinstance(metadata.get("kakao_body"), str):
        candidate = wrap(metadata["kakao_body"])
        # Keep the generated summary deliverable within Kakao's text limit.
        from html import unescape
        if len(unescape(candidate)) <= 200:
            metadata["kakao_body"] = candidate
    return replace(event, body=wrap(event.body), metadata=metadata)

def apply_body_template(event, templates):
    from app.services.notification_templates import render_template
    keys = {
        "daily_close_summary": "daily_close",
        "ipo_application_confirmed": "ipo_application_confirmed",
        "dividend_confirmed_forecast": "dividend_confirmed",
        "dividend_official_disclosure": "dividend_disclosure",
        "financial_income_watch_reached": "financial_watch",
        "financial_income_threshold_reached": "financial_reached",
        "financial_income_threshold_exceeded": "financial_exceeded",
    }
    key = keys.get(event.event_type)
    if not key:
        return event
    from app.services.notification_templates import fields_for
    values = {"body": event.body}
    if key == "ipo_application_confirmed":
        values.update(name=event.metadata.get("company_name", ""), owner=event.metadata.get("owner", ""))
    if key in ("dividend_confirmed", "dividend_disclosure"):
        meta = event.metadata
        payment = meta.get("payment_date")
        amount = meta.get("payout_krw")
        values.update(name=meta.get("name") or meta.get("code", ""), code=meta.get("code", ""),
                      amount=f"{amount:,}원" if isinstance(amount, (int, float)) else "",
                      payment_line=f"지급예정일: {payment}" if payment else "")
    if key.startswith("financial_"):
        meta = event.metadata
        def won(field):
            value = meta.get(field)
            return f"{value:,}원" if isinstance(value, (int, float)) else ""
        values.update(owner=meta.get("owner", ""), threshold=won("display_threshold_krw" if "display_threshold_krw" in meta else "threshold_krw"),
                      projected=won("projected_gross_screening_income_krw"), remaining=won("remaining_krw"))
    rendered = render_template(key, values, templates, html=str(event.parse_mode or "").upper() == "HTML")
    if rendered is None:
        return event
    metadata = dict(event.metadata)
    if key == "daily_close" and isinstance(metadata.get("kakao_body"), str):
        compact = render_template(key, {"body": metadata["kakao_body"]}, templates)
        if compact is not None and len(compact) <= 200:
            metadata["kakao_body"] = compact
    return replace(event, body=rendered, metadata=metadata)
