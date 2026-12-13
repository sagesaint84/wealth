"""HTTP handling for realized P&L and dividend file transfers."""
from __future__ import annotations

from collections.abc import Callable
from pathlib import Path

from fastapi import HTTPException, Request, UploadFile
from fastapi.responses import FileResponse


async def import_income_records(
    request: Request,
    file: UploadFile,
    *,
    get_current_username: Callable[[Request], str],
    get_dashboard: Callable[..., dict],
    import_records: Callable[..., list[dict]],
    log_exception: Callable[[str], None],
    record_label: str,
    error_label: str,
) -> dict:
    if not file.filename:
        raise HTTPException(status_code=400, detail="업로드할 파일을 선택하세요.")
    username = get_current_username(request)
    contents = await file.read()
    full = get_dashboard(username=username)
    fx_rate = full.get("fx_rates", {}).get("USD", 1385.0)
    try:
        records = import_records(contents, file.filename, fx_rate=fx_rate, username=username)
        return {
            "message": f"총 {len(records)}건의 {record_label} 내역을 가져왔습니다.",
            "count": len(records),
            "records": records,
        }
    except Exception as e:
        log_exception(f"{error_label} 파일 가져오기 실패")
        raise HTTPException(status_code=400, detail=f"{error_label} 파일 처리 실패: {e}")


def sample_workbook(get_root_dir: Callable[[], Path], filename: str) -> FileResponse:
    p = get_root_dir() / "data" / filename
    if not p.exists():
        p = get_root_dir() / filename
    if not p.exists():
        raise HTTPException(status_code=404, detail=f"{filename} 파일을 찾을 수 없습니다.")
    return FileResponse(
        path=str(p),
        filename=filename,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
