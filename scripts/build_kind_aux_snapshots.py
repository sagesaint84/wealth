"""Create parsed public KIND snapshots on the owner's PC."""
import argparse
import asyncio
from datetime import date, timedelta
import json
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.etf_kind_distributions import fetch_kind_etf_distribution_events
from app.services.ipo.kind_client import KindClient

SOURCE = "https://kind.krx.co.kr"


def write(path, payload):
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


async def etf_items(codes, day):
    semaphore = asyncio.Semaphore(2)

    async def one(code):
        async with semaphore:
            result = await fetch_kind_etf_distribution_events(code, as_of=day, full_scan=True, use_pc_cache=False)
            if result.get("status") not in {"ok", "no_official_filing", "no_structured_distribution"}:
                return code, None
            return code, {"checked_at": day.isoformat(), "status": result["status"],
                          "events": result["events"], "filing_count": result.get("filing_count", 0)}

    return dict(await asyncio.gather(*(one(code) for code in codes)))


def build(output, codes_file=None, *, phase="morning", day=None):
    day = day or date.today()
    output.mkdir(parents=True, exist_ok=True)
    client = KindClient()
    start = day - timedelta(days=365)
    ipo = client.fetch_pubofr_schedule_items(start.isoformat(), day.isoformat(), use_pc_cache=False)
    if len(ipo) < 10:
        raise ValueError("KIND IPO schedule unexpectedly small")
    write(output / "kind_ipo_schedule.json", {"checked_at": day.isoformat(), "source": SOURCE,
          "from_date": start.isoformat(), "to_date": day.isoformat(), "items": ipo})

    if phase == "morning" and day.weekday() == 0:
        rows = client.fetch_listed_company_master(use_pc_cache=False)
        if len(rows) < 1000:
            raise ValueError("KIND company master unexpectedly small")
        write(output / "kind_corp_master.json", {"checked_at": day.isoformat(), "source": SOURCE,
              "items": rows})

    if phase == "morning" and codes_file and codes_file.exists():
        data = json.loads(codes_file.read_text(encoding="utf-8"))
        selected = sorted({str(code) for code in data.get("codes", [])
                           if re.fullmatch(r"[0-9A-Z]{6}", str(code))})
        offset = ((day.toordinal() - 1) * 100) % len(selected) if selected else 0
        codes = (selected[offset:] + selected[:offset])[:100]
        if codes:
            rows = asyncio.run(etf_items(codes, day))
            good = {code: value for code, value in rows.items() if value is not None}
            if good:
                write(output / "kind_etf_distributions.json", {"checked_at": day.isoformat(),
                      "source": SOURCE, "items": good})
            print(f"ETF KIND: {len(good)}/{len(codes)} codes confirmed")
    print(f"IPO KIND: {len(ipo)} rows")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--codes-file", type=Path)
    parser.add_argument("--phase", choices=["morning", "afternoon"], default="morning")
    args = parser.parse_args()
    build(args.output, args.codes_file, phase=args.phase)
