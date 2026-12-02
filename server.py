"""HTTP server and REST API for the GRAB Jiu Jitsu PWA (Python stdlib + SQLite)."""

import base64
from contextlib import contextmanager
from datetime import date, timedelta
from http import cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
import re
import secrets
import sys
from urllib.parse import parse_qs, urlparse

from db import (
    BASE_DIR,
    daily_qr_code,
    get_conn,
    get_uploads_dir,
    now_iso,
    row_to_dict,
    sanitize_user,
    today_str,
)
from seed import seed_if_empty

PUBLIC_DIR = os.path.join(BASE_DIR, "public")
MAX_UPLOAD_BYTES = 8 * 1024 * 1024

BADGE_RULES = [
    ("first_mat", "Primeiro Treino", "Completou o primeiro check-in na GRAB", 1),
    ("ten_classes", "Constância Inicial", "10 treinos registrados no tatame", 10),
    ("twenty_five", "Guerreiro do Tatame", "25 treinos registrados", 25),
    ("all_rounder", "Gi & No-Gi", "Treinou com e sem kimono na GRAB", 0),
    ("competitor", "Alma de Competidor", "Participou de campeonato oficial", 0),
]


def _parse_int(val, default=None):
    try:
        return int(val)
    except (TypeError, ValueError):
        return default


def _compute_user_stats(conn, user_id: int) -> dict:
    today = date.today()
    month_prefix = today.strftime("%Y-%m")
    rows = conn.execute(
        "SELECT class_date, modality FROM checkins WHERE user_id = ? ORDER BY class_date DESC",
        (user_id,),
    ).fetchall()

    total = len(rows)
    month_count = sum(1 for r in rows if r["class_date"].startswith(month_prefix))
    by_mod = {}
    dates_set = set()
    for r in rows:
        m = r["modality"]
        by_mod[m] = by_mod.get(m, 0) + 1
        dates_set.add(r["class_date"])

    last_date = rows[0]["class_date"] if rows else None
    days_absent = None
    if last_date:
        days_absent = (today - date.fromisoformat(last_date)).days

    # Weekly streak (consecutive weeks with >= 1 class, starting current or previous week)
    week_starts = set()
    for ds in dates_set:
        d_obj = date.fromisoformat(ds)
        week_starts.add(d_obj - timedelta(days=d_obj.weekday()))
    cur_week = today - timedelta(days=today.weekday())
    if cur_week not in week_starts and (cur_week - timedelta(days=7)) in week_starts:
        cur_week = cur_week - timedelta(days=7)
    week_streak = 0
    while cur_week in week_starts:
        week_streak += 1
        cur_week -= timedelta(days=7)

    comp_count = conn.execute(
        "SELECT COUNT(*) FROM competitions WHERE user_id = ?", (user_id,)
    ).fetchone()[0]

    badges = []
    if total >= 1:
        badges.append({"id": "first_mat", "title": "Primeiro Treino", "desc": "1º check-in na GRAB"})
    if total >= 10:
        badges.append({"id": "ten_classes", "title": "10+ Treinos", "desc": "Ritmo consistente no tatame"})
    if total >= 25:
        badges.append({"id": "twenty_five", "title": "25+ Treinos", "desc": "Dedicação exemplar"})
    if by_mod.get("Gi", 0) > 0 and by_mod.get("No-Gi", 0) > 0:
        badges.append({"id": "all_rounder", "title": "Gi & No-Gi", "desc": "Versátil com e sem kimono"})
    if comp_count > 0:
        badges.append({"id": "competitor", "title": "Competidor", "desc": "Representou a GRAB em torneio"})

    return {
        "total_checkins": total,
        "month_checkins": month_count,
        "by_modality": by_mod,
        "last_checkin_date": last_date,
        "days_absent": days_absent,
        "week_streak": week_streak,
        "competitions_count": comp_count,
        "badges": badges,
    }


def _enrich_announcements(conn, current_user_id: int) -> list:
    rows = conn.execute(
        """
        SELECT a.*, u.name AS author_name, u.nickname AS author_nickname, u.role AS author_role
        FROM announcements a
        JOIN users u ON u.id = a.author_id
        ORDER BY a.pinned DESC, a.created_at DESC
        """
    ).fetchall()
    result = []
    for r in rows:
        d = dict(r)
        rsvps = conn.execute(
            "SELECT user_id, status FROM announcement_rsvps WHERE announcement_id = ?",
            (d["id"],),
        ).fetchall()
        d["going_count"] = sum(1 for x in rsvps if x["status"] == "going")
        d["interested_count"] = sum(1 for x in rsvps if x["status"] == "interested")
        d["my_rsvp"] = next((x["status"] for x in rsvps if x["user_id"] == current_user_id), None)
        result.append(d)
    return result


def _enrich_posts(conn, current_user_id: int, modality: str = "", user_id_filter: int = None) -> list:
    query = """
        SELECT p.*, u.name AS author_name, u.nickname AS author_nickname,
               u.belt AS author_belt, u.stripes AS author_stripes,
               u.role AS author_role, u.avatar_color AS author_avatar_color
        FROM posts p
        JOIN users u ON u.id = p.author_id
    """
    clauses = []
    params = []
    if modality and modality != "Todos":
        clauses.append("p.modality = ?")
        params.append(modality)
    if clauses:
        query += " WHERE " + " AND ".join(clauses)
    query += " ORDER BY p.created_at DESC"

    rows = conn.execute(query, params).fetchall()
    users_map = {
        u["id"]: {
            "id": u["id"],
            "name": u["name"],
            "nickname": u["nickname"],
            "belt": u["belt"],
            "stripes": u["stripes"],
            "avatar_color": u["avatar_color"],
        }
        for u in conn.execute("SELECT id, name, nickname, belt, stripes, avatar_color FROM users").fetchall()
    }

    posts = []
    for r in rows:
        d = dict(r)
        try:
            tagged_ids = json.loads(d.get("tagged_user_ids") or "[]")
        except json.JSONDecodeError:
            tagged_ids = []
        if user_id_filter and d["author_id"] != user_id_filter and user_id_filter not in tagged_ids:
            continue
        d["tagged_users"] = [users_map[tid] for tid in tagged_ids if tid in users_map]
        likes = conn.execute("SELECT user_id FROM post_likes WHERE post_id = ?", (d["id"],)).fetchall()
        d["likes_count"] = len(likes)
        d["liked_by_me"] = any(l["user_id"] == current_user_id for l in likes)
        comments = conn.execute(
            """
            SELECT c.*, u.name AS author_name, u.nickname AS author_nickname,
                   u.belt AS author_belt, u.avatar_color AS author_avatar_color
            FROM post_comments c
            JOIN users u ON u.id = c.user_id
            WHERE c.post_id = ?
            ORDER BY c.created_at ASC
            """,
            (d["id"],),
        ).fetchall()
        d["comments"] = [dict(c) for c in comments]
        posts.append(d)
    return posts


def _compute_ranking(conn, period: str = "month", modality: str = "all") -> list:
    month_prefix = date.today().strftime("%Y-%m")
    students = conn.execute(
        """
        SELECT id, name, nickname, belt, stripes, belt_system, favorite_modality, avatar_color
        FROM users
        WHERE active = 1 AND role = 'student'
        """
    ).fetchall()

    ranked = []
    for s in students:
        clauses = ["user_id = ?"]
        params = [s["id"]]
        if period == "month":
            clauses.append("class_date LIKE ?")
            params.append(f"{month_prefix}%")
        if modality and modality != "all":
            clauses.append("modality = ?")
            params.append(modality)
        cnt = conn.execute(
            f"SELECT COUNT(*) FROM checkins WHERE {' AND '.join(clauses)}", params
        ).fetchone()[0]
        medals = conn.execute(
            "SELECT COUNT(*) FROM competitions WHERE user_id = ? AND medal IN ('ouro','prata','bronze')",
            (s["id"],),
        ).fetchone()[0]
        item = dict(s)
        item["checkins_count"] = cnt
        item["medals_count"] = medals
        ranked.append(item)

    ranked.sort(key=lambda x: (-x["checkins_count"], -x["medals_count"], x["name"]))
    for idx, item in enumerate(ranked, start=1):
        item["rank"] = idx
    return ranked


def _save_base64_image(data_url: str) -> str:
    match = re.match(r"^data:image/(png|jpeg|jpg|webp);base64,(.+)$", data_url.strip(), re.DOTALL | re.IGNORECASE)
    if not match:
        raise ValueError("Formato de imagem inválido. Envie PNG, JPG ou WEBP.")
    ext = match.group(1).lower()
    if ext == "jpeg":
        ext = "jpg"
    raw_b64 = match.group(2)
    try:
        raw_bytes = base64.b64decode(raw_b64, validate=True)
    except Exception as exc:
        raise ValueError("Arquivo de imagem base64 corrompido.") from exc
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise ValueError("Imagem excede o limite de 8 MB.")
    uploads_dir = get_uploads_dir()
    os.makedirs(uploads_dir, exist_ok=True)
    filename = f"post_{secrets.token_hex(8)}.{ext}"
    out_path = os.path.join(uploads_dir, filename)
    with open(out_path, "wb") as f:
        f.write(raw_bytes)
    return f"/uploads/{filename}"


class GrabHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    @contextmanager
    def _db(self):
        with get_conn() as conn:
            self._active_conn = conn
            try:
                yield conn
            finally:
                self._active_conn = None

    def log_message(self, fmt, *args):
        # Clean concise logs without polluting unit tests
        if os.environ.get("GRAB_QUIET") == "1":
            return
        sys.stderr.write(f"[GRAB] {self.address_string()} - {fmt % args}\n")

    def _send_json(self, payload, status=200, extra_headers=None):
        active_conn = getattr(self, "_active_conn", None)
        if active_conn is not None and status < 400:
            active_conn.commit()
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _send_error_json(self, status: int, message: str):
        self._send_json({"error": message}, status=status)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or "0")
        if length <= 0:
            return {}
        if length > 12 * 1024 * 1024:
            raise ValueError("Requisição excede o tamanho máximo.")
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            raise ValueError("JSON inválido.") from exc
        if not isinstance(data, dict):
            raise ValueError("Payload JSON deve ser um objeto.")
        return data

    def _get_token(self) -> str:
        auth = self.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            return auth[7:].strip()
        cookie_header = self.headers.get("Cookie", "")
        if cookie_header:
            c = cookies.SimpleCookie()
            c.load(cookie_header)
            if "grab_token" in c:
                return c["grab_token"].value
        return ""

    def _current_user(self, conn):
        token = self._get_token()
        if not token:
            return None
        row = conn.execute(
            """
            SELECT u.*
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ? AND u.active = 1
            """,
            (token,),
        ).fetchone()
        return row_to_dict(row)

    def _require_auth(self, conn):
        user = self._current_user(conn)
        if not user:
            self._send_error_json(401, "Autenticação necessária.")
            return None
        return user

    def _require_staff(self, conn):
        user = self._require_auth(conn)
        if not user:
            return None
        if user["role"] not in ("admin", "coach"):
            self._send_error_json(403, "Acesso restrito a sócios e professores da GRAB.")
            return None
        return user

    def _issue_session(self, conn, user_row):
        token = secrets.token_urlsafe(32)
        conn.execute(
            "INSERT INTO sessions (token, user_id, created_at) VALUES (?,?,?)",
            (token, user_row["id"], now_iso()),
        )
        cookie_val = f"grab_token={token}; Path=/; HttpOnly; SameSite=Lax"
        return token, cookie_val

    def _serve_static(self, rel_path: str, base_dir: str):
        clean = rel_path.split("?", 1)[0].lstrip("/")
        if not clean:
            clean = "index.html"
        real_base = os.path.realpath(base_dir)
        candidate = os.path.realpath(os.path.join(real_base, clean))
        if not candidate.startswith(real_base + os.sep) and candidate != real_base:
            self._send_error_json(403, "Acesso negado.")
            return
        if os.path.isdir(candidate):
            candidate = os.path.join(candidate, "index.html")
        if not os.path.isfile(candidate):
            # SPA fallback for clean paths when requesting HTML
            if "." not in os.path.basename(clean):
                candidate = os.path.join(real_base, "index.html")
            else:
                self.send_response(404)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
        ctype, _ = mimetypes.guess_type(candidate)
        if candidate.endswith(".webmanifest"):
            ctype = "application/manifest+json"
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json", "application/manifest+json"):
            ctype = f"{ctype}; charset=utf-8"
        with open(candidate, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        if os.path.basename(candidate) in ("sw.js", "index.html") or candidate.endswith(".js") or candidate.endswith(".css"):
            self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    # ---- HTTP Verb Routers ----

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if path.startswith("/uploads/"):
            rel = path[len("/uploads/"):]
            self._serve_static(rel, get_uploads_dir())
            return

        if not path.startswith("/api/"):
            self._serve_static(path, PUBLIC_DIR)
            return

        try:
            self._route_get_api(path, qs)
        except Exception as exc:
            self._send_error_json(500, f"Erro interno: {exc}")

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        if not path.startswith("/api/"):
            self._send_error_json(404, "Endpoint não encontrado.")
            return
        try:
            body = self._read_json()
        except ValueError as exc:
            self._send_error_json(400, str(exc))
            return
        try:
            self._route_post_api(path, body)
        except Exception as exc:
            self._send_error_json(500, f"Erro interno: {exc}")

    def do_PATCH(self):
        parsed = urlparse(self.path)
        path = parsed.path
        if not path.startswith("/api/"):
            self._send_error_json(404, "Endpoint não encontrado.")
            return
        try:
            body = self._read_json()
        except ValueError as exc:
            self._send_error_json(400, str(exc))
            return
        try:
            self._route_patch_api(path, body)
        except Exception as exc:
            self._send_error_json(500, f"Erro interno: {exc}")

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path
        m = re.match(r"^/api/checkins/(\d+)$", path)
        if not m:
            self._send_error_json(404, "Endpoint não encontrado.")
            return
        checkin_id = int(m.group(1))
        with self._db() as conn:
            user = self._require_auth(conn)
            if not user:
                return
            row = conn.execute("SELECT * FROM checkins WHERE id = ?", (checkin_id,)).fetchone()
            if not row:
                self._send_error_json(404, "Check-in não encontrado.")
                return
            target_user = conn.execute("SELECT guardian_id FROM users WHERE id = ?", (row["user_id"],)).fetchone()
            allowed = (
                row["user_id"] == user["id"]
                or user["role"] in ("admin", "coach")
                or (user["role"] == "guardian" and target_user and target_user["guardian_id"] == user["id"])
            )
            if not allowed:
                self._send_error_json(403, "Sem permissão para remover este check-in.")
                return
            conn.execute("DELETE FROM checkins WHERE id = ?", (checkin_id,))
            conn.execute(
                "UPDATE users SET classes_since_grad = MAX(0, classes_since_grad - 1) WHERE id = ?",
                (row["user_id"],),
            )
            self._send_json({"ok": True})

    # ---- API Handlers ----

    def _route_get_api(self, path: str, qs: dict):
        if path == "/api/health":
            self._send_json({"ok": True, "app": "GRAB Jiu Jitsu"})
            return

        if path == "/api/demo-accounts":
            with self._db() as conn:
                rows = conn.execute(
                    """
                    SELECT id, name, nickname, email, role, belt, stripes, belt_system, favorite_modality, avatar_color
                    FROM users
                    WHERE email IN (
                        'rodrigo@grabjiujitsu.com',
                        'lucas@grabjiujitsu.com',
                        'fernanda@grabjiujitsu.com',
                        'rafael@grabjiujitsu.com',
                        'camila@grabjiujitsu.com'
                    )
                    ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'student' THEN 2 WHEN 'guardian' THEN 3 ELSE 4 END, id
                    """
                ).fetchall()
                self._send_json({"accounts": [dict(r) for r in rows]})
            return

        with self._db() as conn:
            user = self._require_auth(conn)
            if not user:
                return

            if path == "/api/me":
                profile = sanitize_user(user)
                profile["stats"] = _compute_user_stats(conn, user["id"])
                children = []
                if user["role"] == "guardian":
                    ch_rows = conn.execute(
                        "SELECT * FROM users WHERE guardian_id = ? AND active = 1 ORDER BY id",
                        (user["id"],),
                    ).fetchall()
                    for ch in ch_rows:
                        cd = sanitize_user(ch)
                        cd["stats"] = _compute_user_stats(conn, ch["id"])
                        children.append(cd)
                self._send_json({"user": profile, "children": children})
                return

            if path == "/api/qrcode/current":
                self._send_json(
                    {
                        "code": daily_qr_code(),
                        "date": today_str(),
                        "valid_until": "23:59",
                        "academy": "GRAB Jiu Jitsu — Vila Mariana",
                    }
                )
                return

            if path == "/api/dashboard":
                self._handle_dashboard(conn, user)
                return

            if path == "/api/classes":
                day_param = qs.get("day", [None])[0]
                mod_param = qs.get("modality", [None])[0]
                target_date = qs.get("date", [today_str()])[0]
                clauses = []
                params = []
                if day_param is not None and day_param != "":
                    clauses.append("c.day_of_week = ?")
                    params.append(int(day_param))
                if mod_param and mod_param != "Todas":
                    clauses.append("c.modality = ?")
                    params.append(mod_param)
                where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""
                rows = conn.execute(
                    f"""
                    SELECT c.*, u.name AS coach_name, u.nickname AS coach_nickname
                    FROM classes c
                    LEFT JOIN users u ON u.id = c.coach_id
                    {where_sql}
                    ORDER BY c.day_of_week ASC, c.start_time ASC
                    """,
                    params,
                ).fetchall()
                checkins_on_date = conn.execute(
                    "SELECT id, user_id, class_id FROM checkins WHERE class_date = ?",
                    (target_date,),
                ).fetchall()
                my_map = {r["class_id"]: r["id"] for r in checkins_on_date if r["user_id"] == user["id"]}
                counts_map = {}
                for r in checkins_on_date:
                    counts_map[r["class_id"]] = counts_map.get(r["class_id"], 0) + 1
                items = []
                for r in rows:
                    d = dict(r)
                    d["checked_in"] = d["id"] in my_map
                    d["my_checkin_id"] = my_map.get(d["id"])
                    d["attendees_count"] = counts_map.get(d["id"], 0)
                    items.append(d)
                self._send_json({"classes": items, "date": target_date})
                return

            if path == "/api/checkins/me":
                target_id = _parse_int(qs.get("user_id", [None])[0], user["id"])
                rows = conn.execute(
                    """
                    SELECT ck.*, cl.title AS class_title, cl.start_time, cl.end_time
                    FROM checkins ck
                    LEFT JOIN classes cl ON cl.id = ck.class_id
                    WHERE ck.user_id = ?
                    ORDER BY ck.class_date DESC, ck.created_at DESC
                    LIMIT 90
                    """,
                    (target_id,),
                ).fetchall()
                # 60-day heatmap
                today = date.today()
                counts_by_day = {}
                for r in rows:
                    counts_by_day[r["class_date"]] = counts_by_day.get(r["class_date"], 0) + 1
                heatmap = []
                for offset in range(55, -1, -1):
                    d_str = (today - timedelta(days=offset)).isoformat()
                    heatmap.append({"date": d_str, "count": counts_by_day.get(d_str, 0)})
                stats = _compute_user_stats(conn, target_id)
                self._send_json(
                    {
                        "checkins": [dict(r) for r in rows],
                        "heatmap": heatmap,
                        "stats": stats,
                    }
                )
                return

            if path == "/api/ranking":
                period = qs.get("period", ["month"])[0]
                modality = qs.get("modality", ["all"])[0]
                ranking = _compute_ranking(conn, period=period, modality=modality)
                my_entry = next((r for r in ranking if r["id"] == user["id"]), None)
                self._send_json({"ranking": ranking, "my_entry": my_entry, "period": period, "modality": modality})
                return

            if path == "/api/users":
                role_f = qs.get("role", [None])[0]
                q = (qs.get("q", [""])[0] or "").strip().lower()
                belt_sys = qs.get("belt_system", [None])[0]
                clauses = ["active = 1"]
                params = []
                if role_f:
                    clauses.append("role = ?")
                    params.append(role_f)
                if belt_sys:
                    clauses.append("belt_system = ?")
                    params.append(belt_sys)
                rows = conn.execute(
                    f"SELECT * FROM users WHERE {' AND '.join(clauses)} ORDER BY name ASC",
                    params,
                ).fetchall()
                items = []
                for r in rows:
                    if q and q not in r["name"].lower() and q not in (r["nickname"] or "").lower() and q not in r["belt"].lower():
                        continue
                    d = sanitize_user(r)
                    d["stats"] = _compute_user_stats(conn, r["id"])
                    items.append(d)
                self._send_json({"users": items})
                return

            m_user = re.match(r"^/api/users/(\d+)$", path)
            if m_user:
                target_id = int(m_user.group(1))
                row = conn.execute("SELECT * FROM users WHERE id = ?", (target_id,)).fetchone()
                if not row:
                    self._send_error_json(404, "Atleta não encontrado.")
                    return
                target = sanitize_user(row)
                target["stats"] = _compute_user_stats(conn, target_id)
                grads = conn.execute(
                    """
                    SELECT g.*, u.name AS coach_name
                    FROM graduations g
                    LEFT JOIN users u ON u.id = g.awarded_by
                    WHERE g.user_id = ?
                    ORDER BY g.awarded_at DESC, g.id DESC
                    """,
                    (target_id,),
                ).fetchall()
                comps = conn.execute(
                    "SELECT * FROM competitions WHERE user_id = ? ORDER BY event_date DESC, id DESC",
                    (target_id,),
                ).fetchall()
                posts = _enrich_posts(conn, user["id"], user_id_filter=target_id)
                recent_checkins = conn.execute(
                    """
                    SELECT ck.*, cl.title AS class_title
                    FROM checkins ck
                    LEFT JOIN classes cl ON cl.id = ck.class_id
                    WHERE ck.user_id = ?
                    ORDER BY ck.class_date DESC
                    LIMIT 15
                    """,
                    (target_id,),
                ).fetchall()
                # Hide financial details from peers
                can_see_private = (
                    user["id"] == target_id
                    or user["role"] in ("admin", "coach")
                    or (user["role"] == "guardian" and target.get("guardian_id") == user["id"])
                )
                if not can_see_private:
                    for priv in ("email", "phone", "plan_price", "payment_status", "payment_due_day", "last_payment_date"):
                        target.pop(priv, None)
                self._send_json(
                    {
                        "user": target,
                        "graduations": [dict(g) for g in grads],
                        "competitions": [dict(c) for c in comps],
                        "posts": posts,
                        "recent_checkins": [dict(ck) for ck in recent_checkins],
                        "can_edit": can_see_private,
                    }
                )
                return

            if path == "/api/posts":
                mod = qs.get("modality", [""])[0]
                uid_filter = _parse_int(qs.get("user_id", [None])[0])
                posts = _enrich_posts(conn, user["id"], modality=mod, user_id_filter=uid_filter)
                self._send_json({"posts": posts})
                return

            if path == "/api/announcements":
                items = _enrich_announcements(conn, user["id"])
                self._send_json({"announcements": items})
                return

            if path == "/api/channels":
                channels = conn.execute("SELECT * FROM channels ORDER BY id ASC").fetchall()
                items = []
                for ch in channels:
                    d = dict(ch)
                    d["messages_count"] = conn.execute(
                        "SELECT COUNT(*) FROM messages WHERE channel_id = ?", (ch["id"],)
                    ).fetchone()[0]
                    last_msg = conn.execute(
                        """
                        SELECT m.body, m.created_at, u.name AS sender_name
                        FROM messages m
                        JOIN users u ON u.id = m.user_id
                        WHERE m.channel_id = ?
                        ORDER BY m.created_at DESC, m.id DESC
                        LIMIT 1
                        """,
                        (ch["id"],),
                    ).fetchone()
                    d["last_message"] = dict(last_msg) if last_msg else None
                    items.append(d)
                self._send_json({"channels": items})
                return

            m_ch = re.match(r"^/api/channels/(\d+)/messages$", path)
            if m_ch:
                channel_id = int(m_ch.group(1))
                ch = conn.execute("SELECT * FROM channels WHERE id = ?", (channel_id,)).fetchone()
                if not ch:
                    self._send_error_json(404, "Canal não encontrado.")
                    return
                msgs = conn.execute(
                    """
                    SELECT m.*, u.name AS sender_name, u.nickname AS sender_nickname,
                           u.role AS sender_role, u.belt AS sender_belt,
                           u.stripes AS sender_stripes, u.avatar_color AS sender_avatar_color
                    FROM messages m
                    JOIN users u ON u.id = m.user_id
                    WHERE m.channel_id = ?
                    ORDER BY m.created_at ASC, m.id ASC
                    """,
                    (channel_id,),
                ).fetchall()
                formatted = []
                for msg in msgs:
                    md = dict(msg)
                    try:
                        md["reactions"] = json.loads(md.pop("reactions_json") or "{}")
                    except json.JSONDecodeError:
                        md["reactions"] = {}
                    formatted.append(md)
                self._send_json({"channel": dict(ch), "messages": formatted})
                return

            if path == "/api/kids":
                self._handle_get_kids(conn, user)
                return

            if path == "/api/admin/overview":
                if not self._require_staff(conn):
                    return
                self._handle_admin_overview(conn)
                return

        self._send_error_json(404, "Endpoint não encontrado.")

    def _route_post_api(self, path: str, body: dict):
        if path == "/api/auth/login":
            email = (body.get("email") or "").strip().lower()
            password = body.get("password") or ""
            with self._db() as conn:
                from db import verify_password

                user = conn.execute(
                    "SELECT * FROM users WHERE LOWER(email) = ? AND active = 1", (email,)
                ).fetchone()
                if not user or not verify_password(password, user["password_hash"]):
                    self._send_error_json(401, "E-mail ou senha inválidos.")
                    return
                token, cookie_val = self._issue_session(conn, user)
                self._send_json(
                    {"token": token, "user": sanitize_user(user)},
                    extra_headers=[("Set-Cookie", cookie_val)],
                )
            return

        if path == "/api/auth/switch":
            if os.environ.get("GRAB_DEMO_MODE", "1") != "1":
                self._send_error_json(403, "Troca rápida disponível apenas em modo demo.")
                return
            user_id = _parse_int(body.get("user_id"))
            email = (body.get("email") or "").strip().lower()
            with self._db() as conn:
                if user_id:
                    user = conn.execute("SELECT * FROM users WHERE id = ? AND active = 1", (user_id,)).fetchone()
                elif email:
                    user = conn.execute("SELECT * FROM users WHERE LOWER(email) = ? AND active = 1", (email,)).fetchone()
                else:
                    self._send_error_json(400, "Informe user_id ou email.")
                    return
                if not user:
                    self._send_error_json(404, "Perfil não encontrado.")
                    return
                token, cookie_val = self._issue_session(conn, user)
                self._send_json(
                    {"token": token, "user": sanitize_user(user)},
                    extra_headers=[("Set-Cookie", cookie_val)],
                )
            return

        if path == "/api/auth/logout":
            token = self._get_token()
            if token:
                with self._db() as conn:
                    conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            self._send_json(
                {"ok": True},
                extra_headers=[("Set-Cookie", "grab_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax")],
            )
            return

        with self._db() as conn:
            user = self._require_auth(conn)
            if not user:
                return

            if path == "/api/checkins":
                class_id = _parse_int(body.get("class_id"))
                class_date = (body.get("class_date") or today_str()).strip()
                target_uid = _parse_int(body.get("user_id"), user["id"])
                method = body.get("method") or ("coach" if target_uid != user["id"] and user["role"] in ("admin", "coach") else "app")

                if target_uid != user["id"]:
                    target_row = conn.execute("SELECT id, guardian_id FROM users WHERE id = ?", (target_uid,)).fetchone()
                    if not target_row:
                        self._send_error_json(404, "Aluno não encontrado.")
                        return
                    allowed = user["role"] in ("admin", "coach") or (
                        user["role"] == "guardian" and target_row["guardian_id"] == user["id"]
                    )
                    if not allowed:
                        self._send_error_json(403, "Sem permissão para fazer check-in de outro aluno.")
                        return

                cl = conn.execute("SELECT * FROM classes WHERE id = ?", (class_id,)).fetchone() if class_id else None
                if not cl:
                    self._send_error_json(404, "Aula não encontrada.")
                    return

                existing = conn.execute(
                    "SELECT id FROM checkins WHERE user_id = ? AND class_id = ? AND class_date = ?",
                    (target_uid, class_id, class_date),
                ).fetchone()
                if existing:
                    self._send_error_json(409, "Presença já registrada nesta aula hoje.")
                    return

                cur = conn.execute(
                    """
                    INSERT INTO checkins (user_id, class_id, class_date, modality, method, checked_by, created_at)
                    VALUES (?,?,?,?,?,?,?)
                    """,
                    (target_uid, class_id, class_date, cl["modality"], method, user["id"], now_iso()),
                )
                conn.execute(
                    "UPDATE users SET classes_since_grad = classes_since_grad + 1 WHERE id = ?",
                    (target_uid,),
                )
                updated_u = conn.execute("SELECT classes_since_grad, target_classes_for_grad FROM users WHERE id = ?", (target_uid,)).fetchone()
                created_ck = conn.execute("SELECT * FROM checkins WHERE id = ?", (cur.lastrowid,)).fetchone()
                self._send_json(
                    {
                        "checkin": dict(created_ck),
                        "classes_since_grad": updated_u["classes_since_grad"],
                        "target_classes_for_grad": updated_u["target_classes_for_grad"],
                    },
                    status=201,
                )
                return

            if path == "/api/checkins/qrcode":
                code = (body.get("code") or "").strip().upper()
                if code != daily_qr_code():
                    self._send_error_json(400, "Código QR inválido ou expirado para hoje.")
                    return
                class_id = _parse_int(body.get("class_id"))
                today_d = today_str()
                if not class_id:
                    wd = date.today().weekday()
                    day_classes = conn.execute(
                        "SELECT * FROM classes WHERE day_of_week = ? ORDER BY start_time ASC", (wd,)
                    ).fetchall()
                    if not day_classes:
                        self._send_error_json(400, "Nenhuma aula disponível hoje para check-in.")
                        return
                    pref = user["favorite_modality"]
                    chosen = next((c for c in day_classes if c["modality"] == pref), day_classes[0])
                    class_id = chosen["id"]
                    modality = chosen["modality"]
                else:
                    cl = conn.execute("SELECT * FROM classes WHERE id = ?", (class_id,)).fetchone()
                    if not cl:
                        self._send_error_json(404, "Aula não encontrada.")
                        return
                    modality = cl["modality"]

                existing = conn.execute(
                    "SELECT id FROM checkins WHERE user_id = ? AND class_id = ? AND class_date = ?",
                    (user["id"], class_id, today_d),
                ).fetchone()
                if existing:
                    self._send_error_json(409, "Presença via QR Code já registrada nesta aula hoje.")
                    return

                cur = conn.execute(
                    """
                    INSERT INTO checkins (user_id, class_id, class_date, modality, method, checked_by, created_at)
                    VALUES (?,?,?,?,?,?,?)
                    """,
                    (user["id"], class_id, today_d, modality, "qrcode", user["id"], now_iso()),
                )
                conn.execute(
                    "UPDATE users SET classes_since_grad = classes_since_grad + 1 WHERE id = ?",
                    (user["id"],),
                )
                created_ck = conn.execute(
                    """
                    SELECT ck.*, cl.title AS class_title
                    FROM checkins ck
                    LEFT JOIN classes cl ON cl.id = ck.class_id
                    WHERE ck.id = ?
                    """,
                    (cur.lastrowid,),
                ).fetchone()
                self._send_json({"checkin": dict(created_ck)}, status=201)
                return

            if path == "/api/users":
                if not self._require_staff(conn):
                    return
                from db import hash_password

                name = (body.get("name") or "").strip()
                email = (body.get("email") or "").strip().lower()
                if not name or not email:
                    self._send_error_json(400, "Nome e e-mail são obrigatórios.")
                    return
                if conn.execute("SELECT id FROM users WHERE LOWER(email) = ?", (email,)).fetchone():
                    self._send_error_json(409, "Já existe um usuário com este e-mail.")
                    return
                role = body.get("role") or "student"
                belt = body.get("belt") or "Branca"
                stripes = _parse_int(body.get("stripes"), 0)
                belt_system = body.get("belt_system") or "adult"
                target_cls = _parse_int(body.get("target_classes_for_grad"), 30 if belt_system == "kids" else 50)
                cur = conn.execute(
                    """
                    INSERT INTO users (
                        name, nickname, email, password_hash, role, belt, stripes, belt_system,
                        phone, bio, favorite_modality, avatar_color, guardian_id,
                        classes_since_grad, target_classes_for_grad,
                        plan_name, plan_type, plan_price, payment_status, payment_due_day,
                        last_payment_date, active, created_at
                    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                    """,
                    (
                        name,
                        (body.get("nickname") or name.split()[0]).strip(),
                        email,
                        hash_password(body.get("password") or "grab123"),
                        role,
                        belt,
                        stripes,
                        belt_system,
                        (body.get("phone") or "").strip(),
                        (body.get("bio") or "Novo integrante da família GRAB Jiu Jitsu!").strip(),
                        body.get("favorite_modality") or ("Kids" if belt_system == "kids" else "Gi"),
                        body.get("avatar_color") or "#161F28",
                        _parse_int(body.get("guardian_id")),
                        0,
                        target_cls,
                        body.get("plan_name") or "Plano Ilimitado",
                        body.get("plan_type") or "ilimitado",
                        float(body.get("plan_price") if body.get("plan_price") is not None else 390.0),
                        body.get("payment_status") or "em_dia",
                        _parse_int(body.get("payment_due_day"), 10),
                        today_str(),
                        1,
                        now_iso(),
                    ),
                )
                created = conn.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
                self._send_json({"user": sanitize_user(created)}, status=201)
                return

            if path == "/api/graduations":
                if not self._require_staff(conn):
                    return
                student_id = _parse_int(body.get("user_id"))
                new_belt = (body.get("belt") or "").strip()
                new_stripes = _parse_int(body.get("stripes"), 0)
                notes = (body.get("notes") or "").strip()
                if not student_id or not new_belt:
                    self._send_error_json(400, "Informe aluno e faixa.")
                    return
                student = conn.execute("SELECT * FROM users WHERE id = ?", (student_id,)).fetchone()
                if not student:
                    self._send_error_json(404, "Aluno não encontrado.")
                    return

                classes_count = student["classes_since_grad"]
                cur = conn.execute(
                    """
                    INSERT INTO graduations (user_id, belt, stripes, awarded_by, awarded_at, classes_count, notes)
                    VALUES (?,?,?,?,?,?,?)
                    """,
                    (student_id, new_belt, new_stripes, user["id"], today_str(), classes_count, notes),
                )
                next_target = _parse_int(body.get("target_classes_for_grad"), student["target_classes_for_grad"])
                conn.execute(
                    """
                    UPDATE users
                    SET belt = ?, stripes = ?, classes_since_grad = 0, target_classes_for_grad = ?
                    WHERE id = ?
                    """,
                    (new_belt, new_stripes, next_target, student_id),
                )

                if body.get("publish_post"):
                    grau_txt = f"{new_stripes}º grau na Faixa {new_belt}" if new_stripes > 0 else f"Faixa {new_belt}"
                    caption = f"Parabéns, {student['name']}! Nova graduação aprovada no tatame GRAB: {grau_txt}. {notes}".strip()
                    conn.execute(
                        """
                        INSERT INTO posts (author_id, image_url, caption, modality, tagged_user_ids, created_at)
                        VALUES (?,?,?,?,?,?)
                        """,
                        (user["id"], "/assets/photos/graduacao-equipe.png", caption, "Graduação", json.dumps([student_id]), now_iso()),
                    )

                grad_row = conn.execute("SELECT * FROM graduations WHERE id = ?", (cur.lastrowid,)).fetchone()
                updated_student = conn.execute("SELECT * FROM users WHERE id = ?", (student_id,)).fetchone()
                self._send_json(
                    {"graduation": dict(grad_row), "user": sanitize_user(updated_student)},
                    status=201,
                )
                return

            if path == "/api/competitions":
                target_uid = _parse_int(body.get("user_id"), user["id"])
                if target_uid != user["id"]:
                    target_row = conn.execute("SELECT guardian_id FROM users WHERE id = ?", (target_uid,)).fetchone()
                    allowed = user["role"] in ("admin", "coach") or (
                        user["role"] == "guardian" and target_row and target_row["guardian_id"] == user["id"]
                    )
                    if not allowed:
                        self._send_error_json(403, "Sem permissão para registrar competição de outro atleta.")
                        return
                event_name = (body.get("event_name") or "").strip()
                event_date = (body.get("event_date") or today_str()).strip()
                modality = (body.get("modality") or "Gi").strip()
                division = (body.get("division") or "").strip()
                medal = (body.get("medal") or "participacao").strip()
                notes = (body.get("notes") or "").strip()
                if not event_name:
                    self._send_error_json(400, "Nome do campeonato é obrigatório.")
                    return
                if medal not in ("ouro", "prata", "bronze", "participacao"):
                    self._send_error_json(400, "Resultado inválido.")
                    return
                verified = 1 if user["role"] in ("admin", "coach") else 0
                cur = conn.execute(
                    """
                    INSERT INTO competitions (user_id, event_name, event_date, modality, division, medal, verified, notes, created_at)
                    VALUES (?,?,?,?,?,?,?,?,?)
                    """,
                    (target_uid, event_name, event_date, modality, division, medal, verified, notes, now_iso()),
                )
                comp = conn.execute("SELECT * FROM competitions WHERE id = ?", (cur.lastrowid,)).fetchone()
                self._send_json({"competition": dict(comp)}, status=201)
                return

            if path == "/api/posts":
                img_data = body.get("image_data_url") or ""
                preset_url = body.get("image_url") or ""
                caption = (body.get("caption") or "").strip()
                modality = (body.get("modality") or "Gi").strip()
                tagged_ids = body.get("tagged_user_ids") or []
                if not isinstance(tagged_ids, list):
                    tagged_ids = []
                tagged_ids = [int(x) for x in tagged_ids if _parse_int(x) is not None]

                if img_data:
                    try:
                        saved_url = _save_base64_image(img_data)
                    except ValueError as exc:
                        self._send_error_json(400, str(exc))
                        return
                elif preset_url.startswith("/assets/photos/"):
                    saved_url = preset_url
                else:
                    self._send_error_json(400, "Selecione uma foto para publicar no feed.")
                    return

                cur = conn.execute(
                    """
                    INSERT INTO posts (author_id, image_url, caption, modality, tagged_user_ids, created_at)
                    VALUES (?,?,?,?,?,?)
                    """,
                    (user["id"], saved_url, caption, modality, json.dumps(tagged_ids), now_iso()),
                )
                posts = _enrich_posts(conn, user["id"])
                created = next((p for p in posts if p["id"] == cur.lastrowid), None)
                self._send_json({"post": created}, status=201)
                return

            m_like = re.match(r"^/api/posts/(\d+)/like$", path)
            if m_like:
                post_id = int(m_like.group(1))
                if not conn.execute("SELECT id FROM posts WHERE id = ?", (post_id,)).fetchone():
                    self._send_error_json(404, "Post não encontrado.")
                    return
                exists = conn.execute(
                    "SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?", (post_id, user["id"])
                ).fetchone()
                if exists:
                    conn.execute("DELETE FROM post_likes WHERE post_id = ? AND user_id = ?", (post_id, user["id"]))
                    liked = False
                else:
                    conn.execute(
                        "INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?,?,?)",
                        (post_id, user["id"], now_iso()),
                    )
                    liked = True
                likes_count = conn.execute("SELECT COUNT(*) FROM post_likes WHERE post_id = ?", (post_id,)).fetchone()[0]
                self._send_json({"liked": liked, "likes_count": likes_count})
                return

            m_comment = re.match(r"^/api/posts/(\d+)/comments$", path)
            if m_comment:
                post_id = int(m_comment.group(1))
                text = (body.get("body") or "").strip()
                if not text:
                    self._send_error_json(400, "Comentário não pode estar vazio.")
                    return
                if not conn.execute("SELECT id FROM posts WHERE id = ?", (post_id,)).fetchone():
                    self._send_error_json(404, "Post não encontrado.")
                    return
                cur = conn.execute(
                    "INSERT INTO post_comments (post_id, user_id, body, created_at) VALUES (?,?,?,?)",
                    (post_id, user["id"], text, now_iso()),
                )
                row = conn.execute(
                    """
                    SELECT c.*, u.name AS author_name, u.nickname AS author_nickname,
                           u.belt AS author_belt, u.avatar_color AS author_avatar_color
                    FROM post_comments c
                    JOIN users u ON u.id = c.user_id
                    WHERE c.id = ?
                    """,
                    (cur.lastrowid,),
                ).fetchone()
                self._send_json({"comment": dict(row)}, status=201)
                return

            if path == "/api/announcements":
                if not self._require_staff(conn):
                    return
                title = (body.get("title") or "").strip()
                msg_body = (body.get("body") or "").strip()
                if not title or not msg_body:
                    self._send_error_json(400, "Título e mensagem são obrigatórios.")
                    return
                category = (body.get("category") or "Geral").strip()
                pinned = 1 if body.get("pinned") else 0
                event_date = (body.get("event_date") or "").strip()
                cur = conn.execute(
                    """
                    INSERT INTO announcements (author_id, title, body, category, pinned, event_date, created_at)
                    VALUES (?,?,?,?,?,?,?)
                    """,
                    (user["id"], title, msg_body, category, pinned, event_date, now_iso()),
                )
                items = _enrich_announcements(conn, user["id"])
                created = next((a for a in items if a["id"] == cur.lastrowid), None)
                self._send_json({"announcement": created}, status=201)
                return

            m_rsvp = re.match(r"^/api/announcements/(\d+)/rsvp$", path)
            if m_rsvp:
                ann_id = int(m_rsvp.group(1))
                status_val = body.get("status") or "going"
                if status_val not in ("going", "interested"):
                    self._send_error_json(400, "Status RSVP inválido.")
                    return
                if not conn.execute("SELECT id FROM announcements WHERE id = ?", (ann_id,)).fetchone():
                    self._send_error_json(404, "Aviso não encontrado.")
                    return
                existing = conn.execute(
                    "SELECT status FROM announcement_rsvps WHERE announcement_id = ? AND user_id = ?",
                    (ann_id, user["id"]),
                ).fetchone()
                if existing and existing["status"] == status_val:
                    conn.execute(
                        "DELETE FROM announcement_rsvps WHERE announcement_id = ? AND user_id = ?",
                        (ann_id, user["id"]),
                    )
                    my_rsvp = None
                else:
                    conn.execute(
                        """
                        INSERT INTO announcement_rsvps (announcement_id, user_id, status, created_at)
                        VALUES (?,?,?,?)
                        ON CONFLICT(announcement_id, user_id) DO UPDATE SET status=excluded.status, created_at=excluded.created_at
                        """,
                        (ann_id, user["id"], status_val, now_iso()),
                    )
                    my_rsvp = status_val
                rsvps = conn.execute(
                    "SELECT status FROM announcement_rsvps WHERE announcement_id = ?", (ann_id,)
                ).fetchall()
                self._send_json(
                    {
                        "my_rsvp": my_rsvp,
                        "going_count": sum(1 for r in rsvps if r["status"] == "going"),
                        "interested_count": sum(1 for r in rsvps if r["status"] == "interested"),
                    }
                )
                return

            if path == "/api/channels":
                if not self._require_staff(conn):
                    return
                name = (body.get("name") or "").strip()
                if not name:
                    self._send_error_json(400, "Nome do canal é obrigatório.")
                    return
                slug = (body.get("slug") or re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")) or f"canal-{secrets.token_hex(3)}"
                if not name.startswith("#"):
                    name = f"#{slug}" if " " not in name else name
                cur = conn.execute(
                    """
                    INSERT INTO channels (slug, name, description, modality, readonly_for_students)
                    VALUES (?,?,?,?,?)
                    """,
                    (
                        slug,
                        name,
                        (body.get("description") or "").strip(),
                        (body.get("modality") or "Geral").strip(),
                        1 if body.get("readonly_for_students") else 0,
                    ),
                )
                created = conn.execute("SELECT * FROM channels WHERE id = ?", (cur.lastrowid,)).fetchone()
                self._send_json({"channel": dict(created)}, status=201)
                return

            m_msg = re.match(r"^/api/channels/(\d+)/messages$", path)
            if m_msg:
                channel_id = int(m_msg.group(1))
                ch = conn.execute("SELECT * FROM channels WHERE id = ?", (channel_id,)).fetchone()
                if not ch:
                    self._send_error_json(404, "Canal não encontrado.")
                    return
                if ch["readonly_for_students"] and user["role"] not in ("admin", "coach"):
                    self._send_error_json(403, "Apenas professores e sócios podem enviar mensagens neste canal.")
                    return
                msg_text = (body.get("body") or "").strip()
                if not msg_text:
                    self._send_error_json(400, "Mensagem não pode estar vazia.")
                    return
                cur = conn.execute(
                    "INSERT INTO messages (channel_id, user_id, body, reactions_json, created_at) VALUES (?,?,?,?,?)",
                    (channel_id, user["id"], msg_text, "{}", now_iso()),
                )
                row = conn.execute(
                    """
                    SELECT m.*, u.name AS sender_name, u.nickname AS sender_nickname,
                           u.role AS sender_role, u.belt AS sender_belt,
                           u.stripes AS sender_stripes, u.avatar_color AS sender_avatar_color
                    FROM messages m
                    JOIN users u ON u.id = m.user_id
                    WHERE m.id = ?
                    """,
                    (cur.lastrowid,),
                ).fetchone()
                md = dict(row)
                md.pop("reactions_json", None)
                md["reactions"] = {}
                self._send_json({"message": md}, status=201)
                return

            m_react = re.match(r"^/api/messages/(\d+)/react$", path)
            if m_react:
                msg_id = int(m_react.group(1))
                emoji = (body.get("emoji") or "").strip()
                if not emoji:
                    self._send_error_json(400, "Reação inválida.")
                    return
                row = conn.execute("SELECT reactions_json FROM messages WHERE id = ?", (msg_id,)).fetchone()
                if not row:
                    self._send_error_json(404, "Mensagem não encontrada.")
                    return
                try:
                    reactions = json.loads(row["reactions_json"] or "{}")
                except json.JSONDecodeError:
                    reactions = {}
                users_list = reactions.get(emoji, [])
                if user["id"] in users_list:
                    users_list = [uid for uid in users_list if uid != user["id"]]
                else:
                    users_list.append(user["id"])
                if users_list:
                    reactions[emoji] = users_list
                else:
                    reactions.pop(emoji, None)
                conn.execute(
                    "UPDATE messages SET reactions_json = ? WHERE id = ?",
                    (json.dumps(reactions), msg_id),
                )
                self._send_json({"reactions": reactions})
                return

            if path == "/api/kids/notes":
                if not self._require_staff(conn):
                    return
                student_id = _parse_int(body.get("student_id"))
                student = conn.execute("SELECT id FROM users WHERE id = ? AND belt_system = 'kids'", (student_id,)).fetchone()
                if not student:
                    self._send_error_json(404, "Aluno Kids não encontrado.")
                    return
                disc = max(1, min(5, _parse_int(body.get("discipline_score"), 5)))
                tech = max(1, min(5, _parse_int(body.get("technique_score"), 5)))
                team = max(1, min(5, _parse_int(body.get("teamwork_score"), 5)))
                comment = (body.get("comment") or "").strip()
                cur = conn.execute(
                    """
                    INSERT INTO kids_notes (student_id, coach_id, discipline_score, technique_score, teamwork_score, comment, created_at)
                    VALUES (?,?,?,?,?,?,?)
                    """,
                    (student_id, user["id"], disc, tech, team, comment, now_iso()),
                )
                note = conn.execute(
                    """
                    SELECT kn.*, u.name AS coach_name
                    FROM kids_notes kn
                    LEFT JOIN users u ON u.id = kn.coach_id
                    WHERE kn.id = ?
                    """,
                    (cur.lastrowid,),
                ).fetchone()
                self._send_json({"note": dict(note)}, status=201)
                return

            if path == "/api/admin/retention-contact":
                if not self._require_staff(conn):
                    return
                student_id = _parse_int(body.get("student_id"))
                note = (body.get("note") or "Contato de acompanhamento realizado pela equipe GRAB.").strip()
                if not conn.execute("SELECT id FROM users WHERE id = ?", (student_id,)).fetchone():
                    self._send_error_json(404, "Aluno não encontrado.")
                    return
                cur = conn.execute(
                    "INSERT INTO retention_contacts (student_id, contacted_by, note, created_at) VALUES (?,?,?,?)",
                    (student_id, user["id"], note, now_iso()),
                )
                row = conn.execute("SELECT * FROM retention_contacts WHERE id = ?", (cur.lastrowid,)).fetchone()
                self._send_json({"contact": dict(row)}, status=201)
                return

            if path == "/api/admin/payments":
                if not self._require_staff(conn):
                    return
                student_id = _parse_int(body.get("user_id"))
                student = conn.execute("SELECT * FROM users WHERE id = ?", (student_id,)).fetchone()
                if not student:
                    self._send_error_json(404, "Aluno não encontrado.")
                    return
                amount = float(body.get("amount") if body.get("amount") is not None else student["plan_price"])
                method = (body.get("method") or "Pix").strip()
                ref_month = (body.get("reference_month") or date.today().strftime("%Y-%m")).strip()
                paid_d = today_str()
                cur = conn.execute(
                    "INSERT INTO payments (user_id, amount, method, reference_month, status, paid_at) VALUES (?,?,?,?,?,?)",
                    (student_id, amount, method, ref_month, "pago", paid_d),
                )
                conn.execute(
                    "UPDATE users SET payment_status = 'em_dia', last_payment_date = ? WHERE id = ?",
                    (paid_d, student_id),
                )
                pay_row = conn.execute("SELECT * FROM payments WHERE id = ?", (cur.lastrowid,)).fetchone()
                self._send_json({"payment": dict(pay_row), "payment_status": "em_dia"}, status=201)
                return

        self._send_error_json(404, "Endpoint não encontrado.")

    def _route_patch_api(self, path: str, body: dict):
        with self._db() as conn:
            user = self._require_auth(conn)
            if not user:
                return

            m_user = re.match(r"^/api/users/(\d+)$", path)
            if m_user:
                target_id = int(m_user.group(1))
                target = conn.execute("SELECT * FROM users WHERE id = ?", (target_id,)).fetchone()
                if not target:
                    self._send_error_json(404, "Usuário não encontrado.")
                    return
                is_staff = user["role"] in ("admin", "coach")
                is_self_or_guardian = user["id"] == target_id or (
                    user["role"] == "guardian" and target["guardian_id"] == user["id"]
                )
                if not (is_staff or is_self_or_guardian):
                    self._send_error_json(403, "Sem permissão para editar este perfil.")
                    return

                self_fields = {"nickname", "phone", "bio", "favorite_modality"}
                staff_fields = self_fields | {
                    "name",
                    "role",
                    "belt",
                    "stripes",
                    "belt_system",
                    "target_classes_for_grad",
                    "plan_name",
                    "plan_type",
                    "plan_price",
                    "payment_status",
                    "payment_due_day",
                    "active",
                    "guardian_id",
                }
                allowed_fields = staff_fields if is_staff else self_fields
                updates = []
                params = []
                for k, v in body.items():
                    if k in allowed_fields:
                        updates.append(f"{k} = ?")
                        params.append(v)
                if not updates:
                    self._send_json({"user": sanitize_user(target)})
                    return
                params.append(target_id)
                conn.execute(f"UPDATE users SET {', '.join(updates)} WHERE id = ?", params)
                updated = conn.execute("SELECT * FROM users WHERE id = ?", (target_id,)).fetchone()
                self._send_json({"user": sanitize_user(updated)})
                return

            m_comp = re.match(r"^/api/competitions/(\d+)/verify$", path)
            if m_comp:
                if not self._require_staff(conn):
                    return
                comp_id = int(m_comp.group(1))
                comp = conn.execute("SELECT * FROM competitions WHERE id = ?", (comp_id,)).fetchone()
                if not comp:
                    self._send_error_json(404, "Registro de competição não encontrado.")
                    return
                new_val = 0 if comp["verified"] and body.get("verified") is False else 1
                conn.execute("UPDATE competitions SET verified = ? WHERE id = ?", (new_val, comp_id))
                updated = conn.execute("SELECT * FROM competitions WHERE id = ?", (comp_id,)).fetchone()
                self._send_json({"competition": dict(updated)})
                return

        self._send_error_json(404, "Endpoint não encontrado.")

    # ---- Complex Composite Endpoints ----

    def _handle_dashboard(self, conn, user: dict):
        today = date.today()
        wd = today.weekday()
        today_s = today.isoformat()

        today_classes_raw = conn.execute(
            """
            SELECT c.*, u.name AS coach_name, u.nickname AS coach_nickname
            FROM classes c
            LEFT JOIN users u ON u.id = c.coach_id
            WHERE c.day_of_week = ?
            ORDER BY c.start_time ASC
            """,
            (wd,),
        ).fetchall()
        today_cks = conn.execute(
            "SELECT id, user_id, class_id FROM checkins WHERE class_date = ?", (today_s,)
        ).fetchall()
        my_ck_map = {r["class_id"]: r["id"] for r in today_cks if r["user_id"] == user["id"]}
        class_counts = {}
        for r in today_cks:
            class_counts[r["class_id"]] = class_counts.get(r["class_id"], 0) + 1

        today_classes = []
        for c in today_classes_raw:
            d = dict(c)
            d["checked_in"] = d["id"] in my_ck_map
            d["my_checkin_id"] = my_ck_map.get(d["id"])
            d["attendees_count"] = class_counts.get(d["id"], 0)
            today_classes.append(d)

        announcements = _enrich_announcements(conn, user["id"])
        pinned = [a for a in announcements if a["pinned"]][:3] or announcements[:2]
        top_ranking = _compute_ranking(conn, period="month", modality="all")[:5]
        recent_posts = _enrich_posts(conn, user["id"])[:2]

        payload = {
            "user": sanitize_user(user),
            "stats": _compute_user_stats(conn, user["id"]),
            "today_classes": today_classes,
            "pinned_announcements": pinned,
            "top_ranking": top_ranking,
            "recent_posts": recent_posts,
            "today_date": today_s,
            "qr_code": daily_qr_code(today_s),
        }

        if user["role"] == "guardian":
            ch_rows = conn.execute(
                "SELECT * FROM users WHERE guardian_id = ? AND active = 1 ORDER BY id",
                (user["id"],),
            ).fetchall()
            children = []
            for ch in ch_rows:
                cd = sanitize_user(ch)
                cd["stats"] = _compute_user_stats(conn, ch["id"])
                last_note = conn.execute(
                    """
                    SELECT kn.*, u.name AS coach_name
                    FROM kids_notes kn
                    LEFT JOIN users u ON u.id = kn.coach_id
                    WHERE kn.student_id = ?
                    ORDER BY kn.created_at DESC
                    LIMIT 1
                    """,
                    (ch["id"],),
                ).fetchone()
                cd["latest_note"] = dict(last_note) if last_note else None
                children.append(cd)
            payload["children"] = children

        if user["role"] in ("admin", "coach"):
            students = conn.execute(
                "SELECT * FROM users WHERE active = 1 AND role = 'student'"
            ).fetchall()
            ready_cnt = 0
            absent_cnt = 0
            overdue_cnt = 0
            wellhub_cnt = 0
            for s in students:
                if s["target_classes_for_grad"] > 0 and s["classes_since_grad"] >= s["target_classes_for_grad"] * 0.8:
                    ready_cnt += 1
                if s["payment_status"] == "atrasado":
                    overdue_cnt += 1
                if s["payment_status"] == "wellhub":
                    wellhub_cnt += 1
                st = _compute_user_stats(conn, s["id"])
                if st["days_absent"] is None or st["days_absent"] >= 7:
                    absent_cnt += 1
            payload["admin_kpis"] = {
                "checkins_today": len(today_cks),
                "total_students": len(students),
                "ready_for_grad_count": ready_cnt,
                "absent_alert_count": absent_cnt,
                "overdue_count": overdue_cnt,
                "wellhub_count": wellhub_cnt,
            }

        self._send_json(payload)

    def _handle_get_kids(self, conn, user: dict):
        if user["role"] == "guardian":
            rows = conn.execute(
                "SELECT * FROM users WHERE guardian_id = ? AND active = 1 ORDER BY id ASC",
                (user["id"],),
            ).fetchall()
        elif user["role"] in ("admin", "coach"):
            rows = conn.execute(
                "SELECT * FROM users WHERE belt_system = 'kids' AND active = 1 ORDER BY name ASC"
            ).fetchall()
        elif user["belt_system"] == "kids":
            rows = [conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()]
        else:
            self._send_error_json(403, "Área Kids disponível para responsáveis e professores.")
            return

        kids_classes = conn.execute(
            """
            SELECT c.*, u.name AS coach_name
            FROM classes c
            LEFT JOIN users u ON u.id = c.coach_id
            WHERE c.modality = 'Kids'
            ORDER BY c.day_of_week ASC, c.start_time ASC
            """
        ).fetchall()

        today_s = today_str()
        children = []
        for ch in rows:
            if not ch:
                continue
            cd = sanitize_user(ch)
            cd["stats"] = _compute_user_stats(conn, ch["id"])
            if ch["guardian_id"]:
                g = conn.execute("SELECT id, name, phone, email FROM users WHERE id = ?", (ch["guardian_id"],)).fetchone()
                cd["guardian"] = dict(g) if g else None
            notes = conn.execute(
                """
                SELECT kn.*, u.name AS coach_name
                FROM kids_notes kn
                LEFT JOIN users u ON u.id = kn.coach_id
                WHERE kn.student_id = ?
                ORDER BY kn.created_at DESC
                """,
                (ch["id"],),
            ).fetchall()
            cd["notes"] = [dict(n) for n in notes]
            grads = conn.execute(
                "SELECT * FROM graduations WHERE user_id = ? ORDER BY awarded_at DESC",
                (ch["id"],),
            ).fetchall()
            cd["graduations"] = [dict(g) for g in grads]
            comps = conn.execute(
                "SELECT * FROM competitions WHERE user_id = ? ORDER BY event_date DESC",
                (ch["id"],),
            ).fetchall()
            cd["competitions"] = [dict(c) for c in comps]
            recent_cks = conn.execute(
                """
                SELECT ck.*, cl.title AS class_title
                FROM checkins ck
                LEFT JOIN classes cl ON cl.id = ck.class_id
                WHERE ck.user_id = ?
                ORDER BY ck.class_date DESC
                LIMIT 10
                """,
                (ch["id"],),
            ).fetchall()
            cd["recent_checkins"] = [dict(ck) for ck in recent_cks]
            today_ck_ids = {ck["class_id"] for ck in recent_cks if ck["class_date"] == today_s}
            cd["today_checked_class_ids"] = list(today_ck_ids)
            children.append(cd)

        kids_announcements = [a for a in _enrich_announcements(conn, user["id"]) if a["category"] in ("Kids", "Geral", "Evento")]
        self._send_json(
            {
                "children": children,
                "kids_classes": [dict(c) for c in kids_classes],
                "announcements": kids_announcements,
                "today_date": today_s,
            }
        )

    def _handle_admin_overview(self, conn):
        today = date.today()
        today_s = today.isoformat()
        wd = today.weekday()
        month_prefix = today.strftime("%Y-%m")

        students_raw = conn.execute(
            "SELECT * FROM users WHERE active = 1 AND role = 'student' ORDER BY name ASC"
        ).fetchall()
        guardians = conn.execute(
            "SELECT id, name, phone, email FROM users WHERE active = 1 AND role = 'guardian'"
        ).fetchall()

        students = []
        retention_alerts = []
        graduation_queue = []

        status_counts = {"em_dia": 0, "vencendo": 0, "atrasado": 0, "wellhub": 0}
        expected_monthly_revenue = 0.0

        for s in students_raw:
            d = sanitize_user(s)
            stats = _compute_user_stats(conn, s["id"])
            d["stats"] = stats
            d["days_absent"] = stats["days_absent"] if stats["days_absent"] is not None else 999
            d["last_checkin_date"] = stats["last_checkin_date"]
            target = max(1, s["target_classes_for_grad"] or 50)
            pct = round((s["classes_since_grad"] / target) * 100)
            d["grad_progress_pct"] = pct

            last_contact = conn.execute(
                """
                SELECT rc.*, u.name AS staff_name
                FROM retention_contacts rc
                LEFT JOIN users u ON u.id = rc.contacted_by
                WHERE rc.student_id = ?
                ORDER BY rc.created_at DESC
                LIMIT 1
                """,
                (s["id"],),
            ).fetchone()
            d["last_retention_contact"] = dict(last_contact) if last_contact else None

            students.append(d)

            if d["days_absent"] >= 7:
                retention_alerts.append(d)
            if pct >= 80:
                graduation_queue.append(d)

            st_key = s["payment_status"]
            if st_key in status_counts:
                status_counts[st_key] += 1
            if s["plan_type"] != "wellhub":
                expected_monthly_revenue += float(s["plan_price"] or 0.0)

        retention_alerts.sort(key=lambda x: -x["days_absent"])
        graduation_queue.sort(key=lambda x: (-x["grad_progress_pct"], -x["classes_since_grad"]))

        collected_month = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM payments WHERE reference_month = ? AND status = 'pago'",
            (month_prefix,),
        ).fetchone()[0]

        recent_payments = conn.execute(
            """
            SELECT p.*, u.name AS student_name, u.plan_name
            FROM payments p
            JOIN users u ON u.id = p.user_id
            ORDER BY p.paid_at DESC, p.id DESC
            LIMIT 20
            """
        ).fetchall()

        today_classes_raw = conn.execute(
            """
            SELECT c.*, u.name AS coach_name
            FROM classes c
            LEFT JOIN users u ON u.id = c.coach_id
            WHERE c.day_of_week = ?
            ORDER BY c.start_time ASC
            """,
            (wd,),
        ).fetchall()
        today_cks = conn.execute(
            "SELECT id, user_id, class_id FROM checkins WHERE class_date = ?", (today_s,)
        ).fetchall()
        today_classes = []
        for c in today_classes_raw:
            cd = dict(c)
            cd["attendees"] = [
                {"checkin_id": r["id"], "user_id": r["user_id"]}
                for r in today_cks
                if r["class_id"] == c["id"]
            ]
            today_classes.append(cd)

        pending_comps = conn.execute(
            """
            SELECT cp.*, u.name AS athlete_name, u.belt AS athlete_belt
            FROM competitions cp
            JOIN users u ON u.id = cp.user_id
            WHERE cp.verified = 0
            ORDER BY cp.created_at DESC
            """
        ).fetchall()

        self._send_json(
            {
                "students": students,
                "guardians": [dict(g) for g in guardians],
                "retention_alerts": retention_alerts,
                "graduation_queue": graduation_queue,
                "financial_summary": {
                    "status_counts": status_counts,
                    "expected_monthly_revenue": round(expected_monthly_revenue, 2),
                    "collected_this_month": round(float(collected_month or 0.0), 2),
                    "recent_payments": [dict(p) for p in recent_payments],
                },
                "today_classes": today_classes,
                "pending_competitions": [dict(c) for c in pending_comps],
                "qr_code": daily_qr_code(today_s),
                "today_date": today_s,
            }
        )


def create_server(host="127.0.0.1", port=8090) -> ThreadingHTTPServer:
    seed_if_empty()
    return ThreadingHTTPServer((host, port), GrabHandler)


def main():
    port = int(os.environ.get("PORT", "8090"))
    host = os.environ.get("HOST", "127.0.0.1")
    server = create_server(host=host, port=port)
    actual_port = server.server_address[1]
    print(f"GRAB Jiu Jitsu App rodando em http://{host}:{actual_port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
