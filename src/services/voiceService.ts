import { Capacitor } from "@capacitor/core";
import { SpeechRecognition } from "@capacitor-community/speech-recognition";
import { QueueStrategy, TextToSpeech } from "@capacitor-community/text-to-speech";
import { VoiceSettings } from "../types/may";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export type MicPermissionState = "granted" | "denied" | "prompt" | "unknown";

function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

function getRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  if (isNativePlatform()) return true;
  return getRecognitionConstructor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  if (isNativePlatform()) return true;
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export async function getMicrophonePermissionState(): Promise<MicPermissionState> {
  if (isNativePlatform()) {
    try {
      const status = await SpeechRecognition.checkPermissions();
      const state = status.speechRecognition;
      if (state === "granted" || state === "denied" || state === "prompt") {
        return state;
      }
      return "unknown";
    } catch {
      return "unknown";
    }
  }

  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    return "unknown";
  }
  try {
    const status = await navigator.permissions.query({
      name: "microphone" as PermissionName,
    });
    if (
      status.state === "granted" ||
      status.state === "denied" ||
      status.state === "prompt"
    ) {
      return status.state;
    }
    return "unknown";
  } catch {
    return "unknown";
  }
}

export async function requestExplicitMicrophonePermission(): Promise<{
  granted: boolean;
  message?: string;
}> {
  if (isNativePlatform()) {
    try {
      const availability = await SpeechRecognition.available();
      if (!availability.available) {
        return {
          granted: false,
          message:
            "El reconocimiento de voz no está disponible en este dispositivo en este momento.",
        };
      }

      const result = await SpeechRecognition.requestPermissions();
      if (result.speechRecognition === "granted") {
        return { granted: true };
      }
      return {
        granted: false,
        message:
          "Permiso de micrófono y voz denegado. Puedes activarlo en los ajustes del teléfono o seguir escribiendo.",
      };
    } catch {
      return {
        granted: false,
        message:
          "No se pudo solicitar el permiso de micrófono. Puedes seguir escribiendo con normalidad.",
      };
    }
  }

  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    // Allow fallback to SpeechRecognition's native prompt if mediaDevices is unavailable
    return { granted: isSpeechRecognitionSupported() };
  }

  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return { granted: true };
  } catch (error: unknown) {
    const errName = (error as { name?: string })?.name;
    if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
      return {
        granted: false,
        message:
          "Permiso de micrófono denegado. Puedes activarlo en la configuración del navegador o seguir escribiendo.",
      };
    }
    if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
      return {
        granted: false,
        message:
          "No se detectó ningún micrófono disponible en este dispositivo.",
      };
    }
    return {
      granted: false,
      message:
        "No se pudo acceder al micrófono en este momento. Puedes seguir escribiendo normalmente.",
    };
  } finally {
    // Always release audio tracks immediately so no audio stream stays active or recorded
    stream?.getTracks().forEach((track) => track.stop());
  }
}

let cachedVoices: SpeechSynthesisVoice[] = [];
let activeUtterance: SpeechSynthesisUtterance | null = null;
let playbackSessionId = 0;
let startTimerId: number | null = null;
let delayedSpeakTimerId: number | null = null;
let hasUnlockedSpeech = false;

function refreshCachedVoices(): SpeechSynthesisVoice[] {
  if (isNativePlatform() || typeof window === "undefined" || !("speechSynthesis" in window)) {
    return [];
  }
  const list = window.speechSynthesis.getVoices();
  if (list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices.length > 0 ? cachedVoices : list;
}

if (!isNativePlatform() && typeof window !== "undefined" && "speechSynthesis" in window) {
  refreshCachedVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", () => {
    refreshCachedVoices();
  });
}

export function getSpanishVoices(): SpeechSynthesisVoice[] {
  if (isNativePlatform()) return [];
  const voices = refreshCachedVoices();
  const spanish = voices.filter((voice) =>
    voice.lang.toLowerCase().startsWith("es"),
  );
  return spanish.length > 0 ? spanish : voices;
}

function resolveBestSpanishVoice(voiceURI: string): SpeechSynthesisVoice | null {
  const voices = refreshCachedVoices();
  if (voices.length === 0) return null;

  if (voiceURI) {
    const exact = voices.find((v) => v.voiceURI === voiceURI);
    if (exact) return exact;
  }

  const spanishVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith("es"),
  );
  if (spanishVoices.length === 0) return null;

  // Prefer local device voices first for reliability on iOS Safari and mobile browsers
  const localSpanish = spanishVoices.find((v) => v.localService);
  if (localSpanish) return localSpanish;

  return spanishVoices[0];
}

export function unlockSpeechSynthesis(): void {
  // Native Capacitor TTS uses AVSpeechSynthesizer/Android TTS directly without autoplay blocks
  if (isNativePlatform()) return;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

  const synth = window.speechSynthesis;
  if (synth.speaking || synth.pending) return;
  if (hasUnlockedSpeech && !synth.paused) return;
  try {
    refreshCachedVoices();
    if (synth.paused) {
      synth.resume();
    }
    // Silent gesture utterance unlocks WebKit/iOS Safari speech synthesis for async replies
    const primer = new SpeechSynthesisUtterance(" ");
    primer.lang = "es-ES";
    primer.volume = 0;
    primer.rate = 1;
    primer.onend = () => {
      hasUnlockedSpeech = true;
    };
    primer.onerror = () => {
      hasUnlockedSpeech = false;
    };
    activeUtterance = primer;
    synth.speak(primer);
    hasUnlockedSpeech = true;
  } catch {
    hasUnlockedSpeech = false;
  }
}

export function prepareSpeechText(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[`*_#>-]{2,}/g, " ")
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitIntoSpeechChunks(text: string, maxChunkLength = 190): string[] {
  if (text.length <= maxChunkLength) return [text];

  const sentences = text.match(/[^.!?…]+[.!?…]*\s*/g) ?? [text];
  const chunks: string[] = [];
  let current = "";

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if ((current + " " + sentence).trim().length <= maxChunkLength) {
      current = (current + " " + sentence).trim();
      continue;
    }

    if (current) {
      chunks.push(current);
      current = "";
    }

    if (sentence.length <= maxChunkLength) {
      current = sentence;
    } else {
      const words = sentence.split(/\s+/);
      for (const word of words) {
        if ((current + " " + word).trim().length <= maxChunkLength) {
          current = (current + " " + word).trim();
        } else {
          if (current) chunks.push(current);
          current = word;
        }
      }
    }
  }

  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [text];
}

let activeRecognition: SpeechRecognitionInstance | null = null;
let nativeListeningActive = false;
let nativeListeningSessionId = 0;

export interface StartListeningOptions {
  onTranscript: (text: string, isFinal: boolean) => void;
  onEnd: () => void;
  onError: (message: string) => void;
}

function cleanupNativeSpeechListeners(): void {
  void SpeechRecognition.removeAllListeners().catch(() => {
    // Ignore listener cleanup errors
  });
}

function startNativeVoiceListening(options: StartListeningOptions): boolean {
  abortVoiceListening();
  nativeListeningSessionId += 1;
  const sessionId = nativeListeningSessionId;
  nativeListeningActive = true;

  let ended = false;
  const finish = () => {
    if (ended || sessionId !== nativeListeningSessionId) return;
    ended = true;
    nativeListeningActive = false;
    cleanupNativeSpeechListeners();
    options.onEnd();
  };

  void (async () => {
    try {
      await SpeechRecognition.addListener("partialResults", (data) => {
        if (ended || sessionId !== nativeListeningSessionId) return;
        const firstMatch = data.matches?.[0]?.trim() ?? "";
        if (firstMatch) {
          options.onTranscript(firstMatch, false);
        }
      });

      await SpeechRecognition.addListener("listeningState", (data) => {
        if (ended || sessionId !== nativeListeningSessionId) return;
        if (data.status === "stopped") {
          finish();
        }
      });

      const result = await SpeechRecognition.start({
        language: "es-ES",
        maxResults: 1,
        partialResults: true,
        popup: false,
      });

      if (ended || sessionId !== nativeListeningSessionId) return;
      const finalMatch = result.matches?.[0]?.trim() ?? "";
      if (finalMatch) {
        options.onTranscript(finalMatch, true);
      }
    } catch {
      if (ended || sessionId !== nativeListeningSessionId) return;
      ended = true;
      nativeListeningActive = false;
      cleanupNativeSpeechListeners();
      options.onError(
        "No fue posible reconocer tu voz en este dispositivo. Inténtalo de nuevo o usa el teclado.",
      );
    }
  })();

  return true;
}

export function startVoiceListening(options: StartListeningOptions): boolean {
  if (isNativePlatform()) {
    return startNativeVoiceListening(options);
  }

  const Constructor = getRecognitionConstructor();
  if (!Constructor) {
    options.onError(
      "Tu navegador no admite reconocimiento de voz en este momento. Puedes escribir con normalidad.",
    );
    return false;
  }

  abortVoiceListening();

  try {
    const recognition = new Constructor();
    recognition.lang = "es-ES";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let combined = "";
      let hasFinal = false;
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        combined += result[0]?.transcript ?? "";
        if (result.isFinal) hasFinal = true;
      }
      options.onTranscript(combined.trim(), hasFinal);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (event.error === "no-speech" || event.error === "aborted") {
        return;
      }
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        options.onError(
          "No se concedió permiso al micrófono. Actívalo en el navegador si deseas hablar con MAY.",
        );
      } else {
        options.onError(
          "No fue posible reconocer tu voz ahora. Inténtalo de nuevo o usa el teclado.",
        );
      }
    };

    recognition.onend = () => {
      activeRecognition = null;
      options.onEnd();
    };

    activeRecognition = recognition;
    recognition.start();
    return true;
  } catch {
    activeRecognition = null;
    options.onError("No se pudo iniciar el micrófono en este dispositivo.");
    return false;
  }
}

export function stopVoiceListening(): void {
  if (isNativePlatform()) {
    if (!nativeListeningActive) return;
    void SpeechRecognition.stop().catch(() => {
      // Ignore stop errors if already stopped
    });
    return;
  }

  if (!activeRecognition) return;
  try {
    activeRecognition.stop();
  } catch {
    // Ignore stop errors if already stopped
  }
}

export function abortVoiceListening(): void {
  if (isNativePlatform()) {
    nativeListeningSessionId += 1;
    const wasActive = nativeListeningActive;
    nativeListeningActive = false;
    cleanupNativeSpeechListeners();
    if (wasActive) {
      void SpeechRecognition.stop().catch(() => {
        // Ignore stop errors if already stopped
      });
    }
    return;
  }

  if (!activeRecognition) return;
  const instance = activeRecognition;
  activeRecognition = null;
  try {
    instance.onresult = null;
    instance.onerror = null;
    instance.onend = null;
    instance.abort();
  } catch {
    // Ignore abort errors if already stopped
  }
}

function clearPlaybackTimers(): void {
  if (startTimerId !== null) {
    window.clearTimeout(startTimerId);
    startTimerId = null;
  }
  if (delayedSpeakTimerId !== null) {
    window.clearTimeout(delayedSpeakTimerId);
    delayedSpeakTimerId = null;
  }
}

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onBlocked?: () => void;
}

function speakTextNative(
  cleanText: string,
  settings: VoiceSettings,
  callbacks?: SpeakCallbacks,
): boolean {
  clearPlaybackTimers();
  playbackSessionId += 1;
  const sessionId = playbackSessionId;

  const rate = Math.min(1.4, Math.max(0.7, settings.rate));
  const pitch = Math.min(1.3, Math.max(0.75, settings.pitch));

  void (async () => {
    try {
      await TextToSpeech.stop().catch(() => {
        // Ignore if nothing was playing
      });
      if (sessionId !== playbackSessionId) return;

      callbacks?.onStart?.();
      await TextToSpeech.speak({
        text: cleanText,
        lang: "es-ES",
        rate,
        pitch,
        volume: 1.0,
        category: "playback",
        queueStrategy: QueueStrategy.Flush,
      });

      if (sessionId === playbackSessionId) {
        callbacks?.onEnd?.();
      }
    } catch {
      if (sessionId === playbackSessionId) {
        callbacks?.onBlocked?.();
      }
    }
  })();

  return true;
}

export function speakText(
  text: string,
  settings: VoiceSettings,
  callbacks?: SpeakCallbacks,
  options?: { fromUserGesture?: boolean },
): boolean {
  const cleanText = prepareSpeechText(text);
  if (!cleanText) return false;

  if (isNativePlatform()) {
    return speakTextNative(cleanText, settings, callbacks);
  }

  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }

  const synth = window.speechSynthesis;
  const needsCancelDelay =
    !options?.fromUserGesture && (synth.speaking || synth.pending);

  clearPlaybackTimers();
  playbackSessionId += 1;
  const sessionId = playbackSessionId;

  if (synth.speaking || synth.pending) {
    try {
      synth.cancel();
    } catch {
      // Ignore cancel errors
    }
  }

  const chunks = splitIntoSpeechChunks(cleanText, 190);
  const selectedVoice = resolveBestSpanishVoice(settings.voiceURI);
  let startedAny = false;
  let finished = false;

  const finish = () => {
    if (finished || sessionId !== playbackSessionId) return;
    finished = true;
    clearPlaybackTimers();
    activeUtterance = null;
    callbacks?.onEnd?.();
  };

  const reportBlocked = () => {
    if (finished || startedAny || sessionId !== playbackSessionId) return;
    finished = true;
    clearPlaybackTimers();
    activeUtterance = null;
    callbacks?.onBlocked?.();
  };

  const speakChunk = (index: number) => {
    if (finished || sessionId !== playbackSessionId) return;
    if (index >= chunks.length) {
      finish();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(chunks[index]);
    utterance.lang = selectedVoice?.lang || "es-ES";
    utterance.rate = Math.min(1.4, Math.max(0.7, settings.rate));
    utterance.pitch = Math.min(1.3, Math.max(0.75, settings.pitch));
    utterance.volume = 1;
    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    utterance.onstart = () => {
      if (sessionId !== playbackSessionId) return;
      if (!startedAny) {
        startedAny = true;
        if (startTimerId !== null) {
          window.clearTimeout(startTimerId);
          startTimerId = null;
        }
        callbacks?.onStart?.();
      }
    };

    utterance.onend = () => {
      if (sessionId !== playbackSessionId) return;
      if (index + 1 < chunks.length) {
        speakChunk(index + 1);
      } else {
        finish();
      }
    };

    utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
      if (sessionId !== playbackSessionId) return;
      if (
        !startedAny &&
        (event.error === "not-allowed" || event.error === "synthesis-unavailable")
      ) {
        reportBlocked();
        return;
      }
      if (event.error === "interrupted" || event.error === "canceled") {
        finish();
        return;
      }
      if (index + 1 < chunks.length && startedAny) {
        speakChunk(index + 1);
      } else {
        finish();
      }
    };

    activeUtterance = utterance;

    try {
      if (synth.paused) {
        synth.resume();
      }
      synth.speak(utterance);
    } catch {
      reportBlocked();
    }
  };

  const begin = () => {
    if (sessionId !== playbackSessionId) return;
    speakChunk(0);

    if (!options?.fromUserGesture) {
      startTimerId = window.setTimeout(() => {
        if (
          !startedAny &&
          !finished &&
          sessionId === playbackSessionId &&
          !synth.speaking &&
          !synth.pending
        ) {
          reportBlocked();
        }
      }, 1400);
    }
  };

  if (needsCancelDelay) {
    delayedSpeakTimerId = window.setTimeout(begin, 70);
  } else {
    begin();
  }

  return true;
}

export function stopSpeaking(): void {
  clearPlaybackTimers();
  playbackSessionId += 1;
  activeUtterance = null;

  if (isNativePlatform()) {
    void TextToSpeech.stop().catch(() => {
      // Ignore stop errors
    });
    return;
  }

  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancel errors
  }
}
