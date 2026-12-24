"""User-scoped credentials for the public-data stock rights schedule API."""
import json
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from app.services.secure_files import atomic_write_private_json
from app.services.user_manager import get_user_data_dir

ENDPOINT = "https://apis.data.go.kr/1160100/GetStocRighScheService_V2/getRighExerReasSche_V2"
BASE = ENDPOINT.rsplit("/", 1)[0]


def credential_path(username):
    return get_user_data_dir(username) / "secrets" / "stock_rights_api.json"


def normalize_endpoint(value):
    if not isinstance(value, str):
        raise ValueError("Endpoint 형식이 올바르지 않습니다.")
    value = value.strip().rstrip("/")
    if value in (BASE, BASE.replace("https:", "http:")):
        return ENDPOINT
    if value in (ENDPOINT, ENDPOINT.replace("https:", "http:")):
        return ENDPOINT
    raise ValueError("주식권리일정정보 공식 Endpoint를 입력하세요.")


def load_credentials(username):
    path = credential_path(username)
    if not path.exists():
        return {"endpoint": ENDPOINT, "service_key": ""}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return {"endpoint": normalize_endpoint(data["endpoint"]), "service_key": data["service_key"]}
    except (ValueError, KeyError, TypeError):
        raise ValueError("저장된 주식권리일정 설정을 읽을 수 없습니다.") from None


def status(username):
    data = load_credentials(username)
    return {"endpoint": data["endpoint"], "configured": bool(data["service_key"])}


def save(username, patch):
    if not isinstance(patch, dict) or set(patch) - {"endpoint", "service_key"}:
        raise ValueError("설정 형식이 올바르지 않습니다.")
    data = load_credentials(username)
    if "endpoint" in patch:
        data["endpoint"] = normalize_endpoint(patch["endpoint"])
    if "service_key" in patch:
        key = patch["service_key"]
        if not isinstance(key, str) or len(key) > 512 or any(ord(c) < 32 for c in key):
            raise ValueError("인증키 형식이 올바르지 않습니다.")
        if key.strip():
            data["service_key"] = key.strip()
    if not data["service_key"]:
        raise ValueError("일반 인증키를 입력하세요.")
    atomic_write_private_json(credential_path(username), data, indent=2)
    return status(username)


def delete(username):
    credential_path(username).unlink(missing_ok=True)


def verify(username):
    data = load_credentials(username)
    if not data["service_key"]:
        return {"valid": False, "message": "인증키가 저장되지 않았습니다."}
    from datetime import datetime
    from zoneinfo import ZoneInfo
    from urllib.parse import unquote
    query = urlencode({"serviceKey": unquote(data["service_key"]), "resultType": "json",
                       "basDt": datetime.now(ZoneInfo("Asia/Seoul")).strftime("%Y%m%d"),
                       "numOfRows": "1", "pageNo": "1"})
    try:
        with urlopen(Request(ENDPOINT + "?" + query, headers={"Accept": "application/json"}), timeout=15) as response:
            payload = json.loads(response.read(1024 * 1024))
        code = str((payload.get("response") or {}).get("header", {}).get("resultCode", ""))
        return {"valid": code in ("00", "000"), "message": "연결이 확인되었습니다." if code in ("00", "000") else "API 응답 코드 확인 필요 (" + (code if code.isdigit() else "형식 오류") + ")"}
    except HTTPError as exc:
        return {"valid": False, "message": f"HTTP {exc.code} 연결 실패"}
    except (URLError, OSError, ValueError, AttributeError, TypeError):
        return {"valid": False, "message": "네트워크 또는 API 응답을 확인하세요."}
