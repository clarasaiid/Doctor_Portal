"""
Create or refresh default clinic staff accounts (local dev only).

Usage (from project/backend):
  python seed_staff.py
"""
from sqlalchemy.orm import Session

import crud
import models
from auth_utils import hash_password
from database import SessionLocal

DEFAULT_STAFF = [
    {
        "role": models.StaffRole.doctor,
        "name": "Dr. Ahmed Hassan",
        "email": "doctor@clinic.com",
        "password": "clinic123",
        "phone": "+20 100 000 0001",
        "specialty": "Internal Medicine",
    },
    {
        "role": models.StaffRole.receptionist,
        "name": "Sara Reception",
        "email": "reception@clinic.com",
        "password": "clinic123",
        "phone": "+20 100 000 0003",
        "specialty": None,
    },
]


def upsert_staff(db: Session) -> None:
    for item in DEFAULT_STAFF:
        email = item["email"].lower()
        row = db.query(models.Staff).filter(models.Staff.email == email).first()
        pwd_hash = hash_password(item["password"])
        if row:
            row.name = item["name"]
            row.role = item["role"]
            row.passwordHash = pwd_hash
            row.phone = item.get("phone")
            row.specialty = item.get("specialty")
            print(f"Updated {email} (password reset to default)")
        else:
            staff_id = crud._next_staff_id(db, item["role"])
            db.add(
                models.Staff(
                    id=staff_id,
                    role=item["role"],
                    name=item["name"],
                    email=email,
                    passwordHash=pwd_hash,
                    phone=item.get("phone"),
                    specialty=item.get("specialty"),
                )
            )
            print(f"Created {email} as {staff_id}")
        db.commit()


if __name__ == "__main__":
    db = SessionLocal()
    try:
        upsert_staff(db)
        print("Default staff ready:")
        print("  doctor@clinic.com / clinic123")
        print("  reception@clinic.com / clinic123")
    finally:
        db.close()
