"""Database schema, connection management, and auth/belt utilities for GRAB Jiu Jitsu."""

from contextlib import contextmanager
from datetime import datetime, date, timezone
import hashlib
import hmac
import os
import secrets
import sqlite3

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

ADULT_BELTS = ["Branca", "Azul", "Roxa", "Marrom", "Preta"]
KIDS_BELTS = [
    "Branca",
    "Cinza e Branca",
    "Cinza",
    "Cinza e Preta",
    "Amarela e Branca",
    "Amarela",
    "Amarela e Preta",
    "Laranja e Branca",
    "Laranja",
    "Laranja e Preta",
    "Verde e Branca",
    "Verde",
    "Verde e Preta",
]

BELT_COLORS = {
    "Branca": "#F8F7F2",
    "Azul": "#1D4ED8",
    "Roxa": "#6D28D9",
    "Marrom": "#6B4226",
    "Preta": "#111827",
    "Cinza": "#6B7280",
    "Cinza e Branca": "#9CA3AF",
    "Cinza e Preta": "#4B5563",
    "Amarela": "#EAB308",
    "Amarela e Branca": "#FACC15",
    "Amarela e Preta": "#CA8A04",
    "Laranja": "#EA580C",
    "Laranja e Branca": "#FB923C",
    "Laranja e Preta": "#C2410C",
    "Verde": "#15803D",
    "Verde e Branca": "#22C55E",
    "Verde e Preta": "#166534",
}

QR_SECRET = "GRAB-VM-2026-TATAME"


def get_db_path() -> str:
    return os.environ.get("GRAB_DB_PATH") or os.path.join(BASE_DIR, "data", "grab.db")


def get_uploads_dir() -> str:
    return os.environ.get("GRAB_UPLOADS_DIR") or os.path.join(BASE_DIR, "uploads")


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def today_str() -> str:
    return date.today().isoformat()


def daily_qr_code(for_date: str = "") -> str:
    d = for_date or today_str()
    digest = hashlib.sha256(f"{QR_SECRET}:{d}".encode("utf-8")).hexdigest()[:6].upper()
    return f"GRAB-{d.replace('-', '')[4:]}-{digest}"


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, hex_dk = stored.split("$", 1)
    except ValueError:
        return False
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return hmac.compare_digest(dk.hex(), hex_dk)


@contextmanager
def get_conn():
    db_path = get_db_path()
    os.makedirs(os.path.dirname(db_path), exist_ok=True)
    conn = sqlite3.connect(db_path, timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def row_to_dict(row) -> dict:
    if row is None:
        return None
    return dict(row)


def sanitize_user(row) -> dict:
    if row is None:
        return None
    d = dict(row)
    d.pop("password_hash", None)
    return d


def init_db():
    os.makedirs(get_uploads_dir(), exist_ok=True)
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                nickname TEXT NOT NULL DEFAULT '',
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('admin','coach','student','guardian')),
                belt TEXT NOT NULL DEFAULT 'Branca',
                stripes INTEGER NOT NULL DEFAULT 0 CHECK(stripes BETWEEN 0 AND 10),
                belt_system TEXT NOT NULL DEFAULT 'adult' CHECK(belt_system IN ('adult','kids')),
                birth_date TEXT DEFAULT '',
                phone TEXT DEFAULT '',
                bio TEXT DEFAULT '',
                favorite_modality TEXT NOT NULL DEFAULT 'Gi',
                avatar_color TEXT NOT NULL DEFAULT '#161F28',
                avatar_url TEXT DEFAULT '',
                guardian_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                classes_since_grad INTEGER NOT NULL DEFAULT 0,
                target_classes_for_grad INTEGER NOT NULL DEFAULT 50,
                plan_name TEXT NOT NULL DEFAULT 'Plano Ilimitado',
                plan_type TEXT NOT NULL DEFAULT 'ilimitado',
                plan_price REAL NOT NULL DEFAULT 390.0,
                payment_status TEXT NOT NULL DEFAULT 'em_dia' CHECK(payment_status IN ('em_dia','vencendo','atrasado','wellhub')),
                payment_due_day INTEGER NOT NULL DEFAULT 10,
                last_payment_date TEXT DEFAULT '',
                active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS classes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                modality TEXT NOT NULL,
                day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 0 AND 6),
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                coach_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                weekly_module TEXT NOT NULL DEFAULT '',
                capacity INTEGER NOT NULL DEFAULT 30
            );

            CREATE TABLE IF NOT EXISTS checkins (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
                class_date TEXT NOT NULL,
                modality TEXT NOT NULL,
                method TEXT NOT NULL CHECK(method IN ('app','qrcode','coach')),
                checked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                created_at TEXT NOT NULL,
                UNIQUE(user_id, class_id, class_date)
            );

            CREATE TABLE IF NOT EXISTS graduations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                belt TEXT NOT NULL,
                stripes INTEGER NOT NULL,
                awarded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                awarded_at TEXT NOT NULL,
                classes_count INTEGER NOT NULL DEFAULT 0,
                notes TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS competitions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                event_name TEXT NOT NULL,
                event_date TEXT NOT NULL,
                modality TEXT NOT NULL,
                division TEXT NOT NULL DEFAULT '',
                medal TEXT NOT NULL CHECK(medal IN ('ouro','prata','bronze','participacao')),
                verified INTEGER NOT NULL DEFAULT 0,
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS posts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                image_url TEXT NOT NULL,
                caption TEXT NOT NULL DEFAULT '',
                modality TEXT NOT NULL DEFAULT 'Gi',
                tagged_user_ids TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS post_likes (
                post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at TEXT NOT NULL,
                PRIMARY KEY(post_id, user_id)
            );

            CREATE TABLE IF NOT EXISTS post_comments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                body TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS announcements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                body TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'Geral',
                pinned INTEGER NOT NULL DEFAULT 0,
                event_date TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS announcement_rsvps (
                announcement_id INTEGER NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                status TEXT NOT NULL CHECK(status IN ('going','interested')),
                created_at TEXT NOT NULL,
                PRIMARY KEY(announcement_id, user_id)
            );

            CREATE TABLE IF NOT EXISTS channels (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                modality TEXT NOT NULL DEFAULT 'Geral',
                readonly_for_students INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                body TEXT NOT NULL,
                reactions_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS kids_notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                coach_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                discipline_score INTEGER NOT NULL CHECK(discipline_score BETWEEN 1 AND 5),
                technique_score INTEGER NOT NULL CHECK(technique_score BETWEEN 1 AND 5),
                teamwork_score INTEGER NOT NULL CHECK(teamwork_score BETWEEN 1 AND 5),
                comment TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS payments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                amount REAL NOT NULL,
                method TEXT NOT NULL DEFAULT 'Pix',
                reference_month TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pago',
                paid_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS retention_contacts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                contacted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_checkins_user_date ON checkins(user_id, class_date DESC);
            CREATE INDEX IF NOT EXISTS idx_checkins_date ON checkins(class_date DESC);
            CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages(channel_id, created_at ASC);
            CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);
            """
        )
