/**
 * W6 — Messaggi semplici per gli errori di export.
 *
 * Copre:
 * - getFriendlyIssue: mapping da ogni codice del validator a frasi
 *   italiane semplici (titolo + suggerimento), senza gergo tecnico.
 * - isExportBlocked: blocco solo con safeOutlook attivo ed errori.
 */
import { describe, expect, it } from 'vitest';
import {
  VALIDATION_CODES,
  getFriendlyIssue,
  isExportBlocked,
} from '../compiler/safeOutlookValidator';
import type { ValidationIssue } from '../compiler/types';

function makeIssue(overrides: Partial<ValidationIssue> = {}): ValidationIssue {
  return {
    elementId: 'el-1',
    type: 'ERROR',
    code: VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
    message: 'Problema generico rilevato dal validator.',
    fixHint: 'Dettaglio tecnico originale.',
    ...overrides,
  };
}

describe('getFriendlyIssue — mapping per codice', () => {
  it('produce titolo e suggerimento non vuoti per ogni codice standard', () => {
    for (const code of Object.values(VALIDATION_CODES)) {
      const friendly = getFriendlyIssue(makeIssue({ code }));
      expect(friendly.title.length, code).toBeGreaterThan(0);
      expect(friendly.suggestion.length, code).toBeGreaterThan(0);
    }
  });

  it('non usa gergo tecnico nelle frasi mostrate all’utente', () => {
    const jargon =
      /\b(CSS|VML|flexbox|grid|DOM|inline|position:|data URI|blob:|assetId|hspace|vspace)\b/i;
    const codes = [
      ...Object.values(VALIDATION_CODES),
      'MISSING_ALT_TEXT',
    ] as const;
    for (const code of codes) {
      const friendly = getFriendlyIssue(makeIssue({ code }));
      expect(`${friendly.title} ${friendly.suggestion}`, code).not.toMatch(
        jargon,
      );
    }
  });

  it('mappa i problemi più comuni in frasi comprensibili', () => {
    expect(
      getFriendlyIssue(
        makeIssue({ code: VALIDATION_CODES.FLEX_GRID_NOT_SUPPORTED }),
      ).title,
    ).toMatch(/Outlook/i);
    expect(
      getFriendlyIssue(
        makeIssue({ code: VALIDATION_CODES.GRADIENT_NOT_SUPPORTED }),
      ).suggestion,
    ).toMatch(/colore pieno/i);
    expect(
      getFriendlyIssue(
        makeIssue({ code: VALIDATION_CODES.OVERLAP_NOT_SUPPORTED }),
      ).title,
    ).toMatch(/sovrappongono/i);
    expect(
      getFriendlyIssue(makeIssue({ code: 'MISSING_ALT_TEXT', type: 'WARNING' }))
        .suggestion,
    ).toMatch(/descrizione/i);
    expect(
      getFriendlyIssue(
        makeIssue({ code: VALIDATION_CODES.IMAGE_MISSING_DIMENSIONS }),
      ).title,
    ).toMatch(/misura/i);
    expect(
      getFriendlyIssue(makeIssue({ code: VALIDATION_CODES.URL_NOT_ALLOWED }))
        .suggestion,
    ).toMatch(/https:\/\//);
  });

  it('distingue i significati diversi dello stesso codice generico', () => {
    // Sfondo pagina non valido
    expect(
      getFriendlyIssue(
        makeIssue({
          message:
            'Il colore di sfondo della pagina non è un colore CSS valido.',
        }),
      ).title,
    ).toMatch(/sfondo/i);
    // Rotazione non esportata
    expect(
      getFriendlyIssue(
        makeIssue({
          message: 'La rotazione non è esportata in Outlook Desktop.',
        }),
      ).title,
    ).toMatch(/ruotato/i);
    // Trasparenza non esportata
    expect(
      getFriendlyIssue(
        makeIssue({
          message: 'La trasparenza non è esportata in Outlook Desktop.',
        }),
      ).title,
    ).toMatch(/trasparente/i);
    // Valori di stile non sicuri
    expect(
      getFriendlyIssue(
        makeIssue({
          message: 'Il valore style contiene espressioni CSS non sicure.',
        }),
      ).title,
    ).toMatch(/non sicura/i);
  });

  it('distingue immagine senza sorgente da immagine locale', () => {
    expect(
      getFriendlyIssue(
        makeIssue({
          code: VALIDATION_CODES.ASSET_URL_NOT_RESOLVABLE,
          message: 'Immagine senza sorgente: non verrà renderizzata.',
        }),
      ).title,
    ).toMatch(/Manca l’immagine/i);
    expect(
      getFriendlyIssue(
        makeIssue({
          code: VALIDATION_CODES.ASSET_URL_NOT_RESOLVABLE,
          type: 'WARNING',
          message:
            'L’immagine usa un asset locale (assetId): non viene incorporata.',
        }),
      ).title,
    ).toMatch(/sul tuo computer/i);
  });

  it('segnala come bloccanti solo gli errori, non gli avvisi', () => {
    expect(getFriendlyIssue(makeIssue({ type: 'ERROR' })).isBlocking).toBe(
      true,
    );
    expect(getFriendlyIssue(makeIssue({ type: 'WARNING' })).isBlocking).toBe(
      false,
    );
    expect(
      getFriendlyIssue(
        makeIssue({
          type: 'WARNING',
          code: VALIDATION_CODES.BORDER_RADIUS_NOT_SUPPORTED,
        }),
      ).isBlocking,
    ).toBe(false);
  });

  it('usa un messaggio di ripiego semplice per codici sconosciuti', () => {
    const friendly = getFriendlyIssue(
      makeIssue({ code: 'QUALCOSA_DI_NUOVO', type: 'WARNING' }),
    );
    expect(friendly.title).toMatch(/problema da sistemare/i);
    expect(friendly.suggestion.length).toBeGreaterThan(0);
    expect(friendly.isBlocking).toBe(false);
  });
});

describe('isExportBlocked — condizione di blocco', () => {
  const error = makeIssue({ type: 'ERROR' });
  const warning = makeIssue({ type: 'WARNING' });

  it('blocca solo con safeOutlook attivo e almeno un errore', () => {
    expect(isExportBlocked([error], true)).toBe(true);
    expect(isExportBlocked([warning, error], true)).toBe(true);
  });

  it('non blocca con safeOutlook spento, anche con errori', () => {
    expect(isExportBlocked([error], false)).toBe(false);
  });

  it('non blocca con soli avvisi, anche con safeOutlook attivo', () => {
    expect(isExportBlocked([warning], true)).toBe(false);
    expect(isExportBlocked([warning, warning], true)).toBe(false);
  });

  it('non blocca senza issue', () => {
    expect(isExportBlocked([], true)).toBe(false);
    expect(isExportBlocked([], false)).toBe(false);
  });
});
