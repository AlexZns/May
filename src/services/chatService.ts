import { Capacitor } from "@capacitor/core";
import {
  ChatMessage,
  MemoryCategory,
  MemoryItem,
  MoodId,
  TonePreference,
} from "../types/may";

function getApiEndpoint(path: string): string {
  const configuredBase = (
    import.meta.env.VITE_API_BASE_URL as string | undefined
  )?.trim();
  if (configuredBase) {
    return `${configuredBase.replace(/\/+$/, "")}${path}`;
  }
  return path;
}

export interface ChatResponsePayload {
  reply: string;
  detectedMood: MoodId;
  moodReason: string;
  memoryCandidate: {
    category: MemoryCategory;
    fact: string;
    reason: string;
  } | null;
}

export interface SendMessageParams {
  message: string;
  history: ChatMessage[];
  memories: MemoryItem[];
  memoryEnabled: boolean;
  tonePreference: TonePreference;
  previousMood: MoodId;
  signal?: AbortSignal;
}

export async function sendMessageToMay(
  params: SendMessageParams,
): Promise<ChatResponsePayload> {
  const configuredBase = (
    import.meta.env.VITE_API_BASE_URL as string | undefined
  )?.trim();

  if (Capacitor.isNativePlatform() && !configuredBase) {
    throw new Error(
      "Esta app móvil aún no tiene configurada la URL HTTPS del servidor (VITE_API_BASE_URL). Configúrala antes de compilar para móvil.",
    );
  }

  const response = await fetch(getApiEndpoint("/api/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: params.signal,
    body: JSON.stringify({
      message: params.message,
      history: params.history
        .filter((msg) => !msg.isError)
        .slice(-24)
        .map((msg) => ({ role: msg.role, text: msg.text })),
      memories: params.memoryEnabled
        ? params.memories.map((m) => ({ category: m.category, fact: m.fact }))
        : [],
      memoryEnabled: params.memoryEnabled,
      tonePreference: params.tonePreference,
      previousMood: params.previousMood,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<
    ChatResponsePayload & { error?: string }
  >;

  if (!response.ok) {
    throw new Error(
      data.error ||
        "No se pudo obtener respuesta en este momento. Inténtalo de nuevo.",
    );
  }

  if (!data.reply) {
    throw new Error("La respuesta llegó vacía. Por favor vuelve a intentarlo.");
  }

  return {
    reply: data.reply,
    detectedMood: data.detectedMood ?? "sereno",
    moodReason: data.moodReason ?? "Conversación en calma",
    memoryCandidate: data.memoryCandidate ?? null,
  };
}
