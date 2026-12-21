#!/usr/bin/env python3
"""Question Regenerator Pro — Web Server v3.23"""
from __future__ import annotations

import io
import os
import re
from datetime import datetime

from flask import Flask, jsonify, request, send_from_directory

try:
    from openai import OpenAI
except ImportError:
    OpenAI = None  # type: ignore

app = Flask(__name__, static_folder=".")
APP_VERSION = "3.23.1-web"

ACADEMIC_PERSONA = (
    "You are an erudite professor/teacher with decades of classroom and research experience "
    "across academic fields. Produce highest academic quality outputs with clear structure, "
    "worked examples, and practical exam focus. Do not use markdown symbols # * ** in outputs."
)


@app.route("/")
def index():
    return send_from_directory(".", "index.html")


@app.route("/app.js")
def js():
    return send_from_directory(".", "app.js")


@app.route("/api/version")
def version():
    return jsonify({"version": APP_VERSION, "name": "Question Regenerator Pro Web"})


@app.route("/api/chat", methods=["POST"])
def chat():
    if OpenAI is None:
        return jsonify({"error": "openai package not installed"}), 500
    data = request.json or {}
    base = (data.get("base_url") or "https://api.openai.com/v1").strip()
    key = (data.get("api_key") or "").strip()
    model = (data.get("model") or "gpt-4o-mini").strip()
    system = data.get("system") or "You are a helpful teacher."
    user = data.get("user") or ""
    max_tokens = int(data.get("max_tokens") or 8000)
    temperature = float(data.get("temperature") or 0.4)
    if not key:
        return jsonify({"error": "API key required"}), 400
    if not user.strip():
        return jsonify({"error": "Empty prompt"}), 400
    try:
        client = OpenAI(api_key=key, base_url=base)
        resp = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            temperature=temperature,
            max_tokens=min(max(500, max_tokens), 16000),
        )
        content = (resp.choices[0].message.content or "").strip()
        if not content:
            return jsonify({"error": "Model returned blank content. Try another model."}), 502
        content = _strip_md(content)
        content = _auto_figures(content)
        return jsonify({"content": content})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


def _strip_md(text: str) -> str:
    t = text or ""
    t = re.sub(r"[#*_`]{1,}", "", t)
    return t


def _auto_figures(text: str) -> str:
    """Ensure figure markers exist for common STEM cues if model omitted them."""
    if not text:
        return text
    if "[[[FIGURE:" in text:
        return text
    low = text.lower()
    extras = []
    if any(k in low for k in ("circle", "triangle", "geometry", "angle")):
        extras.append("[[[FIGURE: geometry; circle_or_polygon; labels; exam-style]]]")
    if any(k in low for k in ("graph", "plot", "axis", "coordinate")):
        extras.append("[[[FIGURE: graph; axes_labelled; exam-style]]]")
    if any(k in low for k in ("cell", "organism", "biology", "diagram")):
        extras.append("[[[FIGURE: biology; labelled_diagram; leaders]]]")
    if any(k in low for k in ("circuit", "force", "physics", "ray")):
        extras.append("[[[FIGURE: physics; schematic; annotated]]]")
    if extras:
        text = text.rstrip() + "\n\n=== FIGURE SUGGESTIONS ===\n" + "\n".join(extras)
    return text


@app.route("/api/download", methods=["POST"])
def download_text():
    data = request.json or {}
    title = data.get("title") or "QRegen Output"
    body = data.get("content") or ""
    fmt = (data.get("format") or "txt").lower()
    if fmt == "txt":
        buf = io.BytesIO((f"{title}\n\n{body}").encode("utf-8"))
        buf.seek(0)
        return app.response_class(
            buf.read(),
            mimetype="text/plain",
            headers={"Content-Disposition": f'attachment; filename="{_safe(title)}.txt"'},
        )
    # DOCX
    try:
        from docx import Document
        from docx.shared import Pt

        doc = Document()
        doc.add_heading(title, level=1)
        for para in (body or "").split("\n"):
            p = doc.add_paragraph(para)
            for run in p.runs:
                run.font.size = Pt(11)
        bio = io.BytesIO()
        doc.save(bio)
        bio.seek(0)
        return app.response_class(
            bio.read(),
            mimetype="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="{_safe(title)}.docx"'},
        )
    except Exception as e:
        return jsonify({"error": f"DOCX failed: {e}"}), 500


def _safe(name: str) -> str:
    return re.sub(r"[^\w\-]+", "_", (name or "output")[:60]) or "output"


@app.route("/api/health")
def health():
    return jsonify({"ok": True, "version": APP_VERSION, "time": datetime.utcnow().isoformat() + "Z"})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    print(f"Question Regenerator Pro Web v{APP_VERSION} → http://127.0.0.1:{port}")
    app.run(host="0.0.0.0", port=port, debug=False)
