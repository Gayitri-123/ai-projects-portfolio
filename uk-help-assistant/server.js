import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT, TRUSTED_DOMAINS } from "./prompt.js";

const PORT = Number(process.env.PORT) || 3000;
const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const MAX_HISTORY_MESSAGES = 40;
const MAX_MESSAGE_CHARS = 4000;
const MAX_PAUSE_CONTINUATIONS = 4;

const here = path.dirname(fileURLToPath(import.meta.url));
const client = new Anthropic();

const STATIC_FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
};

const TOOLS = [
  {
    type: "web_search_20260209",
    name: "web_search",
    max_uses: 5,
    allowed_domains: TRUSTED_DOMAINS,
    user_location: { type: "approximate", country: "GB" },
  },
];

function validateHistory(body) {
  const { messages, language } = body ?? {};
  if (!Array.isArray(messages) || messages.length === 0) return "messages must be a non-empty array";
  if (messages.length > MAX_HISTORY_MESSAGES) return "conversation is too long — please start a new chat";
  for (const m of messages) {
    if (m?.role !== "user" && m?.role !== "assistant") return "invalid role";
    if (typeof m.content !== "string" || !m.content.trim()) return "invalid content";
    if (m.content.length > MAX_MESSAGE_CHARS) return `messages must be under ${MAX_MESSAGE_CHARS} characters`;
  }
  if (messages[0].role !== "user" || messages.at(-1).role !== "user") return "conversation must start and end with a user message";
  if (language != null && (typeof language !== "string" || language.length > 40)) return "invalid language";
  return null;
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 400_000) throw new Error("body too large");
  }
  return JSON.parse(raw);
}

async function handleChat(req, res) {
  let body;
  try {
    body = await readJson(req);
  } catch {
    res.writeHead(400, { "content-type": "application/json" });
    return res.end(JSON.stringify({ error: "invalid JSON body" }));
  }
  const problem = validateHistory(body);
  if (problem) {
    res.writeHead(400, { "content-type": "application/json" });
    return res.end(JSON.stringify({ error: problem }));
  }

  res.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });
  const send = (event) => res.write(`data: ${JSON.stringify(event)}\n\n`);

  const messages = body.messages.map(({ role, content }) => ({ role, content }));
  if (body.language && body.language !== "auto") {
    // Operator instruction placed after the latest user turn, so the cached prefix stays intact.
    messages.push({ role: "system", content: `The user chose ${body.language} as their preferred language. Reply in ${body.language}.` });
  }

  let current;
  res.on("close", () => current?.abort());

  const sources = new Map();
  try {
    for (let turn = 0; turn <= MAX_PAUSE_CONTINUATIONS; turn++) {
      current = client.beta.messages.stream({
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
        tools: TOOLS,
        messages,
      });

      for await (const event of current) {
        if (event.type === "content_block_start" && event.content_block.type === "server_tool_use") {
          send({ type: "status", status: "searching" });
        } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          send({ type: "text", text: event.delta.text });
        }
      }

      const message = await current.finalMessage();
      for (const block of message.content) {
        if (block.type !== "text") continue;
        for (const c of block.citations ?? []) {
          if (c.url && !sources.has(c.url)) sources.set(c.url, c.title || c.url);
        }
      }

      if (message.stop_reason === "pause_turn") {
        // Long server-side search turn: hand the partial turn back so Claude continues it.
        messages.push({ role: "assistant", content: message.content });
        continue;
      }
      if (message.stop_reason === "refusal") {
        send({ type: "notice", notice: "refusal" });
      } else if (message.stop_reason === "max_tokens") {
        send({ type: "notice", notice: "truncated" });
      }
      break;
    }
    send({ type: "sources", sources: [...sources].map(([url, title]) => ({ url, title })) });
    send({ type: "done" });
  } catch (error) {
    if (res.destroyed) return;
    let message = "Something went wrong. Please try again.";
    if (error instanceof Anthropic.AuthenticationError) {
      message = "The server's Anthropic API key is missing or invalid.";
    } else if (error instanceof Anthropic.RateLimitError) {
      message = "The service is busy right now. Please wait a moment and try again.";
    } else if (error instanceof Anthropic.APIError) {
      console.error(`Anthropic API error ${error.status}:`, error.message);
    } else {
      console.error(error);
    }
    send({ type: "error", error: message });
  }
  res.end();
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "POST" && url.pathname === "/api/chat") return handleChat(req, res);

  const file = req.method === "GET" && STATIC_FILES[url.pathname];
  if (!file) {
    res.writeHead(404);
    return res.end("Not found");
  }
  const data = await fs.readFile(path.join(here, "public", file[0]));
  res.writeHead(200, { "content-type": file[1] });
  res.end(data);
});

server.listen(PORT, () => {
  console.log(`UK Help assistant running at http://localhost:${PORT} (model: ${MODEL})`);
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    console.warn("Warning: ANTHROPIC_API_KEY is not set — chat requests will fail until you set it.");
  }
});
