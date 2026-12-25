import { useEffect, useState } from "react";
import { Download, RotateCcw, Volume2 } from "lucide-react";
import { VoiceSettings } from "../types/may";
import {
  getSpanishVoices,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
} from "../services/voiceService";

interface PrivacyViewProps {
  messageCount: number;
  memoryCount: number;
  memoryEnabled: boolean;
  voiceSettings: VoiceSettings;
  onUpdateVoiceSettings: (next: VoiceSettings) => void;
  onExportData: () => void;
  onClearChat: () => void;
  onResetAllData: () => void;
}

export function PrivacyView({
  messageCount,
  memoryCount,
  memoryEnabled,
  voiceSettings,
  onUpdateVoiceSettings,
  onExportData,
  onClearChat,
  onResetAllData,
}: PrivacyViewProps) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmChatClear, setConfirmChatClear] = useState(false);
  const [testingVoice, setTestingVoice] = useState(false);

  const canListen = isSpeechRecognitionSupported();
  const canSpeak = isSpeechSynthesisSupported();

  useEffect(() => {
    if (!canSpeak) return;
    const syncVoices = () => setVoices(getSpanishVoices());
    syncVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", syncVoices);
    };
  }, [canSpeak]);

  const handleTestVoice = () => {
    if (testingVoice) {
      stopSpeaking();
      setTestingVoice(false);
      return;
    }
    const ok = speakText(
      "Hola, soy MAY, tu compañera de conversación con inteligencia artificial. Estoy lista para escucharte a tu ritmo.",
      voiceSettings,
      {
        onStart: () => setTestingVoice(true),
        onEnd: () => setTestingVoice(false),
      },
    );
    if (!ok) setTestingVoice(false);
  };

  return (
    <div className="may-scroll h-full overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl pb-12">
        <header className="border-b border-indigo-200/12 pb-6">
          <h2 className="font-display text-3xl font-medium text-indigo-50">
            Privacidad, voz e identidad
          </h2>
          <p className="mt-2 text-[14.5px] leading-relaxed text-indigo-100/72">
            Transparencia total sobre qué es MAY, cómo se protegen tus
            conversaciones y cómo preparar el uso por voz en tu dispositivo.
          </p>
        </header>

        {/* Clear AI identity statement */}
        <section className="border-b border-indigo-200/12 py-6">
          <h3 className="text-base font-semibold text-indigo-50">
            MAY es una inteligencia artificial
          </h3>
          <p className="mt-2 text-[14.5px] leading-relaxed text-indigo-100/75">
            Aunque MAY conversa con calidez, humor, calma y empatía, no es una
            persona humana ni posee conciencia o sentimientos propios. Su
            objetivo es ser un espacio de compañía conversacional honesto y
            útil; no sustituye vínculos humanos ni orientación médica, legal o
            psicológica profesional.
          </p>
        </section>

        {/* Local privacy facts */}
        <section className="border-b border-indigo-200/12 py-6">
          <h3 className="text-base font-semibold text-indigo-50">
            Cómo se protege tu privacidad
          </h3>
          <ul className="mt-3 space-y-2.5 text-[14px] leading-relaxed text-indigo-100/75">
            <li>
              Las conversaciones y recuerdos autorizados se guardan únicamente
              en la memoria local de este navegador.
            </li>
            <li>
              Cada mensaje enviado para generar respuesta se procesa de forma
              efímera, sin retención de historial en el servidor de la
              aplicación.
            </li>
            <li>
              Nada se memoriza de forma automática: siempre verás una solicitud
              para aprobar o rechazar cada recuerdo.
            </li>
            <li>
              El micrófono solo se activa cuando das tu permiso explícito y no
              se almacenan grabaciones de voz en la aplicación.
            </li>
            <li>
              Evita compartir contraseñas, documentos oficiales, datos bancarios
              o información médica confidencial.
            </li>
          </ul>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-indigo-200/58">
            <span className="tabular-nums">
              {messageCount} mensajes locales
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {memoryCount} recuerdos autorizados
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Memoria {memoryEnabled ? "activa" : "en pausa"}
            </span>
          </div>
        </section>

        {/* Voice readiness section */}
        <section className="border-b border-indigo-200/12 py-6">
          <h3 className="text-base font-semibold text-indigo-50">
            Voz y respuestas habladas
          </h3>
          <p className="mt-2 text-[14px] leading-relaxed text-indigo-100/72">
            MAY está preparada para conversar con reconocimiento de voz y
            lectura hablada directamente desde tu navegador. Esta capa es
            modular para poder conectar motores de voz más avanzados en el
            futuro.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-indigo-200/60">
            <span>
              Dictado: {canListen ? "disponible en este dispositivo" : "no compatible en este navegador"}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Voz hablada: {canSpeak ? "disponible en este dispositivo" : "no compatible en este navegador"}
            </span>
          </div>

          <div className="mt-5 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-indigo-50">
                  Leer respuestas automáticamente
                </p>
                <p className="text-xs text-indigo-200/55">
                  Reproduce cada nueva respuesta de MAY en voz alta.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={voiceSettings.autoSpeak}
                disabled={!canSpeak}
                onClick={() =>
                  onUpdateVoiceSettings({
                    ...voiceSettings,
                    autoSpeak: !voiceSettings.autoSpeak,
                  })
                }
                className={`min-h-[40px] rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                  voiceSettings.autoSpeak
                    ? "bg-violet-600 text-white hover:bg-violet-500"
                    : "border border-indigo-200/20 text-indigo-200/80 hover:text-white"
                }`}
              >
                {voiceSettings.autoSpeak ? "Activado" : "Desactivado"}
              </button>
            </div>

            {canSpeak && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs text-indigo-200/65">
                    Voz del dispositivo
                  </span>
                  <select
                    value={voiceSettings.voiceURI}
                    onChange={(event) =>
                      onUpdateVoiceSettings({
                        ...voiceSettings,
                        voiceURI: event.target.value,
                      })
                    }
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-indigo-200/15 bg-[#0d152e] px-3 text-sm text-indigo-100 focus:border-violet-400/60 focus:outline-none"
                  >
                    <option value="">Automática en español</option>
                    {voices.map((voice) => (
                      <option key={voice.voiceURI} value={voice.voiceURI}>
                        {voice.name} ({voice.lang})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <div className="flex items-center justify-between text-xs text-indigo-200/65">
                    <span>Velocidad de habla</span>
                    <span className="tabular-nums">
                      {voiceSettings.rate.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.75"
                    max="1.25"
                    step="0.05"
                    value={voiceSettings.rate}
                    onChange={(event) =>
                      onUpdateVoiceSettings({
                        ...voiceSettings,
                        rate: Number(event.target.value),
                      })
                    }
                    className="mt-3 w-full accent-violet-500"
                  />
                </label>
              </div>
            )}

            {canSpeak && (
              <button
                type="button"
                onClick={handleTestVoice}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-indigo-200/20 px-4 text-xs font-medium text-indigo-100 transition-colors hover:border-violet-300/45 hover:text-white"
              >
                <Volume2 className="h-4 w-4" />
                <span>{testingVoice ? "Detener prueba" : "Probar voz de MAY"}</span>
              </button>
            )}
          </div>
        </section>

        {/* Data ownership actions */}
        <section className="py-6">
          <h3 className="text-base font-semibold text-indigo-50">
            Control de tus datos
          </h3>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExportData}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-indigo-200/20 px-4 text-sm font-medium text-indigo-100 transition-colors hover:border-violet-300/45 hover:text-white"
            >
              <Download className="h-4 w-4" />
              <span>Exportar mis datos</span>
            </button>

            {!confirmChatClear ? (
              <button
                type="button"
                onClick={() => setConfirmChatClear(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-indigo-200/15 px-4 text-sm font-medium text-indigo-200/80 transition-colors hover:text-white"
              >
                <span>Limpiar conversación</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearChat();
                    setConfirmChatClear(false);
                  }}
                  className="min-h-[40px] rounded-lg bg-rose-600/90 px-3.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Confirmar limpieza
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmChatClear(false)}
                  className="min-h-[40px] rounded-lg border border-indigo-200/20 px-3 text-xs text-indigo-100"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-indigo-200/10">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex min-h-[42px] items-center gap-2 text-xs font-medium text-rose-300/85 transition-colors hover:text-rose-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restablecer y borrar todo en este dispositivo</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-rose-200/90">
                  Esto borrará el chat, los recuerdos y preferencias locales.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onResetAllData();
                    setConfirmReset(false);
                  }}
                  className="min-h-[38px] rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Sí, borrar todo
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[38px] rounded-lg border border-indigo-200/20 px-3 text-xs text-indigo-100"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
