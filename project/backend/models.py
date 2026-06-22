from sqlalchemy import Column, Integer, String, Float, Boolean, ForeignKey, DateTime, JSON, Text, Enum as SQLEnum
from sqlalchemy.orm import relationship
from database import Base
import datetime
import enum

class PatientStatus(str, enum.Enum):
    stable = "stable"
    follow_up = "follow-up"
    critical = "critical"

class Gender(str, enum.Enum):
    Male = "Male"
    Female = "Female"
    Other = "Other"

class AppointmentStatus(str, enum.Enum):
    scheduled = "scheduled"
    completed = "completed"
    cancelled = "cancelled"

class Patient(Base):
    __tablename__ = "patients"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, index=True)
    age = Column(Integer)
    gender = Column(SQLEnum(Gender))
    phone = Column(String)
    email = Column(String)
    insurance = Column(String, nullable=True)
    status = Column(SQLEnum(PatientStatus))
    assignedDoctorId = Column(String, nullable=True)
    lastVisit = Column(String) # Storing as string to match frontend '2024-05-15'
    chronicDiseases = Column(JSON, default=[])
    allergies = Column(JSON, default=[])
    currentMedications = Column(JSON, default=[])
    pastMedicalHistory = Column(JSON, default=[])

    appointments = relationship("Appointment", back_populates="patient")
    visits = relationship("Visit", back_populates="patient")
    reports = relationship("LabReport", back_populates="patient")
    prescriptions = relationship("PrescriptionRecord", back_populates="patient")
    consultation_reports = relationship("ConsultationReport", back_populates="patient")
    medical_extractions = relationship("MedicalReportExtraction", back_populates="patient")
    alerts = relationship("Alert", back_populates="patient")

class Appointment(Base):
    __tablename__ = "appointments"

    id = Column(String, primary_key=True, index=True)
    patientId = Column(String, ForeignKey("patients.id"))
    patientName = Column(String)
    date = Column(String)
    time = Column(String)
    type = Column(String)
    status = Column(SQLEnum(AppointmentStatus))
    checkInStatus = Column(String, nullable=True)
    doctorId = Column(String)
    consultationFee = Column(Float, default=0.0)
    amountPaid = Column(Float, default=0.0)
    paymentStatus = Column(String, default="pending")  # pending | partial | paid
    currency = Column(String, default="EGP")

    patient = relationship("Patient", back_populates="appointments")
    expenses = relationship("AppointmentExpense", back_populates="appointment")


class AppointmentExpense(Base):
    __tablename__ = "appointment_expenses"

    id = Column(String, primary_key=True, index=True)
    appointmentId = Column(String, ForeignKey("appointments.id"), index=True)
    description = Column(String)
    amount = Column(Float, default=0.0)
    category = Column(String, nullable=True)  # lab, supplies, other

    appointment = relationship("Appointment", back_populates="expenses")

class Visit(Base):
    __tablename__ = "visits"

    id = Column(String, primary_key=True, index=True)
    patientId = Column(String, ForeignKey("patients.id"))
    date = Column(String)
    type = Column(String)
    chiefComplaint = Column(String)
    diagnosis = Column(String)
    icdCode = Column(String, nullable=True)
    notes = Column(String)
    doctorId = Column(String)
    vitalSigns = Column(JSON) # Store as JSON {bloodPressure, heartRate, etc.}

    patient = relationship("Patient", back_populates="visits")

class LabReport(Base):
    __tablename__ = "lab_reports"

    id = Column(String, primary_key=True, index=True)
    patientId = Column(String, ForeignKey("patients.id"))
    type = Column(String) # lab, imaging, document
    title = Column(String)
    date = Column(String)
    status = Column(String) # normal, abnormal, critical
    results = Column(String, nullable=True)
    attachmentUrl = Column(String, nullable=True)

    patient = relationship("Patient", back_populates="reports")


class PrescriptionRecord(Base):
    __tablename__ = "prescriptions"

    id = Column(String, primary_key=True, index=True)
    patientId = Column(String, ForeignKey("patients.id"), index=True)
    doctorId = Column(String, nullable=True, index=True)
    doctorName = Column(String, nullable=True)
    bodyText = Column(Text)  # final editable prescription saved by doctor
    transcriptText = Column(Text, nullable=True)  # raw voice-to-text output
    medications = Column(JSON, default=[])
    notes = Column(Text, nullable=True)
    instructions = Column(Text, nullable=True)
    createdAt = Column(DateTime, default=datetime.datetime.utcnow)

    patient = relationship("Patient", back_populates="prescriptions")


class ConsultationReport(Base):
    __tablename__ = "consultation_reports"

    id = Column(String, primary_key=True, index=True)
    patientId = Column(String, ForeignKey("patients.id"), index=True)
    doctorId = Column(String, nullable=True, index=True)
    doctorName = Column(String, nullable=True)
    transcript = Column(Text, nullable=True)
    reportJson = Column(JSON, nullable=True)  # structured consultation output
    createdAt = Column(DateTime, default=datetime.datetime.utcnow)

    patient = relationship("Patient", back_populates="consultation_reports")


class MedicalReportExtraction(Base):
    """Full OCR + structured parse of a lab/medical report (ML-ready JSON + normalized rows)."""
    __tablename__ = "medical_report_extractions"

    id = Column(String, primary_key=True, index=True)
    patientId = Column(String, ForeignKey("patients.id"), nullable=True, index=True)
    patientNameExtracted = Column(String, nullable=True)
    patientMatchScore = Column(Float, nullable=True)  # 0–1 when auto-matched to DB patient
    sourceFilename = Column(String, nullable=True)
    sourceMime = Column(String, default="application/octet-stream")
    rawTextFull = Column(Text, nullable=True)
    structuredJson = Column(JSON, nullable=True)  # complete pipeline output for ML / downstream AI
    ocrQualityScore = Column(Float, nullable=True)
    reportDate = Column(String, nullable=True)
    facilityName = Column(String, nullable=True)
    additionalNotes = Column(Text, nullable=True)
    extractionVersion = Column(String, default="1.0")
    createdAt = Column(DateTime, default=datetime.datetime.utcnow)

    patient = relationship("Patient", back_populates="medical_extractions")
    test_lines = relationship("MedicalReportTestLine", back_populates="extraction", cascade="all, delete-orphan")


class MedicalReportTestLine(Base):
    """One analyte / line item from a report (normalized for analytics & ML)."""
    __tablename__ = "medical_report_test_lines"

    id = Column(String, primary_key=True, index=True)
    extractionId = Column(String, ForeignKey("medical_report_extractions.id"), index=True)
    lineIndex = Column(Integer, default=0)
    testName = Column(String)
    valueText = Column(String, nullable=True)
    valueNumeric = Column(Float, nullable=True)
    unit = Column(String, nullable=True)
    referenceRangeText = Column(String, nullable=True)
    refLow = Column(Float, nullable=True)
    refHigh = Column(Float, nullable=True)
    statusFlag = Column(String, nullable=True)  # Normal | High | Low | Abnormal | Unknown
    sectionName = Column(String, nullable=True)
    rawLineContext = Column(String, nullable=True)

    extraction = relationship("MedicalReportExtraction", back_populates="test_lines")

class Alert(Base):
    __tablename__ = "alerts"

    id = Column(String, primary_key=True, index=True)
    type = Column(String) # lab, follow-up, risk, general
    severity = Column(String) # low, medium, high, critical
    patientId = Column(String, ForeignKey("patients.id"))
    patientName = Column(String)
    message = Column(String)
    date = Column(String)
    read = Column(Boolean, default=False)

    patient = relationship("Patient", back_populates="alerts")

class AiNotification(Base):
    __tablename__ = "ai_notifications"

    id = Column(String, primary_key=True, index=True)
    patientName = Column(String)
    patientId = Column(String)
    findings = Column(String)
    risk = Column(String)
    level = Column(String) # High, Medium, Low
    confidence = Column(String)
    action = Column(String)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)

    # Optional patient relationship if patientId is valid
    patient_id_fk = Column(String, ForeignKey("patients.id"), nullable=True)


class StaffRole(str, enum.Enum):
    doctor = "doctor"
    receptionist = "receptionist"


class Staff(Base):
    __tablename__ = "staff"

    id = Column(String, primary_key=True, index=True)
    role = Column(SQLEnum(StaffRole), index=True)
    name = Column(String)
    email = Column(String, unique=True, index=True)
    passwordHash = Column(String)
    phone = Column(String, nullable=True)
    specialty = Column(String, nullable=True)
    createdAt = Column(DateTime, default=datetime.datetime.utcnow)


class StaffMessage(Base):
    __tablename__ = "staff_messages"

    id = Column(String, primary_key=True, index=True)
    senderId = Column(String, index=True)
    senderName = Column(String)
    recipientId = Column(String, index=True)
    recipientName = Column(String)
    body = Column(Text)
    read = Column(Boolean, default=False)
    createdAt = Column(DateTime, default=datetime.datetime.utcnow)


class PatientMessage(Base):
    """Stored for doctor portal; patient portal will connect later."""
    __tablename__ = "patient_messages"

    id = Column(String, primary_key=True, index=True)
    patientId = Column(String, ForeignKey("patients.id"), index=True)
    patientName = Column(String)
    doctorId = Column(String, index=True)
    senderRole = Column(String)  # patient | doctor
    body = Column(Text)
    read = Column(Boolean, default=False)
    createdAt = Column(DateTime, default=datetime.datetime.utcnow)
