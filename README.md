# Question Regenerator Pro — Web Version (v3.23.2)

Browser edition aligned with the Windows desktop suite (Student Practice Phases A–C).

## Features
- Level Generator (Pre-Nursery → University + boards)
- Student Practice CBT (timer, auto-mark, weak/spaced)
- Lectures · Assignments
- Multi-AI (DeepSeek, Grok, OpenAI, Groq, OpenRouter, Ollama)
- Settings stored in browser localStorage
- Help + BIL support contacts

## Run locally
```bash
pip install -r requirements.txt
python server.py
```
Open http://localhost:5000

## Deploy free on Render
1. Push this folder to a GitHub repo.
2. Render → New Web Service → connect repo.
3. Build: `pip install -r requirements.txt`
4. Start: `gunicorn server:app` (also in `Procfile`)
5. Plan: Free → Deploy.
6. Open the `.onrender.com` URL → Settings → API key → Test.

Files included for hosting:
- `Procfile` — `web: gunicorn server:app`
- `runtime.txt` — Python 3.12
- `render.yaml` — optional blueprint

## Contact
Barkingwood Integrated Ltd (BIL)
Email: barkingwoodintegratedltd@gmail.com
Phone: 07086394285 | 07080978517
