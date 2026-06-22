import uuid
from datetime import date, datetime, timedelta
from difflib import SequenceMatcher
from typing import Optional, Tuple
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload
import models, schemas
from fastapi.encoders import jsonable_encoder
from auth_utils import hash_password, verify_password

# Staff CRUD
def get_staff(db: Session, staff_id: str):
    return db.query(models.Staff).filter(models.Staff.id == staff_id).first()


def get_staff_by_email(db: Session, email: str):
    return db.query(models.Staff).filter(models.Staff.email == email.strip().lower()).first()


def list_staff(db: Session, role: Optional[str] = None):
    q = db.query(models.Staff)
    if role:
        q = q.filter(models.Staff.role == role)
    return q.order_by(models.Staff.name).all()


def list_doctors(db: Session):
    return list_staff(db, role=models.StaffRole.doctor.value)


def get_staff_name(db: Session, staff_id: str) -> str:
    row = get_staff(db, staff_id)
    return row.name if row else staff_id


def _next_staff_id(db: Session, role: models.StaffRole) -> str:
    prefix = "d" if role == models.StaffRole.doctor else "r"
    rows = db.query(models.Staff).filter(models.Staff.id.like(f"{prefix}%")).all()
    nums = []
    for row in rows:
        suffix = row.id[len(prefix) :]
        if suffix.isdigit():
            nums.append(int(suffix))
    return f"{prefix}{(max(nums, default=0) + 1)}"


def create_staff_account(db: Session, data: schemas.StaffSignup):
    email = data.email.strip().lower()
    if get_staff_by_email(db, email):
        return None, "An account with this email already exists"
    role = models.StaffRole.doctor if data.role == "doctor" else models.StaffRole.receptionist
    staff_id = _next_staff_id(db, role)
    row = models.Staff(
        id=staff_id,
        role=role,
        name=data.name.strip(),
        email=email,
        passwordHash=hash_password(data.password),
        phone=data.phone.strip() if data.phone else None,
        specialty=data.specialty.strip() if data.specialty else None,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, None


def authenticate_staff(db: Session, email: str, password: str):
    row = get_staff_by_email(db, email.strip().lower())
    if not row:
        return None, "Invalid email or password"
    if not verify_password(password, row.passwordHash):
        return None, "Invalid email or password"
    return row, None

# Patient CRUD
def get_patient(db: Session, patient_id: str):
    return db.query(models.Patient).filter(models.Patient.id == patient_id).first()

def get_patients(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Patient).order_by(models.Patient.name).offset(skip).limit(limit).all()


def search_patients(db: Session, q: str, skip: int = 0, limit: int = 20):
    term = f"%{q.strip().lower()}%"
    return (
        db.query(models.Patient)
        .filter(
            or_(
                func.lower(models.Patient.name).like(term),
                func.lower(models.Patient.email).like(term),
                models.Patient.phone.like(term),
                func.lower(models.Patient.id).like(term),
            )
        )
        .order_by(models.Patient.name)
        .offset(skip)
        .limit(limit)
        .all()
    )

def create_patient(db: Session, patient: schemas.PatientCreate):
    db_patient = models.Patient(**patient.model_dump())
    db.add(db_patient)
    db.commit()
    db.refresh(db_patient)
    return db_patient

# Appointment CRUD
def get_appointments(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    doctor_id: Optional[str] = None,
    date: Optional[str] = None,
    from_date: Optional[str] = None,
):
    q = db.query(models.Appointment)
    if doctor_id:
        q = q.filter(models.Appointment.doctorId == doctor_id)
    if date:
        q = q.filter(models.Appointment.date == date)
    if from_date:
        q = q.filter(models.Appointment.date >= from_date)
    return (
        q.order_by(models.Appointment.date, models.Appointment.time)
        .offset(skip)
        .limit(limit)
        .all()
    )

def _placeholder_vitals(recorded_date: str, time: str) -> dict:
    return {
        "bloodPressure": "—",
        "heartRate": 0,
        "temperature": 0.0,
        "respiratoryRate": 0,
        "oxygenSaturation": 0,
        "weight": 0.0,
        "height": 0.0,
        "recordedAt": f"{recorded_date}T{time}:00",
    }


def _appointment_visit_type(appt_type: str) -> str:
    return "new" if appt_type == "new" else "follow-up"


def _appointment_type_label(appt_type) -> str:
    raw = appt_type.value if hasattr(appt_type, "value") else str(appt_type)
    labels = {"follow-up": "follow up", "new": "new patient", "surgery": "surgery"}
    return labels.get(raw, raw.replace("_", " "))


def create_appointment(db: Session, appointment: schemas.AppointmentCreate):
    patient = get_patient(db, appointment.patientId)
    if not patient:
        return None

    existing = db.query(models.Appointment).filter(models.Appointment.id == appointment.id).first()
    if existing:
        return existing

    data = appointment.model_dump()
    data["patientName"] = patient.name
    db_appointment = models.Appointment(**data)
    db.add(db_appointment)

    visit_id = f"v-{appointment.id}"
    if not db.query(models.Visit).filter(models.Visit.id == visit_id).first():
        db.add(
            models.Visit(
                id=visit_id,
                patientId=appointment.patientId,
                date=appointment.date,
                type=_appointment_visit_type(appointment.type),
                chiefComplaint="Scheduled appointment — pending consultation",
                diagnosis="Pending",
                notes=f"Booked for {appointment.time}. Type: {_appointment_type_label(appointment.type)}. Awaiting check-in.",
                doctorId=appointment.doctorId,
                vitalSigns=_placeholder_vitals(appointment.date, appointment.time),
            )
        )

    patient.assignedDoctorId = appointment.doctorId
    if not patient.lastVisit or appointment.date >= patient.lastVisit:
        patient.lastVisit = appointment.date

    alert_id = f"alert-appt-{appointment.id}"
    if not db.query(models.Alert).filter(models.Alert.id == alert_id).first():
        db.add(
            models.Alert(
                id=alert_id,
                type="general",
                severity="low",
                patientId=patient.id,
                patientName=patient.name,
                message=f"Appointment scheduled {appointment.date} at {appointment.time} ({appointment.type})",
                date=appointment.date,
                read=False,
            )
        )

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

    patient = get_patient(db, patient_id)
    if patient and body.medications:
        merged = list(patient.currentMedications or [])
        for med in body.medications:
            m = (med or "").strip()
            if m and m not in merged:
                merged.append(m)
        patient.currentMedications = merged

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

def update_alert_read(db: Session, alert_id: str, read: bool):
    db_alert = db.query(models.Alert).filter(models.Alert.id == alert_id).first()
    if not db_alert:
        return None
    db_alert.read = read
    db.commit()
    db.refresh(db_alert)
    return db_alert

# Staff messaging CRUD
def get_staff_messages(db: Session, user_id: str, peer_id: str, limit: int = 200):
    return (
        db.query(models.StaffMessage)
        .filter(
            ((models.StaffMessage.senderId == user_id) & (models.StaffMessage.recipientId == peer_id))
            | ((models.StaffMessage.senderId == peer_id) & (models.StaffMessage.recipientId == user_id))
        )
        .order_by(models.StaffMessage.createdAt.asc())
        .limit(limit)
        .all()
    )


def create_staff_message(db: Session, data: schemas.StaffMessageCreate, msg_id: str):
    row = models.StaffMessage(id=msg_id, read=False, **data.model_dump())
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def mark_staff_messages_read(db: Session, user_id: str, peer_id: str):
    updated = (
        db.query(models.StaffMessage)
        .filter(
            models.StaffMessage.senderId == peer_id,
            models.StaffMessage.recipientId == user_id,
            models.StaffMessage.read.is_(False),
        )
        .update({models.StaffMessage.read: True})
    )
    db.commit()
    return updated


def count_unread_staff(db: Session, user_id: str) -> int:
    return (
        db.query(models.StaffMessage)
        .filter(models.StaffMessage.recipientId == user_id, models.StaffMessage.read.is_(False))
        .count()
    )


# Patient messaging CRUD (doctor portal; patient portal connects later)
def get_patient_messages(db: Session, doctor_id: str, patient_id: str, limit: int = 200):
    return (
        db.query(models.PatientMessage)
        .filter(
            models.PatientMessage.doctorId == doctor_id,
            models.PatientMessage.patientId == patient_id,
        )
        .order_by(models.PatientMessage.createdAt.asc())
        .limit(limit)
        .all()
    )


def get_patient_threads(db: Session, doctor_id: str):
    rows = (
        db.query(models.PatientMessage)
        .filter(models.PatientMessage.doctorId == doctor_id)
        .order_by(models.PatientMessage.createdAt.desc())
        .all()
    )
    threads: dict[str, dict] = {}
    for r in rows:
        if r.patientId not in threads:
            unread = sum(
                1
                for x in rows
                if x.patientId == r.patientId and not x.read and x.senderRole == "patient"
            )
            threads[r.patientId] = {
                "patientId": r.patientId,
                "patientName": r.patientName,
                "lastMessage": r.body,
                "lastAt": r.createdAt.isoformat() if r.createdAt else None,
                "unreadCount": unread,
            }
    return list(threads.values())


def create_patient_message(db: Session, data: schemas.PatientMessageCreate, msg_id: str):
    row = models.PatientMessage(id=msg_id, read=False, **data.model_dump())
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def mark_patient_thread_read(db: Session, doctor_id: str, patient_id: str):
    updated = (
        db.query(models.PatientMessage)
        .filter(
            models.PatientMessage.doctorId == doctor_id,
            models.PatientMessage.patientId == patient_id,
            models.PatientMessage.senderRole == "patient",
            models.PatientMessage.read.is_(False),
        )
        .update({models.PatientMessage.read: True})
    )
    db.commit()
    return updated


def count_unread_patient(db: Session, doctor_id: str) -> int:
    return (
        db.query(models.PatientMessage)
        .filter(
            models.PatientMessage.doctorId == doctor_id,
            models.PatientMessage.senderRole == "patient",
            models.PatientMessage.read.is_(False),
        )
        .count()
    )

# AI Notification CRUD
def get_ai_notifications(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.AiNotification).order_by(models.AiNotification.timestamp.desc()).offset(skip).limit(limit).all()

def create_ai_notification(db: Session, notification: schemas.AiNotificationCreate):
    db_notification = models.AiNotification(**notification.model_dump())
    db.add(db_notification)
    db.commit()
    db.refresh(db_notification)
    return db_notification


def update_appointment(db: Session, appointment_id: str, patch: schemas.AppointmentPatch):
    a = db.query(models.Appointment).filter(models.Appointment.id == appointment_id).first()
    if not a:
        return None
    data = patch.model_dump(exclude_unset=True)
    if data.get("checkInStatus") == "checked-in":
        others = (
            db.query(models.Appointment)
            .filter(
                models.Appointment.id != appointment_id,
                models.Appointment.date == a.date,
                models.Appointment.doctorId == a.doctorId,
                models.Appointment.checkInStatus.in_(["checked-in", "in-progress"]),
            )
            .all()
        )
        for other in others:
            other.checkInStatus = "completed"
    for k, v in data.items():
        setattr(a, k, v)
    db.commit()
    db.refresh(a)
    return a


def update_appointment_finance(db: Session, appointment_id: str, patch: schemas.AppointmentPatch):
    return update_appointment(db, appointment_id, patch)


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
        if a.status != models.AppointmentStatus.cancelled:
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
        if a.status != models.AppointmentStatus.cancelled:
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
