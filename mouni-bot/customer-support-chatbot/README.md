# SupportFlow AI — Customer → AI → Human Support Platform

A demo-ready full-stack support system built with React/Vite, Flask, SQLite, JWT, role-based access, AI triage, human escalation, tickets, internal agent notes, product/order grounding, feedback, analytics, and evaluation fixtures.

## Architecture
Customer UI → Flask REST API → conversation orchestration → grounded order/product/KB lookup → configurable AI → escalation/ticket → Agent Workspace → resolution/feedback.

Internal agent notes are stored separately and are never returned by customer endpoints.

## Run
### Backend
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp ../.env.example ../.env
python app.py
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Demo credentials — development only
- Customer: `customer@example.com` / `Demo123!`
- Agent: `agent@example.com` / `Demo123!`
- Admin: `admin@example.com` / `Demo123!`

Change all demo credentials and secrets before any deployment.

## AI providers
Default `AI_PROVIDER=mock` requires no external API and demonstrates grounded responses. To use a provider, set `AI_PROVIDER=gemini` or `AI_PROVIDER=claude` and provide the corresponding server-side key in `.env`. Never expose keys in the React frontend.

## Core workflow
1. Customer sends a message.
2. System detects intent, sentiment, priority.
3. It retrieves verified order/product/knowledge data.
4. AI answers only when grounded.
5. Unknown, explicit-human, high-risk, or provider-failure cases escalate.
6. A ticket and handoff summary are created.
7. Agent sees the customer context and replies.
8. Customer feedback can be stored after resolution.

## Production hardening
This repository is a strong interview/demo foundation. Before production: use PostgreSQL, migrations (Alembic/Flask-Migrate), Redis-backed Socket.IO and rate limits, secure refresh-token strategy, CSRF protections where applicable, file malware scanning/object storage, audit logs, observability, secrets manager, stricter schemas, pagination, comprehensive automated tests, and HTTPS/reverse proxy deployment.
