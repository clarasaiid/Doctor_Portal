from __future__ import annotations

import os
import re
import tempfile
from typing import Dict, List, Optional


_ARABIC_RE = re.compile(r"[\u0600-\u06FF]")


def _contains_marker(text: str, marker: str) -> bool:
    """Case-insensitive for Latin; direct match for Arabic."""
    if _ARABIC_RE.search(marker):
        return marker in text
    return marker in text.lower()


def _any_marker(text: str, markers: tuple[str, ...]) -> bool:
    return any(_contains_marker(text, m) for m in markers)


def _whisper_language() -> Optional[str]:
    """
    Default bilingual (auto-detect Arabic + English).
    WHISPER_LANGUAGE=ar | en | auto | both
    """
    raw = os.getenv("WHISPER_LANGUAGE", "auto").strip().lower()
    if raw in ("", "auto", "detect", "both", "bi", "bilingual"):
        return None
    return raw


def _is_bilingual_mode() -> bool:
    return _whisper_language() is None


def _whisper_initial_prompt() -> str:
    custom = os.getenv("WHISPER_INITIAL_PROMPT", "").strip()
    if custom:
        return custom
    lang = _whisper_language()
    if lang == "ar":
        return (
            "كشف طبي بالعربية. المريض يشتكي من ألم معدي وحرقان في الصدر وغثيان وحموضة "
            "وغازات وتقلصات في البطن. المدة سبعة أيام. التاريخ المرضي: ضغط عالي وكولسترول مرتفع. "
            "الأدوية: كونكور خمسة ملليجرام وأتورستاتين عشرين ملليجرام. "
            "بالفحص السريري النبض سريع. الانطباع: ارتجاع مريء أو قرحة معدة."
        )
    if lang == "en":
        return (
            "Medical consultation. The patient complains of severe epigastric pain with chest burning, "
            "nausea, heartburn, bloating and abdominal cramps. Duration two weeks. "
            "Medical history: hypertension and high cholesterol. "
            "Medications: Concor 5 mg and Atorvastatin 20 mg. Impression: acute GERD."
        )
    # Bilingual: Arabic + English medical terms (code-switching)
    return (
        "كشف طبي Medical consultation. المريض يشتكي The patient complains of ألم معدي epigastric pain "
        "حرقان heartburn غثيان nausea. المدة Duration أسبوعين two weeks. "
        "التاريخ المرضي medical history ضغط عالي hypertension كولسترول cholesterol. "
        "الأدوية medications كونكور Concor 5 mg أتورستاتين Atorvastatin 20 mg. "
        "الفحص السريري physical exam النبض rapid pulse الضغط blood pressure 140/90. "
        "الانطباع impression acute GERD ارتجاع مريء gastric ulcer."
    )


def _whisper_transcribe_kwargs() -> dict:
    lang = _whisper_language()
    kwargs = {
        "beam_size": int(os.getenv("WHISPER_BEAM_SIZE", "8")),
        "best_of": int(os.getenv("WHISPER_BEST_OF", "5")),
        "patience": float(os.getenv("WHISPER_PATIENCE", "1.0")),
        "vad_filter": os.getenv("WHISPER_VAD", "1").strip().lower() not in ("0", "false", "no"),
        "condition_on_previous_text": True,
        "initial_prompt": _whisper_initial_prompt(),
        "repetition_penalty": float(os.getenv("WHISPER_REPETITION_PENALTY", "1.1")),
    }
    if lang:
        kwargs["language"] = lang
    return kwargs


# Common Whisper mis-hearings in Egyptian Arabic clinical dictation.
_ARABIC_MEDICAL_REPLACEMENTS: tuple[tuple[str, str], ...] = (
    (r"\bالعراض\b", "الأعراض"),
    (r"\bالمصحبة\b", "المصاحبة"),
    (r"\bفام\s*معد[ىي]\b", "ألم معدي"),
    (r"\bفمل\s*معد[ىي]\b", "ألم معدي"),
    (r"\bفامل\s*معد[ةه]\b", "ألم معدي"),
    (r"\bفم\s*المعدة\b", "ألم معدي"),
    (r"\bالدوريشن\b", "المدة"),
    (r"\bالدورايرشن\b", "المدة"),
    (r"\bدوريشن\b", "مدة"),
    (r"\bبألها\b", "منذ"),
    (r"\bبقلها\s+أسبعين\b", "منذ سبعة أيام"),
    (r"\bبألها\s+أسبعين\b", "منذ سبعة أيام"),
    (r"\bمن\s+أسبعين\b", "منذ سبعة أيام"),
    (r"\bأسبعين\s+لكن\b", "سبعة أيام لكن"),
    (r"\bالنطل\b", "النبض"),
    (r"\bبالفحص\s+السريري\s+النظر\s+سريع\b", "بالفحص السريري النبض سريع"),
    (r"\bكنكور\b", "كونكور"),
    (r"\bأدورستات\b", "أتورستاتين"),
    (r"\bأتورس\s*تات\b", "أتورستاتين"),
    (r"\bأتورستات\b", "أتورستاتين"),
    (r"\bأتورستات\s+عشرون\b", "أتورستاتين عشرين"),
    (r"\bالامبرشن\b", "الانطباع"),
    (r"\bالمبدأي\b", "المبدئي"),
    (r"\bخمس\s+ملليجرام\b", "خمسة ملليجرام"),
    (r"\bمائة\s+واربعين\s+على\s+تسعين\b", "140/90"),
    (r"\bميلي\s*جرام\b", "ملليجرام"),
    (r"\bميليغرام\b", "ملليجرام"),
    (r"\bالإمبرشن\b", "الانطباع"),
    (r"\bإمبرشن\b", "انطباع"),
    (r"\bsevere\s+gird\b", "ارتجاع معدي مريء"),
    (r"\bsevere\s+heartburn\b", "حرقان شديد"),
    (r"\bسيفير\s+قرد\b", "ارتجاع معدي مريء"),
    (r"\bفشوى\s+سيفير\s+قرد\b", "ارتجاع معدي مريء شديد"),
    (r"\bفشد\s+في\s+عضلات\b", "ألم في منطقة"),
    (r"\bgird\b", "ارتجاع معدي مريء"),
    (r"\bGERD\b", "ارتجاع معدي مريء"),
    (r"\bتلات\s+أيام\b", "ثلاثة أيام"),
    (r"\bخمس\s+سنين\b", "خمس سنوات"),
    (r"\bيمشي\s+عليها\b", "يتناولها"),
    (r"\bبأمرضي\b", "تاريخ مرضي"),
    (r"\bالمدة\s+بأمرضي\b", "التاريخ المرضي"),
    (r"\bسيفير\s+كيرر\b", "ارتجاع معدي مريء شديد"),
    (r"\bسيفير\s+كرد\b", "ارتجاع معدي مريء"),
    (r"\bوغرام\b", "كونكور"),
    (r"\bبالإضافة\s+الغازات\b", "بالإضافة إلى الغازات"),
    (r"\bالضبط\s+140\b", "الضغط 140"),
)

# Only when WHISPER_LANGUAGE=ar (do not force Arabic terms in bilingual mode).
_AR_EN_CONVERT_PATTERNS = frozenset({
    r"\bsevere\s+gird\b",
    r"\bsevere\s+heartburn\b",
    r"\bgird\b",
    r"\bGERD\b",
})


_ENGLISH_MEDICAL_REPLACEMENTS: tuple[tuple[str, str], ...] = (
    (r"\bsevere\s+gird\b", "severe GERD"),
    (r"\bgird\b", "GERD"),
    (r"\bconcor\b", "Concor"),
    (r"\batorstat\b", "Atorvastatin"),
    (r"\batorstatin\b", "Atorvastatin"),
    (r"\bepigastric\s+pane\b", "epigastric pain"),
    (r"\bmil+igram\b", "milligram"),
    (r"\bmgm\b", "mg"),
    (r"\bb\.p\.?\s*(\d+)\s*/\s*(\d+)\b", r"blood pressure \1/\2"),
)


def _normalize_medical_transcript(text: str) -> str:
    """Fix frequent clinical mis-transcriptions (Arabic + English)."""
    out = text
    lang = _whisper_language()
    bilingual = _is_bilingual_mode()

    for pattern, repl in _ENGLISH_MEDICAL_REPLACEMENTS:
        out = re.sub(pattern, repl, out, flags=re.IGNORECASE)

    apply_ar = lang == "ar" or bilingual or _ARABIC_RE.search(text)
    if apply_ar and os.getenv("WHISPER_NORMALIZE_AR", "1").strip().lower() not in ("0", "false", "no"):
        for pattern, repl in _ARABIC_MEDICAL_REPLACEMENTS:
            if bilingual and pattern in _AR_EN_CONVERT_PATTERNS:
                continue
            out = re.sub(pattern, repl, out, flags=re.IGNORECASE)

    return re.sub(r"\s+", " ", out).strip()


def _normalize_arabic_medical_transcript(text: str) -> str:
    return _normalize_medical_transcript(text)


def _format_prescription(medications: List[str], notes: str, instructions: str) -> str:
    ar = _whisper_language() == "ar"
    if ar:
        lines: List[str] = ["الأدوية:"]
        if medications:
            lines.extend([f"- {m}" for m in medications])
        else:
            lines.append("- (لم يتم استخراج أدوية)")
        lines.extend(["", "ملاحظات:", notes.strip() or "(لا يوجد)", "", "التعليمات:", instructions.strip() or "(لا يوجد)"])
        return "\n".join(lines).strip()

    lines = ["Medications:"]
    if medications:
        lines.extend([f"- {m}" for m in medications])
    else:
        lines.append("- (none parsed)")
    lines.extend(["", "Notes:", notes.strip() or "(none)", "", "Instructions:", instructions.strip() or "(none)"])
    return "\n".join(lines).strip()


_MED_MARKERS = (
    "tablet", "capsule", "mg", "ml", "dose", "once", "twice", "daily", "every", "tab", "syrup",
    "قرص", "أقراص", "كبسولة", "شراب", "حقن", "مجم", "ملغ", "مل", "جرعة", "مرة", "مرتين",
    "ثلاث", "يومياً", "يوميا", "كل يوم", "amp", "iu",
)
_INSTR_MARKERS = (
    "before", "after", "with food", "without food", "sleep", "days", "hours", "bedtime",
    "قبل", "بعد", "مع الطعام", "بدون طعام", "عند النوم", "لمدة", "أيام", "ساعات", "صباحاً", "مساءً",
    "قبل الأكل", "بعد الأكل", "مع الأكل",
)


def _parse_prescription_text(transcript: str) -> Dict[str, object]:
    txt = transcript.strip()
    raw_lines = [ln.strip(" -\t") for ln in re.split(r"[\n\r]+", txt) if ln.strip()]
    meds: List[str] = []
    notes: List[str] = []
    instructions: List[str] = []

    for ln in raw_lines:
        if _any_marker(ln, _MED_MARKERS) and len(ln) >= 3:
            meds.append(ln)
        elif _any_marker(ln, _INSTR_MARKERS):
            instructions.append(ln)
        else:
            notes.append(ln)

    if len(raw_lines) <= 1 and txt:
        for sent in re.split(r"(?<=[.!؟])\s+", txt):
            s = sent.strip(" -\t")
            if not s:
                continue
            if _any_marker(s, _MED_MARKERS):
                meds.append(s)
            elif _any_marker(s, _INSTR_MARKERS):
                instructions.append(s)
            else:
                notes.append(s)

    seen = set()
    meds_unique = []
    for m in meds:
        key = m.lower() if not _ARABIC_RE.search(m) else m
        if key not in seen:
            seen.add(key)
            meds_unique.append(m)

    notes_text = "\n".join(notes).strip()
    instr_text = "\n".join(instructions).strip()
    return {
        "transcript": txt,
        "medications": meds_unique[:40],
        "notes": notes_text,
        "instructions": instr_text,
        "formattedText": _format_prescription(meds_unique, notes_text, instr_text),
    }


class WhisperService:
    _model = None

    @classmethod
    def _get_model(cls):
        if cls._model is not None:
            return cls._model
        try:
            from faster_whisper import WhisperModel
        except Exception as e:
            raise RuntimeError(
                "faster-whisper is not installed. Run: pip install faster-whisper"
            ) from e
        # medium improves Arabic; small is faster on low-RAM PCs (override via WHISPER_MODEL_SIZE).
        model_name = os.getenv("WHISPER_MODEL_SIZE", "small")
        device = os.getenv("WHISPER_DEVICE", "cpu")
        compute_type = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
        cls._model = WhisperModel(model_name, device=device, compute_type=compute_type)
        return cls._model

    @classmethod
    def _transcribe_file(cls, tmp_path: str) -> str:
        model = cls._get_model()
        segments, info = model.transcribe(tmp_path, **_whisper_transcribe_kwargs())
        transcript = " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()
        if not transcript:
            raise RuntimeError("No speech detected in audio")
        transcript = _normalize_arabic_medical_transcript(transcript)
        lang = getattr(info, "language", None) or _whisper_language() or "unknown"
        print(f"Whisper transcript lang={lang} chars={len(transcript)}")
        return transcript

    @classmethod
    def transcribe_prescription_audio(cls, audio_bytes: bytes, filename: str = "audio.m4a"):
        if not audio_bytes:
            raise RuntimeError("No audio payload provided")
        if len(audio_bytes) < 256:
            raise RuntimeError("Audio payload too small")

        suffix = os.path.splitext(filename)[1] or ".m4a"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name
        try:
            return _parse_prescription_text(cls._transcribe_file(tmp_path))
        finally:
            try:
                os.remove(tmp_path)
            except Exception:
                pass

    @classmethod
    def transcribe_audio_text(cls, audio_bytes: bytes, filename: str = "audio.m4a") -> str:
        if not audio_bytes:
            raise RuntimeError("No audio payload provided")
        if len(audio_bytes) < 256:
            raise RuntimeError("Audio payload too small")
        suffix = os.path.splitext(filename)[1] or ".m4a"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name
        try:
            return cls._transcribe_file(tmp_path)
        finally:
            try:
                os.remove(tmp_path)
            except Exception:
                pass


def _split_clinical_sections(txt: str) -> dict[str, str]:
    """Split long dictation into clinical sections by keywords."""
    markers = [
        ("symptoms", r"associated\s+symptoms|accompanying\s+symptoms|symptoms\s+include|الأعراض\s+المصاحبة|symptoms"),
        ("duration", r"duration|for\s+\d+\s+(?:day|days|week|weeks)|acute\s+symptoms|المدة|منذ"),
        ("history", r"medical\s+history|past\s+medical\s+history|التاريخ\s+المرضي|تاريخ\s+مرضي"),
        ("medications", r"current\s+medications|medications|takes|on\s+concor|الأدوية"),
        ("exam", r"physical\s+exam|on\s+examination|clinical\s+exam|الفحص\s+السريري"),
        ("impression", r"impression|assessment|diagnosis|likely|الانطباع|تشخيص\s+مبدئي"),
    ]
    positions: list[tuple[int, str, re.Match]] = []
    for key, pat in markers:
        m = re.search(pat, txt, flags=re.IGNORECASE)
        if m:
            positions.append((m.start(), key, m))
    positions.sort(key=lambda x: x[0])

    sections: dict[str, str] = {"complaint": txt}
    if not positions:
        return sections

    sections["complaint"] = txt[: positions[0][0]].strip(" ،,.")
    for i, (start, key, m) in enumerate(positions):
        end = positions[i + 1][0] if i + 1 < len(positions) else len(txt)
        chunk = txt[m.start() : end].strip(" ،,.")
        sections[key] = re.sub(rf"^{re.escape(m.group(0))}\s*", "", chunk).strip(" ،,.")

    return sections


def _extract_duration(txt: str) -> str:
    patterns = [
        r"duration[^.?!]{3,80}",
        r"for\s+\d+\s*(?:day|days|week|weeks|month|months)",
        r"acute\s+symptoms[^.?!]{3,60}",
        r"symptoms\s+(?:started|began)\s+[^.?!]{3,40}",
        r"المدة\s+منذ\s+[^.؟!،]{3,60}",
        r"منذ\s+(?:سبعة\s+أيام|أسبوعين?|ثلاث(?:ة)?\s+أيام)",
    ]
    for pat in patterns:
        m = re.search(pat, txt, flags=re.IGNORECASE)
        if m:
            return m.group(0).strip(" ،,.")
    return ""


def _extract_history_items(txt: str) -> List[str]:
    items: List[str] = []
    block = ""
    m = re.search(r"(?:التاريخ\s+المرضي|تاريخ\s+مرضي|بأمرضي)[^.؟!]*", txt, flags=re.IGNORECASE)
    if m:
        block = m.group(0)
    else:
        block = txt
    known = [
        (r"hypertension(?:\s+for\s+[^.?!]+)?", "hypertension"),
        (r"high\s+blood\s+pressure(?:\s+for\s+[^.?!]+)?", "high blood pressure"),
        (r"high\s+cholesterol", "high cholesterol"),
        (r"diabetes(?:\s+mellitus)?", "diabetes"),
        (r"asthma", "asthma"),
        (r"ضغط\s+عالي(?:\s+من\s+[^.،]+)?", "ضغط عالي"),
        (r"كولسترول\s+مرتفع", "كولسترول مرتفع"),
    ]
    for pat, _label in known:
        mm = re.search(pat, block, flags=re.IGNORECASE)
        if mm:
            items.append(mm.group(0).strip())
    # Prefer one combined history sentence when present
    for hist_pat in (
        r"medical\s+history[^.?!]{5,120}",
        r"(?:التاريخ\s+المرضي|تاريخ\s+مرضي)[^.؟!]{5,120}",
    ):
        m_hist = re.search(hist_pat, txt, flags=re.IGNORECASE)
        if m_hist:
            return [m_hist.group(0).strip(" ،,.")]
    return items


def _extract_medications(txt: str) -> List[str]:
    meds: List[str] = []
    block_m = re.search(
        r"(?:current\s+medications|medications|taking|on\s+)[^.?!]*|"
        r"(?:الأدوية\s+الحالية|الأدوية|يتناولها)[^.؟!]*",
        txt,
        flags=re.IGNORECASE,
    )
    block = block_m.group(0) if block_m else txt
    drug_patterns = [
        r"\bConcor\s+\d+\s*mg\b",
        r"\bAtorvastatin\s+\d+\s*mg\b",
        r"\b\w+\s+\d+\s*(?:mg|ml|milligram|milligrams)\b",
        r"كونكور\s+\d+\s*ملليجرام",
        r"أتورستات(?:ين)?\s+\d+\s*ملليجرام",
    ]
    for pat in drug_patterns:
        for m in re.finditer(pat, block, flags=re.IGNORECASE):
            meds.append(m.group(0).strip())
    if not meds:
        m_line = re.search(
            r"(?:current\s+medications|الأدوية\s+الحالية)[^.?!؟]{5,120}",
            block,
            flags=re.IGNORECASE,
        )
        if m_line:
            meds.append(m_line.group(0).strip(" ،,."))
    return meds


def _extract_impression(txt: str) -> str:
    patterns = [
        r"(?:impression|assessment|diagnosis)[^.?!]{3,120}",
        r"(?:acute\s+)?GERD[^.?!]*",
        r"severe\s+heartburn[^.?!]*",
        r"gastric\s+ulcer[^.?!]*",
        r"ارتجاع\s+معدي\s+مريء[^.؟!]*",
    ]
    for pat in patterns:
        m = re.search(pat, txt, flags=re.IGNORECASE)
        if m:
            return m.group(0).strip(" ،,.")
    return ""


def extract_consultation_report(transcript: str) -> Dict[str, object]:
    txt = _normalize_medical_transcript(transcript.strip())
    sections = _split_clinical_sections(txt)

    complaint = sections.get("complaint", "").strip()
    m_cc = re.search(
        r"(?:the\s+patient\s+)?(?:complains?\s+of|presents?\s+with|reports?)[^.?!,]+|"
        r"(?:المريض\s+)?(?:يشكو|يعاني)[^.؟!،]+",
        complaint,
        flags=re.IGNORECASE,
    )
    chief_complaint = (
        m_cc.group(0).strip(" ،,.")
        if m_cc
        else complaint.split(".")[0].split("،")[0].strip()
    )

    symptoms_block = sections.get("symptoms", "")
    symptom_terms = [
        "nausea", "heartburn", "bloating", "cramps", "pain", "fever", "cough",
        "vomiting", "dizziness", "fatigue", "epigastric",
        "غثيان", "حموضة", "غازات", "تقلصات", "حرقان",
    ]
    symptoms: List[str] = []
    if symptoms_block:
        symptoms.append(symptoms_block)
    else:
        m_sym = re.search(
            r"(?:associated\s+symptoms|symptoms\s+include)[^.?!]+|الأعراض\s+المصاحبة[^.؟!]+",
            txt,
            flags=re.IGNORECASE,
        )
        if m_sym:
            symptoms.append(m_sym.group(0).strip())
    for term in symptom_terms:
        if _contains_marker(txt, term) and term not in symptoms:
            symptoms.append(term)

    duration = _extract_duration(txt)
    if not duration and sections.get("duration"):
        duration = sections["duration"]

    history = _extract_history_items(txt)
    meds = _extract_medications(txt)
    exam = sections.get("exam", "")
    impression = _extract_impression(txt)

    doctor_notes_parts = [
        p
        for p in [symptoms_block, duration, sections.get("history", ""), exam]
        if p and p.strip()
    ]
    doctor_notes = "\n".join(doctor_notes_parts) if doctor_notes_parts else txt

    if not impression:
        lang = _whisper_language()
        if lang == "ar":
            impression = "لم يُذكر انطباع سريري صريح في التفريغ."
        elif lang == "en":
            impression = "Clinical impression not explicitly stated in transcript."
        else:
            impression = (
                "Clinical impression not explicitly stated. "
                "/ لم يُذكر انطباع سريري صريح."
            )

    highlighted = [t for t in symptom_terms if _contains_marker(txt, t)]
    for h in history:
        highlighted.extend(h.split())

    def uniq(items: List[str]) -> List[str]:
        seen = set()
        out = []
        for it in items:
            k = it.lower() if not _ARABIC_RE.search(it) else it
            if not it or k in seen:
                continue
            seen.add(k)
            out.append(it)
        return out

    report = {
        "chief_complaint": chief_complaint,
        "symptoms": uniq(symptoms)[:20],
        "duration": duration,
        "medical_history": uniq(history)[:20],
        "medications": uniq(meds)[:20],
        "doctor_notes": doctor_notes[:2000],
        "impression": impression,
    }
    return {
        "transcript": txt,
        "report": report,
        "highlighted_keywords": uniq(highlighted)[:40],
    }
