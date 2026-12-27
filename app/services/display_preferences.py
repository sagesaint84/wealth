"""User-scoped display typography, stored alongside visualization preferences."""
from copy import deepcopy

from app.services import portfolio
from app.services.financial_json import financial_rmw

DEFAULT = {
    "title_font": "pretendard", "title_size": "normal", "title_weight": "default",
    "body_font": "pretendard", "body_size": "normal", "body_weight": "default",
    "body_leading": "default", "number_font": "body", "number_size": "inherit",
    "number_weight": "default", "number_tabular": True,
}
FONTS = {"pretendard", "system", "serif"}
SIZES = {"small", "normal", "large", "larger"}
WEIGHTS = {"default", "regular", "medium", "semibold", "bold"}


def validate(value):
    if isinstance(value, dict) and set(value) == {"font", "size"}:
        value = {"title_font": value["font"], "title_size": value["size"],
                 "body_font": value["font"], "body_size": value["size"]}
    if not isinstance(value, dict) or set(value) - set(DEFAULT):
        raise ValueError("화면 디자인 설정 형식이 유효하지 않습니다.")
    if not {"title_font", "title_size", "body_font", "body_size"} <= set(value):
        raise ValueError("화면 디자인 설정이 누락되었습니다.")
    result = {**DEFAULT, **value}
    choices = {
        "title_font": FONTS, "body_font": FONTS,
        "title_size": SIZES, "body_size": SIZES, "number_size": SIZES | {"inherit"},
        "title_weight": WEIGHTS, "body_weight": WEIGHTS, "number_weight": WEIGHTS,
        "body_leading": {"default", "compact", "normal", "relaxed"},
        "number_font": FONTS | {"body", "mono"},
    }
    if (any(not isinstance(result[key], str) or result[key] not in allowed
            for key, allowed in choices.items()) or not isinstance(result["number_tabular"], bool)):
        raise ValueError("글꼴 설정값이 유효하지 않습니다.")
    return result


def read_display(username):
    data = portfolio.read_financial_json(portfolio._get_portfolio_file(username), default=portfolio.EMPTY_PORTFOLIO)
    return validate(data.get("settings", {}).get("display_preferences", DEFAULT))


@financial_rmw("portfolio.json")
def save_display(username, value):
    value = validate(value)
    path = portfolio._get_portfolio_file(username)
    data = deepcopy(portfolio.read_financial_json(path, default=portfolio.EMPTY_PORTFOLIO))
    data.setdefault("settings", {})["display_preferences"] = value
    portfolio.write_financial_json(path, data)
    return value
