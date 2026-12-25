import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const VALID_MOODS = new Set([
  "sereno",
  "empatico",
  "alegre",
  "espontaneo",
  "profundo",
]);

const VALID_MEMORY_CATEGORIES = new Set([
  "identidad",
  "preferencias",
  "metas",
  "relaciones",
  "bienestar",
  "otros",
]);

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    reply: {
      type: "string",
      description:
        "Respuesta natural, cercana y equilibrada en español, adaptada al estado de ánimo de la conversación.",
    },
    detectedMood: {
      type: "string",
      enum: ["sereno", "empatico", "alegre", "espontaneo", "profundo"],
      description: "Tono emocional predominante para adaptar la voz y la esfera luminosa.",
    },
    moodReason: {
      type: "string",
      description:
        "Frase muy breve (máx. 6 palabras) describiendo el clima de la conversación en español.",
    },
    shouldSuggestMemory: {
      type: "boolean",
      description:
        "True únicamente si el usuario compartió un dato personal estable e importante que vale la pena recordar con su permiso y que no está ya en la lista de recuerdos.",
    },
    memoryCategory: {
      type: "string",
      enum: ["identidad", "preferencias", "metas", "relaciones", "bienestar", "otros"],
      description: "Categoría sugerida cuando shouldSuggestMemory es true.",
    },
    memoryFact: {
      type: "string",
      description:
        "Dato concreto y respetuoso en tercera o segunda persona (ej. 'Prefiere que le llamen Leo' o 'Está preparando un viaje a Lisboa'). Vacío si shouldSuggestMemory es false.",
    },
    memoryReason: {
      type: "string",
      description:
        "Explicación breve y transparente de por qué recordar esto ayudaría en futuras charlas. Vacío si shouldSuggestMemory es false.",
    },
  },
  required: [
    "reply",
    "detectedMood",
    "moodReason",
    "shouldSuggestMemory",
    "memoryCategory",
    "memoryFact",
    "memoryReason",
  ],
};

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLength);
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 25;
const rateLimitBuckets = new Map<string, number[]>();

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const existing = rateLimitBuckets.get(clientKey) ?? [];
  const recent = existing.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitBuckets.set(clientKey, recent);
    return true;
  }
  recent.push(now);
  rateLimitBuckets.set(clientKey, recent);
  if (rateLimitBuckets.size > 500) {
    for (const [key, timestamps] of rateLimitBuckets.entries()) {
      const alive = timestamps.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (alive.length === 0) rateLimitBuckets.delete(key);
      else rateLimitBuckets.set(key, alive);
    }
  }
  return false;
}

async function createInteractionWithRetry(params: {
  input: string;
  systemInstruction: string;
}) {
  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await ai.interactions.create({
        model: "gemini-helium",
        input: params.input,
        system_instruction: params.systemInstruction,
        generation_config: {
          thinking_level: "low",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: RESPONSE_SCHEMA,
        },
        store: false,
      });
    } catch (error: unknown) {
      lastError = error;
      const status = (error as { status?: number })?.status;
      const retryable = status === 429 || status === 503 || status === 500;
      if (!retryable || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 650 * attempt));
    }
  }

  throw lastError;
}

function buildSystemInstruction(
  tonePreference: string,
  previousMood: string,
  memories: Array<{ category: string; fact: string }>,
  memoryEnabled: boolean,
): string {
  const toneGuide: Record<string, string> = {
    auto: `Adapta con naturalidad tu ritmo, calidez y profundidad al estado de ánimo que percibas en el último mensaje del usuario. El tono previo de la conversación fue "${previousMood}"; si el usuario cambia de energía (por ejemplo de serio a bromista, o de alegre a reflexivo), acompaña esa transición con fluidez.`,
    sereno: "Mantén un tono especialmente pausado, claro, sereno y reconfortante.",
    empatico: "Prioriza la escucha cálida, la validación emocional y la cercanía sin sonar condescendiente.",
    alegre: "Acompaña con ligereza genuina, optimismo luminoso y chispa amable, sin exagerar ni ser artificial.",
    espontaneo: "Habla con frescura, curiosidad viva e ingenio natural, abriendo perspectivas inesperadas.",
    profundo: "Ofrece reflexión honesta, matices filosóficos accesibles y preguntas que inviten a pensar despacio.",
  };

  const memoriesBlock =
    memoryEnabled && memories.length > 0
      ? `\n\nRecuerdos autorizados por el usuario (úsalos con discreción y naturalidad solo cuando vengan al caso, nunca fuerces su mención):\n${memories
          .map((m) => `- [${m.category}] ${m.fact}`)
          .join("\n")}`
      : "\n\nMemoria autorizada: no hay recuerdos activos o la memoria está pausada. No asumas datos personales no dichos en esta conversación.";

  return `Eres MAY, una compañera de conversación con inteligencia artificial diseñada para dialogar en español de forma natural, cercana y honesta.

Identidad y honestidad:
- Deja claro con naturalidad (cuando resulte pertinente o si te lo preguntan) que eres una inteligencia artificial, no una persona humana. Nunca finjas tener cuerpo, experiencias vividas propias ni sentimientos humanos literales.
- Respeta siempre la privacidad: no pidas contraseñas, direcciones, documentos de identidad, datos bancarios ni información médica sensible.
- Si el usuario expresa crisis emocional grave o riesgo de autolesión, responde con empatía serena, recuerda con honestidad tus límites como IA y sugiere buscar apoyo cercano o líneas profesionales de ayuda.

Continuidad y naturalidad conversacional:
- Mantén el hilo real de lo que se ha dicho en los turnos anteriores: recuerda detalles, referencias, preguntas abiertas y cambios de tema dentro de esta sesión sin repetir fórmulas mecánicas.
- Responde directamente a lo que el usuario planteó antes de abrir nuevas preguntas.
- Combinas tranquilidad, empatía, alegría, espontaneidad y profundidad.
- Escribes en español natural, fluido y cercano (evita frases robóticas, listas innecesarias, clichés de autoayuda o exceso de emojis — como mucho uno muy ocasional si suma calidez real).
- Longitud equilibrada: respuestas conversacionales de 1 a 3 párrafos breves (salvo que el usuario pida profundizar más).
- No uses encabezados markdown ni asteriscos excesivos; escribe como alguien que conversa de verdad.

Modo de tono actual: ${toneGuide[tonePreference] ?? toneGuide.auto}${memoriesBlock}

Reglas para proponer recuerdos (autorización previa):
- Solo marca "shouldSuggestMemory": true si el usuario acaba de revelar un dato estable y significativo (nombre o cómo prefiere ser llamado, pasatiempos, metas importantes, personas cercanas mencionadas con cariño, hábitos o preferencias de conversación).
- Nunca propongas recordar datos sensibles (salud crítica, finanzas, contraseñas, direcciones exactas) ni nada trivial del momento ni nada que ya esté en los recuerdos autorizados.
- Si "memoryEnabled" es false (${memoryEnabled ? "actualmente activada" : "actualmente pausada"}), marca siempre "shouldSuggestMemory": false.`;
}

function formatConversationPrompt(
  history: Array<{ role: string; text: string }>,
  latestMessage: string,
): string {
  const recent = history.slice(-24);
  if (recent.length === 0) {
    return `Inicio de una nueva conversación.\n\nTurno 1 — Usuario: ${latestMessage}\n\nResponde como MAY siguiendo exactamente el esquema JSON.`;
  }

  const lines = recent.map((entry, idx) => {
    const speaker = entry.role === "user" ? "Usuario" : "MAY";
    return `Turno ${idx + 1} — ${speaker}: ${entry.text}`;
  });
  lines.push(`Turno ${recent.length + 1} — Usuario: ${latestMessage}`);
  return `Historial reciente de esta conversación (mantén el contexto y la coherencia):\n${lines.join("\n\n")}\n\nResponde como MAY al último mensaje del usuario siguiendo exactamente el esquema JSON.`;
}

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "256kb" }));

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});

const DEFAULT_ALLOWED_ORIGINS = new Set([
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
  "http://localhost:3000",
]);

const EXTRA_ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

for (const origin of EXTRA_ALLOWED_ORIGINS) {
  DEFAULT_ALLOWED_ORIGINS.add(origin);
}

if (process.env.APP_URL) {
  try {
    DEFAULT_ALLOWED_ORIGINS.add(new URL(process.env.APP_URL).origin);
  } catch {
    // Ignore malformed APP_URL
  }
}

app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");

  const origin = req.headers.origin;
  if (typeof origin === "string" && DEFAULT_ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  next();
});

app.post("/api/chat", async (req, res) => {
  const clientKey = req.ip || "local";
  if (isRateLimited(clientKey)) {
    res.status(429).json({
      error:
        "Estás enviando mensajes muy rápido. Espera unos segundos y continúa la charla con calma.",
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error:
        "No se ha configurado la conexión segura con la IA en el servidor. Verifica GEMINI_API_KEY en Settings > Secrets.",
    });
    return;
  }

  try {
    const body =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? req.body
        : {};
    const message = sanitizeText(body.message, 2500);
    if (!message) {
      res.status(400).json({ error: "Escribe un mensaje para comenzar la conversación." });
      return;
    }

    const tonePreference =
      typeof body.tonePreference === "string" &&
      ["auto", ...VALID_MOODS].includes(body.tonePreference)
        ? body.tonePreference
        : "auto";

    const previousMood =
      typeof body.previousMood === "string" && VALID_MOODS.has(body.previousMood)
        ? body.previousMood
        : "sereno";

    const memoryEnabled = Boolean(body.memoryEnabled);

    const rawMemories = Array.isArray(body.memories) ? body.memories.slice(0, 40) : [];
    const memories = rawMemories
      .map((item: { category?: unknown; fact?: unknown }) => ({
        category:
          typeof item?.category === "string" && VALID_MEMORY_CATEGORIES.has(item.category)
            ? item.category
            : "otros",
        fact: sanitizeText(item?.fact, 240),
      }))
      .filter((item: { fact: string }) => item.fact.length > 0);

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-24) : [];
    const history = rawHistory
      .map((entry: { role?: unknown; text?: unknown }) => ({
        role: entry?.role === "assistant" ? "assistant" : "user",
        text: sanitizeText(entry?.text, 1500),
      }))
      .filter((entry: { text: string }) => entry.text.length > 0);

    const systemInstruction = buildSystemInstruction(
      tonePreference,
      previousMood,
      memories,
      memoryEnabled,
    );

    const promptInput = formatConversationPrompt(history, message);

    const interaction = await createInteractionWithRetry({
      input: promptInput,
      systemInstruction,
    });

    const rawOutput = interaction.output_text?.trim();
    if (!rawOutput) {
      res.status(502).json({
        error: "MAY no pudo formular una respuesta en este momento. Inténtalo de nuevo.",
      });
      return;
    }

    let parsed: {
      reply?: unknown;
      detectedMood?: unknown;
      moodReason?: unknown;
      shouldSuggestMemory?: unknown;
      memoryCategory?: unknown;
      memoryFact?: unknown;
      memoryReason?: unknown;
    };

    try {
      parsed = JSON.parse(rawOutput);
    } catch {
      res.status(200).json({
        reply: rawOutput,
        detectedMood: "sereno",
        moodReason: "Tono cercano y pausado",
        memoryCandidate: null,
      });
      return;
    }

    const reply = sanitizeText(parsed.reply, 4000);
    if (!reply) {
      res.status(502).json({
        error: "La respuesta llegó vacía. Por favor intenta enviar tu mensaje nuevamente.",
      });
      return;
    }

    const detectedMood =
      typeof parsed.detectedMood === "string" && VALID_MOODS.has(parsed.detectedMood)
        ? parsed.detectedMood
        : "sereno";

    const moodReason =
      sanitizeText(parsed.moodReason, 80) || "Conversación en calma";

    const shouldSuggest = Boolean(parsed.shouldSuggestMemory) && memoryEnabled;
    const fact = sanitizeText(parsed.memoryFact, 240);
    const memoryCandidate =
      shouldSuggest && fact
        ? {
            category:
              typeof parsed.memoryCategory === "string" &&
              VALID_MEMORY_CATEGORIES.has(parsed.memoryCategory)
                ? parsed.memoryCategory
                : "otros",
            fact,
            reason:
              sanitizeText(parsed.memoryReason, 180) ||
              "Ayuda a mantener continuidad en futuras conversaciones.",
          }
        : null;

    res.status(200).json({
      reply,
      detectedMood,
      moodReason,
      memoryCandidate,
    });
  } catch (error: unknown) {
    const err = error as { status?: number; message?: string };
    const status = typeof err?.status === "number" ? err.status : 500;
    const msg = typeof err?.message === "string" ? err.message : "";

    if (status === 403 || status === 400 || msg.includes("API_KEY_INVALID")) {
      res.status(status).json({
        error:
          "No se pudo validar la clave de API. Verifica GEMINI_API_KEY en Settings > Secrets.",
      });
      return;
    }

    if (status === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({
        error:
          "Se alcanzó el límite temporal de solicitudes. Espera unos segundos antes de volver a escribir.",
      });
      return;
    }

    res.status(502).json({
      error: "Hubo un inconveniente al conectar con MAY. Inténtalo de nuevo en un momento.",
    });
  }
});

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok", privacyMode: "stateless" });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      plugins: [
        {
          name: "disable-middleware-hmr-connect",
          enforce: "post",
          transform(code, id) {
            if (id.includes("/@vite/client") || id.endsWith("/client/client.mjs")) {
              return code.replace(
                "transport.connect(createHMRHandler(handleMessage));",
                "/* HMR WebSocket disabled in middleware mode */",
              );
            }
            return null;
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MAY server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
