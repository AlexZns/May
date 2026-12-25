import { MemoryCategory, MoodId, TonePreference } from "../types/may";

export interface MoodConfig {
  id: MoodId;
  label: string;
  description: string;
  whisper: string;
  coreRgb: [number, number, number];
  innerRgb: [number, number, number];
  outerRgb: [number, number, number];
  accentRgb: [number, number, number];
  speed: number;
  amplitude: number;
  accentTextClass: string;
}

export const MOOD_CONFIGS: Record<MoodId, MoodConfig> = {
  sereno: {
    id: "sereno",
    label: "Sereno",
    description: "Pausa, claridad y calma para conversar sin prisa.",
    whisper: "Estoy aquí, a tu ritmo.",
    coreRgb: [199, 210, 254],
    innerRgb: [96, 165, 250],
    outerRgb: [67, 56, 202],
    accentRgb: [129, 140, 248],
    speed: 0.75,
    amplitude: 0.14,
    accentTextClass: "text-indigo-300",
  },
  empatico: {
    id: "empatico",
    label: "Empático",
    description: "Escucha cálida y cercana para lo que llevas dentro.",
    whisper: "Te escucho con calma y sin juicio.",
    coreRgb: [237, 233, 254],
    innerRgb: [167, 139, 250],
    outerRgb: [91, 33, 182],
    accentRgb: [196, 181, 253],
    speed: 0.65,
    amplitude: 0.16,
    accentTextClass: "text-violet-300",
  },
  alegre: {
    id: "alegre",
    label: "Alegre",
    description: "Ligereza amable, optimismo y chispa natural.",
    whisper: "Qué buena energía hay hoy por aquí.",
    coreRgb: [250, 232, 255],
    innerRgb: [192, 132, 252],
    outerRgb: [79, 70, 229],
    accentRgb: [244, 185, 255],
    speed: 1.15,
    amplitude: 0.21,
    accentTextClass: "text-fuchsia-300",
  },
  espontaneo: {
    id: "espontaneo",
    label: "Espontáneo",
    description: "Curiosidad viva, frescura y giros inesperados.",
    whisper: "Vamos a ver a dónde nos lleva esta idea.",
    coreRgb: [224, 231, 255],
    innerRgb: [129, 140, 248],
    outerRgb: [126, 34, 206],
    accentRgb: [192, 132, 252],
    speed: 1.35,
    amplitude: 0.24,
    accentTextClass: "text-purple-300",
  },
  profundo: {
    id: "profundo",
    label: "Profundo",
    description: "Reflexión pausada, matices y preguntas con fondo.",
    whisper: "Las buenas preguntas merecen espacio.",
    coreRgb: [196, 205, 255],
    innerRgb: [99, 102, 241],
    outerRgb: [49, 46, 129],
    accentRgb: [139, 92, 246],
    speed: 0.52,
    amplitude: 0.12,
    accentTextClass: "text-indigo-200",
  },
};

export const TONE_OPTIONS: Array<{ id: TonePreference; label: string }> = [
  { id: "auto", label: "Automático" },
  { id: "sereno", label: "Sereno" },
  { id: "empatico", label: "Empático" },
  { id: "alegre", label: "Alegre" },
  { id: "espontaneo", label: "Espontáneo" },
  { id: "profundo", label: "Profundo" },
];

export const MEMORY_CATEGORIES: Array<{ id: MemoryCategory; label: string }> = [
  { id: "identidad", label: "Identidad" },
  { id: "preferencias", label: "Preferencias" },
  { id: "metas", label: "Metas" },
  { id: "relaciones", label: "Vínculos" },
  { id: "bienestar", label: "Bienestar" },
  { id: "otros", label: "Otros" },
];

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  identidad: "Identidad",
  preferencias: "Preferencias",
  metas: "Metas",
  relaciones: "Vínculos",
  bienestar: "Bienestar",
  otros: "Otros",
};

export const STARTER_PROMPTS = [
  "Hoy necesito bajar el ritmo y charlar un rato tranquilo.",
  "¿Qué pregunta curiosa se te ocurre para abrir la conversación?",
  "Quiero pensar en voz alta sobre un proyecto que me ilusiona.",
  "Cuéntame con honestidad qué puedes y qué no puedes hacer como IA.",
];

export const DEFAULT_VOICE_SETTINGS = {
  autoSpeak: true,
  rate: 0.98,
  pitch: 1.0,
  voiceURI: "",
};

export const ORB_STATE_LABELS = {
  reposo: "En calma",
  escuchando: "Escuchando voz",
  pensando: "Elaborando respuesta",
  respondiendo: "Hablando",
};
