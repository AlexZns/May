import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, MessageCircle, ShieldCheck, SquarePen } from "lucide-react";
import { ChatPanel } from "./components/ChatPanel";
import { MayOrb } from "./components/MayOrb";
import { MemoryView } from "./components/MemoryView";
import { PrivacyView } from "./components/PrivacyView";
import {
  MOOD_CONFIGS,
  ORB_STATE_LABELS,
  TONE_OPTIONS,
} from "./constants/may";
import { sendMessageToMay } from "./services/chatService";
import { isNativeMobile } from "./services/nativeService";
import {
  clearLocalState,
  createEmptySnapshot,
  exportSnapshotAsJson,
  hydrateNativeState,
  loadLocalState,
  saveLocalState,
} from "./services/storageService";
import {
  abortVoiceListening,
  getMicrophonePermissionState,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  requestExplicitMicrophonePermission,
  speakText,
  startVoiceListening,
  stopSpeaking,
  stopVoiceListening,
  unlockSpeechSynthesis,
} from "./services/voiceService";
import {
  AppView,
  ChatMessage,
  MayStateSnapshot,
  MemoryCategory,
  MemoryProposal,
  MoodId,
  OrbState,
  TonePreference,
  VoiceSettings,
} from "./types/may";

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [snapshot, setSnapshot] = useState<MayStateSnapshot>(() =>
    loadLocalState(),
  );
  const [activeView, setActiveView] = useState<AppView>("chat");
  const [inputValue, setInputValue] = useState("");
  const [orbState, setOrbState] = useState<OrbState>("reposo");
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(
    null,
  );
  const [blockedVoiceMessageId, setBlockedVoiceMessageId] = useState<
    string | null
  >(null);
  const [isListening, setIsListening] = useState(false);
  const [micPermissionPromptOpen, setMicPermissionPromptOpen] = useState(false);
  const [isRequestingMic, setIsRequestingMic] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  const draftBeforeListeningRef = useRef("");
  const latestVoiceTextRef = useRef("");
  const shouldAutoSendVoiceRef = useRef(true);
  const voiceSettingsRef = useRef<VoiceSettings>(snapshot.voiceSettings);
  const submitMessageRef = useRef<(rawText?: string) => Promise<void>>(
    async () => {},
  );
  const abortControllerRef = useRef<AbortController | null>(null);

  const speechRecognitionAvailable = useMemo(
    () => isSpeechRecognitionSupported(),
    [],
  );
  const speechSynthesisAvailable = useMemo(
    () => isSpeechSynthesisSupported(),
    [],
  );

  const hasHydratedRef = useRef(false);

  useEffect(() => {
    let active = true;
    void hydrateNativeState().then((nativeSnapshot) => {
      if (!active) return;
      hasHydratedRef.current = true;
      if (nativeSnapshot) {
        voiceSettingsRef.current = nativeSnapshot.voiceSettings;
        setSnapshot(nativeSnapshot);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    voiceSettingsRef.current = snapshot.voiceSettings;
    if (isNativeMobile() && !hasHydratedRef.current) return;
    saveLocalState(snapshot);
  }, [snapshot]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortVoiceListening();
      stopSpeaking();
    };
  }, []);

  const displayedMood: MoodId =
    snapshot.tonePreference === "auto"
      ? snapshot.currentMood
      : snapshot.tonePreference;

  const activeMoodConfig = MOOD_CONFIGS[displayedMood];

  const handleToneChange = (nextTone: TonePreference) => {
    setSnapshot((prev) => ({
      ...prev,
      tonePreference: nextTone,
      currentMood: nextTone === "auto" ? prev.currentMood : nextTone,
      moodReason:
        nextTone === "auto"
          ? "Adaptación automática al tono de la charla"
          : MOOD_CONFIGS[nextTone].description,
    }));
  };

  const submitMessage = useCallback(
    async (rawText?: string) => {
      const text = (rawText ?? inputValue).trim();
      if (!text || orbState === "pensando") return;

      if (isListening) {
        shouldAutoSendVoiceRef.current = false;
        abortVoiceListening();
        setIsListening(false);
      }

      latestVoiceTextRef.current = "";
      if (speakingMessageId) {
        stopSpeaking();
      }
      setSpeakingMessageId(null);
      setBlockedVoiceMessageId(null);
      setVoiceNotice(null);

      // Unlock speech synthesis synchronously during the user interaction (required on iOS Safari)
      if (voiceSettingsRef.current.autoSpeak && speechSynthesisAvailable) {
        unlockSpeechSynthesis();
      }

      const userMessage: ChatMessage = {
        id: makeId("usr"),
        role: "user",
        text,
        createdAt: new Date().toISOString(),
      };

      const historySnapshot = snapshot.messages;
      setInputValue("");
      setActiveView("chat");
      setOrbState("pensando");
      setSnapshot((prev) => ({
        ...prev,
        messages: [...prev.messages, userMessage],
      }));

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const result = await sendMessageToMay({
          message: text,
          history: historySnapshot,
          memories: snapshot.memories,
          memoryEnabled: snapshot.memoryEnabled,
          tonePreference: snapshot.tonePreference,
          previousMood: displayedMood,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        const proposal: MemoryProposal | undefined =
          result.memoryCandidate && snapshot.memoryEnabled
            ? {
                id: makeId("prop"),
                category: result.memoryCandidate.category,
                fact: result.memoryCandidate.fact,
                reason: result.memoryCandidate.reason,
                status: "pendiente",
              }
            : undefined;

        const assistantMessage: ChatMessage = {
          id: makeId("may"),
          role: "assistant",
          text: result.reply,
          createdAt: new Date().toISOString(),
          mood: result.detectedMood,
          moodReason: result.moodReason,
          memoryProposal: proposal,
        };

        setSnapshot((prev) => ({
          ...prev,
          messages: [...prev.messages, assistantMessage],
          currentMood:
            prev.tonePreference === "auto"
              ? result.detectedMood
              : prev.tonePreference,
          moodReason: result.moodReason,
        }));

        const liveVoiceSettings = voiceSettingsRef.current;
        if (liveVoiceSettings.autoSpeak && speechSynthesisAvailable) {
          setSpeakingMessageId(assistantMessage.id);
          setOrbState("respondiendo");
          const queued = speakText(
            result.reply,
            liveVoiceSettings,
            {
              onStart: () => {
                setBlockedVoiceMessageId(null);
                setSpeakingMessageId(assistantMessage.id);
                setOrbState("respondiendo");
              },
              onEnd: () => {
                setSpeakingMessageId(null);
                setOrbState("reposo");
              },
              onBlocked: () => {
                setSpeakingMessageId(null);
                setOrbState("reposo");
                setBlockedVoiceMessageId(assistantMessage.id);
                setVoiceNotice(
                  "Safari en iPhone bloqueó la reproducción automática. Pulsa «Reproducir respuesta» para escucharla.",
                );
              },
            },
            { fromUserGesture: false },
          );
          if (!queued) {
            setSpeakingMessageId(null);
            setOrbState("reposo");
          }
        } else {
          setOrbState("reposo");
        }
      } catch (error) {
        if (
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }

        const messageText =
          error instanceof Error
            ? error.message
            : "Hubo un inconveniente al responder. Por favor inténtalo de nuevo.";

        const errorMessage: ChatMessage = {
          id: makeId("err"),
          role: "assistant",
          text: messageText,
          createdAt: new Date().toISOString(),
          isError: true,
        };

        setSnapshot((prev) => ({
          ...prev,
          messages: [...prev.messages, errorMessage],
        }));
        setOrbState("reposo");
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [
      displayedMood,
      inputValue,
      isListening,
      orbState,
      speakingMessageId,
      snapshot.memories,
      snapshot.memoryEnabled,
      snapshot.messages,
      snapshot.tonePreference,
      speechSynthesisAvailable,
    ],
  );

  useEffect(() => {
    submitMessageRef.current = submitMessage;
  }, [submitMessage]);

  const handleRetryLast = useCallback(() => {
    const lastUser = [...snapshot.messages]
      .reverse()
      .find((msg) => msg.role === "user");
    if (!lastUser) return;
    setSnapshot((prev) => ({
      ...prev,
      messages: prev.messages.filter(
        (msg, idx) =>
          !(idx === prev.messages.length - 1 && msg.isError) &&
          msg.id !== lastUser.id,
      ),
    }));
    submitMessage(lastUser.text);
  }, [snapshot.messages, submitMessage]);

  const handleStopSpeaking = useCallback(() => {
    stopSpeaking();
    setSpeakingMessageId(null);
    setBlockedVoiceMessageId(null);
    setOrbState((prev) => (prev === "respondiendo" ? "reposo" : prev));
  }, []);

  const handleToggleAutoSpeak = useCallback(() => {
    if (!speechSynthesisAvailable) {
      setVoiceNotice(
        "Las respuestas habladas no están disponibles en este navegador.",
      );
      return;
    }
    const nextAutoSpeak = !voiceSettingsRef.current.autoSpeak;
    if (nextAutoSpeak) {
      unlockSpeechSynthesis();
      setVoiceNotice(null);
    } else {
      stopSpeaking();
      setSpeakingMessageId(null);
      setBlockedVoiceMessageId(null);
      setOrbState((cur) => (cur === "respondiendo" ? "reposo" : cur));
    }
    setSnapshot((prev) => ({
      ...prev,
      voiceSettings: {
        ...prev.voiceSettings,
        autoSpeak: nextAutoSpeak,
      },
    }));
  }, [speechSynthesisAvailable]);

  const beginListeningSession = useCallback(() => {
    stopSpeaking();
    unlockSpeechSynthesis();
    setSpeakingMessageId(null);
    setBlockedVoiceMessageId(null);
    setVoiceNotice(null);
    draftBeforeListeningRef.current = inputValue.trim();
    latestVoiceTextRef.current = "";
    shouldAutoSendVoiceRef.current = true;

    const started = startVoiceListening({
      onTranscript: (transcript) => {
        const prefix = draftBeforeListeningRef.current;
        const combined = prefix ? `${prefix} ${transcript}` : transcript;
        latestVoiceTextRef.current = combined.trim();
        setInputValue(combined);
      },
      onEnd: () => {
        setIsListening(false);
        const recognized = latestVoiceTextRef.current.trim();
        const shouldSend = shouldAutoSendVoiceRef.current;
        latestVoiceTextRef.current = "";
        shouldAutoSendVoiceRef.current = false;

        if (shouldSend && recognized) {
          void submitMessageRef.current(recognized);
        } else {
          setOrbState((prev) => (prev === "escuchando" ? "reposo" : prev));
        }
      },
      onError: (notice) => {
        shouldAutoSendVoiceRef.current = false;
        latestVoiceTextRef.current = "";
        setVoiceNotice(notice);
        setIsListening(false);
        setOrbState("reposo");
      },
    });

    if (started) {
      setIsListening(true);
      setOrbState("escuchando");
    }
  }, [inputValue]);

  const handleCancelListening = useCallback(() => {
    shouldAutoSendVoiceRef.current = false;
    latestVoiceTextRef.current = "";
    abortVoiceListening();
    setIsListening(false);
    setInputValue(draftBeforeListeningRef.current);
    setOrbState("reposo");
  }, []);

  const handleToggleListening = async () => {
    setVoiceNotice(null);

    if (speakingMessageId) {
      handleStopSpeaking();
      return;
    }

    if (isListening) {
      shouldAutoSendVoiceRef.current = true;
      stopVoiceListening();
      return;
    }

    if (!speechRecognitionAvailable) {
      setVoiceNotice(
        "El reconocimiento de voz no está disponible en este navegador. Puedes escribir con normalidad.",
      );
      return;
    }

    const permissionState = await getMicrophonePermissionState();
    if (permissionState === "granted") {
      beginListeningSession();
      return;
    }
    if (permissionState === "denied") {
      setVoiceNotice(
        "El micrófono está bloqueado en tu navegador. Activa el permiso en la configuración del sitio para hablar con MAY.",
      );
      return;
    }

    setMicPermissionPromptOpen(true);
  };

  const handleConfirmMicPermission = async () => {
    setIsRequestingMic(true);
    setVoiceNotice(null);
    const result = await requestExplicitMicrophonePermission();
    setIsRequestingMic(false);
    setMicPermissionPromptOpen(false);

    if (!result.granted) {
      if (result.message) setVoiceNotice(result.message);
      return;
    }

    beginListeningSession();
  };

  const handleDismissMicPermission = () => {
    setMicPermissionPromptOpen(false);
  };

  const handleToggleSpeakMessage = (message: ChatMessage) => {
    if (speakingMessageId === message.id) {
      handleStopSpeaking();
      return;
    }

    unlockSpeechSynthesis();
    setBlockedVoiceMessageId(null);
    setVoiceNotice(null);
    setSpeakingMessageId(message.id);
    setOrbState("respondiendo");

    const ok = speakText(
      message.text,
      voiceSettingsRef.current,
      {
        onStart: () => {
          setSpeakingMessageId(message.id);
          setOrbState("respondiendo");
        },
        onEnd: () => {
          setSpeakingMessageId(null);
          setOrbState("reposo");
        },
        onBlocked: () => {
          setSpeakingMessageId(null);
          setOrbState("reposo");
          setVoiceNotice(
            "No fue posible reproducir el audio en este dispositivo. Revisa el modo silencio o el volumen.",
          );
        },
      },
      { fromUserGesture: true },
    );

    if (!ok) {
      setSpeakingMessageId(null);
      setOrbState("reposo");
      setVoiceNotice(
        "La lectura en voz alta no está disponible en este dispositivo.",
      );
    }
  };

  const handlePlayBlockedReply = () => {
    if (!blockedVoiceMessageId) return;
    const target = snapshot.messages.find(
      (msg) => msg.id === blockedVoiceMessageId,
    );
    if (!target) {
      setBlockedVoiceMessageId(null);
      return;
    }
    handleToggleSpeakMessage(target);
  };

  const handleApproveMemory = (messageId: string, proposal: MemoryProposal) => {
    const now = new Date().toISOString();
    setSnapshot((prev) => {
      const exists = prev.memories.some(
        (m) => m.fact.toLowerCase() === proposal.fact.toLowerCase(),
      );
      const nextMemories = exists
        ? prev.memories
        : [
            {
              id: makeId("mem"),
              category: proposal.category,
              fact: proposal.fact,
              createdAt: now,
              updatedAt: now,
            },
            ...prev.memories,
          ];

      return {
        ...prev,
        memories: nextMemories,
        messages: prev.messages.map((msg) =>
          msg.id === messageId && msg.memoryProposal
            ? {
                ...msg,
                memoryProposal: { ...msg.memoryProposal, status: "guardado" },
              }
            : msg,
        ),
      };
    });
  };

  const handleDismissMemory = (messageId: string) => {
    setSnapshot((prev) => ({
      ...prev,
      messages: prev.messages.map((msg) =>
        msg.id === messageId && msg.memoryProposal
          ? {
              ...msg,
              memoryProposal: { ...msg.memoryProposal, status: "descartado" },
            }
          : msg,
      ),
    }));
  };

  const handleAddMemory = (category: MemoryCategory, fact: string) => {
    const now = new Date().toISOString();
    setSnapshot((prev) => ({
      ...prev,
      memories: [
        {
          id: makeId("mem"),
          category,
          fact,
          createdAt: now,
          updatedAt: now,
        },
        ...prev.memories,
      ],
    }));
  };

  const handleUpdateMemory = (
    id: string,
    category: MemoryCategory,
    fact: string,
  ) => {
    const now = new Date().toISOString();
    setSnapshot((prev) => ({
      ...prev,
      memories: prev.memories.map((item) =>
        item.id === id ? { ...item, category, fact, updatedAt: now } : item,
      ),
    }));
  };

  const handleDeleteMemory = (id: string) => {
    setSnapshot((prev) => ({
      ...prev,
      memories: prev.memories.filter((item) => item.id !== id),
    }));
  };

  const handleClearAllMemories = () => {
    setSnapshot((prev) => ({ ...prev, memories: [] }));
  };

  const handleToggleMemoryEnabled = () => {
    setSnapshot((prev) => ({ ...prev, memoryEnabled: !prev.memoryEnabled }));
  };

  const handleUpdateVoiceSettings = (next: VoiceSettings) => {
    setSnapshot((prev) => ({ ...prev, voiceSettings: next }));
  };

  const handleNewChat = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    shouldAutoSendVoiceRef.current = false;
    latestVoiceTextRef.current = "";
    abortVoiceListening();
    stopSpeaking();
    setIsListening(false);
    setMicPermissionPromptOpen(false);
    setSpeakingMessageId(null);
    setBlockedVoiceMessageId(null);
    setOrbState("reposo");
    setVoiceNotice(null);
    setInputValue("");
    setActiveView("chat");
    setFocusSignal((prev) => prev + 1);
    setSnapshot((prev) => ({
      ...prev,
      messages: [],
      currentMood: prev.tonePreference === "auto" ? "sereno" : prev.tonePreference,
      moodReason: "Lista para conversar a tu ritmo",
    }));
  };

  const handleResetAllData = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    shouldAutoSendVoiceRef.current = false;
    latestVoiceTextRef.current = "";
    abortVoiceListening();
    stopSpeaking();
    clearLocalState();
    setIsListening(false);
    setMicPermissionPromptOpen(false);
    setSpeakingMessageId(null);
    setBlockedVoiceMessageId(null);
    setOrbState("reposo");
    setVoiceNotice(null);
    setInputValue("");
    setActiveView("chat");
    setFocusSignal((prev) => prev + 1);
    setSnapshot(createEmptySnapshot());
  };

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden">
      {/* Top Bar: clean 3-zone contract */}
      <header className="pt-safe flex h-14 shrink-0 items-center justify-between gap-8 border-b border-indigo-200/10 bg-[#060A18]/85 px-4 backdrop-blur-md sm:px-6 lg:h-16 lg:px-10">
        <button
          type="button"
          onClick={() => setActiveView("chat")}
          className="font-display text-2xl font-semibold tracking-[0.14em] text-white whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 rounded"
        >
          MAY
        </button>

        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-8 text-sm font-medium text-indigo-200/68"
        >
          <button
            type="button"
            onClick={() => setActiveView("chat")}
            className={`relative py-1 transition-colors whitespace-nowrap shrink-0 hover:text-white ${
              activeView === "chat" ? "text-white" : ""
            }`}
          >
            Conversar
            {activeView === "chat" && (
              <span className="absolute right-0 -bottom-0.5 left-0 h-[1.5px] bg-violet-400" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveView("memoria")}
            className={`relative py-1 transition-colors whitespace-nowrap shrink-0 hover:text-white ${
              activeView === "memoria" ? "text-white" : ""
            }`}
          >
            Memoria
            {activeView === "memoria" && (
              <span className="absolute right-0 -bottom-0.5 left-0 h-[1.5px] bg-violet-400" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveView("privacidad")}
            className={`relative py-1 transition-colors whitespace-nowrap shrink-0 hover:text-white ${
              activeView === "privacidad" ? "text-white" : ""
            }`}
          >
            Privacidad
            {activeView === "privacidad" && (
              <span className="absolute right-0 -bottom-0.5 left-0 h-[1.5px] bg-violet-400" />
            )}
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleNewChat}
            aria-label="Iniciar una nueva conversación"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-indigo-200/20 px-3 text-xs font-medium text-indigo-100 transition-colors hover:border-violet-300/45 hover:text-white whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 sm:px-3.5"
          >
            <SquarePen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Nueva</span>
            <span className="hidden sm:inline">Nueva conversación</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Desktop Sanctuary Column with Luminous Orb */}
        <aside className="hidden lg:flex lg:w-[40%] xl:w-[38%] shrink-0 flex-col items-center justify-center border-r border-indigo-200/10 px-8 py-8">
          <div className="flex w-full max-w-sm flex-col items-center text-center">
            <MayOrb
              mood={displayedMood}
              state={orbState}
              size="lg"
              onInteract={() => {
                if (activeView === "chat") {
                  handleToggleListening();
                } else {
                  setActiveView("chat");
                }
              }}
              ariaLabel="Esfera luminosa de MAY. Pulsa para dictar voz o volver al chat."
            />

            <p className="mt-5 font-display text-2xl font-medium text-indigo-50">
              {activeMoodConfig.label}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-indigo-100/65">
              {orbState === "reposo"
                ? snapshot.moodReason || activeMoodConfig.whisper
                : ORB_STATE_LABELS[orbState]}
            </p>

            {/* Quiet tone adaptation controls */}
            <div className="mt-8 w-full border-t border-indigo-200/10 pt-6">
              <p className="text-xs text-indigo-200/50">Tono de la charla</p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                {TONE_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleToneChange(option.id)}
                    className={`min-h-[34px] rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      snapshot.tonePreference === option.id
                        ? "bg-violet-500/25 text-violet-100"
                        : "text-indigo-200/55 hover:bg-indigo-200/8 hover:text-indigo-100"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-7 text-xs text-indigo-200/42">
              <span>Inteligencia artificial</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="tabular-nums">
                {snapshot.memories.length} recuerdos locales
              </span>
            </p>
          </div>
        </aside>

        {/* Active workspace column */}
        <section className="flex min-h-0 flex-1 flex-col">
          {/* Compact mobile luminous orb strip inside active chat view */}
          {activeView === "chat" && snapshot.messages.length > 0 && (
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-indigo-200/10 bg-[#080d20]/55 px-4 py-2 lg:hidden">
              <div className="flex items-center gap-3 min-w-0">
                <div className="-my-3 -ml-2">
                  <MayOrb
                    mood={displayedMood}
                    state={orbState}
                    size="sm"
                    onInteract={handleToggleListening}
                    ariaLabel="Esfera luminosa de MAY. Toca para hablar o pausar voz."
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-indigo-50 truncate">
                    {activeMoodConfig.label}
                    <span className="mx-1.5 font-normal text-indigo-200/40">
                      ·
                    </span>
                    <span className="font-normal text-indigo-200/65">
                      {ORB_STATE_LABELS[orbState]}
                    </span>
                  </p>
                  <p className="truncate text-xs text-indigo-200/55">
                    {snapshot.moodReason || activeMoodConfig.whisper}
                  </p>
                </div>
              </div>
              <select
                value={snapshot.tonePreference}
                onChange={(event) =>
                  handleToneChange(event.target.value as TonePreference)
                }
                aria-label="Seleccionar tono de conversación"
                className="min-h-[38px] shrink-0 rounded-lg border border-indigo-200/15 bg-[#0d152e] px-2.5 text-xs text-indigo-100 focus:border-violet-400/60 focus:outline-none"
              >
                {TONE_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="min-h-0 flex-1">
            {activeView === "chat" && (
              <ChatPanel
                messages={snapshot.messages}
                inputValue={inputValue}
                onInputChange={setInputValue}
                onSubmit={() => submitMessage()}
                onSelectStarter={(prompt) => submitMessage(prompt)}
                orbState={orbState}
                currentMood={displayedMood}
                speakingMessageId={speakingMessageId}
                blockedVoiceMessageId={blockedVoiceMessageId}
                onPlayBlockedReply={handlePlayBlockedReply}
                onToggleSpeakMessage={handleToggleSpeakMessage}
                onStopSpeaking={handleStopSpeaking}
                autoSpeak={snapshot.voiceSettings.autoSpeak}
                onToggleAutoSpeak={handleToggleAutoSpeak}
                isListening={isListening}
                onToggleListening={() => {
                  void handleToggleListening();
                }}
                onCancelListening={handleCancelListening}
                micPermissionPromptOpen={micPermissionPromptOpen}
                isRequestingMic={isRequestingMic}
                onConfirmMicPermission={() => {
                  void handleConfirmMicPermission();
                }}
                onDismissMicPermission={handleDismissMicPermission}
                speechRecognitionAvailable={speechRecognitionAvailable}
                speechSynthesisAvailable={speechSynthesisAvailable}
                voiceNotice={voiceNotice}
                onDismissVoiceNotice={() => setVoiceNotice(null)}
                onApproveMemory={handleApproveMemory}
                onDismissMemory={handleDismissMemory}
                onRetryLast={handleRetryLast}
                memoryEnabled={snapshot.memoryEnabled}
                focusSignal={focusSignal}
              />
            )}

            {activeView === "memoria" && (
              <MemoryView
                memories={snapshot.memories}
                memoryEnabled={snapshot.memoryEnabled}
                onToggleMemoryEnabled={handleToggleMemoryEnabled}
                onAddMemory={handleAddMemory}
                onUpdateMemory={handleUpdateMemory}
                onDeleteMemory={handleDeleteMemory}
                onClearAllMemories={handleClearAllMemories}
              />
            )}

            {activeView === "privacidad" && (
              <PrivacyView
                messageCount={snapshot.messages.length}
                memoryCount={snapshot.memories.length}
                memoryEnabled={snapshot.memoryEnabled}
                voiceSettings={snapshot.voiceSettings}
                onUpdateVoiceSettings={handleUpdateVoiceSettings}
                onExportData={() => {
                  void exportSnapshotAsJson(snapshot);
                }}
                onClearChat={handleNewChat}
                onResetAllData={handleResetAllData}
              />
            )}
          </div>
        </section>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Navegación móvil"
        className="pb-safe grid h-16 shrink-0 grid-cols-3 items-center border-t border-indigo-200/12 bg-[#080d20]/95 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => setActiveView("chat")}
          className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-1 transition-colors ${
            activeView === "chat"
              ? "text-violet-300"
              : "text-indigo-200/55 hover:text-indigo-100"
          }`}
        >
          <MessageCircle className="h-5 w-5" />
          <span className="text-[11px] font-medium">Conversar</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView("memoria")}
          className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-1 transition-colors ${
            activeView === "memoria"
              ? "text-violet-300"
              : "text-indigo-200/55 hover:text-indigo-100"
          }`}
        >
          <Bookmark className="h-5 w-5" />
          <span className="text-[11px] font-medium">Memoria</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView("privacidad")}
          className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-1 transition-colors ${
            activeView === "privacidad"
              ? "text-violet-300"
              : "text-indigo-200/55 hover:text-indigo-100"
          }`}
        >
          <ShieldCheck className="h-5 w-5" />
          <span className="text-[11px] font-medium">Privacidad</span>
        </button>
      </nav>
    </div>
  );
}
