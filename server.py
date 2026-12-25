#!/usr/bin/env python3
"""Question Regenerator Pro — Web Server (accounts + credits + paywall)."""
from __future__ import annotations

import hashlib
import io
import hmac
import json
import os
import secrets
import time
from datetime import datetime
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory

try:
    from openai import OpenAI
except ImportError:
    OpenAI = None  # type: ignore

app = Flask(__name__, static_folder=".")
APP_VERSION = "4.3.1-web"

# ---- Config (override with env on Render) ----
TRIAL_DAYS = 5
TRIAL_DAILY_CREDITS = 5
LICENSED_DAILY_CREDITS = 5
DATA_DIR = Path(os.environ.get("QRPRO_DATA_DIR") or Path(__file__).resolve().parent / "data")
USERS_FILE = DATA_DIR / "users.json"
SESSIONS_FILE = DATA_DIR / "sessions.json"
# Paystack Payment Page / store URLs — replace with your real links from Paystack dashboard

BANK_TRANSFER = {
    "bank": "Lotus Bank",
    "account_name": "Barkingwood Integrated Ltd",
    "account_number": "1011066887",
}

PAYSTACK_LINKS = {
    "student_monthly": os.environ.get(
        "QRPRO_PAY_STUDENT",
        "https://paystack.com/pay/qrpro-student-monthly",  # TODO: your Paystack link
    ),
    "teacher_monthly": os.environ.get(
        "QRPRO_PAY_TEACHER",
        "https://paystack.com/pay/qrpro-teacher-monthly",
    ),
    "credits_50": os.environ.get(
        "QRPRO_PAY_CREDITS50",
        "https://paystack.com/pay/qrpro-credits-50",
    ),
    "school_term": os.environ.get(
        "QRPRO_PAY_SCHOOL",
        "https://paystack.com/pay/qrpro-school-term",
    ),
}
WHATSAPP_NUMBER = os.environ.get("QRPRO_WHATSAPP", "2347086394285")
SUPPORT_EMAIL = os.environ.get("QRPRO_EMAIL", "barkingwoodintegratedltd@gmail.com")
SUPPORT_PHONES = "07086394285 | 07080978517"

PERSONA = (
    "You are an erudite professor/teacher with decades of classroom and research experience "
    "across academic fields. Highest academic quality, analytical thinking, worked examples. "
    "Do not use markdown symbols # * ** in outputs. Use clear section headers with === TITLE ===."
)


def _ensure_data():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not USERS_FILE.is_file():
        USERS_FILE.write_text("{}", encoding="utf-8")
    if not SESSIONS_FILE.is_file():
        SESSIONS_FILE.write_text("{}", encoding="utf-8")


def _load_json(path: Path) -> dict:
    _ensure_data()
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _save_json(path: Path, data: dict) -> None:
    _ensure_data()
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")


def _hash_password(password: str, salt: str = None) -> tuple:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000
    ).hex()
    return salt, digest


def _verify_password(password: str, salt: str, digest: str) -> bool:
    _, d2 = _hash_password(password, salt)
    return hmac.compare_digest(d2, digest)


def _public_user(u: dict) -> dict:
    return {
        "email": u.get("email"),
        "name": u.get("name") or "",
        "plan": u.get("plan") or "trial",  # trial | student | teacher | school | licensed
        "licensed": bool(u.get("licensed") or (u.get("plan") not in (None, "", "trial"))),
        "trial_started": u.get("trial_started"),
        "trial_days": TRIAL_DAYS,
        "credits_date": u.get("credits_date"),
        "credits_used": int(u.get("credits_used") or 0),
        "created_at": u.get("created_at"),
    }


def _effective_limit(u: dict) -> int:
    if u.get("licensed") or (u.get("plan") not in (None, "", "trial")):
        return LICENSED_DAILY_CREDITS
    return TRIAL_DAILY_CREDITS


def _trial_days_left(u: dict) -> int:
    started = float(u.get("trial_started") or time.time())
    elapsed = (time.time() - started) / 86400.0
    return max(0, int(TRIAL_DAYS - elapsed + 0.999))


def _today() -> str:
    return datetime.utcnow().strftime("%Y-%m-%d")


def _refresh_credits(u: dict) -> dict:
    today = _today()
    if u.get("credits_date") != today:
        u["credits_date"] = today
        u["credits_used"] = 0
    return u


def _get_user_from_token() -> tuple:
    """Return (email, user_dict) or (None, None)."""
    auth = request.headers.get("Authorization") or ""
    token = ""
    if auth.lower().startswith("bearer "):
        token = auth[7:].strip()
    if not token:
        token = (request.json or {}).get("token") or request.args.get("token") or ""
    if not token:
        return None, None
    sessions = _load_json(SESSIONS_FILE)
    email = sessions.get(token)
    if not email:
        return None, None
    users = _load_json(USERS_FILE)
    u = users.get(email.lower())
    if not u:
        return None, None
    return email.lower(), u


@app.route("/")
def index():
    return send_from_directory(".", "index.html")


@app.route("/app.js")
def js():
    return send_from_directory(".", "app.js")


@app.route("/api/version")
def version():
    return jsonify({
        "version": APP_VERSION,
        "name": "Question Regenerator Pro Web",
        "trial_days": TRIAL_DAYS,
        "trial_credits": TRIAL_DAILY_CREDITS,
        "licensed_credits": LICENSED_DAILY_CREDITS,
    })


@app.route("/api/health")
def health():
    return jsonify({"ok": True, "version": APP_VERSION, "time": datetime.utcnow().isoformat() + "Z"})


@app.route("/api/paywall")
def paywall_info():
    """Copy + links for Settings paywall (Paystack + WhatsApp)."""
    wa = f"https://wa.me/{WHATSAPP_NUMBER}"
    return jsonify({
        "trial_days": TRIAL_DAYS,
        "trial_credits_per_day": TRIAL_DAILY_CREDITS,
        "licensed_credits_per_day": LICENSED_DAILY_CREDITS,
        "bank_transfer": BANK_TRANSFER,
        "whatsapp": wa,
        "whatsapp_number": WHATSAPP_NUMBER,
        "email": SUPPORT_EMAIL,
        "phones": SUPPORT_PHONES,
        "paystack": PAYSTACK_LINKS,
        "plans": [
            {
                "id": "student_monthly",
                "name": "Student Monthly",
                "price_label": "From ₦6,000 / month",
                "includes": "Licensed access · 5 credits/day · web practice",
                "paystack_url": PAYSTACK_LINKS["student_monthly"],
            },
            {
                "id": "teacher_monthly",
                "name": "Teacher Monthly",
                "price_label": "From ₦9,500 / month",
                "includes": "Full modules · 5 credits/day · exam + lecture tools",
                "paystack_url": PAYSTACK_LINKS["teacher_monthly"],
            },
            {
                "id": "credits_50",
                "name": "Credit Pack (50)",
                "price_label": "From ₦5,000 one-time",
                "includes": "50 extra generations (manual top-up after payment)",
                "paystack_url": PAYSTACK_LINKS["credits_50"],
            },
            {
                "id": "school_term",
                "name": "School Term Licence",
                "price_label": "From ₦150,000 / term",
                "includes": "Institutional access · teachers + student practice",
                "paystack_url": PAYSTACK_LINKS["school_term"],
            },
        ],
        "whatsapp_message": (
            "Hello BIL, I want to subscribe to Question Regenerator Pro Web.%0A"
            "My email: %0APlan: Student / Teacher / Credits / School%0A"
            "I have paid via Paystack / I need a payment link."
        ),
        "copy": {
            "headline": "Upgrade your access",
            "body": (
                f"Free trial is {TRIAL_DAYS} days with {TRIAL_DAILY_CREDITS} credits per day. "
                f"Licensed accounts get {LICENSED_DAILY_CREDITS} credits per day. "
                "Pay via Paystack or bank transfer (Lotus Bank · 1011066887 · Barkingwood Integrated Ltd), then message us on WhatsApp with your email "
                "so we can activate your account within minutes."
            ),
            "steps": [
                "1. Create a free account (Register) if you have not already.",
                "2. Choose a plan and pay with Paystack (card/USSD) OR transfer to Lotus Bank 1011066887 (Barkingwood Integrated Ltd).",
                "3. WhatsApp us your registered email + payment reference.",
                "4. We activate your licence — refresh Settings to see Licensed status.",
            ],
        },
    })


@app.route("/api/auth/register", methods=["POST"])
def auth_register():
    data = request.json or {}
    email = (data.get("email") or "").strip().lower()
    password = (data.get("password") or "").strip()
    name = (data.get("name") or "").strip()
    if not email or "@" not in email:
        return jsonify({"error": "Valid email required"}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400
    users = _load_json(USERS_FILE)
    if email in users:
        return jsonify({"error": "Email already registered. Please log in."}), 409
    salt, digest = _hash_password(password)
    users[email] = {
        "email": email,
        "name": name,
        "salt": salt,
        "password_hash": digest,
        "plan": "trial",
        "licensed": False,
        "trial_started": time.time(),
        "credits_date": _today(),
        "credits_used": 0,
        "created_at": datetime.utcnow().isoformat() + "Z",
    }
    _save_json(USERS_FILE, users)
    token = secrets.token_urlsafe(32)
    sessions = _load_json(SESSIONS_FILE)
    sessions[token] = email
    _save_json(SESSIONS_FILE, sessions)
    return jsonify({"ok": True, "token": token, "user": _public_user(users[email])})


@app.route("/api/auth/login", methods=["POST"])
def auth_login():
    data = request.json or {}
    email = (data.get("email") or "").strip().lower()
    password = (data.get("password") or "").strip()
    users = _load_json(USERS_FILE)
    u = users.get(email)
    if not u or not _verify_password(password, u.get("salt") or "", u.get("password_hash") or ""):
        return jsonify({"error": "Invalid email or password"}), 401
    token = secrets.token_urlsafe(32)
    sessions = _load_json(SESSIONS_FILE)
    sessions[token] = email
    _save_json(SESSIONS_FILE, sessions)
    u = _refresh_credits(u)
    users[email] = u
    _save_json(USERS_FILE, users)
    return jsonify({"ok": True, "token": token, "user": _public_user(u)})


@app.route("/api/auth/me", methods=["GET", "POST"])
def auth_me():
    email, u = _get_user_from_token()
    if not u:
        return jsonify({"error": "Not logged in"}), 401
    users = _load_json(USERS_FILE)
    u = _refresh_credits(users.get(email) or u)
    users[email] = u
    _save_json(USERS_FILE, users)
    limit = _effective_limit(u)
    left = max(0, limit - int(u.get("credits_used") or 0))
    return jsonify({
        "ok": True,
        "user": _public_user(u),
        "credits": {
            "used": int(u.get("credits_used") or 0),
            "limit": limit,
            "remaining": left,
            "date": u.get("credits_date"),
        },
        "trial_days_left": _trial_days_left(u) if not u.get("licensed") else None,
    })


@app.route("/api/auth/logout", methods=["POST"])
def auth_logout():
    auth = request.headers.get("Authorization") or ""
    token = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
    if not token:
        token = (request.json or {}).get("token") or ""
    sessions = _load_json(SESSIONS_FILE)
    if token in sessions:
        del sessions[token]
        _save_json(SESSIONS_FILE, sessions)
    return jsonify({"ok": True})


@app.route("/api/admin/activate", methods=["POST"])
def admin_activate():
    """Seller activates a user after Paystack payment. Protect with QRPRO_ADMIN_SECRET."""
    data = request.json or {}
    secret = (data.get("admin_secret") or request.headers.get("X-Admin-Secret") or "").strip()
    expected = (os.environ.get("QRPRO_ADMIN_SECRET") or "").strip()
    if not expected or secret != expected:
        return jsonify({"error": "Unauthorized"}), 401
    email = (data.get("email") or "").strip().lower()
    plan = (data.get("plan") or "teacher").strip().lower()
    users = _load_json(USERS_FILE)
    if email not in users:
        return jsonify({"error": "User not found. They must register first."}), 404
    users[email]["licensed"] = True
    users[email]["plan"] = plan
    users[email]["activated_at"] = datetime.utcnow().isoformat() + "Z"
    _save_json(USERS_FILE, users)
    return jsonify({"ok": True, "user": _public_user(users[email])})


@app.route("/api/chat", methods=["POST"])
def chat():
    if OpenAI is None:
        return jsonify({"error": "openai package not installed on server"}), 500
    data = request.json or {}
    base = (data.get("base_url") or "https://api.openai.com/v1").strip()
    key = (data.get("api_key") or "").strip()
    model = (data.get("model") or "gpt-4o-mini").strip()
    system = data.get("system") or PERSONA
    user_prompt = data.get("user") or ""
    max_tokens = int(data.get("max_tokens") or 10000)
    temperature = float(data.get("temperature") or 0.35)
    if not key:
        return jsonify({"error": "API key required in Settings"}), 400
    if not user_prompt.strip():
        return jsonify({"error": "Empty prompt"}), 400

    # Account gate (if logged in)
    email, u = _get_user_from_token()
    if email and u:
        users = _load_json(USERS_FILE)
        u = _refresh_credits(users[email])
        if not u.get("licensed") and _trial_days_left(u) <= 0:
            return jsonify({
                "error": "Trial ended (5 days). Upgrade via Paystack + WhatsApp in Settings.",
                "paywall": True,
            }), 402
        limit = _effective_limit(u)
        used = int(u.get("credits_used") or 0)
        if used >= limit:
            return jsonify({
                "error": f"Daily credit limit reached ({used}/{limit}). Resets at midnight UTC date boundary.",
                "paywall": True,
            }), 402

    try:
        client = OpenAI(api_key=key, base_url=base)
        resp = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user_prompt},
            ],
            temperature=temperature,
            max_tokens=min(max(800, max_tokens), 16000),
        )
        content = (resp.choices[0].message.content or "").strip()
        if not content:
            return jsonify({"error": "Model returned blank content. Try another model/provider."}), 502
        if email and u:
            users = _load_json(USERS_FILE)
            u = _refresh_credits(users[email])
            u["credits_used"] = int(u.get("credits_used") or 0) + 1
            users[email] = u
            _save_json(USERS_FILE, users)
        return jsonify({"content": content, "credits_remaining": (
            max(0, _effective_limit(u) - int(u.get("credits_used") or 0)) if email and u else None
        )})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/export/pdf", methods=["POST"])
def export_pdf():
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfgen import canvas
        from reportlab.lib.units import mm
    except ImportError:
        return jsonify({"error": "reportlab not installed"}), 500
    data = request.json or {}
    title = (data.get("title") or "Export")[:120]
    body = data.get("content") or ""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    y = height - 20 * mm
    c.setFont("Helvetica-Bold", 14)
    c.drawString(20 * mm, y, title[:80])
    y -= 10 * mm
    c.setFont("Helvetica", 10)
    for line in body.splitlines():
        if y < 20 * mm:
            c.showPage()
            c.setFont("Helvetica", 10)
            y = height - 20 * mm
        c.drawString(20 * mm, y, line[:110])
        y -= 5 * mm
    c.save()
    buf.seek(0)
    from flask import send_file
    return send_file(buf, mimetype="application/pdf", as_attachment=True, download_name="export.pdf")


if __name__ == "__main__":
    _ensure_data()
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
