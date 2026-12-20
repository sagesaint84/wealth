from __future__ import annotations

import html
from types import ModuleType
from urllib.parse import urlsplit

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse


ACTION_LANDING_HTML = """<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="referrer" content="no-referrer" />
<title>{{page_title}} - Wealth Action</title>
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
         background:radial-gradient(ellipse at 50% 20%, #15102a 0%, #060913 70%); color:#e0e6f5;
         font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; }
  .card { width:100%; max-width:440px; padding:32px 28px; border-radius:16px; box-sizing:border-box;
          background:rgba(14,21,41,0.96); border:1px solid #3d2c73;
          box-shadow:0 20px 50px rgba(0,0,0,0.7), 0 0 0 1px rgba(157,123,255,0.2); backdrop-filter:blur(10px); }
  .brand-wrap { display:flex; align-items:center; gap:12px; margin-bottom:20px; }
  .brand-icon { width:36px; height:36px; border-radius:10px; background:linear-gradient(135deg,#9d7bff,#5d3ad4);
                display:flex; align-items:center; justify-content:center; font-weight:800; font-size:18px; color:#fff; }
  h1 { font-size:20px; font-weight:800; margin:0; color:#f3f5ff; }
  .desc { font-size:14px; color:#91a0c1; line-height:1.5; margin:0 0 20px; }
  .info-box { background:#080e1e; border:1px solid #222d48; border-radius:10px; padding:16px; margin-bottom:24px; }
  .info-row { display:flex; justify-content:space-between; margin-bottom:8px; font-size:13.5px; }
  .info-row:last-child { margin-bottom:0; }
  .info-label { color:#7e8ea8; }
  .info-value { color:#f3f5ff; font-weight:600; }
  .status-badge { display:inline-block; padding:3px 8px; border-radius:6px; font-size:12px; font-weight:700; }
  .badge-pending { background:rgba(157,123,255,0.18); color:#c4b5fd; border:1px solid rgba(157,123,255,0.3); }
  .badge-done { background:rgba(34,197,94,0.18); color:#86efac; border:1px solid rgba(34,197,94,0.3); }
  .badge-error { background:rgba(239,68,68,0.18); color:#fca5a5; border:1px solid rgba(239,68,68,0.3); }
  button { width:100%; padding:13px; border:none; border-radius:10px;
           background:linear-gradient(135deg,#8e70fa,#5d3ad4); color:white; font-size:15px; font-weight:700; cursor:pointer;
           box-shadow:0 6px 18px rgba(93,58,212,0.4); transition:.18s; }
  button:hover { filter:brightness(1.12); transform:translateY(-1px); }
  .back-link { display:block; text-align:center; margin-top:16px; font-size:13px; color:#91a0c1; text-decoration:none; }
  .back-link:hover { color:#c4b5fd; }
</style>
</head>
<body>
  <div class="card">
    <div class="brand-wrap">
      <div class="brand-icon">W</div>
      <h1>{{header_title}}</h1>
    </div>
    <p class="desc">{{description}}</p>
    <div class="info-box">
      {{info_rows}}
    </div>
    {{action_content}}
    <a href="/dashboard" class="back-link">대시보드로 돌아가기</a>
  </div>
</body>
</html>"""


def _render_action_card(
    *,
    page_title: str,
    header_title: str,
    description: str,
    info_dict: dict[str, str],
    action_content: str,
    status_code: int = 200,
) -> HTMLResponse:
    info_rows = ""
    for k, v in info_dict.items():
        info_rows += f'<div class="info-row"><span class="info-label">{html.escape(k)}</span><span class="info-value">{html.escape(v)}</span></div>'
    rendered = (
        ACTION_LANDING_HTML
        .replace("{{page_title}}", html.escape(page_title))
        .replace("{{header_title}}", html.escape(header_title))
        .replace("{{description}}", html.escape(description))
        .replace("{{info_rows}}", info_rows)
        .replace("{{action_content}}", action_content)
    )
    return HTMLResponse(
        content=rendered,
        status_code=status_code,
        headers={"Referrer-Policy": "no-referrer"},
    )


def _validate_same_origin_request(request: Request) -> bool:
    """Strict same-origin CSRF validation against configured public_base_url.

    Checks Origin (or Referer as fallback). Both must match configured public_base_url origin.
    Missing Origin AND missing Referer fails closed (returns False).
    """
    from app.services.system_settings import get_effective_system_settings
    settings = get_effective_system_settings()
    base_url = settings.get("public_base_url")
    if not base_url:
        return False

    try:
        base_parts = urlsplit(base_url)
        expected_scheme = base_parts.scheme
        expected_netloc = base_parts.netloc
    except Exception:
        return False

    origin = request.headers.get("origin")
    referer = request.headers.get("referer")

    if origin:
        try:
            o_parts = urlsplit(origin)
            return o_parts.scheme == expected_scheme and o_parts.netloc == expected_netloc
        except Exception:
            return False

    if referer:
        try:
            r_parts = urlsplit(referer)
            return r_parts.scheme == expected_scheme and r_parts.netloc == expected_netloc
        except Exception:
            return False

    return False


def _fmt_qty(n: object) -> str:
    try:
        return f"{int(n):,}주"
    except Exception:
        return "-"


def _fmt_krw(n: object) -> str:
    try:
        v = int(float(str(n)))
        sign = "+" if v > 0 else ""
        return f"{sign}{v:,}원"
    except Exception:
        return "-"
