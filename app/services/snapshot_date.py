"""One calendar date for all financial snapshots, independent of server timezone."""
from datetime import datetime, timedelta, timezone


KST = timezone(timedelta(hours=9))


def snapshot_moment(as_of: datetime | None = None) -> datetime:
    moment = as_of or datetime.now(KST)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=KST)
    return moment.astimezone(KST)


def snapshot_day(as_of: datetime | None = None) -> str:
    return snapshot_moment(as_of).date().isoformat()
