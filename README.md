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


## Daily API credits (fixed)
- **Trial:** 5 credits per day
- **Licensed** (QRPRO- key activated in Settings): 10 credits per day
- 1 credit = 1 generation; limits cannot be changed by the user
- Balance tracked in browser `localStorage` and resets at local midnight


## User accounts & paywall
- Register / login on **Settings** (stored in `data/users.json` on the server).
- Trial: 5 days, 5 credits/day. Licensed: 10 credits/day.
- Paystack links: set env `QRPRO_PAY_STUDENT`, `QRPRO_PAY_TEACHER`, `QRPRO_PAY_CREDITS50`, `QRPRO_PAY_SCHOOL`
  or edit defaults in `server.py` (Paystack Payment Page URLs).
- After payment, activate with admin:
  `POST /api/admin/activate` JSON `{"admin_secret":"...","email":"user@email","plan":"teacher"}`
  Set env `QRPRO_ADMIN_SECRET`.
- WhatsApp: 2347086394285


## Desktop parity (v4.3)
Web mirrors desktop navigation: Sources, Generate, Outputs, Level generator,
Past Q+Web, Lectures, PPT outline, Video script, Assignments, Practice Studio,
CBT session (timer/XP), Grading, Batch, Final results, Settings (account + paywall).

### Honest limits vs Windows desktop
- Scanned-PDF OCR grading is desktop-first (web uses pasted text).
- Full PPTX/MP4 file export and drawn figure PNGs are desktop-first.
- Web generates outlines/scripts and full text outputs via the same AI providers.
