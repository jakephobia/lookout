import { describe, expect, it } from 'vitest';
import { getCanvasDropPoint } from '../hooks/useElementDrag';

describe('getCanvasDropPoint', () => {
  it('converts screen coordinates through stage pan and zoom', () => {
    expect(
      getCanvasDropPoint(450, 330, {
        left: 100,
        top: 50,
        stageX: -50,
        stageY: 10,
        scaleX: 2,
        scaleY: 1.5,
      }),
    ).toEqual({ x: 200, y: 180 });
  });

  it('falls back to a unit scale instead of dividing by zero', () => {
    expect(
      getCanvasDropPoint(150, 80, {
        left: 100,
        top: 50,
        stageX: 0,
        stageY: 0,
        scaleX: 0,
        scaleY: 0,
      }),
    ).toEqual({ x: 50, y: 30 });
  });
});
