import { describe, expect, it } from 'vitest';
import type { TextRun } from '../store/types';
import {
  applyTextStyle,
  clearTextStyle,
  getEffectiveStyleAtOffset,
  getEffectiveStyleForRange,
  hasRichTextFormatting,
  isStyleActiveOnRange,
  normalizeRichText,
  plainTextToRichText,
  renderRichTextHtml,
  resolveTextRuns,
  richTextToPlainText,
  toggleTextStyle,
  wrapRichTextLayout,
  type RichTextWrapStyle,
} from '../utils/richText';

describe('richText normalization', () => {
  it('unisce run adiacenti con lo stesso stile e scarta quelli vuoti', () => {
    const runs: TextRun[] = [
      { text: 'Cia', bold: true },
      { text: 'o ', bold: true },
      { text: '', italic: true },
      { text: 'mondo' },
      { text: '!', bold: false },
    ];
    const normalized = normalizeRichText(runs);
    expect(normalized).toEqual([
      { text: 'Ciao ', bold: true },
      { text: 'mondo!' },
    ]);
    expect(richTextToPlainText(normalized)).toBe('Ciao mondo!');
  });

  it('convert e plain text in un unico run senza stile', () => {
    expect(plainTextToRichText('Ciao')).toEqual([{ text: 'Ciao' }]);
    expect(plainTextToRichText('')).toEqual([]);
  });

  it('resolveTextRuns usa richText solo se coerente col plain text canonico', () => {
    expect(
      resolveTextRuns('Ciao mondo', [
        { text: 'Ciao ', bold: true },
        { text: 'mondo' },
      ]),
    ).toEqual([{ text: 'Ciao ', bold: true }, { text: 'mondo' }]);
    // richText orfano (testo cambiato altrove) → fallback plain.
    expect(
      resolveTextRuns('Testo nuovo', [{ text: 'Vecchio', bold: true }]),
    ).toEqual([{ text: 'Testo nuovo' }]);
    expect(hasRichTextFormatting(resolveTextRuns('Testo nuovo', []))).toBe(
      false,
    );
  });
});

describe('richText style ranges', () => {
  it('applica grassetto solo all’intervallo spezzando e ricompattando i run', () => {
    const runs: TextRun[] = [{ text: 'Ciao mondo' }];
    const next = applyTextStyle(runs, 5, 10, { bold: true });
    expect(next).toEqual([{ text: 'Ciao ' }, { text: 'mondo', bold: true }]);
    expect(applyTextStyle(next, 0, 4, { bold: true })).toEqual([
      { text: 'Ciao', bold: true },
      { text: ' ' },
      { text: 'mondo', bold: true },
    ]);
  });

  it('toggle rimuove lo stile se l’intera selezione ce l’ha già', () => {
    const bold = applyTextStyle([{ text: 'Ciao mondo' }], 0, 4, {
      bold: true,
    });
    expect(isStyleActiveOnRange(bold, 0, 4, 'bold')).toBe(true);
    expect(isStyleActiveOnRange(bold, 0, 6, 'bold')).toBe(false);
    const toggledOff = toggleTextStyle(bold, 0, 4, 'bold');
    expect(toggledOff).toEqual([{ text: 'Ciao mondo' }]);
    const toggledPartial = toggleTextStyle(toggledOff, 2, 7, 'italic');
    expect(toggledPartial).toEqual([
      { text: 'Ci' },
      { text: 'ao mo', italic: true },
      { text: 'ndo' },
    ]);
  });

  it('normalizza intervalli fuori range e non modifica i run per selezione vuota', () => {
    const runs = [{ text: 'abc' }];
    expect(applyTextStyle(runs, 2, 2, { bold: true })).toEqual(runs);
    expect(applyTextStyle(runs, -5, 99, { underline: true })).toEqual([
      { text: 'abc', underline: true },
    ]);
  });

  it('calcola lo stile efficace al caret e sulla selezione', () => {
    const runs: TextRun[] = [
      { text: 'Ciao ', bold: true },
      { text: 'mondo', italic: true, color: '#ff0000' },
    ];
    expect(getEffectiveStyleAtOffset(runs, 2)).toEqual({ bold: true });
    expect(getEffectiveStyleAtOffset(runs, 6)).toEqual({
      italic: true,
      color: '#ff0000',
    });
    // caret subito dopo lo spazio: carattere precedente è lo spazio bold.
    expect(getEffectiveStyleAtOffset(runs, 5)).toEqual({ bold: true });
    expect(getEffectiveStyleAtOffset(runs, 7)).toEqual({
      italic: true,
      color: '#ff0000',
    });
    expect(getEffectiveStyleForRange(runs, 5, 10)).toEqual({
      italic: true,
      color: '#ff0000',
    });
    expect(getEffectiveStyleForRange(runs, 0, 4)).toEqual({ bold: true });
  });

  it('clearTextStyle rimuove tutti gli stili dall’intervallo', () => {
    const runs: TextRun[] = [
      { text: 'Ciao', bold: true, color: '#ff0000' },
      { text: ' mondo', italic: true, underline: true, fontSize: 20 },
    ];
    expect(clearTextStyle(runs, 0, 10)).toEqual([{ text: 'Ciao mondo' }]);
  });
});

describe('richText HTML export', () => {
  it('genera span con soli stili whitelisted e newline in <br>', () => {
    const html = renderRichTextHtml([
      { text: 'Ciao ' },
      { text: 'mondo', bold: true, italic: true, underline: true },
      { text: '\nriga', color: '#ff0000', fontSize: 18, fontFamily: 'Georgia' },
    ]);
    expect(html).toBe(
      'Ciao <span style="font-weight:700;font-style:italic;text-decoration:underline">mondo</span>' +
        '<span style="color:#ff0000;font-size:18px;font-family:Georgia, &#039;Times New Roman&#039;, serif"><br>riga</span>',
    );
  });

  it('escapa testo e attributi e ignora colori/font non validi', () => {
    const html = renderRichTextHtml([
      {
        text: '<script>alert("x") & \'y\'</script>',
        bold: true,
        color: 'red;background:url(x)',
        fontFamily: 'Arial;color:red',
        fontSize: -4,
      },
    ]);
    expect(html).toBe(
      '<span style="font-weight:700">&lt;script&gt;alert(&quot;x&quot;) &amp; &#039;y&#039;&lt;/script&gt;</span>',
    );
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('background');
    expect(html).not.toContain('url(');
  });

  it('mantiene la pulizia delle righe vuote finali come escapeMultilineHtml', () => {
    expect(renderRichTextHtml([{ text: 'A\nB\n\n' }])).toBe('A<br>B');
    expect(renderRichTextHtml([{ text: 'A\r\nB' }])).toBe('A<br>B');
  });
});

describe('richText wrapping', () => {
  const base: RichTextWrapStyle = {
    fontWeight: 'normal',
    italic: false,
    underline: false,
    color: '#000000',
    fontSize: 10,
    fontFamily: 'Arial',
  };
  const measure = (text: string): number => text.length * 10;

  it('avvolge a parola e mantiene gli stili sui segmenti', () => {
    const lines = wrapRichTextLayout(
      [{ text: 'Ciao ' }, { text: 'mondo', bold: true }, { text: ' bello' }],
      base,
      100,
      measure,
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]!.segments.map(segment => segment.text).join('')).toBe(
      'Ciao mondo',
    );
    expect(lines[0]!.segments[0]).toMatchObject({
      text: 'Ciao ',
      style: { fontWeight: 'normal' },
    });
    expect(lines[0]!.segments[1]).toMatchObject({
      text: 'mondo',
      style: { fontWeight: 'bold' },
    });
    expect(lines[1]!.segments.map(segment => segment.text).join('')).toBe(
      'bello',
    );
  });

  it('rispetta gli a capo espliciti e spezza parole troppo lunghe', () => {
    const lines = wrapRichTextLayout(
      [{ text: 'abcdef\nok' }],
      base,
      30,
      measure,
    );
    expect(lines.map(line => line.segments.map(s => s.text).join(''))).toEqual([
      'abc',
      'def',
      'ok',
    ]);
  });

  it('mantiene l’altezza della riga vuota uguale al font di base', () => {
    const lines = wrapRichTextLayout([{ text: 'A\n\nB' }], base, 100, measure);
    expect(lines).toHaveLength(3);
    expect(lines[0]?.fontSize).toBe(10);
    expect(lines[1]?.fontSize).toBe(10);
    expect(lines[1]?.segments).toHaveLength(0);
    expect(lines[2]?.fontSize).toBe(10);
  });

  it('marca justifiable solo per le righe di soft-wrap, non per ultima o prima di \\n', () => {
    const softWrapped = wrapRichTextLayout(
      [{ text: 'Ciao mondo bello' }],
      base,
      100,
      measure,
    );
    expect(
      softWrapped.map(line => line.segments.map(s => s.text).join('')),
    ).toEqual(['Ciao mondo', 'bello']);
    expect(softWrapped.map(line => line.justifiable)).toEqual([true, false]);

    const withExplicitNewline = wrapRichTextLayout(
      [{ text: 'Ciao mondo bello\nprova' }],
      base,
      100,
      measure,
    );
    expect(
      withExplicitNewline.map(line => line.segments.map(s => s.text).join('')),
    ).toEqual(['Ciao mondo', 'bello', 'prova']);
    expect(withExplicitNewline.map(line => line.justifiable)).toEqual([
      true,
      false,
      false,
    ]);

    const singleLine = wrapRichTextLayout(
      [{ text: 'Ciao mondo' }],
      base,
      200,
      measure,
    );
    expect(singleLine).toHaveLength(1);
    expect(singleLine[0]!.justifiable).toBe(false);
  });
});
