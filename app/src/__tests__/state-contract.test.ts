/**
 * 6.6 — State contract (PIANO-RIFATTURA-UI).
 *
 * Fotografa in modo deterministico la forma serializzabile dei dati dello
 * store dopo setProject di un fixture fisso:
 * - currentProject ridotto a id/name/version
 * - dirty
 * - page (copia con chiavi in ordine esplicito)
 * - elements ridotti a id/type/x/y
 * - conteggi history (undo/redo) e view completa (ordinata)
 *
 * Nota di contratto (evidenza Serena su useProjectStore):
 * - setProject imposta elements/page/view/history/dirty/clipboard ma NON
 *   tocca currentProject: per fissare anche currentProject nel fixture si
 *   chiama prima setCurrentProject(fixtureProject).
 * - setProject azzera history, view (zoom 1, grid false, snapEnabled true,
 *   wireframe/preview false), dirty=false e selectedIds=[]: sono i valori
 *   attesi nello snapshot, indipendenti da run precedenti.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { useProjectStore } from '../store/useProjectStore';
import type { Project } from '../storage/types';
import type { CanvasElement, PageSettings } from '../store/types';

const FIXED_NOW = '2026-12-04T00:00:00.000Z';

function makePage(): PageSettings {
  return {
    width: 600,
    height: 900,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: false,
  };
}

function makeElement(
  id: string,
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  return {
    id,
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
    content: '',
    text: '',
    fontFamily: 'Arial',
    fontSize: 16,
    color: '#1e293b',
    textAlign: 'left',
    fill: 'transparent',
    stroke: '#cbd5e1',
    strokeWidth: 0,
    borderStyle: 'none',
    imageSrc: null,
    cornerRadius: 0,
    label: '',
    ...overrides,
  };
}

function makeElements(): CanvasElement[] {
  return [
    makeElement('el-fixed-1', { type: 'TEXT', x: 20, y: 30, zIndex: 5 }),
    makeElement('el-fixed-2', {
      type: 'SHAPE',
      x: 40,
      y: 110,
      width: 160,
      height: 120,
      zIndex: 9,
      fill: '#ffffff',
      strokeWidth: 1,
      borderStyle: 'solid',
      shapeType: 'rect',
      cornerRadius: 8,
    }),
  ];
}

function makeFixtureProject(): Project {
  const elements = makeElements();
  return {
    id: 'contract-project',
    name: 'Contract fixture',
    version: 2,
    dirty: false,
    data: {
      elements,
      page: makePage(),
      assets: [],
      presets: [],
    },
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

describe('6.6 state contract', () => {
  beforeEach(() => {
    // Fixture fisso: currentProject esplicito + setProject (elements/page).
    useProjectStore.getState().setCurrentProject(makeFixtureProject());
    useProjectStore.getState().setProject({
      elements: makeElements(),
      page: makePage(),
    });
  });

  it('forma serializzabile deterministica dopo setProject', () => {
    const state = useProjectStore.getState();

    const contract = {
      currentProject: state.currentProject
        ? {
            id: state.currentProject.id,
            name: state.currentProject.name,
            version: state.currentProject.version,
          }
        : null,
      dirty: state.dirty,
      page: {
        width: state.page.width,
        height: state.page.height,
        backgroundColor: state.page.backgroundColor,
        gridSize: state.page.gridSize,
        safeOutlook: state.page.safeOutlook,
      },
      elements: state.elements.map(element => ({
        id: element.id,
        type: element.type,
        x: element.x,
        y: element.y,
      })),
      history: {
        undoCount: state.history.undoStack.length,
        redoCount: state.history.redoStack.length,
      },
      view: {
        zoom: state.view.zoom,
        grid: state.view.grid,
        snapEnabled: state.view.snapEnabled,
        wireframe: state.view.wireframe,
        preview: state.view.preview,
      },
    };

    // Chiavi in ordine esplicito: un cambio di forma deve rompere qui.
    expect(Object.keys(contract)).toEqual([
      'currentProject',
      'dirty',
      'page',
      'elements',
      'history',
      'view',
    ]);
    expect(contract).toMatchSnapshot();
  });
});
