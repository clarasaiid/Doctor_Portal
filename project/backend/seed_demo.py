"""
Insert demo rows when the database is empty so the Expo app has data to display.
Uses the same IDs as frontend mocks (d1, p1, …) for consistency with demo login.
"""
from __future__ import annotations

from datetime import date, timedelta
from sqlalchemy.orm import Session

import models


def _dstr(d: date) -> str:
    return d.isoformat()


def seed_demo_if_empty(db: Session) -> None:
    if db.query(models.Patient).first() is not None:
        return

    today = date.today()

    patients = [
        models.Patient(
            id="p1",
            name="Fatma Hassan",
            age=45,
            gender=models.Gender.Female,
            phone="+20 100 555 0101",
            email="fatma.hassan@email.com",
            insurance="Blue Cross Shield",
            status=models.PatientStatus.critical,
            assignedDoctorId="d1",
            lastVisit=_dstr(today - timedelta(days=5)),
            chronicDiseases=["Hypertension", "Type 2 Diabetes"],
            allergies=["Penicillin", "Latex"],
            currentMedications=["Metformin 500mg", "Lisinopril 10mg", "Aspirin 81mg"],
            pastMedicalHistory=["Appendectomy (2015)", "Cesarean Section (2010)"],
        ),
        models.Patient(
            id="p2",
            name="Ahmed Khalil",
            age=62,
            gender=models.Gender.Male,
            phone="+20 100 555 0102",
            email="ahmed.khalil@email.com",
            insurance="Medicare",
            status=models.PatientStatus.follow_up,
            assignedDoctorId="d1",
            lastVisit=_dstr(today - timedelta(days=10)),
            chronicDiseases=["Coronary Artery Disease", "Hyperlipidemia"],
            allergies=["Sulfa drugs"],
            currentMedications=["Atorvastatin 40mg", "Clopidogrel 75mg", "Metoprolol 50mg"],
            pastMedicalHistory=["Coronary Angioplasty (2023)", "Hypertension diagnosed 2018"],
        ),
        models.Patient(
            id="p3",
            name="Amal Ibrahim",
            age=28,
            gender=models.Gender.Female,
            phone="+20 100 555 0103",
            email="amal.ibrahim@email.com",
            insurance="Aetna",
            status=models.PatientStatus.stable,
            assignedDoctorId="d2",
            lastVisit=_dstr(today - timedelta(days=12)),
            chronicDiseases=["Asthma"],
            allergies=["None known"],
            currentMedications=["Albuterol Inhaler PRN", "Fluticasone 250mcg"],
            pastMedicalHistory=["Childhood asthma", "Seasonal allergies"],
        ),
        models.Patient(
            id="p4",
            name="Omar Mohamed",
            age=55,
            gender=models.Gender.Male,
            phone="+20 100 555 0104",
            email="omar.mohamed@email.com",
            insurance="United Healthcare",
            status=models.PatientStatus.follow_up,
            assignedDoctorId="d1",
            lastVisit=_dstr(today - timedelta(days=3)),
            chronicDiseases=["Chronic Kidney Disease Stage 3", "Hypertension"],
            allergies=["Iodine contrast"],
            currentMedications=["Losartan 100mg", "Furosemide 40mg", "Calcium carbonate"],
            pastMedicalHistory=["Kidney stones (2020)", "HTN diagnosed 2015"],
        ),
        models.Patient(
            id="p5",
            name="Nour El-Sayed",
            age=39,
            gender=models.Gender.Female,
            phone="+20 100 555 0105",
            email="nour.elsayed@email.com",
            insurance="Cigna",
            status=models.PatientStatus.stable,
            assignedDoctorId="d2",
            lastVisit=_dstr(today - timedelta(days=1)),
            chronicDiseases=[],
            allergies=["Shellfish"],
            currentMedications=["Levothyroxine 50mcg"],
            pastMedicalHistory=["Hypothyroidism"],
        ),
        models.Patient(
            id="p6",
            name="Youssef Abdel-Rahman",
            age=71,
            gender=models.Gender.Male,
            phone="+20 100 555 0106",
            email="youssef.abdelrahman@email.com",
            insurance="Medicare",
            status=models.PatientStatus.critical,
            assignedDoctorId="d1",
            lastVisit=_dstr(today - timedelta(days=2)),
            chronicDiseases=["Heart failure", "Atrial fibrillation"],
            allergies=[],
            currentMedications=["Carvedilol", "Furosemide", "Apixaban"],
            pastMedicalHistory=["HFpEF", "AFib"],
        ),
    ]
    for p in patients:
        db.add(p)

    t0 = today
    t1 = today + timedelta(days=1)
    t3 = today + timedelta(days=3)
    t5 = today + timedelta(days=5)

    appts = [
        models.Appointment(
            id="a1",
            patientId="p1",
            patientName="Fatma Hassan",
            date=_dstr(t0),
            time="09:00",
            type="follow-up",
            status=models.AppointmentStatus.scheduled,
            checkInStatus="waiting",
            doctorId="d1",
            consultationFee=400.0,
            amountPaid=0.0,
            paymentStatus="pending",
            currency="EGP",
        ),
        models.Appointment(
            id="a2",
            patientId="p3",
            patientName="Amal Ibrahim",
            date=_dstr(t0),
            time="10:30",
            type="follow-up",
            status=models.AppointmentStatus.scheduled,
            checkInStatus="in-progress",
            doctorId="d2",
            consultationFee=350.0,
            amountPaid=350.0,
            paymentStatus="paid",
            currency="EGP",
        ),
        models.Appointment(
            id="a3",
            patientId="p4",
            patientName="Omar Mohamed",
            date=_dstr(t0),
            time="14:00",
            type="follow-up",
            status=models.AppointmentStatus.scheduled,
            checkInStatus="waiting",
            doctorId="d1",
            consultationFee=380.0,
            amountPaid=200.0,
            paymentStatus="partial",
            currency="EGP",
        ),
        models.Appointment(
            id="a4",
            patientId="p2",
            patientName="Ahmed Khalil",
            date=_dstr(t1),
            time="09:30",
            type="follow-up",
            status=models.AppointmentStatus.scheduled,
            checkInStatus="waiting",
            doctorId="d1",
            consultationFee=360.0,
            amountPaid=0.0,
            paymentStatus="pending",
            currency="EGP",
        ),
        models.Appointment(
            id="a5",
            patientId="p5",
            patientName="Nour El-Sayed",
            date=_dstr(t1),
            time="11:00",
            type="new",
            status=models.AppointmentStatus.scheduled,
            checkInStatus="waiting",
            doctorId="d2",
            consultationFee=450.0,
            amountPaid=0.0,
            paymentStatus="pending",
            currency="EGP",
        ),
        models.Appointment(
            id="a6",
            patientId="p5",
            patientName="Nour El-Sayed",
            date=_dstr(t0),
            time="11:30",
            type="follow-up",
            status=models.AppointmentStatus.completed,
            checkInStatus="completed",
            doctorId="d1",
            consultationFee=300.0,
            amountPaid=300.0,
            paymentStatus="paid",
            currency="EGP",
        ),
        models.Appointment(
            id="a7",
            patientId="p1",
            patientName="Fatma Hassan",
            date=_dstr(t3),
            time="08:00",
            type="surgery",
            status=models.AppointmentStatus.scheduled,
            checkInStatus=None,
            doctorId="d1",
            consultationFee=12000.0,
            amountPaid=4000.0,
            paymentStatus="partial",
            currency="EGP",
        ),
        models.Appointment(
            id="a8",
            patientId="p2",
            patientName="Ahmed Khalil",
            date=_dstr(t5),
            time="11:00",
            type="surgery",
            status=models.AppointmentStatus.scheduled,
            checkInStatus=None,
            doctorId="d1",
            consultationFee=15000.0,
            amountPaid=0.0,
            paymentStatus="pending",
            currency="EGP",
        ),
    ]
    for a in appts:
        db.add(a)

    for row in (
        models.AppointmentExpense(
            id="ex-seed-1",
            appointmentId="a1",
            description="ECG add-on",
            amount=150.0,
            category="procedure",
        ),
        models.AppointmentExpense(
            id="ex-seed-2",
            appointmentId="a3",
            description="Lab handling fee",
            amount=80.0,
            category="lab",
        ),
        models.AppointmentExpense(
            id="ex-seed-3",
            appointmentId="a7",
            description="Pre-op assessment",
            amount=500.0,
            category="other",
        ),
    ):
        db.add(row)

    alerts = [
        models.Alert(
            id="al1",
            type="lab",
            severity="critical",
            patientId="p6",
            patientName="Youssef Abdel-Rahman",
            message="Critical BNP level detected: 1250 pg/mL. Immediate evaluation recommended.",
            date=f"{_dstr(t0)}T09:30:00Z",
            read=False,
        ),
        models.Alert(
            id="al2",
            type="lab",
            severity="high",
            patientId="p1",
            patientName="Fatma Hassan",
            message="HbA1c elevated at 8.2%. Patient requires medication adjustment.",
            date=f"{_dstr(today - timedelta(days=4))}T14:20:00Z",
            read=False,
        ),
        models.Alert(
            id="al3",
            type="follow-up",
            severity="medium",
            patientId="p2",
            patientName="Ahmed Khalil",
            message="Stress test needed - scheduled for next week. Ensure patient is prepared.",
            date=f"{_dstr(today - timedelta(days=8))}T16:00:00Z",
            read=True,
        ),
        models.Alert(
            id="al4",
            type="risk",
            severity="high",
            patientId="p4",
            patientName="Omar Mohamed",
            message="Kidney function declining - eGFR 42. Consider nephrology referral.",
            date=f"{_dstr(today - timedelta(days=6))}T11:00:00Z",
            read=False,
        ),
    ]
    for al in alerts:
        db.add(al)

    v1_vitals = {
        "bloodPressure": "145/92",
        "heartRate": 82,
        "temperature": 98.4,
        "respiratoryRate": 16,
        "oxygenSaturation": 98,
        "weight": 178,
        "height": 165,
        "recordedAt": f"{_dstr(today - timedelta(days=5))}T10:30:00Z",
    }
    db.add(
        models.Visit(
            id="v1",
            patientId="p1",
            date=_dstr(today - timedelta(days=5)),
            type="follow-up",
            chiefComplaint="Follow-up for diabetes management",
            diagnosis="Type 2 Diabetes Mellitus, uncontrolled",
            icdCode="E11.65",
            notes="HbA1c elevated at 8.2%. Discussed medication adjustment.",
            doctorId="d1",
            vitalSigns=v1_vitals,
        )
    )

    db.add(
        models.LabReport(
            id="lr1",
            patientId="p1",
            type="lab",
            title="Comprehensive Metabolic Panel",
            date=_dstr(today - timedelta(days=5)),
            status="abnormal",
            results="Glucose 142 mg/dL, HbA1c 8.2%",
            attachmentUrl=None,
        )
    )

    db.commit()
