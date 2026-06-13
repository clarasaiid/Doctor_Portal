import uuid
from datetime import date, datetime, timedelta
from difflib import SequenceMatcher
from typing import Optional, Tuple
from sqlalchemy.orm import Session, joinedload
import models, schemas
from fastapi.encoders import jsonable_encoder

# Patient CRUD
def get_patient(db: Session, patient_id: str):
    return db.query(models.Patient).filter(models.Patient.id == patient_id).first()

def get_patients(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Patient).offset(skip).limit(limit).all()

def create_patient(db: Session, patient: schemas.PatientCreate):
    db_patient = models.Patient(**patient.model_dump())
    db.add(db_patient)
    db.commit()
    db.refresh(db_patient)
    return db_patient

# Appointment CRUD
def get_appointments(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Appointment).offset(skip).limit(limit).all()

def create_appointment(db: Session, appointment: schemas.AppointmentCreate):
    db_appointment = models.Appointment(**appointment.model_dump())
    db.add(db_appointment)
    db.commit()
    db.refresh(db_appointment)
    return db_appointment

# Visit CRUD
def get_visits(db: Session, patient_id: str = None, skip: int = 0, limit: int = 100):
    query = db.query(models.Visit)
    if patient_id:
        query = query.filter(models.Visit.patientId == patient_id)
    return query.offset(skip).limit(limit).all()

def create_visit(db: Session, visit: schemas.VisitCreate):
    # vitalSigns is nested, models expects JSON, Pydantic model_dump handles it
    db_visit = models.Visit(**visit.model_dump())
    db.add(db_visit)
    db.commit()
    db.refresh(db_visit)
    return db_visit

# Lab Report CRUD
def get_lab_reports(db: Session, patient_id: str = None, skip: int = 0, limit: int = 100):
    query = db.query(models.LabReport)
    if patient_id:
        query = query.filter(models.LabReport.patientId == patient_id)
    return query.offset(skip).limit(limit).all()

def create_lab_report(db: Session, report: schemas.LabReportCreate):
    db_report = models.LabReport(**report.model_dump())
    db.add(db_report)
    db.commit()
    db.refresh(db_report)
    return db_report


def create_prescription(db: Session, patient_id: str, body: schemas.PrescriptionCreate):
    p = models.PrescriptionRecord(
        id=f"rx-{uuid.uuid4().hex[:12]}",
        patientId=patient_id,
        doctorId=body.doctorId,
        doctorName=body.doctorName,
        bodyText=body.bodyText,
        transcriptText=body.transcriptText,
        medications=body.medications,
        notes=body.notes,
        instructions=body.instructions,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def list_prescriptions(db: Session, patient_id: str):
    return (
        db.query(models.PrescriptionRecord)
        .filter(models.PrescriptionRecord.patientId == patient_id)
        .order_by(models.PrescriptionRecord.createdAt.desc())
        .all()
    )


def create_consultation_report(db: Session, patient_id: str, body: schemas.ConsultationReportCreate):
    r = models.ConsultationReport(
        id=f"consult-{uuid.uuid4().hex[:12]}",
        patientId=patient_id,
        doctorId=body.doctorId,
        doctorName=body.doctorName,
        transcript=body.transcript,
        reportJson=body.report.model_dump(),
    )
    db.add(r)
    db.commit()
    db.refresh(r)
    return r


def list_consultation_reports(db: Session, patient_id: str):
    return (
        db.query(models.ConsultationReport)
        .filter(models.ConsultationReport.patientId == patient_id)
        .order_by(models.ConsultationReport.createdAt.desc())
        .all()
    )

# Alert CRUD
def get_alerts(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Alert).offset(skip).limit(limit).all()

def create_alert(db: Session, alert: schemas.AlertCreate):
    db_alert = models.Alert(**alert.model_dump())
    db.add(db_alert)
    db.commit()
    db.refresh(db_alert)
    return db_alert

# AI Notification CRUD
def get_ai_notifications(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.AiNotification).order_by(models.AiNotification.timestamp.desc()).offset(skip).limit(limit).all()

def create_ai_notification(db: Session, notification: schemas.AiNotificationCreate):
    db_notification = models.AiNotification(**notification.model_dump())
    db.add(db_notification)
    db.commit()
    db.refresh(db_notification)
    return db_notification


def update_appointment_finance(db: Session, appointment_id: str, patch: schemas.AppointmentFinancePatch):
    a = db.query(models.Appointment).filter(models.Appointment.id == appointment_id).first()
    if not a:
        return None
    for k, v in patch.model_dump(exclude_unset=True).items():
        setattr(a, k, v)
    db.commit()
    db.refresh(a)
    return a


def list_expenses_for_appointment(db: Session, appointment_id: str):
    return (
        db.query(models.AppointmentExpense)
        .filter(models.AppointmentExpense.appointmentId == appointment_id)
        .all()
    )


def create_appointment_expense(db: Session, appointment_id: str, body: schemas.AppointmentExpenseCreate):
    e = models.AppointmentExpense(
        id=f"ex-{uuid.uuid4().hex[:10]}",
        appointmentId=appointment_id,
        description=body.description,
        amount=body.amount,
        category=body.category,
    )
    db.add(e)
    db.commit()
    db.refresh(e)
    return e


def delete_appointment_expense(db: Session, expense_id: str) -> bool:
    e = db.query(models.AppointmentExpense).filter(models.AppointmentExpense.id == expense_id).first()
    if not e:
        return False
    db.delete(e)
    db.commit()
    return True


def get_patient_finance(db: Session, patient_id: str) -> Optional[schemas.PatientFinanceSummary]:
    p = get_patient(db, patient_id)
    if not p:
        return None
    appts = (
        db.query(models.Appointment)
        .filter(models.Appointment.patientId == patient_id)
        .order_by(models.Appointment.date, models.Appointment.time)
        .all()
    )
    currency = "EGP"
    rows: list[schemas.PatientFinanceAppointmentRow] = []
    t_consult = 0.0
    t_exp = 0.0
    t_paid = 0.0
    for a in appts:
        exps = list_expenses_for_appointment(db, a.id)
        exp_total = sum(float(e.amount or 0) for e in exps)
        cf = float(a.consultationFee or 0)
        ap = float(a.amountPaid or 0)
        grand = cf + exp_total
        balance = grand - ap
        t_consult += cf
        t_exp += exp_total
        t_paid += ap
        currency = a.currency or currency
        rows.append(
            schemas.PatientFinanceAppointmentRow(
                appointment=schemas.Appointment.model_validate(a),
                expenses=[schemas.AppointmentExpense.model_validate(x) for x in exps],
                expensesTotal=exp_total,
                grandTotal=grand,
                balanceDue=balance,
            )
        )
    return schemas.PatientFinanceSummary(
        patientId=p.id,
        patientName=p.name,
        currency=currency,
        totalConsultationFees=t_consult,
        totalExpenses=t_exp,
        totalPaid=t_paid,
        totalDue=t_consult + t_exp - t_paid,
        appointments=rows,
    )


def _parse_appointment_date(s: str) -> Optional[date]:
    if not s:
        return None
    try:
        return datetime.strptime(s[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def _revenue_today_week_month(appointments: list, today: date) -> Tuple[float, float, float]:
    """Sum amountPaid (cash collected) for non-cancelled visits on date, in ISO week, and in calendar month."""
    today_r = 0.0
    week_r = 0.0
    month_r = 0.0
    start_week = today - timedelta(days=today.weekday())
    end_week = start_week + timedelta(days=6)
    for a in appointments:
        if a.status == models.AppointmentStatus.cancelled:
            continue
        ad = _parse_appointment_date(a.date)
        if ad is None:
            continue
        ap = float(a.amountPaid or 0)
        if ad == today:
            today_r += ap
        if start_week <= ad <= end_week:
            week_r += ap
        if ad.year == today.year and ad.month == today.month:
            month_r += ap
    return today_r, week_r, month_r


def get_finance_overview(db: Session, doctor_id: str) -> schemas.FinanceOverview:
    appts = (
        db.query(models.Appointment)
        .filter(models.Appointment.doctorId == doctor_id)
        .order_by(models.Appointment.date.desc(), models.Appointment.time.desc())
        .all()
    )
    currency = "EGP"
    total_collected = 0.0
    total_out = 0.0
    overview_rows: list[schemas.FinanceOverviewRow] = []
    for a in appts:
        exps = list_expenses_for_appointment(db, a.id)
        exp_total = sum(float(e.amount or 0) for e in exps)
        cf = float(a.consultationFee or 0)
        ap = float(a.amountPaid or 0)
        grand = cf + exp_total
        balance = max(0.0, grand - ap)
        currency = a.currency or currency
        total_collected += ap
        total_out += balance
        overview_rows.append(
            schemas.FinanceOverviewRow(
                appointmentId=a.id,
                patientId=a.patientId,
                patientName=a.patientName,
                date=a.date,
                time=a.time,
                doctorId=a.doctorId,
                consultationFee=cf,
                amountPaid=ap,
                expensesTotal=exp_total,
                balanceDue=balance,
                paymentStatus=a.paymentStatus or "pending",
                currency=a.currency or "EGP",
            )
        )
    rt, rw, rm = _revenue_today_week_month(appts, date.today())
    return schemas.FinanceOverview(
        currency=currency,
        totalCollected=total_collected,
        totalOutstanding=total_out,
        appointmentCount=len(appts),
        revenueToday=rt,
        revenueWeek=rw,
        revenueMonth=rm,
        rows=overview_rows,
    )


def get_finance_clinic_overview(db: Session) -> schemas.FinanceOverview:
    """All appointments (receptionist desk — whole clinic)."""
    appts = (
        db.query(models.Appointment)
        .order_by(models.Appointment.date.desc(), models.Appointment.time.desc())
        .all()
    )
    currency = "EGP"
    total_collected = 0.0
    total_out = 0.0
    overview_rows: list[schemas.FinanceOverviewRow] = []
    for a in appts:
        exps = list_expenses_for_appointment(db, a.id)
        exp_total = sum(float(e.amount or 0) for e in exps)
        cf = float(a.consultationFee or 0)
        ap = float(a.amountPaid or 0)
        grand = cf + exp_total
        balance = max(0.0, grand - ap)
        currency = a.currency or currency
        total_collected += ap
        total_out += balance
        overview_rows.append(
            schemas.FinanceOverviewRow(
                appointmentId=a.id,
                patientId=a.patientId,
                patientName=a.patientName,
                date=a.date,
                time=a.time,
                doctorId=a.doctorId,
                consultationFee=cf,
                amountPaid=ap,
                expensesTotal=exp_total,
                balanceDue=balance,
                paymentStatus=a.paymentStatus or "pending",
                currency=a.currency or "EGP",
            )
        )
    rt, rw, rm = _revenue_today_week_month(appts, date.today())
    return schemas.FinanceOverview(
        currency=currency,
        totalCollected=total_collected,
        totalOutstanding=total_out,
        appointmentCount=len(appts),
        revenueToday=rt,
        revenueWeek=rw,
        revenueMonth=rm,
        rows=overview_rows,
    )


def find_best_patient_match(
    db: Session, extracted_name: Optional[str]
) -> Tuple[Optional[models.Patient], float]:
    """Fuzzy match extracted OCR name to a DB patient (for auto-linking)."""
    if not extracted_name or extracted_name in (
        "Not Found",
        "Error",
        "Patient Name Not Found",
    ):
        return None, 0.0
    en = extracted_name.strip().lower()
    best: Optional[models.Patient] = None
    best_r = 0.0
    for p in db.query(models.Patient).all():
        r = SequenceMatcher(None, en, (p.name or "").lower().strip()).ratio()
        if r > best_r:
            best_r = r
            best = p
    if best_r >= 0.82 and best is not None:
        return best, best_r
    return None, best_r


def create_medical_extraction_stored(
    db: Session,
    patient_id: Optional[str],
    match_score: Optional[float],
    filename: Optional[str],
    mime: str,
    ocr_payload: dict,
) -> models.MedicalReportExtraction:
    extraction_id = f"mre-{uuid.uuid4().hex[:12]}"
    structured = ocr_payload.get("structured") if isinstance(ocr_payload, dict) else None
    notes_join = None
    fac = None
    if isinstance(structured, dict):
        segs = structured.get("notes_segments") or []
        if segs:
            notes_join = "\n".join(segs)
        fac = structured.get("facility_guess")

    q = ocr_payload.get("quality_score") if isinstance(ocr_payload, dict) else None
    ocr_q = float(q) if isinstance(q, (int, float)) else None
    extraction_version = "1.0"
    if isinstance(structured, dict) and structured.get("schema_version"):
        extraction_version = str(structured.get("schema_version"))

    row = models.MedicalReportExtraction(
        id=extraction_id,
        patientId=patient_id,
        patientNameExtracted=ocr_payload.get("patient_name")
        if isinstance(ocr_payload, dict)
        else None,
        patientMatchScore=match_score,
        sourceFilename=filename,
        sourceMime=mime or "application/octet-stream",
        rawTextFull="\n".join(ocr_payload.get("ocr_lines") or [])
        if isinstance(ocr_payload, dict)
        else None,
        structuredJson=ocr_payload if isinstance(ocr_payload, dict) else None,
        ocrQualityScore=ocr_q,
        reportDate=ocr_payload.get("test_date") if isinstance(ocr_payload, dict) else None,
        facilityName=fac,
        additionalNotes=notes_join,
        extractionVersion=extraction_version,
    )
    db.add(row)

    tests = structured.get("tests") if isinstance(structured, dict) else []
    if not tests and isinstance(ocr_payload, dict):
        for gt in ocr_payload.get("general_tests") or []:
            if not isinstance(gt, dict):
                continue
            tests.append(
                {
                    "test_name": gt.get("name"),
                    "value_text": gt.get("value"),
                    "unit": gt.get("unit"),
                    "reference_range_text": gt.get("reference_range"),
                    "status_flag": gt.get("status"),
                }
            )
        for gt in ocr_payload.get("differential_counts") or []:
            if not isinstance(gt, dict):
                continue
            tests.append(
                {
                    "test_name": gt.get("name"),
                    "value_text": gt.get("value"),
                    "unit": gt.get("unit"),
                    "reference_range_text": gt.get("reference_range"),
                    "status_flag": gt.get("status"),
                }
            )
    for idx, t in enumerate(tests or []):
        if not isinstance(t, dict):
            continue
        tl = models.MedicalReportTestLine(
            id=f"mrtl-{uuid.uuid4().hex[:14]}",
            extractionId=extraction_id,
            lineIndex=idx,
            testName=(t.get("test_name") or "")[:500],
            valueText=t.get("value_text"),
            valueNumeric=t.get("value_numeric"),
            unit=t.get("unit"),
            referenceRangeText=t.get("reference_range_text"),
            refLow=t.get("ref_low"),
            refHigh=t.get("ref_high"),
            statusFlag=t.get("status_flag"),
            sectionName=t.get("section"),
            rawLineContext=(
                ((t.get("evidence") or {}).get("source_text"))
                if isinstance(t.get("evidence"), dict)
                else None
            ),
        )
        db.add(tl)

    db.commit()
    db.refresh(row)
    return row


def list_medical_extractions_for_patient(
    db: Session, patient_id: str
) -> list[models.MedicalReportExtraction]:
    rows = (
        db.query(models.MedicalReportExtraction)
        .options(joinedload(models.MedicalReportExtraction.test_lines))
        .filter(models.MedicalReportExtraction.patientId == patient_id)
        .order_by(models.MedicalReportExtraction.createdAt.desc())
        .all()
    )
    for r in rows:
        if r.test_lines:
            r.test_lines.sort(key=lambda x: x.lineIndex)
    return rows


def attach_inference_to_extraction(
    db: Session, extraction_id: str, inference: dict
) -> Optional[models.MedicalReportExtraction]:
    row = get_medical_extraction_by_id(db, extraction_id)
    if not row:
        return None
    base = row.structuredJson if isinstance(row.structuredJson, dict) else {}
    row.structuredJson = {
        **base,
        "clinical_features": inference.get("structured_features"),
        "prediabetes_risk": inference.get("prediabetes_risk"),
        "complications_risk": inference.get("complications_risk"),
        "shap_explanation": inference.get("shap_explanation"),
        "progression_forecast": inference.get("progression_forecast"),
        "inference_status": inference.get("inference_status"),
        "extraction_mode": inference.get("extraction_mode"),
    }
    db.commit()
    db.refresh(row)
    return row


def get_medical_extraction_by_id(
    db: Session, extraction_id: str
) -> Optional[models.MedicalReportExtraction]:
    r = (
        db.query(models.MedicalReportExtraction)
        .options(joinedload(models.MedicalReportExtraction.test_lines))
        .filter(models.MedicalReportExtraction.id == extraction_id)
        .first()
    )
    if r and r.test_lines:
        r.test_lines.sort(key=lambda x: x.lineIndex)
    return r
