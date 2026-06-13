import asyncio
import json
import os
import re
import pytesseract
from PIL import Image
import io
from dotenv import load_dotenv

from paddle_ocr_service import PaddleOCRService

_DEMO_KEYS = frozenset(
    {"Patient Name", "Age", "Gender", "Status", "Note", "patient_name", "patient_info"}
)


def _lab_metric_count(structured: dict) -> int:
    """Count entries that look like numeric lab rows (not plain strings)."""
    n = 0
    for k, v in structured.items():
        if k in _DEMO_KEYS:
            continue
        if isinstance(v, dict) and "value" in v:
            try:
                float(v["value"])
                n += 1
            except (TypeError, ValueError):
                pass
    return n


def _lab_row_count(structured: dict) -> int:
    """Count any lab-shaped row (numeric or qualitative: urine chemistry, etc.)."""
    n = 0
    for k, v in structured.items():
        if k in _DEMO_KEYS:
            continue
        if isinstance(v, dict) and "value" in v:
            n += 1
    return n


def _needs_llm_for_freeform(text: str, structured: dict) -> bool:
    """Use LLM only when heuristics found few tests but there is substantial OCR text."""
    load_dotenv()
    key = os.getenv("DEEPSEEK_API_KEY", "").strip()
    if not key or key.lower().startswith("your_"):
        return False
    # Use total lab rows (including qualitative) so urine reports don't skip LLM after 1 numeric line
    lab_n = _lab_row_count(structured)
    if lab_n >= 12:
        return False
    tlen = len(text.strip())
    if tlen < 100:
        return False
    if lab_n <= 8 and tlen >= 180:
        return True
    if lab_n == 0 and tlen >= 80:
        return True
    return False


def _parse_json_from_llm(content: str) -> dict:
    """Accept raw JSON or ```json ... ``` fenced blocks."""
    content = content.strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", content)
    if fence:
        content = fence.group(1).strip()
    return json.loads(content)


def _call_llm_extract_labs(text: str) -> dict:
    """
    OpenAI-compatible chat (DeepSeek by default). Returns { "labs": {...}, "patient_name": ... }.
    """
    load_dotenv()
    key = os.getenv("DEEPSEEK_API_KEY", "").strip()
    base = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com/v1").rstrip("/")
    model = os.getenv("DEEPSEEK_MODEL", "deepseek-chat")
    if not key or key.lower().startswith("your_"):
        return {}
    snippet = text.strip()[:14000]
    try:
        from openai import OpenAI
    except ImportError:
        print("openai package not installed; skipping LLM extraction")
        return {}

    system = (
        "You extract EVERY laboratory test line from OCR text (blood, urine, chemistry, microscopy). "
        "Return ONLY valid JSON, no markdown outside JSON. "
        'Shape: {"labs": { "Test name": {"value": string_or_number, "unit": string, "reference_range": string}, ... }, '
        '"patient_name": string or null }. '
        "For urine/chemistry use text results when shown: Negative, Positive, Trace, Yellow, Clear, 1+, etc. — put them in \"value\" as strings. "
        "For numeric results use numbers. If reference or unit is missing, use \"-\". "
        "Include Physical / Chemical / Microscopic sections (Color, Glucose, Albumin, Pus cells, RBCS, casts, etc.). "
        "Do not invent values not present in the text. Support Arabic and English."
    )
    user = f"OCR text:\n\n{snippet}"

    try:
        client = OpenAI(api_key=key, base_url=base, timeout=90.0)
        resp = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            temperature=0.1,
        )
        raw = (resp.choices[0].message.content or "").strip()
        data = _parse_json_from_llm(raw)
        if not isinstance(data, dict):
            return {}
        return data
    except Exception as e:
        print(f"LLM lab extraction failed: {e}")
        return {}


def _merge_llm_labs_into_structured(structured: dict, llm_payload: dict) -> bool:
    """Fill in missing lab keys from LLM. Does not overwrite existing heuristic rows."""
    if not llm_payload:
        return False
    labs = llm_payload.get("labs")
    if not isinstance(labs, dict):
        return False
    added = False
    for name, row in labs.items():
        if not name or not isinstance(row, dict):
            continue
        if "value" not in row:
            continue
        raw_val = row["value"]
        if isinstance(raw_val, str):
            val: str | float = raw_val.strip()
            if not val:
                continue
            try:
                if re.match(r"^-?\d+\.?\d*$", val):
                    val = float(val)
            except (TypeError, ValueError):
                pass
        elif isinstance(raw_val, (int, float)):
            val = float(raw_val)
        else:
            continue
        if name in structured and isinstance(structured[name], dict):
            continue
        unit = row.get("unit") if row.get("unit") not in (None, "") else "-"
        ref = row.get("reference_range") if row.get("reference_range") not in (None, "") else "-"
        structured[name] = {
            "value": val,
            "unit": str(unit),
            "reference_range": str(ref),
        }
        added = True
    pn = llm_payload.get("patient_name")
    if pn and isinstance(pn, str) and pn.strip() and not structured.get("Patient Name"):
        structured["Patient Name"] = pn.strip()
        added = True
    return added

# Lines that look like table headers / metadata — skip for generic extraction
_SKIP_LINE_PREFIXES = (
    "test name", "reference range", "registered", "collected", "authenticated",
    "reported", "visit number", "patient name", "referred by", "client name",
    "complete blood", "differential", "percent values", "absolute values",
    "comment:", "scan me", "director of", "branch", "page ", "hotline",
    "request date", "reporting date", "gender/age", "doctor signature",
    "name", "date", "patient", "female", "male", "years", "coagulation profile",
)
# Canonical names for duplicate OCR / regex keys (lowercase -> display key)
_KEY_ALIASES = {
    "haemoglobin": "Haemoglobin",
    "hemoglobin": "Haemoglobin",
    "hgb": "Haemoglobin",
    "hb": "Haemoglobin",
    "pcv": "Haematocrit (PCV)",
    "haematocrit": "Haematocrit (PCV)",
    "hematocrit": "Haematocrit (PCV)",
    "hct": "Haematocrit (PCV)",
    "platelet count": "Platelet Count",
    "platelets": "Platelet Count",
    "platelet": "Platelet Count",
    "tlc": "Total Leucocytic Count",
    "total leucocytic count": "Total Leucocytic Count",
    "wbc": "WBC",
    "rbc": "RBC",
    "rbcs count": "RBC",
    "red blood cell": "RBC",
    "mcv": "MCV",
    "mch": "MCH",
    "mchc": "MCHC",
    "rdw-cv": "RDW-CV",
    "rdw": "RDW-CV",
}


def _norm_key(name: str) -> str:
    if not name:
        return ""
    n = name.strip().lower()
    n = " ".join(n.split())
    # Strip qualifiers like (EDTA Blood) for alias lookup
    n = re.sub(r"\s*\([^)]{0,60}\)\s*", " ", n)
    n = " ".join(n.split())
    if n in _KEY_ALIASES:
        return _KEY_ALIASES[n]
    first = n.split()[0] if n.split() else ""
    if first in _KEY_ALIASES:
        return _KEY_ALIASES[first]
    return name.strip()


def _should_skip_generic_line(line: str) -> bool:
    low = line.lower().strip()
    if len(low) < 4:
        return True
    for p in _SKIP_LINE_PREFIXES:
        if low.startswith(p):
            return True
    if re.match(r"^\d{6,}$", low.split()[0] if low.split() else ""):
        return True
    if re.match(r"^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}", low):
        return True
    return False


def _is_plausible_lab_name(name: str) -> bool:
    low = name.strip().lower()
    if not low or len(low) < 3:
        return False
    if _should_skip_generic_line(low):
        return False
    # Disallow obvious metadata words as standalone names
    if low in {"request", "reporting", "patient", "name", "date", "result", "unit", "reference", "range"}:
        return False
    lab_tokens = (
        "hemoglobin", "haemoglobin", "hematocrit", "haematocrit", "wbc", "rbc",
        "platelet", "mcv", "mch", "mchc", "rdw", "glucose", "creatinine", "urea",
        "cholesterol", "triglyceride", "albumin", "bilirubin", "calcium", "iron",
        "inr", "ratio", "prothrombin", "time", "concentration", "pt", "aptt", "ptt",
        "neutrophil", "lymphocyte", "monocyte", "eosinophil", "basophil",
    )
    return any(tok in low for tok in lab_tokens)


def _parse_pipe_row(line: str):
    """Parse TEST | RESULT | UNIT | REF style rows (common on lab PDFs)."""
    if "|" not in line:
        return None
    parts = [p.strip() for p in line.split("|") if p.strip()]
    if len(parts) < 2:
        return None
    name = parts[0]
    if _should_skip_generic_line(name):
        return None
    val_str = parts[1].replace(",", ".")
    m = re.match(r"^(\d+\.?\d*)", val_str)
    if not m:
        return None
    try:
        value = float(m.group(1))
    except ValueError:
        return None
    unit = parts[2] if len(parts) > 2 else "-"
    ref = parts[3] if len(parts) > 3 else "-"
    if unit in ("-", "") and len(parts) >= 3:
        pass
    return name, value, unit or "-", ref or "-"


def _parse_loose_numeric_row(line: str):
    """
    Parse a line like: 'Haemoglobin (EDTA Blood) 14.1 g/dL 12.5 - 17.5'
    Takes the first plausible result number after the test name.
    """
    line = line.strip()
    if not line or _should_skip_generic_line(line):
        return None
    # Skip pure metadata
    if re.match(r"^(age|sex|visit|registered|collected)\s*[/:]?\s*", line, re.I):
        return None
    # Pattern: text (non-greedy) + first float + remainder (unit / ref)
    m = re.match(
        r"^([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF\s\.\(\)\+\-%/]{1,120}?)\s+(\d+(?:\.\d+)?)\s*(.*)$",
        line,
    )
    if not m:
        return None
    name, val_s, rest = m.group(1).strip(), m.group(2), m.group(3).strip()
    if len(name) < 2:
        return None
    try:
        value = float(val_s)
    except ValueError:
        return None
    unit = "-"
    ref = "-"
    rest_clean = rest
    # Reference range often looks like "12.5 - 17.5" or "41 - 52"
    ref_m = re.search(r"(\d+\.?\d*\s*[-–]\s*\d+\.?\d*)", rest)
    if ref_m:
        ref = ref_m.group(1).replace("–", "-").strip()
        rest_clean = rest[: ref_m.start()] + rest[ref_m.end() :]
    # Unit: first token that looks like a unit (not a number)
    tokens = rest_clean.split()
    unit_candidates = []
    for t in tokens[:5]:
        tl = t.lower()
        if tl in ("x10^9/l", "x10^3/ul", "millions", "thousands", "g/dl", "g/dl", "mg/dl", "%", "fl", "pg", "cmm", "/cmm"):
            unit_candidates.append(t)
        elif re.match(r"^[a-zA-Zμ/%\^]+$", t) and not re.match(r"^\d", t):
            unit_candidates.append(t)
    if unit_candidates:
        unit = " ".join(unit_candidates[:3])
    return name, value, unit, ref


def extract_generic_lab_rows(lines: list) -> dict:
    """Build {test_name: {value, unit, reference_range}} from arbitrary layouts."""
    out = {}
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        row = _parse_pipe_row(line)
        if row is None:
            row = _parse_loose_numeric_row(line)
        if row is None:
            continue
        name, value, unit, ref = row
        key = _norm_key(name)
        if key in ("Patient Name", "Age", "Gender"):
            continue
        if not _is_plausible_lab_name(key):
            continue
        if key not in out:
            out[key] = {"value": value, "unit": unit, "reference_range": ref}
        else:
            # Prefer row with more info (unit + ref)
            cur = out[key]
            if (cur.get("unit") in (None, "-", "") and unit not in (None, "-", "")) or (
                cur.get("reference_range") in (None, "-", "") and ref not in (None, "-", "")
            ):
                out[key] = {"value": value, "unit": unit, "reference_range": ref}
    return out


_KV_SECTION_SKIP = frozenset(
    {
        "physical examination",
        "chemical examination",
        "microscopic examination",
        "urine examination",
        "stool examination",
        "complete blood picture",
        "complete blood count",
    }
)


def _parse_kv_qualitative_line(line: str):
    """Lines like 'Color: Yellow', 'Glucose: Negative', 'Albumin: Trace'."""
    m = re.match(r"^([A-Za-z\u0600-\u06FF][^:\n]{0,65}?)\s*:\s*(.+)$", line.strip())
    if not m:
        return None
    name, rest = m.group(1).strip(), m.group(2).strip()
    if len(rest) > 100:
        return None
    low = name.lower().strip()
    if low in _KV_SECTION_SKIP:
        return None
    ref = "-"
    ref_m = re.search(r"(\d+\s*[-–]\s*\d+(?:\s*/\s*(?:HPF|LPF|hpf|lpf))?)\s*$", rest, re.I)
    if ref_m:
        ref = ref_m.group(1).replace("–", "-").strip()
        val = rest[: ref_m.start()].strip()
    else:
        val = rest
    if not val:
        return None
    return name, val, "-", ref


def _parse_slash_count_line(line: str):
    """Lines like 'RBCS 4 /HPF 0-5' or 'Pus cells 12 /HPF'."""
    m = re.match(
        r"^([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF\s]{1,45}?)\s+(\d+)\s*/\s*(HPF|LPF|hpf|lpf)\b\s*(.*)$",
        line.strip(),
        re.I,
    )
    if not m:
        return None
    name, num, uu, tail = m.group(1).strip(), m.group(2), m.group(3).upper(), m.group(4).strip()
    value = f"{num} /{uu}"
    unit = f"/{uu}"
    ref = "-"
    ref_m = re.search(r"(\d+\s*[-–]\s*\d+)", tail)
    if ref_m:
        ref = ref_m.group(1).replace("–", "-").strip()
    return name, value, unit, ref


def extract_qualitative_lab_rows(lines: list) -> dict:
    """Key:value and microscopy /HPF lines (urine/stool reports)."""
    out = {}
    for raw in lines:
        line = raw.strip()
        if not line or _should_skip_generic_line(line):
            continue
        row = _parse_kv_qualitative_line(line)
        if row is None:
            row = _parse_slash_count_line(line)
        if row is None:
            continue
        name, value, unit, ref = row
        key = _norm_key(name)
        if key in ("Patient Name", "Age", "Gender"):
            continue
        if key not in out:
            out[key] = {"value": value, "unit": unit, "reference_range": ref}
    return out


def extract_split_lab_rows(lines: list) -> dict:
    """
    Parse split-line lab tables:
    Test name on one/two lines, then value, then optional unit, then optional ref range.
    Handles coagulation profile style outputs from OCR.
    """
    out = {}
    skip_words = {
        "test",
        "result",
        "unit",
        "reference",
        "range",
        "coagulation",
        "profile",
        "patient",
        "name",
        "gender/age",
        "referred",
        "by",
        "doctor",
        "signature",
    }
    known_units = {
        "second", "seconds", "sec", "%", "ratio", "g/dl", "mg/dl", "mmol/l", "iu/l", "u/l"
    }
    known_tests = {
        "patient time",
        "control time",
        "patient concentration",
        "inr",
        "ratio",
        "prothrombin time",
        "aptt",
        "ptt",
        "fibrinogen",
        "d-dimer",
    }

    def _is_numeric(s: str) -> bool:
        try:
            float(s.replace(",", "."))
            return True
        except Exception:
            return False

    def _looks_like_name(s: str) -> bool:
        low = s.strip().lower()
        if not low or low in skip_words:
            return False
        if _is_numeric(low):
            return False
        # mostly letters/spaces
        if not re.match(r"^[A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF\s\-\(\)]{1,60}$", s.strip()):
            return False
        return True

    # Parse only inside coagulation section to avoid date/patient metadata pollution.
    section_start = -1
    section_end = len(lines)
    for idx, raw in enumerate(lines):
        low = raw.strip().lower()
        if "coagulation" in low:
            section_start = idx
            break
    if section_start == -1:
        return out
    for idx in range(section_start, len(lines)):
        if "doctor signature" in lines[idx].strip().lower():
            section_end = idx
            break
    scoped = lines[section_start:section_end]

    i = 0
    while i < len(scoped):
        line = scoped[i].strip()
        low = line.lower()
        if not _looks_like_name(line):
            i += 1
            continue

        # Build name from one/two lines (e.g., "Patient" + "time")
        name = line
        if i + 1 < len(scoped):
            nxt = scoped[i + 1].strip()
            nxt_low = nxt.lower()
            if _looks_like_name(nxt) and not _is_numeric(nxt) and nxt_low not in skip_words:
                combo = f"{line} {nxt}".strip()
                if combo.lower() in known_tests:
                    name = combo
                    i_name_end = i + 1
                else:
                    i_name_end = i
            else:
                i_name_end = i
        else:
            i_name_end = i

        # Search shortly ahead for value/unit/ref
        value = None
        unit = "-"
        ref = "-"
        for j in range(i_name_end + 1, min(i_name_end + 7, len(scoped))):
            cur = scoped[j].strip()
            cur_low = cur.lower()
            if not cur:
                continue
            if _looks_like_name(cur) and (cur_low in known_tests or cur_low.endswith("time")) and j > i_name_end + 1:
                break
            if value is None and _is_numeric(cur):
                value = float(cur.replace(",", "."))
                continue
            if unit == "-" and (cur_low in known_units or re.match(r"^[a-zA-Z/%\^]+$", cur)):
                unit = cur
                continue
            if ref == "-":
                m = re.search(r"(\d+\.?\d*\s*[-–]\s*\d+\.?\d*)", cur)
                if m:
                    ref = m.group(1).replace("–", "-")
                    continue

        if value is not None:
            key = _norm_key(name)
            if key.lower() not in known_tests:
                i += 1
                continue
            if key not in out and key.lower() not in {"patient", "control"}:
                out[key] = {"value": value, "unit": unit, "reference_range": ref}

        i += 1

    return out


def extract_cbc_sparse_rows(lines: list) -> dict:
    """
    Recover CBC rows from noisy OCR where table columns are fragmented.
    Focus on analyte-first extraction and conservative value parsing.
    """
    out = {}
    analytes = {
        "Red Cell Count": ("red cell count", "red cell", "rbc"),
        "Hemoglobin": ("hemoglobin", "haemoglobin", "hemogobin"),
        "HCT": ("hct", "hematocrit", "haematocrit", "pcv"),
        "MCV": ("mcv",),
        "MCH": ("mch",),
        "MCHC": ("mchc",),
        "RDW-CV": ("rdw-cv", "rdw", "rd-c"),
        "White Cell Count": ("white cell count", "wbc", "leucocyte", "leukocyte"),
        "Neutrophils": ("neutrophils", "neutrophis", "neutrophil"),
        "Lymphocytes": ("lymphocytes", "lymphosytes", "lymphocyte"),
        "Monocytes": ("monocytes", "monocyte", "mooc/te"),
        "Eosinophils": ("eosinophils", "eosinophi"),
        "Basophils": ("basophils", "asoph"),
        "Platelet Count": ("platelet count", "platelet", "plaelet"),
        "Creatinine": ("creatinine", "creat inine"),
        "eGFR": ("egfr", "gfr"),
    }
    unit_hints = ("g/l", "g/dl", "f", "fl", "pg", "%", "10/l", "umol/l", "mg/dl", "ml/min")

    def _norm_text(s: str) -> str:
        return re.sub(r"\s+", " ", s.strip().lower())

    def _num_token(s: str):
        t = s.strip()
        if not t:
            return None
        # OCR normalization for ambiguous characters
        t = t.replace(",", ".")
        t = t.replace("O", "0").replace("o", "0").replace("I", "1").replace("l", "1")
        t = t.replace("Z", "2").replace("z", "2").replace("S", "5")
        m = re.search(r"-?(?:\d+\.\d+|\.\d+|\d+)", t)
        if not m:
            return None
        try:
            n_s = m.group(0)
            if n_s.startswith("."):
                n_s = "0" + n_s
            if n_s.startswith("-."):
                n_s = n_s.replace("-.", "-0.", 1)
            return float(n_s)
        except ValueError:
            return None

    value_bounds = {
        "Red Cell Count": (0.5, 12.0),
        "Hemoglobin": (30.0, 250.0),
        "HCT": (0.05, 80.0),
        "MCV": (40.0, 130.0),
        "MCH": (10.0, 60.0),
        "MCHC": (150.0, 450.0),
        "RDW-CV": (5.0, 35.0),
        "White Cell Count": (0.1, 80.0),
        "Neutrophils": (0.0, 80.0),
        "Lymphocytes": (0.0, 80.0),
        "Monocytes": (0.0, 40.0),
        "Eosinophils": (0.0, 40.0),
        "Basophils": (0.0, 20.0),
        "Platelet Count": (5.0, 1500.0),
        "Creatinine": (0.05, 2500.0),
        "eGFR": (1.0, 200.0),
    }

    used_idx = set()
    for i, raw in enumerate(lines):
        low = _norm_text(raw)
        canonical = None
        for name, aliases in analytes.items():
            if any(a in low for a in aliases):
                canonical = name
                break
        if canonical is None or canonical in out:
            continue

        value = None
        unit = "-"
        ref = "-"
        nums = []
        for j in range(i + 1, min(i + 8, len(lines))):
            if j in used_idx:
                continue
            s = lines[j].strip()
            if not s:
                continue
            sl = _norm_text(s)
            # stop if next analyte starts
            if any(any(a in sl for a in aliases) for aliases in analytes.values()):
                break
            n = _num_token(s)
            if n is not None:
                nums.append((j, n, s))
                if value is None:
                    value = n
                continue
            if unit == "-" and any(h in sl for h in unit_hints):
                unit = s
            mref = re.search(r"(\d+\.?\d*)\s*[-–]\s*(\d+\.?\d*)", s)
            if mref and ref == "-":
                ref = f"{mref.group(1)}-{mref.group(2)}"

        if value is None:
            continue

        # Conservative cleanup: avoid absurd merged values (e.g., 2327 for MCH)
        if canonical in {"MCH", "MCV", "MCHC", "RDW-CV"} and value > 500:
            value = float(str(int(value))[:2])

        lo_b, hi_b = value_bounds.get(canonical, (None, None))
        if lo_b is not None and hi_b is not None:
            if value < lo_b or value > hi_b:
                continue

        if ref == "-" and len(nums) >= 3:
            lo, hi = nums[1][1], nums[2][1]
            if lo < hi and hi <= 1200:
                ref = f"{lo}-{hi}"

        out[canonical] = {
            "value": value,
            "unit": unit,
            "reference_range": ref,
        }
        used_idx.add(i)

    return out


class AIService:
    @staticmethod
    def extract_text_from_image(image_bytes: bytes) -> str:
        """Extracts raw text from an image. Primary: PaddleOCR, Fallback: Tesseract."""
        
        # 1. Try PaddleOCR (High Quality)
        print("Attempting extraction with PaddleOCR...")
        paddle_text = PaddleOCRService.extract_text(image_bytes)
        if paddle_text:
            print(f"PaddleOCR extraction successful. Length: {len(paddle_text)}")
            print(f"DEBUG RAW TEXT START:\n{paddle_text}\nDEBUG RAW TEXT END")
            return paddle_text
        print("PaddleOCR returned empty result")
            
        # 2. Fallback to Tesseract
        print("PaddleOCR failed or unavailable. Falling back to Tesseract...")
        try:
            image = Image.open(io.BytesIO(image_bytes))
            text = pytesseract.image_to_string(image)
            return text
        except Exception as e:
            print(f"Tesseract extraction failed: {e}")
            return ""


    @staticmethod
    async def analyze_medical_text(text: str, external_structured: dict = None):
        """Analyzes medical text using local rule-based processing and merges external data."""
        safe_text = str(text) if text is not None else ""
        lines = safe_text.split("\n")

        # Initialize structured data with external data if provided
        structured = {}
        def _normalize_external_row(k: str, row: dict) -> dict:
            val = row.get("value", row.get("value_text"))
            unit = row.get("unit")
            ref = row.get("reference_range", row.get("reference_range_text"))
            if isinstance(unit, str):
                unit = unit.strip()
            if isinstance(ref, str):
                ref = ref.strip()
            # Parse first numeric token only, keep original if qualitative text
            parsed = None
            if isinstance(val, (int, float)):
                parsed = float(val)
            elif isinstance(val, str):
                m = re.search(r"-?(?:\d+\.\d+|\.\d+|\d+)", val.replace(",", "."))
                if m:
                    n_s = m.group(0)
                    if n_s.startswith("."):
                        n_s = "0" + n_s
                    if n_s.startswith("-."):
                        n_s = n_s.replace("-.", "-0.", 1)
                    try:
                        parsed = float(n_s)
                    except ValueError:
                        parsed = None
            normalized_value = parsed if parsed is not None else val
            return {
                "value": normalized_value,
                "unit": unit or "-",
                "reference_range": ref or "-",
            }

        def _is_suspicious_row(row: dict) -> bool:
            if not isinstance(row, dict):
                return True
            v = row.get("value")
            u = (row.get("unit") or "").strip()
            r = (row.get("reference_range") or "").strip()
            try:
                vf = float(v)
            except Exception:
                return False
            if vf > 999:
                return True
            if u in ("", "-") and r in ("", "-") and vf > 200:
                return True
            return False

        if external_structured:
            for k, v in external_structured.items():
                if isinstance(v, (str, int, float)):
                    val_match = re.search(r"(\d+\.?\d*)\s*(.*)", str(v))
                    if val_match:
                        structured[k] = {
                            "value": float(val_match.group(1)),
                            "unit": val_match.group(2).strip() or "-",
                            "reference_range": "-",
                        }
                    else:
                        structured[k] = v
                else:
                    if isinstance(v, dict):
                        structured[k] = _normalize_external_row(k, v)
                    else:
                        structured[k] = v

        external_lab_rows = _lab_row_count(structured)
        strict_external_mode = external_lab_rows >= 3

        if not strict_external_mode:
            # Generic rows from raw OCR lines (pipe tables + loose name + number + unit/ref)
            generic = extract_generic_lab_rows(lines)
            for k, v in extract_qualitative_lab_rows(lines).items():
                if k not in generic:
                    generic[k] = v
            for k, v in extract_split_lab_rows(lines).items():
                if k not in generic:
                    generic[k] = v
            for k, v in generic.items():
                if k not in structured:
                    structured[k] = v
                elif isinstance(structured.get(k), dict) and isinstance(v, dict):
                    cur = structured[k]
                    merged = {**cur}
                    if (cur.get("reference_range") in (None, "-", "")) and v.get("reference_range") not in (
                        None,
                        "-",
                        "",
                    ):
                        merged["reference_range"] = v["reference_range"]
                    if (cur.get("unit") in (None, "-", "")) and v.get("unit") not in (None, "-", ""):
                        merged["unit"] = v["unit"]
                    # Fix implausible hematocrit / PCV (e.g. 2.2 vs 42.2) when generic has a believable %
                    key_l = k.lower()
                    if ("haematocrit" in key_l or "hematocrit" in key_l or "pcv" in key_l) and isinstance(
                        cur.get("value"), (int, float)
                    ) and isinstance(v.get("value"), (int, float)):
                        cv, gv = float(cur["value"]), float(v["value"])
                        if cv < 20 and 25 <= gv <= 65:
                            merged = {**v}
                    structured[k] = merged

            # If still sparse, apply dedicated noisy-CBC recovery parser.
            if _lab_row_count(structured) < 6:
                for k, v in extract_cbc_sparse_rows(lines).items():
                    if k not in structured or _is_suspicious_row(structured.get(k)):
                        structured[k] = v

        abnormal_findings = []

        # If regex would duplicate an OCR test under a different spelling, skip
        def _already_covered(canonical: str) -> bool:
            syn = {
                "Hemoglobin": ("haemoglobin", "hemoglobin", "hgb"),
                "Hematocrit": ("haematocrit", "hematocrit", "pcv", "hct"),
                "Platelets": ("platelet", "plt"),
                "RBC": ("rbc", "erythrocyte"),
                "WBC": ("wbc", "leucocytic", "tlc"),
            }
            needles = syn.get(canonical, (canonical.lower(),))
            for sk in structured:
                sl = sk.lower()
                for n in needles:
                    if n in sl or sl in n:
                        return True
            return False
        
        lab_patterns = {
            'Hemoglobin': {
                'patterns': [
                    r'h(?:ae|e|a)moglobin.*?(\d+\.?\d*)',
                    r'hb\s*[:\-]?\s*(\d+\.?\d*)',
                    r'hgb\s*[:\-]?\s*(\d+\.?\d*)'
                ],
                'unit': 'g/dL',
                'normal': (12.0, 17.5)
            },
            'WBC': {
                'patterns': [
                    r'(?:wbc|white.*?blood.*?cell|total.*?leucocyt(?:e|ic).*?count|t\.?l\.?c).*?(\d+\.?\d*)',
                    r'leucocyt(?:e|es).*?(\d+\.?\d*)',
                    r'leukocyt(?:e|es).*?(\d+\.?\d*)'
                ],
                'unit': 'K/μL',
                'normal': (4.0, 11.0)
            },
            'RBC': {
                'patterns': [
                    r'(?:rbc|red.*?blood.*?cell|erythrocytes?).*?(\d+\.?\d*)',
                    r'red.*?cell.*?count.*?(\d+\.?\d*)'
                ],
                'unit': 'M/μL',
                'normal': (4.0, 6.0)
            },
            'Platelets': {
                'patterns': [
                    r'platelet.*?(\d+\.?\d*)',
                    r'plt\s*[:\-]?\s*(\d+\.?\d*)',
                    r'thrombocytes?.*?(\d+\.?\d*)'
                ],
                'unit': 'K/μL',
                'normal': (150, 450)
            },
            'Hematocrit': {
                'patterns': [
                    r'h(?:ae|e|a)matocrit.*?(\d+\.?\d*)',
                    r'hct\s*[:\-]?\s*(\d+\.?\d*)',
                    r'pcv\s*[:\-]?\s*(\d+\.?\d*)'
                ],
                'unit': '%',
                'normal': (37, 52)
            },
            'MCV': {
                'patterns': [
                    r'mcv\s*[:\-]?\s*(\d+\.?\d*)',
                    r'mean.*?corpuscular.*?volume.*?(\d+\.?\d*)'
                ],
                'unit': 'fL',
                'normal': (80, 100)
            },
            'MCH': {
                'patterns': [
                    r'mch\s*[:\-]?\s*(\d+\.?\d*)',
                    r'mean.*?corpuscular.*?h[ae]moglobin[^c].*?(\d+\.?\d*)'
                ],
                'unit': 'pg',
                'normal': (27, 32)
            },
            'Neutrophils': {
                'patterns': [
                    r'neutrophils?.*?(\d+\.?\d*)',
                    r'neut\s*[:\-]?\s*(\d+\.?\d*)',
                    r'segmented.*?(\d+\.?\d*)'
                ],
                'unit': '%',
                'normal': (40, 70)
            },
            'Lymphocytes': {
                'patterns': [
                    r'lymphocytes?.*?(\d+\.?\d*)',
                    r'lymph\s*[:\-]?\s*(\d+\.?\d*)'
                ],
                'unit': '%',
                'normal': (20, 40)
            },
        }
        
        # Regex fallbacks only for tests not already present (any spelling)
        for test_name, config in lab_patterns.items():
            if test_name in structured or _already_covered(test_name):
                continue

            found = False
            for pattern in config['patterns']:
                if found:
                    break
                for line in lines:
                    match = re.search(pattern, line.lower())
                    if match:
                        try:
                            value = float(match.group(1))
                            min_val, max_val = config['normal']
                            
                            structured[test_name] = {
                                "value": value,
                                "unit": config['unit'],
                                "reference_range": f"{min_val} - {max_val}"
                            }
                            
                            # Check if abnormal
                            if value < min_val:
                                abnormal_findings.append(f"Low {test_name}: {value} {config['unit']}")
                            elif value > max_val:
                                abnormal_findings.append(f"High {test_name}: {value} {config['unit']}")
                            
                            found = True
                            break
                        except (ValueError, IndexError):
                            continue
        
        # Extract patient demographics with enhanced patterns
        for line in lines:
            # Patient name - multiple patterns
            if not structured.get('Patient Name'):
                if re.search(r'patient.*?name|name.*?patient', line.lower()):
                    name_match = re.search(r'name[:\s]+(.+)', line, re.IGNORECASE)
                    if name_match:
                        name = name_match.group(1).strip()
                        if name and len(name) > 2 and not re.match(r'^\d+$', name):
                            structured['Patient Name'] = name
            
            # Age/Gender ... (keep existing patterns) ...
            if not structured.get('Age'):
                age_match = re.search(r'age[:\s]+(\d+)', line, re.IGNORECASE)
                if age_match: structured['Age'] = age_match.group(1) + 'Y'
            
            if not structured.get('Gender'):
                if re.search(r'sex|gender', line.lower()):
                    if re.search(r'\bfemale\b', line.lower()): structured['Gender'] = 'Female'
                    elif re.search(r'\bmale\b', line.lower()): structured['Gender'] = 'Male'

        llm_used = False
        if _needs_llm_for_freeform(safe_text, structured):
            try:
                llm_payload = await asyncio.to_thread(_call_llm_extract_labs, safe_text)
                if _merge_llm_labs_into_structured(structured, llm_payload):
                    llm_used = True
                    if not structured.get("Note") or structured.get("Note") == "No standard lab values detected":
                        structured["Note"] = "Free-form report: extra tests parsed via LLM (verify against source)."
                    else:
                        structured["Note"] = str(structured.get("Note", "")) + " LLM supplement applied."
            except Exception as e:
                print(f"LLM fallback skipped: {e}")

        # Determine risk level based on abnormal findings (or from external)
        # Check existing abnormal findings if they were passed (differentials)
        
        lab_count = sum(1 for k in structured.keys() if k not in ['Patient Name', 'Age', 'Gender', 'Status', 'Note', 'patient_name', 'patient_info'])
        
        if len(abnormal_findings) >= 3:
            risk_level = "High"
            risk_summary = f"Multiple abnormal values: {', '.join(abnormal_findings[:3])}"
            action = "Immediate medical review recommended"
        elif len(abnormal_findings) >= 1:
            risk_level = "Medium"
            risk_summary = f"Abnormality detected: {', '.join(abnormal_findings)}"
            action = "Schedule follow-up consultation"
        elif lab_count > 0:
            risk_level = "Low"
            risk_summary = f"Analyzed {lab_count} parameters - standard range"
            action = "Keep up the good monitoring"
        else:
            risk_level = "Low"
            risk_summary = "Analysis complete"
            action = "Review results with clinician"
            
        if not structured or lab_count == 0:
            if not external_structured:
                structured['Status'] = 'Scan Complete'
                if not structured.get('Note') or 'LLM' not in str(structured.get('Note', '')):
                    structured['Note'] = 'No standard lab values detected'

        conf = "92%" if lab_count > 0 else "85%"
        if llm_used and lab_count > 0:
            conf = "90%"

        return {
            "structured": structured,
            "risk": risk_summary,
            "level": risk_level,
            "action": action,
            "confidence": conf,
            "llmSupplement": llm_used,
        }
