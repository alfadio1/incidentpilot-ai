export const MAX_AI_INTERACTIONS = 15;
export const MAX_HINTS = 2;
export const MAX_CHAT_LENGTH = 1000;

export type EvidenceCategory =
  | "metrics"
  | "logs"
  | "changes";

export type InvestigationStatus =
  | "active"
  | "evaluating"
  | "completed";

export type ScenarioDifficulty =
  | "Intermediate"
  | "Advanced";

export interface Scenario {
  id: string;
  title: string;
  category: string;
  difficulty: ScenarioDifficulty;
  alert: string;
  description: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface DiagnosisSubmission {
  rootCause: string;
  mitigation: string;
}

export interface InvestigationResult {
  score: number;

  breakdown: {
    rootCause: number;
    evidence: number;
    mitigation: number;
    independence: number;
  };

  feedback: string;
  actualRootCause: string;
  recommendedAction: string;
  completedAt: string;
}

export interface SessionProgress {
  scenarioId: string;
  startedAt: string;
  inspected: EvidenceCategory[];
  hintsUsed: number;
  messages: ChatMessage[];
  aiAttempts: number;
  evaluationAttempts: number;
  status: InvestigationStatus;
  diagnosis: DiagnosisSubmission | null;
  result: InvestigationResult | null;
}

export type RevealedEvidence = Partial<
  Record<EvidenceCategory, string[]>
>;

export interface ScenariosResponse {
  scenarios: Scenario[];
}

export interface SessionResponse {
  progress: SessionProgress;
}

export interface EvidenceResponse {
  category: EvidenceCategory;
  evidence: string[];
  progress: SessionProgress;
}

export interface RevealedEvidenceResponse {
  evidence: RevealedEvidence;
  hints: string[];
  progress: SessionProgress;
}

export interface HintResponse {
  hint: string;
  hintsRemaining: number;
  progress: SessionProgress;
}

export interface MessageResponse {
  reply: ChatMessage;
  aiAttemptsRemaining: number;
  progress: SessionProgress;
}

export interface DiagnosisResponse {
  result: InvestigationResult;
  progress: SessionProgress;
}

export interface ResultsResponse {
  result: InvestigationResult;
}