"""
Quick OCR quality verifier for medical reports.

Usage:
  python verify_ocr.py --file "C:\\path\\report.pdf" --url http://127.0.0.1:8001/medical-report/process
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from typing import Any, Dict, List

import requests


def ext_to_mime(path: str) -> str:
    p = path.lower()
    if p.endswith(".pdf"):
        return "application/pdf"
    if p.endswith(".png"):
        return "image/png"
    if p.endswith(".jpg") or p.endswith(".jpeg"):
        return "image/jpeg"
    if p.endswith(".webp"):
        return "image/webp"
    if p.endswith(".tif") or p.endswith(".tiff"):
        return "image/tiff"
    return "application/octet-stream"


def evaluate(payload: Dict[str, Any]) -> Dict[str, Any]:
    structured = payload.get("structured") or {}
    tests = structured.get("tests") or []
    dates = structured.get("dates_detected") or []
    score = structured.get("completeness_score", 0) or 0

    patient = structured.get("patient") or {}
    patient_name = (patient.get("name") or "").strip()
    report_date = (patient.get("report_date") or "").strip()

    with_unit = sum(1 for t in tests if (t.get("unit") or "").strip())
    with_ref = sum(1 for t in tests if (t.get("reference_range_text") or "").strip())
    with_numeric = sum(1 for t in tests if t.get("value_numeric") is not None)

    findings: List[str] = []
    invalid_names = {
        "Not Found", "Patient Name Not Found", "Error",
        "Collected", "Registered", "Authenticated", "Reported",
    }
    if not patient_name or patient_name in invalid_names:
        findings.append("Missing patient name")
    if not report_date and not dates:
        findings.append("Missing report/test date")
    if len(tests) < 5:
        findings.append(f"Too few tests extracted ({len(tests)})")
    if len(tests) and with_unit / len(tests) < 0.60:
        findings.append("Low unit coverage (<60%)")
    if len(tests) and with_ref / len(tests) < 0.50:
        findings.append("Low reference-range coverage (<50%)")
    if len(tests) and with_numeric / len(tests) < 0.70:
        findings.append("Low numeric normalization (<70%)")
    if float(score) < 0.80:
        findings.append(f"Low completeness_score ({score})")

    status = "PASS" if not findings else "FAIL"
    return {
        "status": status,
        "completeness_score": score,
        "test_count": len(tests),
        "unit_coverage": round((with_unit / len(tests)) if tests else 0.0, 3),
        "reference_coverage": round((with_ref / len(tests)) if tests else 0.0, 3),
        "numeric_coverage": round((with_numeric / len(tests)) if tests else 0.0, 3),
        "patient_name": patient_name or None,
        "report_date": report_date or (dates[0] if dates else None),
        "findings": findings,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify OCR extraction quality for one report")
    parser.add_argument("--file", required=True, help="Path to image/pdf report")
    parser.add_argument(
        "--url",
        default="http://127.0.0.1:8001/medical-report/process",
        help="OCR endpoint URL",
    )
    parser.add_argument(
        "--save-json",
        default="",
        help="Optional path to save raw OCR JSON response",
    )
    args = parser.parse_args()

    if not os.path.exists(args.file):
        print(f"ERROR: file not found: {args.file}")
        return 2

    mime = ext_to_mime(args.file)
    with open(args.file, "rb") as fh:
        files = {"file": (os.path.basename(args.file), fh, mime)}
        # First OCR request may load en+ar models on CPU and exceed 5 minutes.
        resp = requests.post(args.url, files=files, timeout=900)

    if resp.status_code != 200:
        print(f"ERROR: OCR endpoint returned {resp.status_code}")
        print(resp.text[:2000])
        return 3

    payload = resp.json()
    if args.save_json:
        with open(args.save_json, "w", encoding="utf-8") as out:
            json.dump(payload, out, ensure_ascii=False, indent=2)

    result = evaluate(payload)
    print(json.dumps(result, ensure_ascii=False, indent=2))

    return 0 if result["status"] == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
