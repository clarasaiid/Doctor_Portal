"""
Clear all clinic data from SQLite (patients, appointments, messages, etc.).
Schema and tables are preserved — run this before loading real records.

Usage (from project/backend):
  python reset_data.py
"""
from sqlalchemy import text

from database import SessionLocal

# Child tables first (SQLite FK enforcement may be off, but order is still safe).
TABLES = [
    "medical_report_test_lines",
    "medical_report_extractions",
    "appointment_expenses",
    "staff_messages",
    "patient_messages",
    "alerts",
    "ai_notifications",
    "prescriptions",
    "consultation_reports",
    "lab_reports",
    "visits",
    "appointments",
    "patients",
    "staff",
]


def clear_all() -> None:
    db = SessionLocal()
    try:
        for table in TABLES:
            db.execute(text(f'DELETE FROM "{table}"'))
        db.commit()
        print(f"Cleared {len(TABLES)} tables. Database is ready for real data.")
    finally:
        db.close()


if __name__ == "__main__":
    clear_all()
