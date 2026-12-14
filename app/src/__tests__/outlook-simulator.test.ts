/* LOOKOUT — Simulatore Outlook Desktop (W18, PR-18).
 *
 * Test mirati delle funzioni pure:
 * - rilevamento effetti non supportati coerente col safeOutlookValidator;
 * - trasformazione HTML per l'anteprima simulata (angoli squadrati, niente
 *   ombre/flex/grid, fallback immagini);
 * - l'HTML di partenza resta invariato.
 */

import { describe, expect, it } from 'vitest';
import {
  VALIDATION_CODES,
  getFriendlyIssue,
} from '../compiler/safeOutlookValidator';
import type { ValidationIssue } from '../compiler/types';
import {
  buildOutlookSimulationHtml,
  collectOutlookSimulatorWarnings,
  detectOutlookEffects,
} from '../utils/outlookSimulator';

const ALL_EFFECTS_HTML = `
<html>
  <head>
    <style>
      .card { border-radius: 12px; display: flex; gap: 8px; }
    </style>
  </head>
  <body>
    <div style="box-shadow: 0 4px 8px #000; text-shadow: 1px 1px #000;
      background: linear-gradient(#fff, #000); transform: rotate(10deg);
      position: absolute; object-fit: cover; opacity: 0.5;">
      Contenuto
    </div>
  </body>
</html>`;

describe('detectOutlookEffects', () => {
  it('rileva tutti gli effetti non supportati in ordine stabile', () => {
    expect(detectOutlookEffects(ALL_EFFECTS_HTML)).toEqual([
      'border-radius',
      'box-shadow',
      'text-shadow',
      'gradient',
      'flex-grid',
      'transform',
      'position',
      'object-fit',
      'opacity',
    ]);
  });

  it('non segnala HTML compatibile, border-radius a zero e pseudo-selettori', () => {
    const html = `
      <style>
        a:hover { color: #000; }
        .ok { display: block; border-radius: 0px; }
      </style>
      <div style="position: relative; opacity: 1; transform: none;">
        <img src="https://example.com/foto.png" alt="Foto" width="100" height="80" />
      </div>`;
    expect(detectOutlookEffects(html)).toEqual([]);
  });

  it('rileva gradient e grid anche negli stili inline', () => {
    const html =
      '<div style="display: grid; background-image: radial-gradient(#fff, #000);"></div>';
    expect(detectOutlookEffects(html)).toEqual(['gradient', 'flex-grid']);
  });
});

describe('collectOutlookSimulatorWarnings', () => {
  it('restituisce nessun avviso per HTML pulito e senza issue', () => {
    expect(
      collectOutlookSimulatorWarnings(
        '<div style="display: block; color: #111;">Ciao</div>',
        [],
      ),
    ).toEqual([]);
  });

  it('unisce HTML e issue del validator senza duplicati', () => {
    const rotationIssue: ValidationIssue = {
      elementId: 'el-1',
      type: 'WARNING',
      code: VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
      message: 'La rotazione non è esportata in Outlook Desktop.',
      fixHint: 'Riporta la rotazione a 0°.',
    };
    const borderRadiusIssue: ValidationIssue = {
      elementId: 'el-2',
      type: 'WARNING',
      code: VALIDATION_CODES.BORDER_RADIUS_NOT_SUPPORTED,
      message: 'Proprietà CSS border-radius richiede VML fallback.',
      fixHint: 'Usa angoli squadrati.',
    };
    const warnings = collectOutlookSimulatorWarnings(
      '<div style="border-radius: 8px; display: flex;"></div>',
      [rotationIssue, borderRadiusIssue],
    );
    expect(warnings.map(warning => warning.id)).toEqual([
      'border-radius',
      'flex-grid',
      'transform',
    ]);
    const borderRadius = warnings[0];
    expect(borderRadius?.title).toBe(getFriendlyIssue(borderRadiusIssue).title);
    expect(borderRadius?.suggestion).toBe(
      getFriendlyIssue(borderRadiusIssue).suggestion,
    );
    const transformWarning = warnings[2];
    expect(transformWarning?.title).toBe(getFriendlyIssue(rotationIssue).title);
    for (const warning of warnings) {
      expect(warning.label.length).toBeGreaterThan(0);
      expect(warning.title.length).toBeGreaterThan(0);
      expect(warning.suggestion.length).toBeGreaterThan(0);
    }
  });

  it('riconosce la trasparenza segnalata dal validator', () => {
    const opacityIssue: ValidationIssue = {
      elementId: 'el-3',
      type: 'WARNING',
      code: VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
      message: 'La trasparenza non è esportata in Outlook Desktop.',
    };
    const warnings = collectOutlookSimulatorWarnings('<div></div>', [
      opacityIssue,
    ]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.id).toBe('opacity');
    expect(warnings[0]?.title).toMatch(/trasparente/i);
  });
});

describe('buildOutlookSimulationHtml', () => {
  it('rimuove angoli, ombre, trasformazioni e linearizza flex/grid', () => {
    const html = `
      <html>
        <head>
          <style>
            .card { border-radius: 12px; display: flex; gap: 8px; }
          </style>
        </head>
        <body>
          <div style="border-radius: 12px; box-shadow: 0 4px 8px #000;
            text-shadow: 1px 1px #000; display: grid; opacity: 0.5;
            transform: rotate(10deg); background: #fff linear-gradient(#fff, #000);">
            Contenuto
          </div>
        </body>
      </html>`;
    const simulated = buildOutlookSimulationHtml(html);
    expect(simulated).not.toContain('border-radius: 12px');
    expect(simulated).not.toContain('box-shadow: 0 4px 8px');
    expect(simulated).not.toContain('text-shadow: 1px 1px');
    expect(simulated).not.toContain('opacity: 0.5');
    expect(simulated).not.toContain('transform: rotate(10deg)');
    expect(simulated).not.toMatch(/display:\s*(?:flex|grid)\b/i);
    expect(simulated).not.toContain('gap: 8px');
    expect(simulated).toContain('display: block');
    expect(simulated).toContain('background-color: #fff');
    expect(simulated).toContain('Contenuto');
    expect(simulated).toContain('data-outlook-simulation="true"');
    // L'HTML originale non viene modificato.
    expect(html).toContain('border-radius: 12px');
    expect(html).toContain('display: flex');
  });

  it('mantiene le immagini caricabili con alt e sfondo di ripiego', () => {
    const html =
      '<img src="https://example.com/foto.png" alt="Foto" ' +
      'width="120" height="80" style="border: 1px solid #000;" />';
    const simulated = buildOutlookSimulationHtml(html);
    expect(simulated).toContain('<img');
    expect(simulated).toContain('src="https://example.com/foto.png"');
    expect(simulated).toContain('alt="Foto"');
    expect(simulated).toContain('background-color:#e2e8f0');
    expect(simulated).toContain('border: 1px solid #000');
  });

  it('sostituisce immagini non supportate con segnaposto e alt', () => {
    const html =
      '<img src="data:image/png;base64,AAAA" alt="A &amp; B" ' +
      'width="120" height="80" />';
    const simulated = buildOutlookSimulationHtml(html);
    expect(simulated).not.toContain('<img');
    expect(simulated).toContain('role="img"');
    expect(simulated).toContain('aria-label="A &amp; B"');
    expect(simulated).toContain('>A &amp; B</div>');
    expect(simulated).not.toContain('&amp;amp;');
    expect(simulated).toContain('width:120px');
    expect(simulated).toContain('min-height:80px');
    expect(simulated).toContain('background-color:#e2e8f0');
  });

  it('usa un segnaposto con etichetta predefinita se manca alt', () => {
    const simulated = buildOutlookSimulationHtml(
      '<img src="asset:locale-1" />',
    );
    expect(simulated).not.toContain('<img');
    expect(simulated).toContain('Immagine non disponibile');
    expect(simulated).toContain('width:100%');
  });

  it('aggiunge alt predefinito e inietta lo stile simulato senza head', () => {
    const simulated = buildOutlookSimulationHtml(
      '<img src="https://example.com/a.png" width="50" height="50" />',
    );
    expect(simulated).toContain('alt="Immagine"');
    expect(simulated.startsWith('<style data-outlook-simulation="true">')).toBe(
      true,
    );
  });

  it('non altera pseudo-selettori e mantiene il resto del CSS', () => {
    const html =
      '<style>a:hover { color: #00f; } .t { font-size: 14px; display: flex; }</style>' +
      '<a href="https://example.com" style="font-weight: bold;">Link</a>';
    const simulated = buildOutlookSimulationHtml(html);
    expect(simulated).toContain('a:hover { color: #00f; }');
    expect(simulated).toContain('font-size: 14px');
    expect(simulated).toContain('display: block');
    expect(simulated).toContain('font-weight: bold');
  });
});
