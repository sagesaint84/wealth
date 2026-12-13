"""Row reading and workbook policy for legacy financial uploads."""

import io
from collections.abc import Iterator
from contextlib import contextmanager, suppress
from typing import Any

import openpyxl
from openpyxl.workbook import Workbook

from app.services.file_import_identity import map_import_columns, read_csv_import_rows


@contextmanager
def open_import_workbook(content: bytes) -> Iterator[Workbook]:
    """Keep the workbook and its input stream open while the caller reads rows."""
    for opts in (
        {"read_only": True, "data_only": True},
        {"read_only": True, "data_only": False},
        {"data_only": True},
        {},
    ):
        with io.BytesIO(content) as stream:
            try:
                workbook = openpyxl.load_workbook(stream, **opts)
            except Exception:
                continue
            if workbook is None:
                break

            try:
                yield workbook
            except BaseException:
                # Preserve the original read error if cleanup also fails.
                with suppress(Exception):
                    workbook.close()
                raise
            else:
                workbook.close()
            return

    raise ValueError("엑셀 파일을 열 수 없습니다. 파일 손상 여부를 확인하세요.")


def read_import_rows(content: bytes, filename: str) -> list[dict[str, Any]] | None:
    """Only a sheet without even a header skips the record lookup entirely."""
    if filename.lower().endswith(".xlsx"):
        with open_import_workbook(content) as wb:
            ws = wb.active
            all_rows = list(ws.iter_rows(values_only=True))
            if not all_rows:
                return None

            return map_import_columns(all_rows[0], (raw for raw in all_rows[1:] if any(raw)))
    return read_csv_import_rows(content)
