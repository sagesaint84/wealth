"""Strict, non-secret per-user notification and automation settings (D1)."""
from __future__ import annotations
import copy, hashlib, json, os, re, threading
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any
from app.services.user_manager import get_user_data_dir

SETTINGS_VERSION = 1
_TIME = re.compile(r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
_LOCKS: dict[str, threading.Lock] = {}; _LOCKS_GUARD = threading.Lock()
class SettingsError(RuntimeError): pass
class SettingsValidationError(SettingsError): pass

JOURNAL_DEFAULTS = {"enabled": True, "us": "10:00"}


def account_pre_sync_time(close):
    time = close.get("time")
    if close.get("enabled") and isinstance(time, str) and _TIME.fullmatch(time):
        return (datetime.strptime(time, "%H:%M") - timedelta(minutes=10)).strftime("%H:%M")
    return None


def journal_identity(user_id):
    return hashlib.sha256(("journal:" + user_id).encode()).hexdigest()


def journal_schedule(automation, user_id):
    config = automation.get("trade_journal") or {}
    if not config or not isinstance(user_id, str) or not user_id or config.get("subject") != journal_identity(user_id):
        config = JOURNAL_DEFAULTS
    # The domestic slot is read-only, including for older candidates with a stored kr time.
    pre_sync = account_pre_sync_time(automation.get("daily_close") or {})
    return dict(enabled=config["enabled"], us=config["us"],
                kr=pre_sync or "20:50", pre_sync=pre_sync is not None)


def journal_schedule_lock(username):
    return settings_lock(_path(username))


def save_journal_schedule(username, user_id, values):
    # Accept the previous candidate's kr input for compatibility, but never schedule from it.
    if set(values) - {"kr"} != set(JOURNAL_DEFAULTS):
        raise SettingsValidationError("INVALID_JOURNAL_SETTINGS")
    path = _path(username)
    with settings_lock(path):
        current = load_stored_settings(username, path=path) or default_settings()
        current["automation"]["trade_journal"] = dict(
            enabled=values["enabled"], us=values["us"], subject=journal_identity(user_id)
        )
        _save(_validate(current), path)


def _base_settings() -> dict[str, Any]:
    return {"version": 1, "telegram": {"enabled": False, "chat_id": None, "allowed_user_id": None, "allowed_chat_id": None}, "discord": {"enabled": True}, "kakao": {"enabled": True}, "automation": {"timezone": "Asia/Seoul", "ipo_refresh_morning": {"enabled": True, "time": "07:30"}, "ipo_reminders": {"enabled": True, "times": ["09:00", "12:00", "15:00"]}, "ipo_listing_reminders": {"enabled": True, "times": ["08:50", "14:50"]}, "ipo_refresh_evening": {"enabled": True, "time": "18:30"}, "daily_close": {"enabled": True, "time": "21:00"}, "dividend_intelligence_alerts": {"enabled": False}}, "toss_wts": {"session_check_enabled": False}}

def time_to_slot_id(value: str) -> str:
    if not _TIME.fullmatch(value): raise SettingsValidationError("INVALID_TIME")
    return value.replace(":", "")

def _path(username: str) -> Path:
    if not isinstance(username, str) or not username.strip() or any(x in username for x in ("/", "\\", "..")) or Path(username).is_absolute(): raise SettingsValidationError("INVALID_USERNAME")
    return get_user_data_dir(username) / "settings.json"

@contextmanager
def settings_lock(path: Path):
    with _LOCKS_GUARD: lock = _LOCKS.setdefault(str(path.resolve()), threading.Lock())
    if not lock.acquire(blocking=False): raise SettingsError("SETTINGS_ALREADY_RUNNING")
    handle=None
    try:
        lock_path=path.with_suffix(".lock"); lock_path.parent.mkdir(parents=True,exist_ok=True); handle=open(lock_path,"a+b")
        try:
            if os.name=="nt":
                import msvcrt
                if lock_path.stat().st_size==0: handle.write(b"0");handle.flush()
                handle.seek(0);msvcrt.locking(handle.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl; fcntl.flock(handle.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        except OSError as exc: raise SettingsError("SETTINGS_ALREADY_RUNNING") from exc
        yield
    finally:
        try:
            if handle:
                handle.seek(0)
                if os.name=="nt":
                    import msvcrt;msvcrt.locking(handle.fileno(),msvcrt.LK_UNLCK,1)
                else:
                    import fcntl;fcntl.flock(handle.fileno(),fcntl.LOCK_UN)
                handle.close()
        except OSError: pass
        lock.release()

def _merge(base: dict, patch: dict) -> dict:
    out=copy.deepcopy(base)
    for key,value in patch.items(): out[key]=_merge(out[key],value) if isinstance(value,dict) and isinstance(out.get(key),dict) else copy.deepcopy(value)
    return out

def default_settings() -> dict[str, Any]:
    from app.services.automation_preferences import STARTUP_DEFAULTS, TEXT_DEFAULTS
    from app.services.holding_signals import signal_defaults
    doc = _base_settings()
    doc["automation"]["holding_signals"] = signal_defaults()
    doc["automation"]["startup_refresh"] = copy.deepcopy(STARTUP_DEFAULTS)
    doc["automation"]["notification_text"] = copy.deepcopy(TEXT_DEFAULTS)
    from app.services.notification_templates import CATALOG
    doc["automation"]["notification_templates"] = {key: "" for key in CATALOG}
    return doc


def _validate(doc: Any) -> dict:
    # Additive version-1 sections are normalized from safe defaults so legacy
    # persisted settings remain valid as features are introduced.
    if not isinstance(doc,dict) or set(doc) - {"version","telegram","discord","kakao","automation","toss_wts"} or not {"version","telegram","automation"}.issubset(doc) or doc["version"]!=1: raise SettingsValidationError("INVALID_SETTINGS")
    automation = doc.get("automation") if isinstance(doc, dict) else None
    # Older startup settings used one switch for both kinds of records.
    if isinstance(automation, dict) and isinstance(automation.get("startup_refresh"), dict):
        startup = automation["startup_refresh"]
        if "stock_record" not in startup and "snapshot" in startup:
            doc = copy.deepcopy(doc)
            doc["automation"]["startup_refresh"]["stock_record"] = startup["snapshot"]
    doc = _merge(default_settings(), doc)
    t,d,k,a=doc["telegram"],doc["discord"],doc["kakao"],doc["automation"]
    if not isinstance(t,dict) or set(t)!={"enabled","chat_id","allowed_user_id","allowed_chat_id"}: raise SettingsValidationError("INVALID_TELEGRAM_SETTINGS")
    if type(t["enabled"]) is not bool or any(v is not None and (type(v) is not int) for k,v in t.items() if k!="enabled"): raise SettingsValidationError("INVALID_TELEGRAM_ID")
    if not isinstance(d,dict) or set(d)!={"enabled"} or type(d["enabled"]) is not bool: raise SettingsValidationError("INVALID_DISCORD_SETTINGS")
    if not isinstance(k,dict) or set(k)!={"enabled"} or type(k["enabled"]) is not bool: raise SettingsValidationError("INVALID_KAKAO_SETTINGS")
    if not isinstance(a,dict) or set(a) - {"trade_journal","startup_refresh","notification_text","notification_templates","holding_signals"} != {"timezone","ipo_refresh_morning","ipo_reminders","ipo_listing_reminders","ipo_refresh_evening","daily_close","dividend_intelligence_alerts"} or a["timezone"]!="Asia/Seoul": raise SettingsValidationError("INVALID_AUTOMATION_SETTINGS")
    from app.services.automation_preferences import validate_preferences
    try:
        from app.services.holding_signals import validate_signal_settings
        validate_signal_settings(a["holding_signals"])
        validate_preferences(a["startup_refresh"], a["notification_text"])
        from app.services.notification_templates import validate_templates
        validate_templates(a["notification_templates"])
    except ValueError as exc:
        raise SettingsValidationError(str(exc)) from exc
    if "trade_journal" in a:
        j = a["trade_journal"]
        if (not isinstance(j, dict) or set(j) - {"kr"} != set(JOURNAL_DEFAULTS) | {"subject"}
                or type(j["enabled"]) is not bool or not isinstance(j["subject"], str)
                or not re.fullmatch("[a-f0-9]{64}", j["subject"])
                or any(not isinstance(j[k], str) or not _TIME.fullmatch(j[k]) for k in ("kr", "us") if k in j)):
            raise SettingsValidationError("INVALID_JOURNAL_SETTINGS")
    for name in ("ipo_refresh_morning","ipo_refresh_evening","daily_close"):
        x=a[name]
        if not isinstance(x,dict) or set(x)!={"enabled","time"} or type(x["enabled"]) is not bool or not isinstance(x["time"],str) or not _TIME.fullmatch(x["time"]): raise SettingsValidationError("INVALID_TIME")
    for reminder_name in ("ipo_reminders", "ipo_listing_reminders"):
        r=a[reminder_name]
        if not isinstance(r,dict) or set(r)!={"enabled","times"} or type(r["enabled"]) is not bool or not isinstance(r["times"],list) or not r["times"] or any(not isinstance(x,str) or not _TIME.fullmatch(x) for x in r["times"]) or len(set(r["times"]))!=len(r["times"]): raise SettingsValidationError("INVALID_REMINDER_TIMES")
        r["times"].sort()
    intelligence = a["dividend_intelligence_alerts"]
    if not isinstance(intelligence,dict) or set(intelligence)!={"enabled"} or type(intelligence["enabled"]) is not bool: raise SettingsValidationError("INVALID_DIVIDEND_INTELLIGENCE_ALERT_SETTINGS")
    toss = doc["toss_wts"]
    if not isinstance(toss, dict) or set(toss) != {"session_check_enabled"} or type(toss["session_check_enabled"]) is not bool: raise SettingsValidationError("INVALID_TOSS_WTS_SETTINGS")
    return doc

def load_stored_settings(username:str, *, path:Path|None=None)->dict|None:
    path=path or _path(username)
    if not path.exists(): return None
    try: return _validate(json.loads(path.read_text(encoding="utf-8")))
    except (json.JSONDecodeError,UnicodeError,SettingsError) as exc: raise SettingsError("SETTINGS_STATE_INVALID") from exc

def _save(doc:dict,path:Path)->None:
    tmp=path.with_suffix(".tmp")
    try:
        path.parent.mkdir(parents=True,exist_ok=True)
        with open(tmp,"w",encoding="utf-8") as f: json.dump(doc,f,ensure_ascii=False,indent=2,allow_nan=False);f.flush();os.fsync(f.fileno())
        os.replace(tmp,path)
    except Exception: tmp.unlink(missing_ok=True);raise

def _env_id(key:str)->int|None:
    raw=os.getenv(key,"").strip()
    try:return int(raw) if raw else None
    except ValueError:return None

def _normalize_automation_status_for_ui(status: Any) -> Any:
    """Correct presentation-only states without changing persisted settings."""
    if not isinstance(status, dict):
        return status
    jobs = status.get("jobs")
    if not isinstance(jobs, list):
        return status
    for job in jobs:
        if not isinstance(job, dict):
            continue
        if job.get("reason") == "NO_GLOBAL_AUTOMATION_OWNER":
            job["health"] = "unconfigured"
    return status

def get_effective_settings(username:str, *, path:Path|None=None, include_automation_status:bool=True)->dict:
    path=path or _path(username); stored=load_stored_settings(username,path=path); result=_merge(default_settings(),stored or {})
    bound=os.getenv("TELEGRAM_WEALTH_USERNAME","").strip()==username
    sources={}
    if bound:
        for field,key in (("chat_id","TELEGRAM_CHAT_ID"),("allowed_user_id","TELEGRAM_ALLOWED_USER_ID"),("allowed_chat_id","TELEGRAM_ALLOWED_CHAT_ID")):
            if stored is None or stored["telegram"].get(field) is None:
                value=_env_id(key)
                if value is not None: result["telegram"][field]=value;sources[f"telegram.{field}"]="environment"
    result["telegram"].update({"bot_token_configured":bool(os.getenv("TELEGRAM_BOT_TOKEN","").strip()) and bound,"bot_token_source":"environment" if bound and os.getenv("TELEGRAM_BOT_TOKEN","").strip() else "none","webhook_secret_configured":bool(os.getenv("TELEGRAM_WEBHOOK_SECRET","").strip()) and bound,"webhook_secret_source":"environment" if bound and os.getenv("TELEGRAM_WEBHOOK_SECRET","").strip() else "none","sources":sources})
    if include_automation_status:
        try:
            from app.services.automation.status import build_automation_status
            status = build_automation_status(username, settings=result)
            result["automation"]["_status"] = _normalize_automation_status_for_ui(status)
        except Exception:
            result["automation"]["_status"] = {"version": 1, "unavailable": True, "code": "AUTOMATION_STATUS_UNAVAILABLE", "jobs": [], "recent": []}
    return result

def patch_settings(username:str, patch:dict, *, path:Path|None=None)->dict:
    path=path or _path(username)
    if not isinstance(patch,dict) or "version" in patch: raise SettingsValidationError("INVALID_PATCH")
    if isinstance(patch.get("automation"), dict) and "trade_journal" in patch["automation"]:
        raise SettingsValidationError("USE_JOURNAL_SETTINGS")
    with settings_lock(path):
        current=load_stored_settings(username,path=path) or default_settings(); candidate=_validate(_merge(current,patch)); _save(candidate,path)
    return get_effective_settings(username,path=path)
