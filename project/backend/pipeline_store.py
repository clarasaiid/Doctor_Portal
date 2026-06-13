"""
In-memory chain tokens for strict pipeline execution.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
import uuid

_TTL = timedelta(hours=2)


@dataclass
class _Record:
    payload: Any
    created_at: datetime


_ocr_records: dict[str, _Record] = {}
_medgemma_records: dict[str, _Record] = {}


def _purge_expired(store: dict[str, _Record]) -> None:
    now = datetime.now(timezone.utc)
    expired = [k for k, v in store.items() if now - v.created_at > _TTL]
    for k in expired:
        del store[k]


def create_ocr_record(extracted_text: str, meta: Optional[dict] = None) -> str:
    _purge_expired(_ocr_records)
    ocr_id = f"ocr-{uuid.uuid4().hex[:12]}"
    _ocr_records[ocr_id] = _Record(
        payload={"extracted_text": extracted_text, "meta": meta or {}},
        created_at=datetime.now(timezone.utc),
    )
    return ocr_id


def get_ocr_record(ocr_id: str) -> Optional[dict]:
    rec = _ocr_records.get(ocr_id)
    if not rec:
        return None
    if datetime.now(timezone.utc) - rec.created_at > _TTL:
        del _ocr_records[ocr_id]
        return None
    return rec.payload


def create_medgemma_record(
    ocr_id: str,
    structured_features: dict,
    raw_output: Optional[str] = None,
    ocr_meta: Optional[dict] = None,
    extraction_meta: Optional[dict] = None,
) -> str:
    _purge_expired(_medgemma_records)
    medgemma_id = f"mg-{uuid.uuid4().hex[:12]}"
    _medgemma_records[medgemma_id] = _Record(
        payload={
            "ocr_id": ocr_id,
            "structured_features": structured_features,
            "raw_medgemma_output": raw_output,
            "ocr_meta": ocr_meta or {},
            "extraction_meta": extraction_meta or {},
        },
        created_at=datetime.now(timezone.utc),
    )
    return medgemma_id


def get_medgemma_record(medgemma_id: str) -> Optional[dict]:
    rec = _medgemma_records.get(medgemma_id)
    if not rec:
        return None
    if datetime.now(timezone.utc) - rec.created_at > _TTL:
        del _medgemma_records[medgemma_id]
        return None
    return rec.payload
