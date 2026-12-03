# UK Help — multilingual assistant for health, housing & schools

A small web chat app that helps people in the UK (including new arrivals and people with limited English) find reliable information about:

- **Health** — registering with a GP, NHS 111, dentists, prescriptions, interpreters, mental health
- **Housing** — council housing, homelessness help, tenant rights, repairs, benefits
- **Schooling** — admissions, in-year places, free school meals, SEND/EHC plans, childcare

It answers in the user's language (auto-detected or picked from the menu), uses plain words, and checks current details with web search **restricted to official and charity sites** (NHS, GOV.UK, Shelter, Citizens Advice, Coram, etc. — see `prompt.js`). Answers list their sources.

## Run it

```bash
npm install
export ANTHROPIC_API_KEY=sk-ant-...   # https://console.anthropic.com
npm start                              # http://localhost:3000
```

Options: `PORT` (default 3000), `CLAUDE_MODEL` (default `claude-opus-5-5`).

## How it works

| File | Purpose |
|---|---|
| `server.js` | Node HTTP server. `POST /api/chat` streams Claude's reply as server-sent events. Handles long searches (`pause_turn`), refusals, and API errors. |
| `prompt.js` | System prompt (scope, plain-language rules, UK nation differences, safety/emergency signposting) and the trusted-domain allowlist for web search. |
| `public/` | Chat UI: language picker, quick-topic buttons, emergency banner, streamed answers, source links. Right-to-left scripts render correctly (`dir="auto"`). |

Privacy: the server is stateless and stores nothing. Conversation history lives only in the browser tab and is sent with each request.

Safety: server-side refusal fallbacks are enabled (`fallbacks: "default"`), and the prompt always signposts 999 / NHS 111 / Samaritans / Shelter / NSPCC for urgent situations.

## Ideas for next steps

- Voice input/output (speech-to-text and text-to-speech) for people with low literacy
- Postcode lookup to find the local council, GP practices and schools
- Translated UI labels, not just translated answers
- An evaluation set of real questions in several languages to check answer quality
- Before a public launch: rate limiting, abuse protection, an accessibility audit, and review by UK advice organisations
