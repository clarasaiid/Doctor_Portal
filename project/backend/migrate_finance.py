"""Add finance columns / tables to existing SQLite DBs (idempotent)."""
from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.engine import Engine


def migrate_finance_schema(engine: Engine) -> None:
    if not str(engine.url).startswith("sqlite"):
        return
    with engine.begin() as conn:
        r = conn.execute(text("PRAGMA table_info(appointments)"))
        cols = {row[1] for row in r.fetchall()}
        # Match camelCase column names used elsewhere (patientId, doctorId, …)
        if "consultationFee" not in cols:
            conn.execute(text('ALTER TABLE appointments ADD COLUMN "consultationFee" REAL DEFAULT 0'))
        if "amountPaid" not in cols:
            conn.execute(text('ALTER TABLE appointments ADD COLUMN "amountPaid" REAL DEFAULT 0'))
        if "paymentStatus" not in cols:
            conn.execute(text('ALTER TABLE appointments ADD COLUMN "paymentStatus" VARCHAR DEFAULT \'pending\''))
        if "currency" not in cols:
            conn.execute(text('ALTER TABLE appointments ADD COLUMN currency VARCHAR DEFAULT \'EGP\''))

    # New table created by SQLAlchemy create_all in main; if missing, Base.metadata handles it
