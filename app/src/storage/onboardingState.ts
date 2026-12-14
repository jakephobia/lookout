/* LOOKOUT — Stato della checklist di onboarding (workstream W11, PR-10).
 *
 * Lo stato è salvato per progetto in `localStorage`, in un namespace nuovo
 * (`lookout-onboarding-v1:<chiave progetto>`). Non tocca IndexedDB né lo
 * schema dei progetti: nessuna migrazione e nessun rischio per i dati
 * esistenti. Il progetto non ancora salvato usa una chiave "draft" stabile
 * che sopravvive al reload e viene rinnovata quando si crea un nuovo
 * progetto, così il nuovo progetto riparte da zero.
 *
 * Il modulo è difensivo: JSON invalido, versioni sconosciute o storage non
 * disponibile non lanciano mai e riportano uno stato iniziale (checklist
 * ancora da fare).
 */

import { v4 as uuidv4 } from 'uuid';

export type OnboardingStepId = 'width' | 'palette' | 'first-block';

export const ONBOARDING_STEPS: readonly OnboardingStepId[] = [
  'width',
  'palette',
  'first-block',
];

export interface OnboardingState {
  version: 1;
  completedSteps: OnboardingStepId[];
  skipped: boolean;
}

const STATE_KEY_PREFIX = 'lookout-onboarding-v1';
const DRAFT_KEY_STORAGE = 'lookout-onboarding-draft-v1';

function getStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch (error) {
    console.warn('LocalStorage non disponibile per lo stato onboarding', error);
    return null;
  }
}

function createInitialState(): OnboardingState {
  return { version: 1, completedSteps: [], skipped: false };
}

function isOnboardingStepId(value: unknown): value is OnboardingStepId {
  return (
    typeof value === 'string' &&
    (ONBOARDING_STEPS as readonly string[]).includes(value)
  );
}

function parseStoredState(raw: string | null): OnboardingState | null {
  if (!raw) {
    return null;
  }

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    console.warn('Stato onboarding illeggibile: si riparte da zero', error);
    return null;
  }

  if (parsed === null || typeof parsed !== 'object') {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  if (record.version !== 1 || typeof record.skipped !== 'boolean') {
    return null;
  }
  if (!Array.isArray(record.completedSteps)) {
    return null;
  }

  const completedSteps = Array.from(
    new Set(record.completedSteps.filter(isOnboardingStepId)),
  );
  return { version: 1, completedSteps, skipped: record.skipped };
}

/** Chiave di storage dello stato checklist per un progetto. */
export function onboardingStorageKey(projectKey: string): string {
  return `${STATE_KEY_PREFIX}:${projectKey}`;
}

/** Stato corrente; se manca o è corrotto restituisce la checklist iniziale. */
export function loadOnboardingState(projectKey: string): OnboardingState {
  const storage = getStorage();
  if (!storage) {
    return createInitialState();
  }
  try {
    return (
      parseStoredState(storage.getItem(onboardingStorageKey(projectKey))) ??
      createInitialState()
    );
  } catch (error) {
    console.warn('Lettura stato onboarding non riuscita', error);
    return createInitialState();
  }
}

/** Persiste lo stato della checklist. Non lancia se lo storage fallisce. */
export function saveOnboardingState(
  projectKey: string,
  state: OnboardingState,
): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(onboardingStorageKey(projectKey), JSON.stringify(state));
  } catch (error) {
    console.warn('Salvataggio stato onboarding non riuscito', error);
  }
}

/** Copia immutabile con il passo marcato come completato. */
export function withStepCompleted(
  state: OnboardingState,
  step: OnboardingStepId,
): OnboardingState {
  if (state.completedSteps.includes(step)) {
    return state;
  }
  return { ...state, completedSteps: [...state.completedSteps, step] };
}

/** Copia immutabile con la checklist saltata. */
export function withSkipped(state: OnboardingState): OnboardingState {
  if (state.skipped) {
    return state;
  }
  return { ...state, skipped: true };
}

/** Numero di passi completati, nell'ordine canonico. */
export function completedStepCount(state: OnboardingState): number {
  return ONBOARDING_STEPS.filter(step => state.completedSteps.includes(step))
    .length;
}

export function isOnboardingComplete(state: OnboardingState): boolean {
  return ONBOARDING_STEPS.every(step => state.completedSteps.includes(step));
}

/** Mostra l'onboarding solo se non è stato saltato né completato. */
export function shouldShowOnboarding(state: OnboardingState): boolean {
  return !state.skipped && !isOnboardingComplete(state);
}

function readDraftKey(): string | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }
  try {
    return storage.getItem(DRAFT_KEY_STORAGE);
  } catch (error) {
    console.warn('Lettura chiave draft onboarding non riuscita', error);
    return null;
  }
}

function writeDraftKey(draftKey: string): string {
  const storage = getStorage();
  if (!storage) {
    return draftKey;
  }
  try {
    storage.setItem(DRAFT_KEY_STORAGE, draftKey);
  } catch (error) {
    console.warn('Scrittura chiave draft onboarding non riuscita', error);
  }
  return draftKey;
}

/**
 * Chiave stabile del progetto non ancora salvato. Persistita così lo stato
 * dell'onboarding sopravvive al reload anche prima del primo salvataggio.
 */
export function ensureDraftOnboardingKey(): string {
  const existing = readDraftKey();
  if (existing) {
    return existing;
  }
  return writeDraftKey(`draft-${uuidv4()}`);
}

/** Nuova chiave draft: un progetto nuovo riparte da una checklist vuota. */
export function renewDraftOnboardingKey(): string {
  return writeDraftKey(`draft-${uuidv4()}`);
}
