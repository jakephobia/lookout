import { describe, expect, it } from 'vitest';
import {
  OUTLOOK_COLUMNS,
  OUTLOOK_ROW_STEP,
  getColumnLines,
  getColumnWidth,
  getRowLines,
  getSnapGuideTargets,
  snapElementToGuides,
  snapElementX,
  snapElementY,
  snapResizeBox,
  snapResizeBoxToGuides,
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

describe('griglia Outlook a righe orizzontali', () => {
  it('passo orizzontale fisso e intero di 20 px', () => {
    expect(OUTLOOK_ROW_STEP).toBe(20);
    expect(Number.isInteger(OUTLOOK_ROW_STEP)).toBe(true);
  });

  it('linee da 0 a pageHeight inclusa sui multipli del passo', () => {
    expect(getRowLines(100)).toEqual([0, 20, 40, 60, 80, 100]);
    const lines = getRowLines(900);
    expect(lines).toHaveLength(46);
    expect(lines[0]).toBe(0);
    expect(lines[lines.length - 1]).toBe(900);
  });

  it('ogni linea è un multiplo intero del passo', () => {
    for (const line of getRowLines(910)) {
      expect(Number.isInteger(line)).toBe(true);
      expect(line % OUTLOOK_ROW_STEP).toBe(0);
    }
  });

  it('pageHeight non multiplo del passo: ultima linea sul multiplo precedente', () => {
    expect(getRowLines(90)).toEqual([0, 20, 40, 60, 80]);
    expect(getRowLines(19)).toEqual([0]);
  });

  it('nessuna linea per pagine non valide', () => {
    expect(getRowLines(0)).toEqual([]);
    expect(getRowLines(-20)).toEqual([]);
    expect(getRowLines(Number.NaN)).toEqual([]);
  });
});

describe('snapElementY', () => {
  it('aggancia il bordo superiore alla riga entro soglia', () => {
    // Bordo superiore 58 → riga 60 (2 px); il bordo inferiore 165 è fuori.
    expect(snapElementY({ y: 58, height: 107, pageHeight: 900 })).toEqual({
      y: 60,
      guideY: 60,
      snapped: true,
    });
  });

  it('aggancia il bordo inferiore alla riga entro soglia', () => {
    // Altezza non multipla: il superiore 52 dista 8 dalla riga 60, mentre il
    // bordo inferiore 159 dista 1 dalla riga 160.
    expect(snapElementY({ y: 52, height: 107, pageHeight: 900 })).toEqual({
      y: 53,
      guideY: 160,
      snapped: true,
    });
  });

  it('segnala aggancio quando un bordo è già sulla riga', () => {
    expect(snapElementY({ y: 200, height: 100, pageHeight: 900 })).toEqual({
      y: 200,
      guideY: 200,
      snapped: true,
    });
  });

  it('fuori soglia non aggancia e non mostra guida', () => {
    // Residuo 7.4 mod 20 verso l'alto e verso il basso: nessuna riga a <= 6.
    expect(snapElementY({ y: 27.4, height: 20, pageHeight: 900 })).toEqual({
      y: 27,
      guideY: null,
      snapped: false,
    });
  });

  it('rispetta la soglia personalizzata', () => {
    // Bordo superiore 54 → riga 60 dista 6; bordo inferiore 154 → riga 160
    // dista 6 (a parità vince il superiore).
    expect(
      snapElementY({ y: 54, height: 100, pageHeight: 900, threshold: 6 }),
    ).toEqual({ y: 60, guideY: 60, snapped: true });
    expect(
      snapElementY({ y: 54, height: 100, pageHeight: 900, threshold: 5 }),
    ).toEqual({ y: 54, guideY: null, snapped: false });
  });

  it('clampa in alto a 0', () => {
    expect(snapElementY({ y: -50, height: 100, pageHeight: 900 })).toEqual({
      y: 0,
      guideY: null,
      snapped: false,
    });
    // y=-4 è comunque entro soglia dalla riga 0: aggancia a 0.
    expect(snapElementY({ y: -4, height: 100, pageHeight: 900 })).toEqual({
      y: 0,
      guideY: 0,
      snapped: true,
    });
  });

  it('clampa in basso a pageHeight - height', () => {
    expect(snapElementY({ y: 850, height: 100, pageHeight: 900 })).toEqual({
      y: 800,
      guideY: null,
      snapped: false,
    });
  });

  it('restituisce valori finali interi anche con input frazionari', () => {
    // Bordo inferiore 117.8 → riga 120: y = 120 - 10.3 = 109.7 → 110.
    expect(snapElementY({ y: 107.5, height: 10.3, pageHeight: 900 })).toEqual({
      y: 110,
      guideY: 120,
      snapped: true,
    });
  });

  it('elemento alto quanto (o più) la pagina resta in y=0 senza aggancio', () => {
    expect(snapElementY({ y: 100, height: 900, pageHeight: 900 })).toEqual({
      y: 0,
      guideY: null,
      snapped: false,
    });
    expect(snapElementY({ y: 100, height: 950, pageHeight: 900 })).toEqual({
      y: 0,
      guideY: null,
      snapped: false,
    });
  });

  it('pagina non valida: y azzerata, nessun aggancio', () => {
    expect(snapElementY({ y: 100, height: 100, pageHeight: 0 })).toEqual({
      y: 0,
      guideY: null,
      snapped: false,
    });
    expect(
      snapElementY({ y: 100, height: 100, pageHeight: Number.NaN }),
    ).toEqual({ y: 0, guideY: null, snapped: false });
  });

  it('usa le righe della pagina anche se non è multiplo del passo', () => {
    // pageHeight 90: l'ultima riga è 80.
    expect(snapElementY({ y: 78, height: 10, pageHeight: 90 })).toEqual({
      y: 80,
      guideY: 80,
      snapped: true,
    });
  });
});

describe('snapResizeBox', () => {
  it('aggancia i quattro bordi alle linee di colonna e riga', () => {
    const result = snapResizeBox({
      x: 48,
      y: 58,
      width: 104,
      height: 43,
      pageWidth: 600,
      pageHeight: 900,
    });
    expect(result).toEqual({
      x: 50,
      y: 60,
      width: 100,
      height: 40,
      guideX: 50,
      guideY: 100,
      snapped: true,
    });
  });

  it('aggancia solo il bordo destro mobile mantenendo il sinistro', () => {
    expect(
      snapResizeBox({
        x: 50,
        y: 100,
        width: 103,
        height: 100,
        pageWidth: 600,
        pageHeight: 900,
      }),
    ).toEqual({
      x: 50,
      y: 100,
      width: 100,
      height: 100,
      guideX: 50,
      guideY: 100,
      snapped: true,
    });
  });

  it('rispetta la soglia personalizzata', () => {
    const noSnap = snapResizeBox({
      x: 44,
      y: 110,
      width: 100,
      height: 100,
      pageWidth: 600,
      pageHeight: 900,
      threshold: 3,
    });
    expect(noSnap).toMatchObject({
      x: 44,
      y: 110,
      width: 100,
      height: 100,
      snapped: false,
    });
    const snapped = snapResizeBox({
      x: 44,
      y: 110,
      width: 100,
      height: 100,
      pageWidth: 600,
      pageHeight: 900,
      threshold: 6,
    });
    expect(snapped).toMatchObject({
      x: 50,
      y: 110,
      width: 100,
      height: 100,
      snapped: true,
    });
  });

  it('clampa il box dentro la pagina e restituisce interi', () => {
    expect(
      snapResizeBox({
        x: 560,
        y: 850,
        width: 100,
        height: 100,
        pageWidth: 600,
        pageHeight: 900,
      }),
    ).toEqual({
      x: 500,
      y: 800,
      width: 100,
      height: 100,
      guideX: null,
      guideY: null,
      snapped: false,
    });
    const fractional = snapResizeBox({
      x: 50.4,
      y: 100,
      width: 99.6,
      height: 100,
      pageWidth: 600,
      pageHeight: 900,
    });
    expect(Number.isInteger(fractional.x)).toBe(true);
    expect(Number.isInteger(fractional.y)).toBe(true);
    expect(Number.isInteger(fractional.width)).toBe(true);
    expect(Number.isInteger(fractional.height)).toBe(true);
    expect(fractional).toMatchObject({
      x: 50,
      y: 100,
      width: 100,
      height: 100,
    });
  });

  it('con bordo destro fisso aggancia solo il bordo sinistro', () => {
    expect(
      snapResizeBox({
        x: 47,
        y: 100,
        width: 203,
        height: 100,
        pageWidth: 600,
        pageHeight: 900,
        fixedEdges: { left: false, right: true, top: true, bottom: false },
      }),
    ).toMatchObject({ x: 50, y: 100, width: 200, height: 100 });
  });

  it('con preserveAspectRatio mantiene il rapporto anche se lo snap confligge', () => {
    const result = snapResizeBox({
      x: 50,
      y: 100,
      width: 153,
      height: 76.5,
      pageWidth: 600,
      pageHeight: 900,
      preserveAspectRatio: true,
      fixedEdges: { left: true, top: true, right: false, bottom: false },
    });
    expect(result.width / result.height).toBeCloseTo(2, 5);
    expect(result).toMatchObject({ x: 50, y: 100, width: 150, height: 75 });
    expect(result.guideX).not.toBeNull();
    expect(result.guideY).toBeNull();
    expect(result.snapped).toBe(true);
  });
});

describe('getSnapGuideTargets', () => {
  const elements = [
    { id: 'parent', x: 0, y: 0, width: 200, height: 100 },
    { id: 'child', x: 10, y: 10, width: 100, height: 50, parentId: 'parent' },
    {
      id: 'grandchild',
      x: 20,
      y: 20,
      width: 40,
      height: 20,
      parentId: 'child',
    },
    { id: 'other', x: 300, y: 200, width: 100, height: 80 },
    { id: 'hidden', x: 400, y: 400, width: 100, height: 100, visible: false },
    {
      id: 'hidden-child',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      parentId: 'hidden',
    },
  ];

  it('esclude l’elemento trascinato e i suoi discendenti', () => {
    expect(getSnapGuideTargets(elements, 'parent').map(t => t.id)).toEqual([
      'other',
    ]);
  });

  it('per un figlio trascinato mantiene il genitore e i fratelli visibili', () => {
    expect(getSnapGuideTargets(elements, 'child').map(t => t.id)).toEqual([
      'parent',
      'other',
    ]);
  });

  it('usa dimensioni effettive scalate e ignora elementi nascosti', () => {
    expect(
      getSnapGuideTargets([
        {
          id: 'scaled',
          x: 100,
          y: 50,
          width: 100,
          height: 40,
          scaleX: 2,
          scaleY: 0.5,
        },
        {
          id: 'hidden',
          x: 300,
          y: 300,
          width: 100,
          height: 100,
          visible: false,
        },
      ]),
    ).toEqual([{ id: 'scaled', x: 100, y: 50, width: 200, height: 20 }]);
  });
});

describe('snapElementToGuides', () => {
  const target = { id: 'a', x: 100, y: 100, width: 100, height: 100 };

  it('aggancia il bordo sinistro a un altro elemento', () => {
    const result = snapElementToGuides({
      x: 103,
      y: 300,
      width: 50,
      height: 50,
      pageWidth: 600,
      pageHeight: 900,
      targets: [target],
    });
    expect(result.x).toBe(100);
    expect(result.guideXs).toContain(100);
    expect(result.snapped).toBe(true);
  });

  it('aggancia il bordo destro a un altro elemento', () => {
    const result = snapElementToGuides({
      x: 148,
      y: 300,
      width: 50,
      height: 50,
      pageWidth: 600,
      pageHeight: 900,
      targets: [target],
    });
    expect(result.x).toBe(150);
    expect(result.guideXs).toContain(200);
    expect(result.snapped).toBe(true);
  });

  it('aggancia il centro di un elemento al centro di un altro elemento', () => {
    // Target: centro X = 150. Box largo 60: centro 153 → x 120.
    const result = snapElementToGuides({
      x: 123,
      y: 300,
      width: 60,
      height: 50,
      pageWidth: 600,
      pageHeight: 900,
      targets: [target],
    });
    expect(result.x).toBe(120);
    expect(result.guideXs).toContain(150);
    expect(result.snapped).toBe(true);
  });

  it('include il centro pagina tra le guide', () => {
    const result = snapElementToGuides({
      x: 258,
      y: 400,
      width: 80,
      height: 40,
      pageWidth: 600,
      pageHeight: 900,
    });
    // Centro del box 298 → centro pagina 300.
    expect(result.x).toBe(260);
    expect(result.guideXs).toContain(300);
  });

  it('include i bordi pagina tra le guide', () => {
    const result = snapElementToGuides({
      x: 3,
      y: 400,
      width: 100,
      height: 40,
      pageWidth: 600,
      pageHeight: 900,
    });
    expect(result.x).toBe(0);
    expect(result.guideXs).toContain(0);
  });

  it('dà priorità alle guide degli elementi rispetto alla griglia', () => {
    // Target con bordo a 145 (fuori griglia). Il box a 148 è vicino sia a
    // 145 (3 px) sia alla colonna 150 (2 px): vince la guida elemento.
    const result = snapElementToGuides({
      x: 148,
      y: 400,
      width: 50,
      height: 40,
      pageWidth: 600,
      pageHeight: 900,
      targets: [{ id: 'off-grid', x: 145, y: 600, width: 100, height: 100 }],
    });
    expect(result.x).toBe(145);
    expect(result.guideXs).toContain(145);
    expect(result.guideXs).not.toContain(150);
  });

  it('usa la griglia come fallback quando nessuna guida è vicina', () => {
    const result = snapElementToGuides({
      x: 48,
      y: 213,
      width: 100,
      height: 100,
      pageWidth: 600,
      pageHeight: 900,
    });
    expect(result.x).toBe(50);
    expect(result.guideXs).toEqual([50]);
    expect(result.y).toBe(213);
    expect(result.guideYs).toEqual([]);
    expect(result.snapped).toBe(true);
  });

  it('rispetta la soglia personalizzata', () => {
    const near = snapElementToGuides({
      x: 106,
      y: 700,
      width: 50,
      height: 40,
      pageWidth: 600,
      pageHeight: 900,
      targets: [target],
    });
    expect(near.x).toBe(100);
    const far = snapElementToGuides({
      x: 107,
      y: 700,
      width: 50,
      height: 40,
      pageWidth: 600,
      pageHeight: 900,
      targets: [target],
      threshold: 5,
    });
    expect(far.x).toBe(107);
    expect(far.guideXs).toEqual([]);
  });

  it('restituisce più guide verticali e orizzontali allineate', () => {
    const result = snapElementToGuides({
      x: 98,
      y: 98,
      width: 200,
      height: 100,
      pageWidth: 600,
      pageHeight: 900,
      targets: [{ id: 'a', x: 100, y: 100, width: 200, height: 100 }],
    });
    expect(result.x).toBe(100);
    expect(result.y).toBe(100);
    expect(result.guideXs).toEqual([100, 200, 300]);
    expect(result.guideYs).toEqual([100, 150, 200]);
  });
});

describe('snapResizeBoxToGuides', () => {
  it('aggancia il bordo destro mobile a un altro elemento', () => {
    const result = snapResizeBoxToGuides({
      x: 40,
      y: 300,
      width: 58,
      height: 80,
      pageWidth: 600,
      pageHeight: 900,
      fixedEdges: { left: true, right: false, top: true, bottom: true },
      targets: [{ id: 'a', x: 100, y: 600, width: 100, height: 100 }],
    });
    expect(result.x).toBe(40);
    expect(result.width).toBe(60);
    expect(result.guideXs).toContain(100);
    expect(result.guideX).toBe(100);
    expect(result.snapped).toBe(true);
  });

  it('aggancia il centro del box al centro pagina durante il resize', () => {
    const result = snapResizeBoxToGuides({
      x: 100,
      y: 300,
      width: 397,
      height: 100,
      pageWidth: 600,
      pageHeight: 900,
      fixedEdges: { left: true, right: false, top: true, bottom: true },
    });
    // Bordo destro 497 → centro 298.5; snap al centro pagina 300 → width 400.
    expect(result.x).toBe(100);
    expect(result.width).toBe(400);
    expect(result.guideXs).toContain(300);
    expect(result.snapped).toBe(true);
  });

  it('restituisce più guide allineate durante il resize', () => {
    const result = snapResizeBoxToGuides({
      x: 100,
      y: 300,
      width: 98,
      height: 80,
      pageWidth: 600,
      pageHeight: 900,
      fixedEdges: { left: true, right: false, top: true, bottom: true },
      targets: [{ id: 'a', x: 100, y: 600, width: 100, height: 100 }],
    });
    expect(result.width).toBe(100);
    expect(result.guideXs).toEqual([100, 150, 200]);
  });

  it('mantiene preserveAspectRatio e la logica esistente con i target', () => {
    const result = snapResizeBoxToGuides({
      x: 50,
      y: 100,
      width: 153,
      height: 76.5,
      pageWidth: 600,
      pageHeight: 900,
      preserveAspectRatio: true,
      fixedEdges: { left: true, top: true, right: false, bottom: false },
      targets: [],
    });
    expect(result.width / result.height).toBeCloseTo(2, 5);
    expect(result).toMatchObject({ x: 50, y: 100, width: 150, height: 75 });
    expect(result.guideX).not.toBeNull();
    expect(result.guideY).toBeNull();
    expect(result.snapped).toBe(true);
  });
});
