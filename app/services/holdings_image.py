"""Read-only, local OCR preview for brokerage balance screenshots."""
import csv
import io
import os
import re
import subprocess
import tempfile
from difflib import SequenceMatcher
from pathlib import Path

from app.services.document_extraction import DECODE_SLOTS, MAX_BYTES, detect_file


def clean(value):
    return re.sub(r"[^0-9a-z가-힣]", "", str(value).lower())


def parse_tsv(tsv, holdings):
    words = []
    for row in csv.DictReader(io.StringIO(tsv), delimiter="\t"):
        try:
            if row["level"] != "5" or float(row["conf"]) < 0 or not row["text"].strip():
                continue
            x, y, w, h = (int(row[k]) for k in ("left", "top", "width", "height"))
            words.append(dict(text=row["text"].strip(), x=x+w/2, x0=x, x1=x+w, y=y+h/2, h=h))
        except (KeyError, ValueError):
            continue
    if not words:
        return {"rows": [], "warnings": ["사진에서 글자를 읽지 못했습니다."]}
    # Align words by their pixel centers, independent of OCR block segmentation.
    lines = []
    for word in sorted(words, key=lambda w: w["y"]):
        line = next((l for l in reversed(lines[-4:])
                     if abs(l[0]["y"]-word["y"]) <= max(3, min(l[0]["h"], word["h"])*0.80)), None)
        if line is None:
            lines.append([word])
        else:
            line.append(word)
    for line in lines:
        line.sort(key=lambda w: w["x"])
    cash = None
    for line in lines:
        for word in line:
            if "예수금" in clean(word["text"]) and "달러" not in clean(word["text"]):
                amounts = [w for w in line if w["x"] > word["x"] and re.fullmatch(r"\d[\d,]*", w["text"])]
                if len(amounts) == 1:
                    cash = float(amounts[0]["text"].replace(",", ""))
    aliases = {"quantity": ("잔고수량", "보유수량", "보유잔고", "보유량", "전수량", "잔수량", "잔고량"),
               "avg_price": ("매입가", "평균매입가", "매입단가", "평균단가", "평단가"),
               "purchase_amount": ("매입금액",)}
    headers = {}
    header_y = None
    for line in lines:
        groups = []
        for w in line:
            if groups and w["x0"] - groups[-1][-1]["x1"] <= max(8, w["h"]*0.55):
                groups[-1].append(w)
            else:
                groups.append([w])
        def header_matches(group, key, names):
            label = clean("".join(w["text"] for w in group))
            return label in names or (key == "quantity" and label.endswith("수량") and len(label) <= 4
                                      and any(c in label for c in "잔고전"))
        found = {key: next(((g[0]["x0"]+g[-1]["x1"])/2 for g in groups
                           if header_matches(g, key, names)), None)
                 for key, names in aliases.items()}
        if found["quantity"] is not None and found["avg_price"] is not None:
            headers, header_y = {k: v for k, v in found.items() if v is not None}, line[0]["y"]
            break
    if not headers or len(set(headers.values())) != len(headers):
        return {"rows": [], "warnings": ["잔고수량·매입가 열 제목이 보이도록 사진을 올려 주세요."]}
    quantity_x = headers["quantity"]
    # The quantity column can be third or fourth. Estimate the name column
    # from its own header instead of truncating long names at 43% of quantity X.
    name_center = None
    for line in lines:
        if abs(line[0]["y"] - header_y) > 15:
            continue
        for start in range(len(line)):
            for end in range(start + 1, min(start + 5, len(line)) + 1):
                group = line[start:end]
                if clean("".join(w["text"] for w in group)) == "종목명":
                    name_center = (group[0]["x0"] + group[-1]["x1"]) / 2
                    break
            if name_center is not None:
                break
        if name_center is not None:
            break
    name_limit = min(quantity_x * 0.85, name_center * 2 if name_center and name_center >= quantity_x * 0.12 else quantity_x * 0.65)
    result, used = [], set()
    for i, line in enumerate(lines):
        if line[0]["y"] <= header_y:
            continue
        # A balance row often has a second line with valuation and current price.
        # Require a nearby instrument name in the first column so that the
        # second line cannot be interpreted as quantity and average price.
        row_y = sum(w["y"] for w in line) / len(line)
        nearby = [w for ln in lines for w in ln
                  if w["x"] < name_limit and abs(w["y"] - row_y) <= max(32, w["h"] * 1.7)]
        if not any(re.search(r"[가-힣a-zA-Z]", w["text"]) and clean(w["text"]) not in
                   {"etf", "국내", "해외", "현금", "주식"} for w in nearby):
            continue
        values = {}
        for w in line:
            if w["x"] < quantity_x * 0.85 or not re.fullmatch(r"\d[\d,]*(?:\.\d+)?", w["text"]):
                continue
            key = min(headers, key=lambda k: abs(headers[k]-w["x"]))
            # Reject distant columns and duplicate numbers.
            if abs(headers[key]-w["x"]) > max(35, abs(headers["avg_price"]-quantity_x)*0.48):
                continue
            if key in values:
                values[key] = None
            else:
                values[key] = float(w["text"].replace(",", ""))
        if not all(values.get(k) is not None and values[k] > 0 for k in headers):
            continue
        # Names can wrap and OCR can split Korean names into individual words.
        left_limit = name_limit
        candidates = []
        for offset in (0, -18, 18, None):
            name_words = [w for w in nearby if (offset is None or abs(w["y"] - (row_y + offset)) <= 20)
                          and clean(w["text"]) not in {"etf", "국내", "해외", "현금", "주식"}]
            label = clean("".join(w["text"] for w in name_words))
            if not label:
                continue
            for holding in holdings:
                name = clean(holding.get("name", ""))
                code = clean(holding.get("code", ""))
                score = max(SequenceMatcher(None, name, label).ratio() if name else 0,
                            1.0 if code and code in label else 0)
                candidates.append((score, str(holding.get("id", ""))))
        scores = {}
        for score, hid in candidates:
            scores[hid] = max(score, scores.get(hid, 0))
        ranked = sorted(scores.items(), key=lambda p: p[1], reverse=True)
        if not ranked or ranked[0][1] < 0.64 or (len(ranked)>1 and ranked[0][1]-ranked[1][1] < 0.08):
            continue
        hid = ranked[0][0]
        if not hid or hid in used:
            continue
        holding = next(h for h in holdings if str(h.get("id")) == hid)
        if holding.get("currency", "KRW") != "KRW":
            continue
        # Cross-check the total against the displayed whole-won average.
        if "purchase_amount" in headers and abs(values["purchase_amount"] / values["quantity"] - values["avg_price"]) > 2:
            continue
        used.add(hid)
        result.append({"id": hid, "name": holding.get("name"), "purchase_amount": None, **values})
    warnings = ["인식한 값을 원본과 비교해 주세요. 기존 원화 보유종목만 대조합니다."]
    if result and "purchase_amount" not in headers:
        warnings.append("매입금액 열이 없어 수량과 평균 매입가만 반영합니다. 정확한 매입금액은 직접 입력할 수 있습니다.")
    if not result:
        warnings.append("확실히 대조된 종목이 없습니다. 열 제목과 종목명이 보이는 사진을 사용해 주세요.")
    return {"rows": result, "warnings": warnings, "cash_krw": cash}


def preview(data, mime, holdings):
    kind = detect_file(data, mime)
    if kind not in {"png", "jpeg"}:
        raise ValueError("PNG 또는 JPG 사진을 선택해 주세요.")
    if not DECODE_SLOTS.acquire(blocking=False):
        raise ValueError("다른 사진을 분석 중입니다. 잠시 후 다시 시도해 주세요.")
    try:
        from PIL import Image, ImageOps
        with tempfile.TemporaryDirectory(prefix="wealth-holdings-") as folder:
            path = Path(folder) / "input"
            path.write_bytes(data)
            with Image.open(path) as image:
                if image.format not in {"PNG", "JPEG"} or image.width * image.height > 16_000_000 or getattr(image, "n_frames", 1) != 1:
                    raise ValueError("사진 크기 또는 형식을 확인해 주세요.")
                image = ImageOps.exif_transpose(image).convert("RGB")
                image.thumbnail((3200, 3200))
                image.save(Path(folder) / "ocr.png")
            output = subprocess.run(["tesseract", str(Path(folder) / "ocr.png"), "stdout",
                                     "-l", "kor+eng", "--psm", "11", "-c", "tessedit_create_tsv=1", "-c", "tessedit_create_txt=0"],
                                    capture_output=True, timeout=35, check=True,
                                    env={**os.environ, "OMP_THREAD_LIMIT": "1"}).stdout
            if len(output) > 1_000_000:
                raise ValueError("사진 분석 결과가 너무 큽니다.")
            return parse_tsv(output.decode("utf-8"), holdings)
    except (OSError, subprocess.SubprocessError, UnicodeError, Image.DecompressionBombError):
        raise ValueError("사진 분석에 실패했습니다. OCR 설치와 사진 상태를 확인해 주세요.") from None
    finally:
        DECODE_SLOTS.release()
