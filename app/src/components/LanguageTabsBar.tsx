/* LOOKOUT — Tabs lingue sopra il canvas (Idea 1).
 *
 * Visibili SOLO quando esiste almeno una barra della lingua nel progetto.
 * Mostrano una tab per ogni lingua visibile nella barra (con bandierina
 * quando abilitata), consentono di cambiare lingua (switchLanguage) e di
 * copiare la pagina attiva in un'altra lingua (copyCurrentPageToLanguage).
 * Solo design token `var(--*)`: nessun colore hardcoded.
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  useProjectStore,
  getLanguageBarProjectInfo,
} from '../store/useProjectStore';
import type {
  CanvasElement,
  LanguageBarConfig,
  LanguageCode,
} from '../store/types';
import {
  getLanguageDefinition,
  isLanguageCode,
  LANGUAGE_DEFINITIONS,
} from '../utils/languageBar';
import { Button } from './ui/Button';
import { Icon } from './ui/Icon';
import { Select } from './ui/Select';

interface LanguageTabsBarProps {
  /** Elementi da ispezionare (default: pagina attiva dello store). */
  elements?: CanvasElement[];
}

function tabLabel(
  language: LanguageCode,
  config: LanguageBarConfig | null,
): string {
  const langDef = getLanguageDefinition(language);
  if (!langDef) {
    return language.toUpperCase();
  }
  if (!config || config.labelMode === 'short') {
    return langDef.shortCode;
  }
  return langDef.label;
}

export function LanguageTabsBar({ elements }: LanguageTabsBarProps = {}) {
  const storeElements = useProjectStore(state => state.elements);
  const languagePages = useProjectStore(state => state.languagePages);
  const activeLanguage = useProjectStore(state => state.activeLanguage);
  const switchLanguage = useProjectStore(state => state.switchLanguage);
  const copyCurrentPageToLanguage = useProjectStore(
    state => state.copyCurrentPageToLanguage,
  );
  const [copyTarget, setCopyTarget] = useState<LanguageCode | null>(null);
  const tabRefs = useRef(new Map<LanguageCode, HTMLButtonElement>());

  const els = elements ?? storeElements;
  const info = useMemo(
    () => getLanguageBarProjectInfo({ elements: els, languagePages }),
    [els, languagePages],
  );
  const config = info.config ?? null;
  const visibleDefs = useMemo(
    () =>
      LANGUAGE_DEFINITIONS.filter(
        def => info.languages.includes(def.code) || def.code === activeLanguage,
      ),
    [info.languages, activeLanguage],
  );
  const targets = useMemo(
    () => visibleDefs.filter(def => def.code !== activeLanguage),
    [visibleDefs, activeLanguage],
  );
  const copyOptions = useMemo(
    () => [
      { value: '', label: 'Scegli lingua…' },
      ...targets.map(def => ({
        value: def.code,
        label: `Copia in ${tabLabel(def.code, config)}`,
      })),
    ],
    [targets, config],
  );

  useEffect(() => {
    if (copyTarget && !targets.some(def => def.code === copyTarget)) {
      setCopyTarget(null);
    }
  }, [copyTarget, targets]);

  if (!info.hasLanguageBar || info.languages.length === 0) {
    return null;
  }

  const effectiveCopyTarget =
    copyTarget && targets.some(def => def.code === copyTarget)
      ? copyTarget
      : null;
  const activeTabIndex = Math.max(
    0,
    visibleDefs.findIndex(def => def.code === activeLanguage),
  );

  const handleSwitchLanguage = (code: LanguageCode): void => {
    setCopyTarget(previous => (previous === code ? null : previous));
    switchLanguage(code);
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    code: LanguageCode,
  ): void => {
    const count = visibleDefs.length;
    if (count === 0) {
      return;
    }
    const currentIndex = visibleDefs.findIndex(def => def.code === code);
    let nextIndex = -1;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % count;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + count) % count;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = count - 1;
    }
    if (nextIndex < 0) {
      return;
    }
    event.preventDefault();
    const nextDef = visibleDefs[nextIndex];
    if (!nextDef) {
      return;
    }
    handleSwitchLanguage(nextDef.code);
    tabRefs.current.get(nextDef.code)?.focus();
  };

  const handleCopy = (): void => {
    if (!effectiveCopyTarget) {
      return;
    }
    copyCurrentPageToLanguage(effectiveCopyTarget);
    setCopyTarget(null);
  };

  return (
    <div
      className="lookout-language-tabs-bar"
      data-testid="lookout-language-tabs-bar"
      role="region"
      aria-label="Pagine lingua del progetto"
    >
      <div
        role="tablist"
        aria-label="Lingue"
        data-testid="lookout-language-tablist"
      >
        {visibleDefs.map((def, index) => {
          const active = def.code === activeLanguage;
          const langDef = getLanguageDefinition(def.code);
          if (!langDef) {
            return null;
          }
          const label = tabLabel(def.code, config);
          return (
            <button
              key={def.code}
              ref={node => {
                if (node) {
                  tabRefs.current.set(def.code, node);
                } else {
                  tabRefs.current.delete(def.code);
                }
              }}
              type="button"
              role="tab"
              id={`lookout-language-tab-${def.code}`}
              aria-label={`Lingua ${label}`}
              aria-selected={active}
              tabIndex={index === activeTabIndex ? 0 : -1}
              data-testid={`lookout-language-tab-${def.code}`}
              className={`lookout-language-tab${
                active ? ' lookout-language-tab--active' : ''
              }`}
              onClick={() => handleSwitchLanguage(def.code)}
              onKeyDown={event => handleTabKeyDown(event, def.code)}
            >
              {config?.showFlags && langDef.flagDataUrl ? (
                <img
                  src={langDef.flagDataUrl}
                  alt=""
                  width="16"
                  height="11"
                  className="lookout-language-tab__flag"
                  aria-hidden="true"
                />
              ) : null}
              <span className="lookout-language-tab__label">{label}</span>
            </button>
          );
        })}
      </div>

      {targets.length > 0 && (
        <div className="lookout-language-copy">
          <label htmlFor="lookout-language-copy-select">Copia pagina in:</label>
          <Select
            id="lookout-language-copy-select"
            data-testid="lookout-language-copy-select"
            selectSize="sm"
            options={copyOptions}
            value={effectiveCopyTarget ?? ''}
            onChange={event => {
              const value = event.target.value;
              const valid =
                isLanguageCode(value) &&
                targets.some(def => def.code === value);
              setCopyTarget(valid ? (value as LanguageCode) : null);
            }}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!effectiveCopyTarget}
            data-testid="lookout-language-copy-button"
            onClick={handleCopy}
          >
            <Icon name="copy" size={14} aria-hidden="true" />
            Copia
          </Button>
        </div>
      )}
    </div>
  );
}
