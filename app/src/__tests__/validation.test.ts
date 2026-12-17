import { describe, expect, it } from 'vitest';
import {
  VALIDATION_CODES,
  type ValidationCode,
  getGlobalStatus,
  validateElement,
  validateHtmlString,
  validateOutlookCompatibility,
} from '../compiler/safeOutlookValidator';
import type { CanvasElement, PageSettings } from '../store/types';
import type { Project } from '../storage/types';

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'el-1',
    type: 'TEXT',
    x: 20,
    y: 30,
    width: 200,
    height: 40,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    text: 'Testo',
    fontFamily: 'Arial',
    fontSize: 16,
    color: '#1e293b',
    fontWeight: 'normal',
    textAlign: 'left',
    lineHeight: 1.2,
    letterSpacing: 0,
    fill: 'transparent',
    stroke: '#cbd5e1',
    strokeWidth: 0,
    borderStyle: 'none',
    cornerRadius: 0,
    imageSrc: null,
    label: 'Testo',
    ...overrides,
  };
}

function makeProject(elements: CanvasElement[]): Project {
  const page: PageSettings = {
    width: 600,
    height: 900,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: false,
  };
  const now = '2026-12-04T00:00:00.000Z';
  return {
    id: 'project-1',
    name: 'Test',
    version: 1,
    data: { elements, page, assets: [], presets: [] },
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Catena di container annidati: l'elemento i-th Ã¨ figlio del precedente.
 * Utile per testare NESTING_TOO_DEEP e CONTAINER_LIMIT_EXCEEDED.
 */
function makeChain(length: number): CanvasElement[] {
  const elements: CanvasElement[] = [];
  for (let i = 0; i < length; i += 1) {
    const parent = elements[elements.length - 1];
    elements.push(
      makeElement({
        id: `n${i}`,
        type: 'CONTAINER',
        parentId: parent?.id,
      }),
    );
  }
  return elements;
}

function findIssueByCode(
  issues: ReturnType<typeof validateElement>,
  code: ValidationCode,
) {
  return issues.find(i => i.code === code);
}

describe('VALIDATION_CODES - input â†’ code + message + fixHint', () => {
  it("TAG_NOT_ALLOWED: tag sconosciuto nell'HTML generato", () => {
    const issues = validateHtmlString(
      '<html><head><title>T</title></head><body><unknown>ciao</unknown></body></html>',
    );
    const issue = issues.find(i => i.code === 'TAG_NOT_ALLOWED');
    expect(issue).toBeDefined();
    expect(issue!.type).toBe('ERROR');
    expect(issue!.code).toBe('TAG_NOT_ALLOWED');
    expect(issue!.message).toContain("Tag 'unknown'");
    expect(issue!.fixHint).toBeDefined();
  });

  it('ATTRIBUTE_NOT_ALLOWED: attributo fuori whitelist', () => {
    const issues = validateHtmlString(
      '<table role="presentation" onclick="alert(1)"></table>',
    );
    const issue = issues.find(i => i.code === 'ATTRIBUTE_NOT_ALLOWED');
    expect(issue).toBeDefined();
    expect(issue!.type).toBe('ERROR');
    expect(issue!.code).toBe('ATTRIBUTE_NOT_ALLOWED');
    expect(issue!.message).toContain("Attributo 'onclick'");
    expect(issue!.fixHint).toBeDefined();
  });

  it('BORDER_RADIUS_NOT_SUPPORTED: elemento con angoli arrotondati', () => {
    const element = makeElement({ type: 'SHAPE', cornerRadius: 8 }); // â†’ border-radius: 8px
    const issues = validateElement(element);
    const issue = findIssueByCode(
      issues,
      VALIDATION_CODES.BORDER_RADIUS_NOT_SUPPORTED,
    );
    expect(issue).toBeDefined();
    expect(issue!.type).toBe('WARNING');
    expect(issue!.code).toBe('BORDER_RADIUS_NOT_SUPPORTED');
    expect(issue!.message).toContain('border-radius');
    expect(issue!.message).toContain('VML fallback');
    expect(issue!.fixHint).toBeDefined();
  });

  it('BORDER_RADIUS_NOT_SUPPORTED: pulsante con bordi arrotondati (rounded)', () => {
    const element = makeElement({ type: 'BUTTON', shapeType: 'rounded' });
    const issues = validateElement(element);
    const roundedIssue = issues.find(
      i =>
        i.code === VALIDATION_CODES.BORDER_RADIUS_NOT_SUPPORTED &&
        i.message.includes('bordi arrotondati'),
    );
    expect(roundedIssue).toBeDefined();
    expect(roundedIssue!.type).toBe('WARNING');
    expect(roundedIssue!.fixHint).toBeDefined();
  });

  it('BORDER_RADIUS 0 non genera BORDER_RADIUS_NOT_SUPPORTED', () => {
    const element = makeElement({ cornerRadius: 0 });
    const issues = validateElement(element);
    expect(
      issues.some(i => i.code === VALIDATION_CODES.BORDER_RADIUS_NOT_SUPPORTED),
    ).toBe(false);
  });

  it('NESTING_TOO_DEEP: annidamento oltre 4 livelli', () => {
    // 6 elementi in catena: depth dell'ultimo = 5 (> 4 â†’ warning)
    const elements = makeChain(6);
    const issues = validateOutlookCompatibility(makeProject(elements));

    const issue = issues.find(
      i => i.code === VALIDATION_CODES.NESTING_TOO_DEEP,
    );
    expect(issue).toBeDefined();
    expect(issue!.type).toBe('WARNING');
    expect(issue!.code).toBe('NESTING_TOO_DEEP');
    expect(issue!.message).toContain('Annidamento container profondo');
    expect(issue!.fixHint).toBeDefined();
  });

  it('CONTAINER_LIMIT_EXCEEDED: annidamento oltre 10 livelli', () => {
    // 11 elementi in catena: depth dell'ultimo = 11 (> 10 â†’ error)
    const elements = makeChain(11);
    const issues = validateOutlookCompatibility(makeProject(elements));

    const issue = issues.find(
      i => i.code === VALIDATION_CODES.CONTAINER_LIMIT_EXCEEDED,
    );
    expect(issue).toBeDefined();
    expect(issue!.type).toBe('ERROR');
    expect(issue!.code).toBe('CONTAINER_LIMIT_EXCEEDED');
    expect(issue!.message).toContain('limite massimo di 10 livelli');
    expect(issue!.fixHint).toBeDefined();
  });

  it('10 livelli sono il massimo consentito: warning ma nessun ERROR', () => {
    // 10 elementi in catena: depth dell'ultimo = 10 (hard cap incluso)
    const issues = validateOutlookCompatibility(makeProject(makeChain(10)));
    expect(
      issues.some(i => i.code === VALIDATION_CODES.CONTAINER_LIMIT_EXCEEDED),
    ).toBe(false);
    expect(issues.some(i => i.code === VALIDATION_CODES.NESTING_TOO_DEEP)).toBe(
      true,
    );
  });

  it('PROJECT_ELEMENTS_TOO_MANY: progetto con troppi elementi (> 200)', () => {
    const elements: CanvasElement[] = [];
    for (let i = 0; i < 250; i += 1) {
      elements.push(makeElement({ id: `el-${i}` }));
    }
    const issues = validateOutlookCompatibility(makeProject(elements));

    const issue = issues.find(
      i => i.code === VALIDATION_CODES.PROJECT_ELEMENTS_TOO_MANY,
    );
    expect(issue).toBeDefined();
    expect(issue!.type).toBe('WARNING');
    expect(issue!.code).toBe('PROJECT_ELEMENTS_TOO_MANY');
    expect(issue!.message).toContain('250 elementi');
    expect(issue!.fixHint).toBeDefined();
  });

  it('ogni codice VALIDATION_CODES Ã¨ definito e ha fixHint coerente', () => {
    const codes: ValidationCode[] = Object.values(VALIDATION_CODES);
    expect(codes).toHaveLength(23);
    for (const code of codes) {
      expect(code).toBeDefined();
      expect(code.length).toBeGreaterThan(0);
    }
    const expected = [
      'POSITION_NOT_SUPPORTED',
      'FLEX_GRID_NOT_SUPPORTED',
      'BORDER_RADIUS_NOT_SUPPORTED',
      'GRADIENT_NOT_SUPPORTED',
      'BOX_SHADOW_NOT_SUPPORTED',
      'TEXT_SHADOW_NOT_SUPPORTED',
      'CSS_PROPERTY_NOT_ALLOWED',
      'ATTRIBUTE_NOT_ALLOWED',
      'TAG_NOT_ALLOWED',
      'NESTING_TOO_DEEP',
      'CONTAINER_LIMIT_EXCEEDED',
      'PROJECT_ELEMENTS_TOO_MANY',
      'PARENT_CYCLE',
      'OVERLAP_NOT_SUPPORTED',
      'ASSET_URL_NOT_RESOLVABLE',
      'DATA_URI_IMAGE_NOT_EXPORTABLE',
      'HTTP_IMAGE_NOT_SECURE',
      'OBJECT_FIT_NOT_SUPPORTED',
      'URL_NOT_ALLOWED',
      'RGBA_NOT_SUPPORTED',
      'IMAGE_MISSING_DIMENSIONS',
      'FONT_WITHOUT_FALLBACK',
      'COMPILE_FAILED',
    ];
    for (const c of expected) {
      expect(codes).toContain(c as ValidationCode);
    }
  });

  it('RGBA_NOT_SUPPORTED: colore con alpha produce WARNING e PARTIAL', () => {
    const element = makeElement({ color: 'rgba(30, 41, 59, 0.55)' });
    const issues = validateElement(element);
    const issue = findIssueByCode(issues, VALIDATION_CODES.RGBA_NOT_SUPPORTED);

    expect(issue).toBeDefined();
    expect(issue!.type).toBe('WARNING');
    expect(issue!.message).toContain('alpha/HSL');
    expect(issue!.fixHint).toBeDefined();
    expect(getGlobalStatus(issues)).toBe('PARTIAL');
  });

  it('RGBA_NOT_SUPPORTED: hsl/hsla richiede approssimazione solida', () => {
    const element = makeElement({ color: 'hsla(210, 40%, 20%, 0.5)' });
    const issues = validateElement(element);
    expect(
      issues.some(
        issue =>
          issue.code === VALIDATION_CODES.RGBA_NOT_SUPPORTED &&
          issue.type === 'WARNING',
      ),
    ).toBe(true);
  });

  it('FONT_WITHOUT_FALLBACK: font senza virgola produce WARNING', () => {
    const element = makeElement({ fontFamily: 'Comic Sans MS' });
    const issues = validateElement(element);
    const issue = findIssueByCode(
      issues,
      VALIDATION_CODES.FONT_WITHOUT_FALLBACK,
    );

    expect(issue).toBeDefined();
    expect(issue!.type).toBe('WARNING');
    expect(issue!.message).toContain('Comic Sans MS');
    expect(issue!.fixHint).toContain('fallback');
  });

  it('FONT_WITHOUT_FALLBACK: i font whitelist hanno giÃ  lo stack completo', () => {
    const issues = validateElement(makeElement({ fontFamily: 'Arial' }));
    expect(
      issues.some(
        issue => issue.code === VALIDATION_CODES.FONT_WITHOUT_FALLBACK,
      ),
    ).toBe(false);
  });

  it('IMAGE_MISSING_DIMENSIONS: immagine senza width/height numerici', () => {
    const missing = validateHtmlString(
      '<img src="https://cdn.example.com/a.png" alt="A" />',
    );
    const missingIssue = missing.find(
      issue => issue.code === VALIDATION_CODES.IMAGE_MISSING_DIMENSIONS,
    );
    expect(missingIssue).toBeDefined();
    expect(missingIssue!.type).toBe('WARNING');

    const valid = validateHtmlString(
      '<img src="https://cdn.example.com/a.png" alt="A" width="120" height="80" border="0" />',
    );
    expect(
      valid.some(
        issue => issue.code === VALIDATION_CODES.IMAGE_MISSING_DIMENSIONS,
      ),
    ).toBe(false);

    const elementIssues = validateElement(
      makeElement({
        type: 'IMAGE',
        src: 'https://cdn.example.com/a.png',
        width: 0,
        height: 0,
      }),
    );
    const elementIssue = elementIssues.find(
      issue => issue.code === VALIDATION_CODES.IMAGE_MISSING_DIMENSIONS,
    );
    expect(elementIssue).toBeDefined();
    expect(elementIssue!.type).toBe('WARNING');
  });

  it('whitelist: bgcolor è consentito sulle tabelle (barra della lingua)', () => {
    const issues = validateHtmlString(
      '<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="300" class="lk-lang-table" bgcolor="#2563eb"><tr><td align="center" valign="middle">IT</td></tr></table>',
    );
    expect(
      issues.some(
        issue => issue.code === VALIDATION_CODES.ATTRIBUTE_NOT_ALLOWED,
      ),
    ).toBe(false);
    expect(issues).toHaveLength(0);
  });

  it('whitelist: lang e namespace html/xmlns sono consentiti', () => {
    const issues = validateHtmlString(
      '<html lang="it" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"></html>',
    );
    expect(
      issues.some(
        issue => issue.code === VALIDATION_CODES.ATTRIBUTE_NOT_ALLOWED,
      ),
    ).toBe(false);
  });

  it('whitelist: <br> Ã¨ consentito per gli a capo del testo', () => {
    const issues = validateHtmlString(
      '<div>Riga 1<br>Riga 2<br />Riga 3</div>',
    );
    expect(issues).toHaveLength(0);
  });

  it('accetta il fallback forme con border-radius/glifi ma rifiuta style non sicuri', () => {
    const allowed = validateHtmlString(
      '<div style="background-color:transparent;border:0;color:#dbeafe;font-family:\'Segoe UI Symbol\',Arial,sans-serif;text-align:center">&#9733;</div>',
    );
    expect(allowed).toHaveLength(0);

    const shapeTable = validateHtmlString(
      '<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="160" class="lk-shape-table"><tr><td width="160" height="80" align="center" valign="middle" style="width:160px;height:80px;background-color:#dbeafe;border-color:#2563eb;border-width:2px;border-style:solid;border-radius:14px;box-sizing:border-box;text-align:center;vertical-align:middle;line-height:80px;color:#1e293b;font-family:Arial, Helvetica, sans-serif;font-size:16px">Box</td></tr></table>',
    );
    expect(shapeTable).toHaveLength(0);

    const buttonTable = validateHtmlString(
      '<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="200" class="lk-button-table"><tr><td width="200" height="50" align="center" valign="middle" style="width:200px;height:50px;background-color:#2563eb;border-radius:10px;box-sizing:border-box;text-align:center;vertical-align:middle"><a href="https://example.com" style="display:inline-block;text-decoration:none;color:#ffffff;font-family:Arial, Helvetica, sans-serif;font-size:16px;line-height:50px;width:100%;text-align:center">CTA</a></td></tr></table>',
    );
    expect(buttonTable).toHaveLength(0);

    const dangerous = validateHtmlString(
      '<div style="clip-path:url(javascript:alert(1));background:expression(alert(1))">x</div>',
    );
    expect(
      dangerous.filter(
        issue => issue.code === VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
      ).length,
    ).toBeGreaterThan(0);
  });

  it('GRADIENT_NOT_SUPPORTED: fill con gradiente produce background-image', () => {
    const element = makeElement({
      type: 'SHAPE',
      fill: 'linear-gradient(90deg, #ffffff, #000000)',
    });
    const issues = validateElement(element);
    expect(
      issues.some(
        issue => issue.code === VALIDATION_CODES.GRADIENT_NOT_SUPPORTED,
      ),
    ).toBe(true);
  });

  it('PARENT_CYCLE: ciclo di parentId produce UNSAFE', () => {
    const first = makeElement({
      id: 'a',
      type: 'CONTAINER',
      parentId: 'b',
    });
    const second = makeElement({
      id: 'b',
      type: 'CONTAINER',
      parentId: 'a',
    });
    const issues = validateOutlookCompatibility(makeProject([first, second]));
    expect(
      issues.some(issue => issue.code === VALIDATION_CODES.PARENT_CYCLE),
    ).toBe(true);
    expect(getGlobalStatus(issues)).toBe('UNSAFE');
  });

  it('OVERLAP_NOT_SUPPORTED: root sovrapposti producono warning', () => {
    const first = makeElement({ id: 'a', x: 10, y: 10 });
    const second = makeElement({ id: 'b', x: 20, y: 20 });
    const issues = validateOutlookCompatibility(makeProject([first, second]));
    expect(
      issues.some(
        issue => issue.code === VALIDATION_CODES.OVERLAP_NOT_SUPPORTED,
      ),
    ).toBe(true);
  });

  it('validateHtmlString rifiuta URL e style non sicuri', () => {
    const issues = validateHtmlString(
      '<a href="javascript:alert(1)" style="background:url(javascript:alert(1))">x</a>',
    );
    expect(
      issues.some(issue => issue.code === VALIDATION_CODES.URL_NOT_ALLOWED),
    ).toBe(true);
    expect(
      issues.some(
        issue => issue.code === VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
      ),
    ).toBe(true);
  });

  it('rifiuta un colore pagina con injection CSS', () => {
    const project = makeProject([makeElement()]);
    project.data.page.backgroundColor =
      '#fff;display:flex;background-image:url(https://evil.example/x)';
    const issues = validateOutlookCompatibility(project);
    expect(
      issues.some(
        issue => issue.type === 'ERROR' && issue.elementId === 'project',
      ),
    ).toBe(true);
  });
});

describe('getGlobalStatus - combinazioni SAFE / PARTIAL / UNSAFE', () => {
  it('SAFE: zero ERROR e zero WARNING', () => {
    expect(getGlobalStatus([])).toBe('SAFE');
  });

  it('PARTIAL: zero ERROR, almeno un WARNING', () => {
    const issues = [
      {
        elementId: 'e',
        type: 'WARNING' as const,
        code: 'CSS_PROPERTY_NOT_ALLOWED',
        message: 'prova',
        fixHint: 'hint',
      },
    ];
    expect(getGlobalStatus(issues)).toBe('PARTIAL');
  });

  it('UNSAFE: almeno un ERROR', () => {
    const issues = [
      {
        elementId: 'e',
        type: 'ERROR' as const,
        code: 'POSITION_NOT_SUPPORTED',
        message: 'prova',
        fixHint: 'hint',
      },
    ];
    expect(getGlobalStatus(issues)).toBe('UNSAFE');
  });

  it('UNSAFE prevale su PARTIAL se coesistono ERROR e WARNING', () => {
    const issues = [
      {
        elementId: 'e',
        type: 'ERROR' as const,
        code: 'CONTAINER_LIMIT_EXCEEDED',
        message: 'troppo profondo',
        fixHint: 'riduci',
      },
      {
        elementId: 'e2',
        type: 'WARNING' as const,
        code: 'NESTING_TOO_DEEP',
        message: 'profondo',
        fixHint: 'riduci',
      },
    ];
    expect(getGlobalStatus(issues)).toBe('UNSAFE');
  });

  it('progetto reale pulito produce SAFE (regressione dopo fix editor-only CSS)', () => {
    const element = makeElement(); // nessun cornerRadius, rotation 0
    const project = makeProject([element]);
    const issues = validateOutlookCompatibility(project);
    expect(getGlobalStatus(issues)).toBe('SAFE');
  });

  it('progetto reale con angoli arrotondati produce PARTIAL', () => {
    const element = makeElement({ type: 'SHAPE', cornerRadius: 12 }); // border-radius â†’ WARNING
    const project = makeProject([element]);
    const issues = validateOutlookCompatibility(project);
    expect(getGlobalStatus(issues)).toBe('PARTIAL');
  });

  it('progetto reale con annidamento oltre 10 produce UNSAFE', () => {
    // 11 elementi in catena: depth dell'ultimo = 11 (> 10 â†’ error â†’ UNSAFE)
    const elements = makeChain(11);
    const project = makeProject(elements);
    const issues = validateOutlookCompatibility(project);
    expect(getGlobalStatus(issues)).toBe('UNSAFE');
  });
});
