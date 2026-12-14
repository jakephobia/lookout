/* LOOKOUT — Onboarding e checklist (workstream W11, PR-10).
 *
 * Guida in 3 passi mostrata al primo avvio del progetto: larghezza pagina,
 * palette colori e inserimento del primo blocco. È volutamente NON modale:
 * nessun backdrop, nessun focus trap, nessun furto del focus, così l'editor
 * resta sempre utilizzabile. Si chiude con "Salta" o Esc; lo stato della
 * checklist è persistito per progetto da `storage/onboardingState.ts`.
 *
 * Solo design token `var(--*)` e nessun colore hardcoded; gli stili stanno
 * in `styles/onboarding.css`.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  ONBOARDING_STEPS,
  isOnboardingComplete,
  loadOnboardingState,
  saveOnboardingState,
  shouldShowOnboarding,
  withSkipped,
  withStepCompleted,
  type OnboardingState,
  type OnboardingStepId,
} from '../storage/onboardingState';
import '../styles/onboarding.css';

export interface OnboardingProps {
  /** Chiave stabile del progetto corrente (id o chiave draft). */
  projectKey: string;
  onApplyWidth: (width: number) => void;
  /** Riceve il nome del design token del colore di sfondo scelto. */
  onApplyPalette: (backgroundColorToken: string) => void;
  onAddFirstBlock: () => void;
}

interface WidthOption {
  width: number;
  label: string;
}

interface PaletteOption {
  id: string;
  label: string;
  backgroundToken: string;
  swatchTokens: readonly string[];
}

const STEP_LABELS: Record<OnboardingStepId, string> = {
  width: 'Larghezza pagina',
  palette: 'Palette colori',
  'first-block': 'Primo blocco',
};

const WIDTH_OPTIONS: readonly WidthOption[] = [
  { width: 600, label: 'Compatta' },
  { width: 700, label: 'Standard' },
  { width: 800, label: 'Ampia' },
];

const PALETTE_OPTIONS: readonly PaletteOption[] = [
  {
    id: 'chiaro',
    label: 'Chiaro',
    backgroundToken: '--color-neutral-0',
    swatchTokens: [
      '--color-neutral-0',
      '--color-primary-200',
      '--color-primary-900',
    ],
  },
  {
    id: 'carta',
    label: 'Carta',
    backgroundToken: '--color-primary-50',
    swatchTokens: [
      '--color-primary-50',
      '--color-primary-300',
      '--color-primary-700',
    ],
  },
  {
    id: 'azzurro',
    label: 'Azzurro',
    backgroundToken: '--color-secondary-100',
    swatchTokens: [
      '--color-secondary-100',
      '--color-secondary-500',
      '--color-primary-900',
    ],
  },
];

const TITLE_ID = 'lookout-onboarding-title';

function firstIncompleteStep(
  checklist: OnboardingState,
): OnboardingStepId | null {
  return (
    ONBOARDING_STEPS.find(step => !checklist.completedSteps.includes(step)) ??
    null
  );
}

interface ChecklistProps {
  activeStep: OnboardingStepId;
  completedSteps: readonly OnboardingStepId[];
  onSelect: (step: OnboardingStepId) => void;
}

function OnboardingChecklist({
  activeStep,
  completedSteps,
  onSelect,
}: ChecklistProps) {
  return (
    <ol
      className="lookout-onboarding-checklist"
      aria-label="Passi dell'introduzione"
    >
      {ONBOARDING_STEPS.map((step, index) => {
        const completed = completedSteps.includes(step);
        const current = step === activeStep;
        return (
          <li key={step}>
            <button
              type="button"
              className="lookout-onboarding-checklist-button"
              data-completed={completed ? 'true' : 'false'}
              aria-current={current ? 'step' : 'false'}
              aria-label={`Passo ${index + 1}: ${STEP_LABELS[step]}${
                completed ? ', completato' : ''
              }`}
              onClick={() => onSelect(step)}
            >
              <span className="lookout-onboarding-badge" aria-hidden="true">
                {completed ? '✓' : index + 1}
              </span>
              <span>{STEP_LABELS[step]}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function WidthStep({ onSelect }: { onSelect: (width: number) => void }) {
  return (
    <div className="lookout-onboarding-step">
      <h3 className="lookout-onboarding-step-title">
        Quanto deve essere larga l&apos;email?
      </h3>
      <p className="lookout-onboarding-hint">
        Una larghezza standard va bene per la maggior parte delle email. Potrai
        cambiarla quando vuoi da Impostazioni pagina.
      </p>
      <div className="lookout-onboarding-options">
        {WIDTH_OPTIONS.map(option => (
          <button
            key={option.width}
            type="button"
            className="lookout-onboarding-option"
            onClick={() => onSelect(option.width)}
          >
            <span className="lookout-onboarding-option-label">
              {option.label}
            </span>
            <span className="lookout-onboarding-option-meta">
              {option.width} px
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function PaletteStep({ onSelect }: { onSelect: (token: string) => void }) {
  return (
    <div className="lookout-onboarding-step">
      <h3 className="lookout-onboarding-step-title">
        Scegli i colori di partenza
      </h3>
      <p className="lookout-onboarding-hint">
        La palette imposta lo sfondo della pagina. Potrai cambiarlo quando vuoi
        da Impostazioni pagina.
      </p>
      <div className="lookout-onboarding-palettes">
        {PALETTE_OPTIONS.map(option => (
          <button
            key={option.id}
            type="button"
            className="lookout-onboarding-palette"
            aria-label={`Palette ${option.label}`}
            onClick={() => onSelect(option.backgroundToken)}
          >
            <span className="lookout-onboarding-swatches" aria-hidden="true">
              {option.swatchTokens.map(token => (
                <span
                  key={token}
                  className="lookout-onboarding-swatch"
                  style={{ backgroundColor: `var(${token})` }}
                />
              ))}
            </span>
            <span>{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function FirstBlockStep({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="lookout-onboarding-step">
      <h3 className="lookout-onboarding-step-title">
        Inserisci il primo blocco
      </h3>
      <p className="lookout-onboarding-hint">
        Un titolo è un buon punto di partenza. Comparirà sul canvas e potrai
        spostarlo o modificarlo come preferisci.
      </p>
      <button
        type="button"
        className="lookout-onboarding-primary"
        onClick={onAdd}
      >
        Aggiungi un titolo
      </button>
    </div>
  );
}

function OnboardingConfirmation({ onClose }: { onClose: () => void }) {
  return (
    <div className="lookout-onboarding-confirmation">
      <h2 id={TITLE_ID} className="lookout-onboarding-title">
        Tutto pronto
      </h2>
      <p className="lookout-onboarding-hint" role="status">
        Hai completato i primi passi. Puoi sempre modificare tutto
        dall&apos;editor.
      </p>
      <button
        type="button"
        className="lookout-onboarding-primary"
        onClick={onClose}
      >
        Chiudi
      </button>
    </div>
  );
}

function isOnboardingVisible(
  checklist: OnboardingState,
  showConfirmation: boolean,
): boolean {
  if (shouldShowOnboarding(checklist)) {
    return true;
  }
  return isOnboardingComplete(checklist) && showConfirmation;
}

interface ActiveStepContentProps {
  activeStep: OnboardingStepId;
  onApplyWidth: (width: number) => void;
  onApplyPalette: (token: string) => void;
  onAddFirstBlock: () => void;
}

function ActiveStepContent({
  activeStep,
  onApplyWidth,
  onApplyPalette,
  onAddFirstBlock,
}: ActiveStepContentProps) {
  if (activeStep === 'width') {
    return <WidthStep onSelect={onApplyWidth} />;
  }
  if (activeStep === 'palette') {
    return <PaletteStep onSelect={onApplyPalette} />;
  }
  return <FirstBlockStep onAdd={onAddFirstBlock} />;
}

export function Onboarding({
  projectKey,
  onApplyWidth,
  onApplyPalette,
  onAddFirstBlock,
}: OnboardingProps) {
  const [checklist, setChecklist] = useState<OnboardingState>(() =>
    loadOnboardingState(projectKey),
  );
  const [activeStep, setActiveStep] = useState<OnboardingStepId>(
    () => firstIncompleteStep(loadOnboardingState(projectKey)) ?? 'width',
  );
  const [showConfirmation, setShowConfirmation] = useState(false);

  // Cambio progetto: si ricarica la checklist relativa al nuovo progetto.
  useEffect(() => {
    const loaded = loadOnboardingState(projectKey);
    setChecklist(loaded);
    setActiveStep(firstIncompleteStep(loaded) ?? 'width');
    setShowConfirmation(false);
  }, [projectKey]);

  const persist = useCallback(
    (next: OnboardingState): void => {
      setChecklist(next);
      saveOnboardingState(projectKey, next);
    },
    [projectKey],
  );

  const isComplete = isOnboardingComplete(checklist);

  const completeStep = useCallback(
    (step: OnboardingStepId): void => {
      const next = withStepCompleted(checklist, step);
      persist(next);
      if (isOnboardingComplete(next)) {
        setShowConfirmation(true);
        return;
      }
      const nextStep = firstIncompleteStep(next);
      if (nextStep) {
        setActiveStep(nextStep);
      }
    },
    [checklist, persist],
  );

  const handleSkip = useCallback((): void => {
    if (isOnboardingComplete(checklist)) {
      setShowConfirmation(false);
      return;
    }
    persist(withSkipped(checklist));
    setShowConfirmation(false);
  }, [checklist, persist]);

  const isVisible = isOnboardingVisible(checklist, showConfirmation);

  // Esc chiude l'onboarding solo se non c'è un dialog modale in primo piano
  // (dialog di pagina o drawer stretto): quelli gestiscono Esc da soli.
  useEffect(() => {
    if (!isVisible) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) {
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }
      event.preventDefault();
      handleSkip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVisible, handleSkip]);

  const handleWidth = useCallback(
    (width: number): void => {
      onApplyWidth(width);
      completeStep('width');
    },
    [onApplyWidth, completeStep],
  );

  const handlePalette = useCallback(
    (token: string): void => {
      onApplyPalette(token);
      completeStep('palette');
    },
    [onApplyPalette, completeStep],
  );

  const handleFirstBlock = useCallback((): void => {
    onAddFirstBlock();
    completeStep('first-block');
  }, [onAddFirstBlock, completeStep]);

  const handleSelectStep = useCallback((step: OnboardingStepId): void => {
    setActiveStep(step);
  }, []);

  const handleCloseConfirmation = useCallback((): void => {
    setShowConfirmation(false);
  }, []);

  if (!isVisible) {
    return null;
  }

  if (isComplete && showConfirmation) {
    return (
      <section
        data-testid="lookout-onboarding"
        className="lookout-onboarding"
        role="dialog"
        aria-modal="false"
        aria-labelledby={TITLE_ID}
      >
        <OnboardingConfirmation onClose={handleCloseConfirmation} />
      </section>
    );
  }

  const activeIndex = Math.max(0, ONBOARDING_STEPS.indexOf(activeStep));
  const previousStep = ONBOARDING_STEPS[activeIndex - 1];

  return (
    <section
      data-testid="lookout-onboarding"
      className="lookout-onboarding"
      role="dialog"
      aria-modal="false"
      aria-labelledby={TITLE_ID}
    >
      <header className="lookout-onboarding-header">
        <div>
          <h2 id={TITLE_ID} className="lookout-onboarding-title">
            Primi passi
          </h2>
          <p className="lookout-onboarding-progress" aria-live="polite">
            Passo {activeIndex + 1} di {ONBOARDING_STEPS.length}
          </p>
        </div>
        <button
          type="button"
          className="lookout-onboarding-skip"
          onClick={handleSkip}
          aria-label="Salta l'introduzione"
        >
          Salta
        </button>
      </header>

      <OnboardingChecklist
        activeStep={activeStep}
        completedSteps={checklist.completedSteps}
        onSelect={handleSelectStep}
      />

      <ActiveStepContent
        activeStep={activeStep}
        onApplyWidth={handleWidth}
        onApplyPalette={handlePalette}
        onAddFirstBlock={handleFirstBlock}
      />

      {activeIndex > 0 && previousStep ? (
        <footer className="lookout-onboarding-footer">
          <button
            type="button"
            className="lookout-onboarding-back"
            onClick={() => setActiveStep(previousStep)}
          >
            Indietro
          </button>
        </footer>
      ) : null}
    </section>
  );
}
