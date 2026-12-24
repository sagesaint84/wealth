"""Check public-data rights schedules without printing the service key."""
import argparse
import getpass
import json
import os
from datetime import datetime
from urllib.parse import unquote
from zoneinfo import ZoneInfo

import httpx

URL = "https://apis.data.go.kr/1160100/GetStocRighScheService_V2/getRighExerReasSche_V2"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--date", default=datetime.now(ZoneInfo("Asia/Seoul")).strftime("%Y%m%d"))
    parser.add_argument("--name", action="append", help="Issuer name; repeat to check multiple issuers")
    args = parser.parse_args()
    if len(args.date) != 8 or not args.date.isdigit():
        parser.error("--date must be YYYYMMDD")
    key = os.environ.get("DATA_GO_KR_SERVICE_KEY") or getpass.getpass("공공데이터포털 인증키: ")
    if not key:
        parser.error("인증키가 필요합니다")
    # httpx encodes query parameters, so normalize an already URL-encoded key.
    key = unquote(key.strip())
    with httpx.Client(timeout=20, follow_redirects=False) as client:
        for name in args.name or ["삼성전자", "SK하이닉스", "KODEX 200", "KODEX 미국나스닥100"]:
            try:
                response = client.get(URL, params={
                    "serviceKey": key, "resultType": "json", "basDt": args.date,
                    "stckIssuCmpyNm": name, "numOfRows": "100", "pageNo": "1",
                })
                if response.status_code != 200:
                    print(name, "HTTP", response.status_code)
                    continue
                try:
                    payload = response.json()
                except ValueError:
                    print(name, "JSON 응답 아님")
                    continue
                result = payload.get("response", {}) if isinstance(payload, dict) else {}
                header = result.get("header") or {}
                body = result.get("body") or {}
                if not isinstance(header, dict) or not isinstance(body, dict):
                    print(name, "응답 형식 확인 필요")
                    continue
                code = str(header.get("resultCode", "unknown"))
                if code != "00":
                    print(name, "API 코드:", code if code.isdigit() else "unknown")
                    continue
                items = body.get("items") or {}
                rows = items.get("item", []) if isinstance(items, dict) else []
                if isinstance(rows, dict):
                    rows = [rows]
                print(name, "전체 건수:", body.get("totalCount"), "첫 페이지:", len(rows))
                for row in rows[:3]:
                    if isinstance(row, dict):
                        safe = {k: v for k, v in row.items() if isinstance(v, (str, int, float)) and "key" not in k.lower()}
                        print(" ", json.dumps(safe, ensure_ascii=False))
            except httpx.HTTPError as exc:
                # Exception messages can contain the URL and credential.
                print(name, "네트워크 오류:", type(exc).__name__)


if __name__ == "__main__":
    main()
