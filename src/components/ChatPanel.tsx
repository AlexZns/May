import { FormEvent, KeyboardEvent, useEffect, useRef } from "react";
import {
  ArrowUp,
  BookmarkCheck,
  Mic,
  MicOff,
  RotateCw,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  MEMORY_CATEGORY_LABELS,
  MOOD_CONFIGS,
  STARTER_PROMPTS,
} from "../constants/may";
import { ChatMessage, MemoryProposal, MoodId, OrbState } from "../types/may";
import { MayOrb } from "./MayOrb";

interface ChatPanelProps {
  messages: ChatMessage[];
  inputValue: string;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  onSelectStarter: (text: string) => void;
  orbState: OrbState;
  currentMood: MoodId;
  speakingMessageId: string | null;
  blockedVoiceMessageId: string | null;
  onPlayBlockedReply: () => void;
  onToggleSpeakMessage: (message: ChatMessage) => void;
  onStopSpeaking: () => void;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  isListening: boolean;
  onToggleListening: () => void;
  onCancelListening: () => void;
  micPermissionPromptOpen: boolean;
  isRequestingMic: boolean;
  onConfirmMicPermission: () => void;
  onDismissMicPermission: () => void;
  speechRecognitionAvailable: boolean;
  speechSynthesisAvailable: boolean;
  voiceNotice: string | null;
  onDismissVoiceNotice: () => void;
  onApproveMemory: (messageId: string, proposal: MemoryProposal) => void;
  onDismissMemory: (messageId: string) => void;
  onRetryLast: () => void;
  memoryEnabled: boolean;
  focusSignal: number;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function ChatPanel({
  messages,
  inputValue,
  onInputChange,
  onSubmit,
  onSelectStarter,
  orbState,
  currentMood,
  speakingMessageId,
  blockedVoiceMessageId,
  onPlayBlockedReply,
  onToggleSpeakMessage,
  onStopSpeaking,
  autoSpeak,
  onToggleAutoSpeak,
  isListening,
  onToggleListening,
  onCancelListening,
  micPermissionPromptOpen,
  isRequestingMic,
  onConfirmMicPermission,
  onDismissMicPermission,
  speechRecognitionAvailable,
  speechSynthesisAvailable,
  voiceNotice,
  onDismissVoiceNotice,
  onApproveMemory,
  onDismissMemory,
  onRetryLast,
  memoryEnabled,
  focusSignal,
}: ChatPanelProps) {
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isBusy = orbState === "pensando";

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, isBusy]);

  useEffect(() => {
    if (focusSignal > 0) {
      textareaRef.current?.focus();
    }
  }, [focusSignal]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [inputValue]);

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!inputValue.trim() || isBusy) return;
    onSubmit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (inputValue.trim() && !isBusy) {
        onSubmit();
      }
    }
  };

  const activeMood = MOOD_CONFIGS[currentMood];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Scrollable conversation stream */}
      <div className="may-scroll flex-1 overflow-y-auto px-4 pt-4 pb-6 sm:px-6 lg:px-8">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center py-6 text-center lg:items-start lg:text-left animate-may-in">
            <div className="mb-5 lg:hidden">
              <MayOrb
                mood={currentMood}
                state={orbState}
                size="md"
                onInteract={onToggleListening}
                ariaLabel="Esfera luminosa animada de MAY. Toca para hablar o comenzar."
              />
            </div>
            <h2 className="font-display text-3xl font-medium tracking-tight text-indigo-50 sm:text-4xl [text-wrap:balance]">
              ¿De qué te apetece conversar hoy?
            </h2>
            <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-indigo-100/72">
              Soy MAY, una inteligencia artificial pensada para acompañarte con
              calma, empatía y curiosidad. Solo guardo recuerdos que tú apruebes
              expresamente en este dispositivo.
            </p>

            <div className="mt-8 w-full divide-y divide-indigo-200/10 border-t border-b border-indigo-200/10 text-left">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSelectStarter(prompt)}
                  className="flex w-full min-h-[52px] items-center justify-between gap-4 py-3.5 text-left text-[14.5px] text-indigo-100/85 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
                >
                  <span>{prompt}</span>
                  <ArrowUp
                    className="h-4 w-4 shrink-0 rotate-45 text-violet-300/70"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-6">
            {messages.map((message) => {
              const isUser = message.role === "user";
              const isSpeakingThis = speakingMessageId === message.id;

              return (
                <article
                  key={message.id}
                  className={`animate-may-in flex flex-col ${
                    isUser ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={
                      isUser
                        ? "max-w-[85%] rounded-2xl rounded-tr-sm bg-[#16224a]/90 px-4 py-3 text-[15px] leading-relaxed text-indigo-50 sm:max-w-[78%]"
                        : message.isError
                          ? "max-w-[92%] rounded-2xl border border-rose-400/30 bg-rose-950/30 px-4 py-3 text-[14.5px] leading-relaxed text-rose-100"
                          : "max-w-[94%] text-[15.5px] leading-[1.7] text-indigo-50/95 sm:max-w-[88%]"
                    }
                  >
                    {message.text.split(/\n{2,}/).map((paragraph, index) => (
                      <p
                        key={`${message.id}-p-${index}`}
                        className={index > 0 ? "mt-3" : ""}
                      >
                        {paragraph}
                      </p>
                    ))}
                    {message.isError && (
                      <button
                        type="button"
                        onClick={onRetryLast}
                        className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-300/30 px-3 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-400/15"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reintentar</span>
                      </button>
                    )}
                  </div>

                  {/* Quiet unboxed metadata line */}
                  <div
                    className={`mt-1.5 flex items-center gap-2 text-xs text-indigo-200/48 ${
                      isUser ? "justify-end" : "justify-start"
                    }`}
                  >
                    <span>{isUser ? "Tú" : "MAY · IA"}</span>
                    {!isUser && message.mood && !message.isError && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{MOOD_CONFIGS[message.mood].label}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatTime(message.createdAt)}
                    </span>

                    {!isUser && !message.isError && speechSynthesisAvailable && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onToggleSpeakMessage(message)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-1.5 text-xs text-indigo-200/65 transition-colors hover:text-violet-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
                          aria-label={
                            isSpeakingThis
                              ? "Detener lectura en voz alta"
                              : "Escuchar respuesta de MAY"
                          }
                        >
                          {isSpeakingThis ? (
                            <>
                              <Square className="h-3 w-3 fill-current" />
                              <span>Detener</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" />
                              <span>Escuchar</span>
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </div>

                  {/* Inline explicit memory authorization prompt */}
                  {!isUser && message.memoryProposal && memoryEnabled && (
                    <div className="mt-3 w-full max-w-lg rounded-2xl border border-violet-300/20 bg-[#0d152e]/85 p-4">
                      {message.memoryProposal.status === "pendiente" ? (
                        <>
                          <div className="flex items-center gap-2 text-xs text-violet-200/80">
                            <span>Solicitud de memoria</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {
                                MEMORY_CATEGORY_LABELS[
                                  message.memoryProposal.category
                                ]
                              }
                            </span>
                          </div>
                          <p className="mt-2 text-[14.5px] font-medium text-indigo-50">
                            ¿Quieres que recuerde esto?
                          </p>
                          <p className="mt-1 text-[14px] leading-relaxed text-indigo-100/85">
                            “{message.memoryProposal.fact}”
                          </p>
                          <p className="mt-1.5 text-xs text-indigo-200/55">
                            {message.memoryProposal.reason}
                          </p>
                          <div className="mt-3.5 flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                onApproveMemory(
                                  message.id,
                                  message.memoryProposal!,
                                )
                              }
                              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-violet-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-violet-500 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
                            >
                              Recordar
                            </button>
                            <button
                              type="button"
                              onClick={() => onDismissMemory(message.id)}
                              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-indigo-200/18 px-4 text-xs font-medium text-indigo-100/80 transition-colors hover:border-indigo-200/35 hover:text-white whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
                            >
                              Ahora no
                            </button>
                          </div>
                        </>
                      ) : message.memoryProposal.status === "guardado" ? (
                        <div className="flex items-center gap-2 text-xs text-violet-200/80">
                          <BookmarkCheck
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            Guardado en tu memoria local con tu permiso.
                          </span>
                        </div>
                      ) : (
                        <p className="text-xs text-indigo-200/55">
                          No se guardó este recuerdo.
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}

            {isBusy && (
              <div
                role="status"
                aria-live="polite"
                className="animate-may-in flex flex-col items-start gap-1.5"
              >
                <div className="inline-flex items-center gap-3 rounded-2xl rounded-tl-sm border border-violet-300/15 bg-[#0d152e]/85 px-4 py-3">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="may-typing-dot h-2 w-2 rounded-full bg-violet-300" />
                    <span className="may-typing-dot may-typing-dot-2 h-2 w-2 rounded-full bg-indigo-300" />
                    <span className="may-typing-dot may-typing-dot-3 h-2 w-2 rounded-full bg-purple-300" />
                  </div>
                  <span className="text-sm text-indigo-100/80">
                    MAY está escribiendo
                  </span>
                </div>
                <span className={`text-xs opacity-80 ${activeMood.accentTextClass}`}>
                  Tono {activeMood.label.toLowerCase()}
                </span>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Composer and voice controls anchored cleanly inside main layout */}
      <div className="shrink-0 border-t border-indigo-200/10 bg-[#080d20]/80 px-4 pt-2.5 pb-3 backdrop-blur-md sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl">
          {/* Inline explicit microphone permission request */}
          {micPermissionPromptOpen && (
            <div
              role="dialog"
              aria-label="Permiso para usar el micrófono"
              className="animate-may-in mb-3 rounded-2xl border border-violet-300/25 bg-[#0d152e]/95 p-4"
            >
              <p className="text-sm font-semibold text-indigo-50">
                Permiso para usar el micrófono
              </p>
              <p className="mt-1 text-xs leading-relaxed text-indigo-100/72">
                MAY escuchará tu voz únicamente para convertirla en texto y
                enviarte una respuesta. No se graban ni se almacenan archivos de
                audio.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isRequestingMic}
                  onClick={onConfirmMicPermission}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-60 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isRequestingMic ? "Solicitando…" : "Permitir micrófono"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isRequestingMic}
                  onClick={onDismissMicPermission}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-indigo-200/18 px-4 text-xs font-medium text-indigo-100/80 transition-colors hover:text-white whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Voice control bar: spoken response toggle, stop control, and listening state */}
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {speechSynthesisAvailable && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSpeak}
                  onClick={onToggleAutoSpeak}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                    autoSpeak
                      ? "bg-violet-500/22 text-violet-100 hover:bg-violet-500/30"
                      : "text-indigo-200/60 hover:bg-indigo-200/10 hover:text-indigo-100"
                  }`}
                >
                  {autoSpeak ? (
                    <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{autoSpeak ? "Voz activada" : "Voz desactivada"}</span>
                </button>
              )}

              {speakingMessageId && (
                <button
                  type="button"
                  onClick={onStopSpeaking}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-violet-300/30 bg-violet-950/50 px-3 text-xs font-medium text-violet-100 transition-colors hover:bg-violet-900/60 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
                >
                  <Square className="h-3 w-3 fill-current shrink-0" aria-hidden="true" />
                  <span>Detener voz</span>
                </button>
              )}

              {!speakingMessageId && blockedVoiceMessageId && (
                <button
                  type="button"
                  onClick={onPlayBlockedReply}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-violet-600/90 px-3 text-xs font-semibold text-white transition-colors hover:bg-violet-500 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
                >
                  <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Reproducir respuesta</span>
                </button>
              )}
            </div>

            {isListening && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-violet-200/90 whitespace-nowrap">
                  Escuchando…
                </span>
                <button
                  type="button"
                  onClick={onToggleListening}
                  className="inline-flex min-h-[34px] items-center rounded-lg bg-violet-600/90 px-2.5 text-xs font-medium text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
                >
                  Enviar
                </button>
                <button
                  type="button"
                  onClick={onCancelListening}
                  className="inline-flex min-h-[34px] items-center rounded-lg border border-indigo-200/15 px-2.5 text-xs text-indigo-200/80 hover:text-white whitespace-nowrap shrink-0"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>

          {voiceNotice && (
            <div className="mb-2 flex items-center justify-between gap-3 text-xs text-indigo-100/80">
              <span>{voiceNotice}</span>
              <button
                type="button"
                onClick={onDismissVoiceNotice}
                aria-label="Cerrar aviso"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-indigo-200/60 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={handleFormSubmit}
            className={`flex items-end gap-2 rounded-2xl border bg-[#0d152e]/90 p-2 transition-colors ${
              isListening
                ? "border-violet-400/65"
                : "border-indigo-200/15 focus-within:border-violet-400/50"
            }`}
          >
            <button
              type="button"
              onClick={onToggleListening}
              disabled={isBusy}
              aria-label={
                isListening
                  ? "Finalizar y enviar mensaje de voz"
                  : "Hablar con MAY mediante el micrófono"
              }
              title={
                speechRecognitionAvailable
                  ? isListening
                    ? "Finalizar y enviar"
                    : "Hablar con el micrófono"
                  : "Reconocimiento de voz no disponible en este navegador"
              }
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 disabled:opacity-40 disabled:cursor-not-allowed ${
                isListening
                  ? "bg-violet-600 text-white hover:bg-violet-500"
                  : "border border-indigo-200/15 text-indigo-100/80 hover:border-violet-300/40 hover:bg-violet-500/15 hover:text-white"
              }`}
            >
              {isListening ? (
                <MicOff className="h-5 w-5" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </button>

            <textarea
              ref={textareaRef}
              value={inputValue}
              onChange={(event) => onInputChange(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder={
                isListening
                  ? "Habla ahora, tu mensaje se enviará al terminar…"
                  : "Escribe o usa el micrófono…"
              }
              aria-label="Mensaje para MAY"
              className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent py-2.5 text-[15px] leading-snug text-indigo-50 placeholder:text-indigo-200/40 focus:outline-none"
            />

            <button
              type="submit"
              disabled={!inputValue.trim() || isBusy}
              aria-label="Enviar mensaje"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white transition-colors hover:bg-violet-500 disabled:bg-indigo-200/10 disabled:text-indigo-200/35 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
          </form>

          <p className="mt-2 text-center text-[11.5px] text-indigo-200/45">
            MAY es una inteligencia artificial · Sin grabaciones de audio ·
            Recuerdos solo con tu permiso.
          </p>
        </div>
      </div>
    </div>
  );
}
