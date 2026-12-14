import { describe, expect, it } from 'vitest';
import {
  OUTLOOK_COLUMNS,
  getColumnLines,
  getColumnWidth,
  snapElementX,
} from '../utils/snapping';

describe('griglia Outlook a 12 colonne', () => {
  it('ha 12 colonne', () => {
    expect(OUTLOOK_COLUMNS).toBe(12);
  });

  it('larghezza colonna proporzionale alla pagina (50 px su 600 px)', () => {
    expect(getColumnWidth(600)).toBe(50);
    expect(getColumnWidth(480)).toBe(40);
    expect(getColumnWidth(1200)).toBe(100);
  });

  it('larghezza colonna nulla per pagine non valide', () => {
    expect(getColumnWidth(0)).toBe(0);
    expect(getColumnWidth(-600)).toBe(0);
    expect(getColumnWidth(Number.NaN)).toBe(0);
  });

  it('linee di colonna: 13 confini da 0 alla larghezza pagina', () => {
    expect(getColumnLines(600)).toEqual([
      0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600,
    ]);
    expect(getColumnLines(480)).toHaveLength(13);
    expect(getColumnLines(480)[12]).toBe(480);
  });

  it('nessuna linea per pagine non valide', () => {
    expect(getColumnLines(0)).toEqual([]);
    expect(getColumnLines(-100)).toEqual([]);
  });
});

describe('snapElementX', () => {
  it('aggancia il bordo sinistro al confine di colonna entro soglia', () => {
    expect(snapElementX({ x: 48, width: 100, pageWidth: 600 })).toEqual({
      x: 50,
      guideX: 50,
      snapped: true,
    });
    expect(snapElementX({ x: 54, width: 100, pageWidth: 600 })).toEqual({
      x: 50,
      guideX: 50,
      snapped: true,
    });
  });

  it('aggancia il bordo destro al confine di colonna entro soglia', () => {
    // Larghezza non multipla della colonna: solo il destro è entro soglia.
    // Bordo destro a 547: il confine 550 è a 3 px.
    expect(snapElementX({ x: 440, width: 107, pageWidth: 600 })).toEqual({
      x: 443,
      guideX: 550,
      snapped: true,
    });
  });

  it('aggancia il bordo destro anche sul confine finale della pagina', () => {
    expect(snapElementX({ x: 490, width: 107, pageWidth: 600 })).toEqual({
      x: 493,
      guideX: 600,
      snapped: true,
    });
  });

  it('segnala aggancio quando il bordo è già sul confine', () => {
    expect(snapElementX({ x: 50, width: 100, pageWidth: 600 })).toEqual({
      x: 50,
      guideX: 50,
      snapped: true,
    });
  });

  it('fuori soglia non aggancia e non mostra guida', () => {
    expect(snapElementX({ x: 60, width: 100, pageWidth: 600 })).toEqual({
      x: 60,
      guideX: null,
      snapped: false,
    });
  });

  it('rispetta la soglia personalizzata', () => {
    expect(
      snapElementX({ x: 44, width: 100, pageWidth: 600, threshold: 10 }),
    ).toEqual({ x: 50, guideX: 50, snapped: true });
    expect(
      snapElementX({ x: 44, width: 100, pageWidth: 600, threshold: 3 }),
    ).toEqual({ x: 44, guideX: null, snapped: false });
  });

  it('clampa a sinistra in [0, pageWidth - width]', () => {
    expect(snapElementX({ x: -30, width: 100, pageWidth: 600 })).toEqual({
      x: 0,
      guideX: null,
      snapped: false,
    });
  });

  it('clampa a destra in [0, pageWidth - width]', () => {
    expect(snapElementX({ x: 560, width: 100, pageWidth: 600 })).toEqual({
      x: 500,
      guideX: null,
      snapped: false,
    });
  });

  it('elemento largo quanto (o più) la pagina resta in x=0 senza aggancio', () => {
    expect(snapElementX({ x: 100, width: 600, pageWidth: 600 })).toEqual({
      x: 0,
      guideX: null,
      snapped: false,
    });
    expect(snapElementX({ x: 100, width: 700, pageWidth: 600 })).toEqual({
      x: 0,
      guideX: null,
      snapped: false,
    });
  });

  it('pagina non valida: x azzerata, nessun aggancio', () => {
    expect(snapElementX({ x: 100, width: 100, pageWidth: 0 })).toEqual({
      x: 0,
      guideX: null,
      snapped: false,
    });
  });

  it('colonne proporzionali anche su pagine diverse da 600', () => {
    // Pagina 480: colonne da 40 px; x=137 (bordo destro 237) dista 3 dal 240.
    expect(snapElementX({ x: 137, width: 100, pageWidth: 480 })).toEqual({
      x: 140,
      guideX: 240,
      snapped: true,
    });
  });
});
