from datetime import date, datetime, timezone

from app.services.market_date_range import range_stat


class ChartResponse:
    status_code = 200

    def __init__(self, days, closes):
        self.days = days
        self.closes = closes

    def json(self):
        stamps = [int(datetime.fromisoformat(day).replace(tzinfo=timezone.utc).timestamp())
                  for day in self.days]
        return {"chart": {"result": [{"timestamp": stamps,
                "indicators": {"quote": [{"close": self.closes}]}}]}}


def test_range_stat_uses_inclusive_dates_and_sorted_valid_closes():
    response = ChartResponse(
        ["2026-12-04", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05"],
        [120, 50, 100, None, 150],
    )
    assert range_stat(response, date(2026, 12, 2), date(2026, 12, 4)) == {
        "price": 120, "change": 20, "change_rate": 20, "series": [100, 120],
    }


def test_range_stat_ignores_invalid_values_and_failed_responses():
    day = date(2026, 12, 1)
    assert range_stat(TimeoutError(), day, day) is None
    assert range_stat(ChartResponse(["2026-12-01"], [float("inf")]), day, day) is None
    assert range_stat(ChartResponse(["2026-12-01"], [0]), day, day, fx=True) is None
    assert range_stat(ChartResponse(["2026-12-01"], [1350]), day, day, fx=True)["price"] == 1350
