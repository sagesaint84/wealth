"""User-editable startup switches and text around generated notifications."""
from dataclasses import replace
from html import escape

STARTUP_DEFAULTS = {"prices": True, "stock_record": True, "snapshot": True, "focus_refresh": True}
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
