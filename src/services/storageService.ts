import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Preferences } from "@capacitor/preferences";
import { Share } from "@capacitor/share";
import { DEFAULT_VOICE_SETTINGS } from "../constants/may";
import { MayStateSnapshot } from "../types/may";

const STORAGE_KEY = "may.local.companion.v1";

export function createEmptySnapshot(): MayStateSnapshot {
  return {
    version: 1,
    messages: [],
    memories: [],
    memoryEnabled: true,
    tonePreference: "auto",
    currentMood: "sereno",
    moodReason: "Lista para conversar a tu ritmo",
    voiceSettings: { ...DEFAULT_VOICE_SETTINGS },
  };
}

function normalizeSnapshot(parsed: Partial<MayStateSnapshot>): MayStateSnapshot {
  return {
    version: 1,
    messages: Array.isArray(parsed.messages) ? parsed.messages.slice(-200) : [],
    memories: Array.isArray(parsed.memories) ? parsed.memories.slice(0, 100) : [],
    memoryEnabled:
      typeof parsed.memoryEnabled === "boolean" ? parsed.memoryEnabled : true,
    tonePreference: parsed.tonePreference ?? "auto",
    currentMood: parsed.currentMood ?? "sereno",
    moodReason:
      typeof parsed.moodReason === "string" && parsed.moodReason.trim()
        ? parsed.moodReason
        : "Lista para conversar a tu ritmo",
    voiceSettings: {
      ...DEFAULT_VOICE_SETTINGS,
      ...(parsed.voiceSettings ?? {}),
    },
  };
}

export function loadLocalState(): MayStateSnapshot {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptySnapshot();
    const parsed = JSON.parse(raw) as Partial<MayStateSnapshot>;
    return normalizeSnapshot(parsed);
  } catch {
    return createEmptySnapshot();
  }
}

export async function hydrateNativeState(): Promise<MayStateSnapshot | null> {
  if (!Capacitor.isNativePlatform()) return null;

  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    if (value) {
      const normalized = normalizeSnapshot(
        JSON.parse(value) as Partial<MayStateSnapshot>,
      );
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      } catch {
        // Ignore localStorage cache failures inside WebView
      }
      return normalized;
    }

    // One-time migration from WebView localStorage into persistent native Preferences
    const legacyRaw = window.localStorage.getItem(STORAGE_KEY);
    if (legacyRaw) {
      await Preferences.set({ key: STORAGE_KEY, value: legacyRaw });
      return normalizeSnapshot(
        JSON.parse(legacyRaw) as Partial<MayStateSnapshot>,
      );
    }
  } catch {
    // Keep existing localStorage snapshot on any Preferences read error
  }

  return null;
}

export function saveLocalState(snapshot: MayStateSnapshot): void {
  const serialized = JSON.stringify(snapshot);
  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota or private browsing write failures silently
  }

  if (Capacitor.isNativePlatform()) {
    void Preferences.set({ key: STORAGE_KEY, value: serialized }).catch(() => {
      // Ignore native Preferences write errors
    });
  }
}

export function clearLocalState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }

  if (Capacitor.isNativePlatform()) {
    void Preferences.remove({ key: STORAGE_KEY }).catch(() => {
      // Ignore native Preferences remove errors
    });
  }
}

export async function exportSnapshotAsJson(
  snapshot: MayStateSnapshot,
): Promise<void> {
  const payload = {
    exportedAt: new Date().toISOString(),
    application: "MAY",
    note: "Exportación local de tus datos guardados en este dispositivo.",
    memoryEnabled: snapshot.memoryEnabled,
    tonePreference: snapshot.tonePreference,
    memories: snapshot.memories,
    messages: snapshot.messages,
  };
  const jsonText = JSON.stringify(payload, null, 2);
  const fileName = `may-datos-locales-${new Date().toISOString().slice(0, 10)}.json`;

  if (Capacitor.isNativePlatform()) {
    try {
      const saved = await Filesystem.writeFile({
        path: fileName,
        data: jsonText,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: "Exportar datos de MAY",
        text: "Respaldo local de conversaciones y memoria autorizada de MAY.",
        url: saved.uri,
        dialogTitle: "Guardar o compartir datos de MAY",
      });
      return;
    } catch {
      // Fall through to web blob download if user cancels or plugin unavailable
    }
  }

  const blob = new Blob([jsonText], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
