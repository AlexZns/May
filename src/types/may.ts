export type MoodId =
  | "sereno"
  | "empatico"
  | "alegre"
  | "espontaneo"
  | "profundo";

export type TonePreference = "auto" | MoodId;

export type OrbState = "reposo" | "escuchando" | "pensando" | "respondiendo";

export type AppView = "chat" | "memoria" | "privacidad";

export type MemoryCategory =
  | "identidad"
  | "preferencias"
  | "metas"
  | "relaciones"
  | "bienestar"
  | "otros";

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  fact: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryProposal {
  id: string;
  category: MemoryCategory;
  fact: string;
  reason: string;
  status: "pendiente" | "guardado" | "descartado";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
  mood?: MoodId;
  moodReason?: string;
  memoryProposal?: MemoryProposal;
  isError?: boolean;
}

export interface VoiceSettings {
  autoSpeak: boolean;
  rate: number;
  pitch: number;
  voiceURI: string;
}

export interface MayStateSnapshot {
  version: number;
  messages: ChatMessage[];
  memories: MemoryItem[];
  memoryEnabled: boolean;
  tonePreference: TonePreference;
  currentMood: MoodId;
  moodReason: string;
  voiceSettings: VoiceSettings;
}
