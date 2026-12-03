# Aura — Gemini 3.8 Live Multimodal Desktop & Screen Copilot

Aura is a real-time **Multimodal Desktop & Screen Copilot** built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Web Audio API**, and the **Google GenAI SDK (`@google/genai`)** powered by `gemini-3.8-live` and `gemini-3.8-live-extended-thinking`.

## ✨ Key Features

- **Real-Time Bidirectional Voice (`16kHz` Mic -> `24kHz` Speaker):** Low-latency PCM audio streaming over WebSockets with a dual-channel acoustic waveform visualizer and instant barge-in interruption handling.
- **Screen Share & Camera Vision (`1 FPS` JPEG Stream):** Share your desktop screen or camera so Aura can inspect code, diagrams, or UI issues while talking with you.
- **Asynchronous Non-Blocking Live Tools (`behavior: NON_BLOCKING`):** Aura speaks naturally while triggering interactive UI widgets on the Live Tool Canvas:
  - `create_sticky_note` — Live summary notes
  - `create_action_checklist` — Checkable task lists
  - `display_code_snippet` — Syntax-styled code cards with one-click copy
  - `start_focus_timer` — Live countdown timer widget
- **Extended Thinking Toggle:** Switch between `gemini-3.8-live` and `gemini-3.8-live-extended-thinking` (with `interactionStatus` lifecycle tracking).
- **Secure Ephemeral Token Handshake:** Uses `/api/live-token` (`client.authTokens.create` on `v1beta`) so raw API keys stay server-side.

## 🚀 Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure your Gemini API Key:**
   Create a `.env.local` file in the root directory (or enter your key via the in-app **Settings** gear icon):
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```

3. **Run the development server:**
   ```bash
   npm run dev -- -p 3005
   ```
   Open [http://localhost:3005](http://localhost:3005) in your browser.
