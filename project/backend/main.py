import asyncio
from functools import partial

from fastapi import FastAPI, File, UploadFile, Depends, HTTPException, Request, Query, Form, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from typing import List, Optional
import crud, models, schemas
from database import SessionLocal, engine
import logging
from ai_service import AIService
from paddle_ocr_service import PaddleOCRService
from whisper_service import WhisperService, extract_consultation_report
import pipeline_store
import clinical_pipeline
import datetime
import uuid
import json
from migrate_finance import migrate_finance_schema
from websocket_manager import manager as ws_manager

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Create tables
try:
    print("Connecting to database...")
    models.Base.metadata.create_all(bind=engine)
    migrate_finance_schema(engine)
    print("Database tables verified/created successfully.")
except Exception as e:
    print(f"Warning: Database connection failed: {e}")
    print("PostgreSQL endpoints will not work, but OCR/AI Assistant is still available.")

app = FastAPI(title="Doctor System API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def log_requests(request: Request, call_next):
    import time
    start_time = time.time()
    try:
        response = await call_next(request)
        process_time = time.time() - start_time
        with open("request_log.txt", "a") as f:
            f.write(f"{datetime.datetime.now()} - {request.method} {request.url.path} - {response.status_code} - {process_time:.4f}s\n")
        return response
    except Exception as e:
        import traceback
        with open("request_log.txt", "a") as f:
            f.write(f"{datetime.datetime.now()} - ERROR - {request.method} {request.url.path} - {str(e)}\n")
            f.write(traceback.format_exc() + "\n")
        raise e

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Global error caught: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"message": "Internal Server Error", "detail": str(exc)},
    )

# Dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

@app.get("/health")
def health_check():
    """Lightweight check for the mobile app / load balancers."""
    db = SessionLocal()
    try:
        db.query(models.Patient).limit(1).all()
        return {"ok": True, "database": "connected"}
    except Exception as e:
        return JSONResponse(
            status_code=503,
            content={"ok": False, "database": "error", "detail": str(e)},
        )
    finally:
        db.close()


@app.post("/auth/signup", response_model=schemas.AuthSession)
def signup_staff(body: schemas.StaffSignup, db: Session = Depends(get_db)):
    created, err = crud.create_staff_account(db, body)
    if created is None:
        raise HTTPException(status_code=400, detail=err or "Could not create account")
    return schemas.AuthSession(
        role=created.role.value,
        userId=created.id,
        userName=created.name,
        identifier=created.email,
        phone=created.phone,
        specialty=created.specialty,
    )


@app.post("/auth/login", response_model=schemas.AuthSession)
def login_staff(body: schemas.StaffLogin, db: Session = Depends(get_db)):
    row, err = crud.authenticate_staff(db, body.email, body.password)
    if row is None:
        raise HTTPException(status_code=401, detail=err or "Login failed")
    return schemas.AuthSession(
        role=row.role.value,
        userId=row.id,
        userName=row.name,
        identifier=row.email,
        phone=row.phone,
        specialty=row.specialty,
    )


@app.get("/staff/doctors", response_model=List[schemas.StaffPublic])
def list_doctors(db: Session = Depends(get_db)):
    return crud.list_doctors(db)


@app.get("/staff/", response_model=List[schemas.StaffPublic])
def list_staff(role: Optional[str] = Query(default=None), db: Session = Depends(get_db)):
    return crud.list_staff(db, role=role)


@app.get("/health/ocr")
def ocr_health_check():
    """Check whether the Paddle OCR microservice (port 8001) is reachable."""
    import requests
    from paddle_ocr_service import PADDLE_OCR_BASE

    try:
        r = requests.get(f"{PADDLE_OCR_BASE}/health", timeout=5)
        if r.status_code == 200:
            return {"ok": True, "ocr": "connected", "base": PADDLE_OCR_BASE}
        return JSONResponse(
            status_code=503,
            content={"ok": False, "ocr": "error", "status": r.status_code},
        )
    except Exception as e:
        return JSONResponse(
            status_code=503,
            content={
                "ok": False,
                "ocr": "unavailable",
                "detail": str(e),
                "hint": "Start: cd project/paddle_ocr_backend && python -m uvicorn main:app --host 127.0.0.1 --port 8001",
            },
        )


@app.get("/")
def read_root():
    return {"message": "Welcome to the Doctor System API"}


@app.get("/news/diabetes", response_model=List[schemas.PubMedArticle])
def diabetes_research_news(limit: int = Query(8, ge=1, le=20)):
    """Latest diabetes-related articles from PubMed."""
    from pubmed_service import fetch_diabetes_articles

    try:
        return fetch_diabetes_articles(limit=limit)
    except Exception as e:
        logger.error("PubMed fetch failed: %s", e, exc_info=True)
        raise HTTPException(status_code=502, detail=f"PubMed unavailable: {e}") from e


# Patients
@app.post("/patients/", response_model=schemas.Patient)
def create_patient(patient: schemas.PatientCreate, db: Session = Depends(get_db)):
    db_patient = crud.get_patient(db, patient_id=patient.id)
    if db_patient:
        raise HTTPException(status_code=400, detail="Patient already registered")
    return crud.create_patient(db=db, patient=patient)

@app.get("/patients/", response_model=List[schemas.Patient])
def read_patients(
    skip: int = 0,
    limit: int = 100,
    q: Optional[str] = None,
    db: Session = Depends(get_db),
):
    if q and q.strip():
        return crud.search_patients(db, q=q.strip(), skip=skip, limit=min(limit, 50))
    return crud.get_patients(db, skip=skip, limit=limit)


@app.get("/patients/{patient_id}/finance", response_model=schemas.PatientFinanceSummary)
def read_patient_finance(patient_id: str, db: Session = Depends(get_db)):
    summary = crud.get_patient_finance(db, patient_id)
    if summary is None:
        raise HTTPException(status_code=404, detail="Patient not found")
    return summary


@app.get("/patients/{patient_id}", response_model=schemas.Patient)
def read_patient(patient_id: str, db: Session = Depends(get_db)):
    db_patient = crud.get_patient(db, patient_id=patient_id)
    if db_patient is None:
        raise HTTPException(status_code=404, detail="Patient not found")
    return db_patient


@app.get("/patients/{patient_id}/prescriptions", response_model=List[schemas.Prescription])
def read_prescriptions(patient_id: str, db: Session = Depends(get_db)):
    if not crud.get_patient(db, patient_id):
        raise HTTPException(status_code=404, detail="Patient not found")
    rows = crud.list_prescriptions(db, patient_id)
    return [schemas.Prescription.model_validate(x) for x in rows]


@app.post("/patients/{patient_id}/prescriptions", response_model=schemas.Prescription)
def create_prescription(patient_id: str, body: schemas.PrescriptionCreate, db: Session = Depends(get_db)):
    if not crud.get_patient(db, patient_id):
        raise HTTPException(status_code=404, detail="Patient not found")
    row = crud.create_prescription(db, patient_id, body)
    return schemas.Prescription.model_validate(row)


@app.post("/speech/transcribe-prescription", response_model=schemas.SpeechTranscriptionResult)
async def transcribe_prescription(file: UploadFile = File(...)):
    if not file:
        raise HTTPException(status_code=400, detail="No audio file uploaded")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded audio is empty")
    try:
        parsed = WhisperService.transcribe_prescription_audio(raw, filename=file.filename or "audio.m4a")
        return schemas.SpeechTranscriptionResult.model_validate(parsed)
    except RuntimeError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error("Whisper transcription failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail="Transcription failed")


@app.post("/consultations/transcribe-and-extract", response_model=schemas.ConsultationTranscriptionResult)
async def transcribe_and_extract_consultation(file: UploadFile = File(...)):
    if not file:
        raise HTTPException(status_code=400, detail="No audio file uploaded")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded audio is empty")
    try:
        transcript = WhisperService.transcribe_audio_text(raw, filename=file.filename or "consultation.m4a")
        parsed = extract_consultation_report(transcript)
        return schemas.ConsultationTranscriptionResult.model_validate(parsed)
    except RuntimeError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error("Consultation transcription failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail="Consultation transcription failed")


@app.post("/consultations/transcribe-live", response_model=schemas.ConsultationTranscriptionResult)
async def transcribe_and_extract_consultation_live(request: Request):
    """
    Live consultation transcription endpoint.
    Expects raw audio bytes in request body (not multipart file upload).
    """
    raw = await request.body()
    if not raw:
        raise HTTPException(status_code=400, detail="Live audio payload is empty")
    filename = request.headers.get("x-audio-name", "consultation-live.m4a")
    try:
        transcript = WhisperService.transcribe_audio_text(raw, filename=filename)
        parsed = extract_consultation_report(transcript)
        return schemas.ConsultationTranscriptionResult.model_validate(parsed)
    except RuntimeError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error("Consultation live transcription failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail="Consultation live transcription failed")


@app.post("/patients/{patient_id}/consultation-reports", response_model=schemas.ConsultationReportRead)
def create_consultation_report(patient_id: str, body: schemas.ConsultationReportCreate, db: Session = Depends(get_db)):
    if not crud.get_patient(db, patient_id):
        raise HTTPException(status_code=404, detail="Patient not found")
    row = crud.create_consultation_report(db, patient_id, body)
    return schemas.ConsultationReportRead(
        id=row.id,
        patientId=row.patientId,
        doctorId=row.doctorId,
        doctorName=row.doctorName,
        transcript=row.transcript,
        report=row.reportJson or {},
        createdAt=row.createdAt,
    )


@app.get("/patients/{patient_id}/consultation-reports", response_model=List[schemas.ConsultationReportRead])
def read_consultation_reports(patient_id: str, db: Session = Depends(get_db)):
    if not crud.get_patient(db, patient_id):
        raise HTTPException(status_code=404, detail="Patient not found")
    rows = crud.list_consultation_reports(db, patient_id)
    return [
        schemas.ConsultationReportRead(
            id=r.id,
            patientId=r.patientId,
            doctorId=r.doctorId,
            doctorName=r.doctorName,
            transcript=r.transcript,
            report=r.reportJson or {},
            createdAt=r.createdAt,
        )
        for r in rows
    ]

# Appointments
@app.get("/appointments/", response_model=List[schemas.Appointment])
def read_appointments(
    skip: int = 0,
    limit: int = 100,
    doctor_id: Optional[str] = Query(default=None),
    date: Optional[str] = Query(default=None),
    from_date: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    return crud.get_appointments(
        db,
        skip=skip,
        limit=limit,
        doctor_id=doctor_id,
        date=date,
        from_date=from_date,
    )

@app.post("/appointments/", response_model=schemas.Appointment)
def create_appointment(appointment: schemas.AppointmentCreate, db: Session = Depends(get_db)):
    created = crud.create_appointment(db=db, appointment=appointment)
    if created is None:
        raise HTTPException(status_code=404, detail="Patient not found")
    return created


@app.patch("/appointments/{appointment_id}", response_model=schemas.Appointment)
def patch_appointment(
    appointment_id: str,
    patch: schemas.AppointmentPatch,
    db: Session = Depends(get_db),
):
    a = crud.update_appointment(db, appointment_id, patch)
    if a is None:
        raise HTTPException(status_code=404, detail="Appointment not found")
    return a


@app.get("/appointments/{appointment_id}/expenses", response_model=List[schemas.AppointmentExpense])
def list_appointment_expenses(appointment_id: str, db: Session = Depends(get_db)):
    return crud.list_expenses_for_appointment(db, appointment_id)


@app.post("/appointments/{appointment_id}/expenses", response_model=schemas.AppointmentExpense)
def add_appointment_expense(
    appointment_id: str,
    body: schemas.AppointmentExpenseCreate,
    db: Session = Depends(get_db),
):
    appt = db.query(models.Appointment).filter(models.Appointment.id == appointment_id).first()
    if appt is None:
        raise HTTPException(status_code=404, detail="Appointment not found")
    return crud.create_appointment_expense(db, appointment_id, body)


@app.delete("/appointment-expenses/{expense_id}")
def remove_appointment_expense(expense_id: str, db: Session = Depends(get_db)):
    if not crud.delete_appointment_expense(db, expense_id):
        raise HTTPException(status_code=404, detail="Expense not found")
    return {"ok": True}


@app.get("/finance/overview", response_model=schemas.FinanceOverview)
def finance_overview(doctor_id: str = Query(..., description="Doctor user id, e.g. d1"), db: Session = Depends(get_db)):
    return crud.get_finance_overview(db, doctor_id)


@app.get("/finance/clinic-overview", response_model=schemas.FinanceOverview)
def finance_clinic_overview(db: Session = Depends(get_db)):
    """Full-clinic financial summary (receptionist)."""
    return crud.get_finance_clinic_overview(db)


# Visits
@app.get("/visits/", response_model=List[schemas.Visit])
def read_visits(
    patient_id: Optional[str] = Query(default=None),
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
):
    return crud.get_visits(db, patient_id=patient_id, skip=skip, limit=limit)

@app.post("/visits/", response_model=schemas.Visit)
def create_visit(visit: schemas.VisitCreate, db: Session = Depends(get_db)):
    return crud.create_visit(db=db, visit=visit)

# Lab Reports
@app.get("/lab-reports/", response_model=List[schemas.LabReport])
def read_lab_reports(
    patient_id: Optional[str] = Query(default=None),
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
):
    return crud.get_lab_reports(db, patient_id=patient_id, skip=skip, limit=limit)

@app.post("/lab-reports/", response_model=schemas.LabReport)
def create_lab_report(report: schemas.LabReportCreate, db: Session = Depends(get_db)):
    return crud.create_lab_report(db=db, report=report)


# Structured medical report OCR (Paddle service + DB persistence)
@app.get("/medical-reports/extract-and-store")
async def medical_reports_extract_and_store_info():
    """Browser GET returns instructions; actual upload is POST only."""
    return {
        "detail": "This endpoint requires POST with multipart form: file (required), patient_id (optional), auto_match_patient (optional).",
        "try_it": "Open http://127.0.0.1:8000/docs → POST /medical-reports/extract-and-store → Try it out.",
        "method": "POST",
        "requires_paddle_ocr": "Start paddle_ocr_backend on port 8001 (or set PADDLE_OCR_BASE).",
    }


@app.post("/medical-reports/extract-and-store", response_model=schemas.MedicalReportExtractionRead)
async def medical_reports_extract_and_store(
    file: UploadFile = File(...),
    patient_id: Optional[str] = Form(None),
    auto_match_patient: bool = Form(True),
    db: Session = Depends(get_db),
):
    """
    Run full OCR + structured lab parse (image or PDF), then store under a patient.
    If `patient_id` is omitted and `auto_match_patient` is true, fuzzy-match by extracted name (≥ 0.82).
    """
    body = await file.read()
    fn = file.filename or "upload"
    ct = file.content_type or "application/octet-stream"
    ocr = await asyncio.to_thread(
        partial(PaddleOCRService.scan_image, body, filename=fn, content_type=ct)
    )
    if not ocr:
        raise HTTPException(
            status_code=503,
            detail="OCR service unavailable. Start paddle_ocr_backend (port 8001) or set PADDLE_OCR_BASE.",
        )
    if ocr.get("error"):
        raise HTTPException(status_code=422, detail=str(ocr.get("error")))

    pid: Optional[str] = patient_id
    match_score: Optional[float] = None
    if pid:
        if not crud.get_patient(db, pid):
            raise HTTPException(status_code=404, detail="Patient not found")
        match_score = 1.0
    elif auto_match_patient:
        p, r = crud.find_best_patient_match(db, ocr.get("patient_name"))
        if p is not None:
            pid = p.id
            match_score = r

    row = crud.create_medical_extraction_stored(db, pid, match_score, fn, ct, ocr)
    full = crud.get_medical_extraction_by_id(db, row.id)
    return schemas.MedicalReportExtractionRead.model_validate(full)


@app.get(
    "/patients/{patient_id}/medical-reports",
    response_model=List[schemas.MedicalReportExtractionRead],
)
def list_patient_medical_reports(patient_id: str, db: Session = Depends(get_db)):
    if not crud.get_patient(db, patient_id):
        raise HTTPException(status_code=404, detail="Patient not found")
    rows = crud.list_medical_extractions_for_patient(db, patient_id)
    return [schemas.MedicalReportExtractionRead.model_validate(r) for r in rows]


@app.get(
    "/medical-reports/{extraction_id}",
    response_model=schemas.MedicalReportExtractionRead,
)
def get_medical_report_extraction(extraction_id: str, db: Session = Depends(get_db)):
    row = crud.get_medical_extraction_by_id(db, extraction_id)
    if not row:
        raise HTTPException(status_code=404, detail="Extraction not found")
    return schemas.MedicalReportExtractionRead.model_validate(row)


@app.post("/medical-reports/{extraction_id}/run-inference")
async def run_inference_on_medical_report(extraction_id: str, db: Session = Depends(get_db)):
    """
    Run MedGemma (with OCR lab fallback) + diabetes models on a saved OCR extraction.
    OCR must already be stored via POST /medical-reports/extract-and-store.
    """
    row = crud.get_medical_extraction_by_id(db, extraction_id)
    if not row:
        raise HTTPException(status_code=404, detail="Extraction not found")

    general_tests = []
    for tl in row.test_lines or []:
        general_tests.append(
            {
                "name": tl.testName,
                "value": tl.valueText or tl.valueNumeric,
                "unit": tl.unit,
                "reference_range": tl.referenceRangeText,
            }
        )
    sj = row.structuredJson if isinstance(row.structuredJson, dict) else {}
    patient_block = sj.get("patient") if isinstance(sj.get("patient"), dict) else {}
    ocr_meta = {
        "patient_name": row.patientNameExtracted,
        "patient_age": sj.get("patient_age") or patient_block.get("age"),
        "patient_gender": sj.get("patient_gender") or patient_block.get("gender"),
        "accession_number": sj.get("accession_number") or patient_block.get("accession_number"),
        "mrn": sj.get("mrn") or patient_block.get("mrn"),
        "visit_number": sj.get("visit_number") or patient_block.get("visit_number"),
        "general_tests": general_tests,
        "differential_counts": [],
        "source_filename": row.sourceFilename,
    }
    try:
        inference = await asyncio.to_thread(
            clinical_pipeline.run_inference_on_stored_extraction,
            row.rawTextFull or "",
            ocr_meta,
        )
        updated = crud.attach_inference_to_extraction(db, extraction_id, inference)
        if not updated:
            raise HTTPException(status_code=404, detail="Extraction not found")
        return {
            **inference,
            "saved_extraction_id": extraction_id,
            "pipeline": [
                "ocr",
                inference.get("extraction_mode") or "medgemma_structured_json",
                "feature_validation",
                "feature_mapping",
                "prediabetes_risk_model",
                "complications_model",
                "shap_explanation",
                "risk_progression_forecast",
            ],
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error("Inference on stored extraction failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# Alerts
@app.get("/alerts/", response_model=List[schemas.Alert])
def read_alerts(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return crud.get_alerts(db, skip=skip, limit=limit)

@app.post("/alerts/", response_model=schemas.Alert)
def create_alert(alert: schemas.AlertCreate, db: Session = Depends(get_db)):
    return crud.create_alert(db=db, alert=alert)

@app.patch("/alerts/{alert_id}", response_model=schemas.Alert)
def patch_alert_read(alert_id: str, patch: schemas.AlertReadPatch, db: Session = Depends(get_db)):
    updated = crud.update_alert_read(db, alert_id, patch.read)
    if not updated:
        raise HTTPException(status_code=404, detail="Alert not found")
    return updated

# ---------------------------------------------------------------------------
# Messaging (staff = doctor ↔ receptionist, patient = doctor ↔ patient portal)
# ---------------------------------------------------------------------------

@app.get("/messages/staff/", response_model=List[schemas.StaffMessage])
def read_staff_messages(
    user_id: str = Query(..., description="Current user id (d1 or r1)"),
    peer_id: str = Query(..., description="Conversation peer id"),
    db: Session = Depends(get_db),
):
    return crud.get_staff_messages(db, user_id, peer_id)


@app.post("/messages/staff/", response_model=schemas.StaffMessage)
async def create_staff_message_rest(body: schemas.StaffMessageCreate, db: Session = Depends(get_db)):
    msg_id = f"sm-{uuid.uuid4().hex[:10]}"
    saved = crud.create_staff_message(db, body, msg_id)
    payload = schemas.StaffMessage.model_validate(saved).model_dump()
    await ws_manager.broadcast_users(
        [body.senderId, body.recipientId],
        {"type": "staff_message", "message": payload},
    )
    return saved


@app.patch("/messages/staff/read")
def mark_staff_read(
    user_id: str = Query(...),
    peer_id: str = Query(...),
    db: Session = Depends(get_db),
):
    count = crud.mark_staff_messages_read(db, user_id, peer_id)
    return {"ok": True, "marked": count}


@app.get("/messages/staff/unread-count")
def staff_unread_count(user_id: str = Query(...), db: Session = Depends(get_db)):
    return {"count": crud.count_unread_staff(db, user_id)}


@app.get("/messages/patient/threads", response_model=List[schemas.PatientThreadSummary])
def patient_threads(doctor_id: str = Query(...), db: Session = Depends(get_db)):
    return crud.get_patient_threads(db, doctor_id)


@app.get("/messages/patient/", response_model=List[schemas.PatientMessage])
def read_patient_messages(
    doctor_id: str = Query(...),
    patient_id: str = Query(...),
    db: Session = Depends(get_db),
):
    return crud.get_patient_messages(db, doctor_id, patient_id)


@app.post("/messages/patient/", response_model=schemas.PatientMessage)
async def create_patient_message_rest(body: schemas.PatientMessageCreate, db: Session = Depends(get_db)):
    msg_id = f"pm-{uuid.uuid4().hex[:10]}"
    saved = crud.create_patient_message(db, body, msg_id)
    payload = schemas.PatientMessage.model_validate(saved).model_dump()
    await ws_manager.send_to_user(body.doctorId, {"type": "patient_message", "message": payload})
    return saved


@app.patch("/messages/patient/read")
def mark_patient_read(
    doctor_id: str = Query(...),
    patient_id: str = Query(...),
    db: Session = Depends(get_db),
):
    count = crud.mark_patient_thread_read(db, doctor_id, patient_id)
    return {"ok": True, "marked": count}


@app.get("/messages/patient/unread-count")
def patient_unread_count(doctor_id: str = Query(...), db: Session = Depends(get_db)):
    return {"count": crud.count_unread_patient(db, doctor_id)}


@app.websocket("/ws/messages")
async def websocket_messages(websocket: WebSocket, userId: str = Query(...)):
  """Real-time staff messaging. Patient portal will subscribe on a separate channel later."""
  db = SessionLocal()
  try:
    await ws_manager.connect(userId, websocket)
    await websocket.send_text(json.dumps({"type": "connected", "userId": userId}))

    while True:
      raw = await websocket.receive_text()
      try:
        data = json.loads(raw)
      except json.JSONDecodeError:
        continue

      msg_type = data.get("type")

      if msg_type == "send_staff":
        body = data.get("body", "").strip()
        recipient_id = data.get("recipientId")
        if not body or not recipient_id:
          continue
        sender_name = data.get("senderName") or crud.get_staff_name(db, userId)
        recipient_name = data.get("recipientName") or crud.get_staff_name(db, recipient_id)
        create = schemas.StaffMessageCreate(
          senderId=userId,
          senderName=sender_name,
          recipientId=recipient_id,
          recipientName=recipient_name,
          body=body,
        )
        msg_id = f"sm-{uuid.uuid4().hex[:10]}"
        saved = crud.create_staff_message(db, create, msg_id)
        payload = schemas.StaffMessage.model_validate(saved).model_dump()
        event = {"type": "staff_message", "message": payload}
        await ws_manager.broadcast_users([userId, recipient_id], event)

      elif msg_type == "mark_staff_read":
        peer_id = data.get("peerId")
        if peer_id:
          crud.mark_staff_messages_read(db, userId, peer_id)
          await ws_manager.broadcast_users(
            [userId, peer_id],
            {"type": "staff_read", "userId": userId, "peerId": peer_id},
          )

      elif msg_type == "send_patient":
        # Doctor sends to patient thread; stored for future patient portal delivery
        body = data.get("body", "").strip()
        patient_id = data.get("patientId")
        patient_name = data.get("patientName", "")
        doctor_id = data.get("doctorId", userId)
        if not body or not patient_id:
          continue
        create = schemas.PatientMessageCreate(
          patientId=patient_id,
          patientName=patient_name,
          doctorId=doctor_id,
          senderRole="doctor",
          body=body,
        )
        msg_id = f"pm-{uuid.uuid4().hex[:10]}"
        saved = crud.create_patient_message(db, create, msg_id)
        payload = schemas.PatientMessage.model_validate(saved).model_dump()
        await ws_manager.send_to_user(userId, {"type": "patient_message", "message": payload})

      elif msg_type == "mark_patient_read":
        patient_id = data.get("patientId")
        doctor_id = data.get("doctorId", userId)
        if patient_id:
          crud.mark_patient_thread_read(db, doctor_id, patient_id)
          await ws_manager.send_to_user(
            userId,
            {"type": "patient_read", "doctorId": doctor_id, "patientId": patient_id},
          )

  except WebSocketDisconnect:
    ws_manager.disconnect(userId, websocket)
  except Exception as e:
    logger.warning("WebSocket error for %s: %s", userId, e)
    ws_manager.disconnect(userId, websocket)
  finally:
    db.close()

# AI Notifications
@app.get("/ai-notifications/", response_model=List[schemas.AiNotification])
def read_ai_notifications(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return crud.get_ai_notifications(db, skip=skip, limit=limit)

# ---------------------------------------------------------------------------
# Clinical pipeline (strict order): OCR → MedGemma (JSON) → Validate → Map → Models
# MedGemma NEVER accepts raw user text/images — only ocr_id from POST /ocr.
# Predict NEVER accepts OCR or raw input — only medgemma_id from POST /medgemma.
# ---------------------------------------------------------------------------

@app.post("/ocr", response_model=schemas.OcrExtractResponse)
async def ocr_extract_only(file: UploadFile = File(...)):
    """
    Step 1: Upload image/PDF → Paddle OCR → return extracted text ONLY.
    Use returned `ocr_id` for POST /medgemma (required).
    """
    try:
        body = await file.read()
        fn = file.filename or "upload"
        ct = file.content_type or "application/octet-stream"
        extracted, meta = await asyncio.to_thread(
            clinical_pipeline.extract_text_from_file, body, fn, ct
        )
        ocr_id = pipeline_store.create_ocr_record(extracted, meta)
        return schemas.OcrExtractResponse(ocr_id=ocr_id, extracted_text=extracted)
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.error("OCR extract failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/medgemma", response_model=schemas.MedgemmaPipelineResponse)
async def medgemma_from_ocr(body: schemas.MedgemmaPipelineRequest):
    """
    Step 2: Structured clinical JSON from OCR text ONLY (not free-text summary).
    Request must contain `ocr_id` from POST /ocr — no direct text or files.
    """
    try:
        out = await asyncio.to_thread(clinical_pipeline.run_medgemma_step, body.ocr_id)
        return schemas.MedgemmaPipelineResponse(**out)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.error("MedGemma failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/predict", response_model=schemas.PredictPipelineResponse)
async def predict_from_medgemma(body: schemas.PredictPipelineRequest):
    """
    Steps 3–8: Feature validation → mapping → prediabetes → complications → SHAP → progression.
    Request must contain `medgemma_id` from POST /medgemma.
    """
    try:
        out = await asyncio.to_thread(clinical_pipeline.run_predict_step, body.medgemma_id)
        return schemas.PredictPipelineResponse(**out)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error("Predict failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/pipeline/run", response_model=schemas.FullPipelineResponse)
async def pipeline_run_sequential(
    file: UploadFile = File(...),
    patient_id: Optional[str] = Form(None),
    db: Session = Depends(get_db),
):
    """
    Run full diabetes pipeline sequentially on server.
    OCR → MedGemma JSON → validate → map → models → SHAP → progression.
    """
    try:
        body = await file.read()
        fn = file.filename or "upload"
        ct = file.content_type or "application/octet-stream"
        result = await asyncio.to_thread(clinical_pipeline.run_full_pipeline, body, fn, ct)

        if patient_id:
            if not crud.get_patient(db, patient_id):
                raise HTTPException(status_code=404, detail="Patient not found")
            ocr_payload = {
                "ocr_lines": result["extracted_text"].split("\n"),
                "patient_name": None,
                "structured": {
                    "tests": [],
                    "clinical_features": result.get("structured_features"),
                    "prediabetes_risk": result.get("prediabetes_risk"),
                    "complications_risk": result.get("complications_risk"),
                    "progression_forecast": result.get("progression_forecast"),
                },
            }
            row = crud.create_medical_extraction_stored(
                db, patient_id, 1.0, fn, ct, ocr_payload
            )
            result["saved_extraction_id"] = row.id

        return schemas.FullPipelineResponse(**result)
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error("Pipeline failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# Legacy AI Assistant scan (OCR + DeepSeek). Does NOT use MedGemma pipeline.
@app.post("/ocr/scan")
async def scan_document(
    file: UploadFile = File(...),
    patient_id: Optional[str] = Form(None),
    db: Session = Depends(get_db),
):
    """Receives an image, performs OCR, and analyzes it with DeepSeek AI."""
    try:
        image_bytes = await file.read()
        filename = file.filename or "image.png"
        content_type = file.content_type or "image/png"
        if patient_id and not crud.get_patient(db, patient_id):
            raise HTTPException(status_code=404, detail="Patient not found")

        # 1. Single OCR call to Paddle (do not call Paddle twice via Tesseract fallback)
        ocr_result = await asyncio.to_thread(
            partial(
                PaddleOCRService.scan_image,
                image_bytes,
                filename=filename,
                content_type=content_type,
            )
        )

        raw_text = ""
        external_structured: dict = {}

        if ocr_result:
            raw_text = "\n".join(ocr_result.get("ocr_lines", []))
            external_structured = PaddleOCRService.build_external_structured(ocr_result)
            logger.info(
                "OCR external_structured rows: %s (general=%s diff=%s)",
                len(external_structured),
                len(ocr_result.get("general_tests") or []),
                len(ocr_result.get("differential_counts") or []),
            )
        else:
            logger.error("Paddle OCR returned no result (timeout or service down on port 8001)")

        # 2. Analyze — pass through Paddle rows when we already have a full lab table
        if len(external_structured) >= 5:
            structured: dict = {}
            for k, v in external_structured.items():
                if isinstance(v, dict):
                    structured[k] = {
                        "value": v.get("value"),
                        "unit": v.get("unit") or "-",
                        "reference_range": v.get("reference_range") or "-",
                    }
            if ocr_result:
                pn = (ocr_result.get("patient_name") or "").strip()
                if pn and pn not in ("Not Found", "Patient Name Not Found", "Error", "Collected"):
                    structured["Patient Name"] = pn
                if ocr_result.get("patient_age"):
                    structured["Age"] = ocr_result["patient_age"]
                if ocr_result.get("patient_gender"):
                    structured["Gender"] = ocr_result["patient_gender"]
            lab_n = len([k for k in structured if k not in ("Patient Name", "Age", "Gender")])
            analysis = {
                "structured": structured,
                "risk": f"Analyzed {lab_n} lab parameters from OCR",
                "level": "Low",
                "action": "Review results with clinician",
                "confidence": "92%",
            }
        else:
            analysis = await AIService.analyze_medical_text(raw_text, external_structured)
            if ocr_result and isinstance(analysis.get("structured"), dict):
                pn = (ocr_result.get("patient_name") or "").strip()
                if pn and pn not in ("Not Found", "Patient Name Not Found", "Error", "Collected"):
                    analysis["structured"]["Patient Name"] = pn

        if not analysis or not isinstance(analysis, dict):
            analysis = {
                "structured": {
                    "Status": "Scan Failed",
                    "Note": "OCR service timed out. Ensure Paddle OCR is running on port 8001 and wait for the first scan to finish (~2–5 min on CPU).",
                },
                "risk": "OCR unavailable",
                "level": "Low",
                "action": "Restart Paddle OCR on 8001, then retry",
                "confidence": "0%",
            }
        elif not external_structured and isinstance(analysis.get("structured"), dict):
            st = analysis["structured"]
            if not any(
                k not in ("Patient Name", "Age", "Gender", "Status", "Note", "patient_name", "patient_info")
                for k in st
            ):
                st["Note"] = (
                    "OCR timed out or Paddle on port 8001 is busy. "
                    "Restart OCR server and retry once (first scan loads models)."
                )
                st["Status"] = "Scan Failed"

        # 3. Persistence: Save to database
        try:
            structured_data = analysis.get("structured") or {}
            if isinstance(structured_data, dict):
                findings_str = ", ".join([f"{k}: {v}" for k, v in structured_data.items()])
            else:
                findings_str = str(structured_data)

            ocr_patient = (ocr_result.get("patient_name") if ocr_result else None) or "Unknown Patient"
            notification_data = schemas.AiNotificationCreate(
                id=f"notif-{uuid.uuid4().hex[:8]}",
                patientName=(
                    structured_data.get("Patient Name")
                    or ocr_patient
                ),
                patientId="P-9921",
                findings=findings_str,
                risk=str(analysis.get("risk", "Unknown")),
                level=str(analysis.get("level", "Low")),
                confidence=str(analysis.get("confidence", "0%")),
                action=str(analysis.get("action", "Review manually"))
            )
            crud.create_ai_notification(db, notification_data)
            analysis["notificationId"] = notification_data.id
        except Exception as save_error:
            logger.warning(f"Failed to save notification: {save_error}")
            # Still return analysis even if saving fails
        
        # 4. Add raw text to the response
        analysis["rawText"] = raw_text.split("\n") if isinstance(raw_text, str) else []

        # 5. Optional: persist OCR under a patient (same path as AI Assistant scan)
        if patient_id and ocr_result and not ocr_result.get("error"):
            try:
                row = crud.create_medical_extraction_stored(
                    db, patient_id, 1.0, filename, content_type, ocr_result
                )
                full = crud.get_medical_extraction_by_id(db, row.id)
                analysis["savedExtraction"] = schemas.MedicalReportExtractionRead.model_validate(
                    full
                ).model_dump()
            except Exception as store_err:
                logger.warning(f"Failed to save medical extraction for patient {patient_id}: {store_err}")

        return analysis
    except Exception as e:
        import traceback
        with open("last_error.txt", "w") as f:
            f.write(traceback.format_exc())
        logger.error(f"Scan error: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"OCR or Analysis failed: {str(e)}")
