import type { CanvasElement, PageSettings, ViewSettings } from '../store/types';

export type { CanvasElement, PageSettings, ViewSettings } from '../store/types';

export interface AssetRef {
  id: string;
  type: 'image' | 'svg' | 'gif';
  name: string;
  hash: string;
}

export interface Asset {
  id: string;
  type: 'image' | 'svg' | 'gif';
  name: string;
  hash: string;
  blob: Blob;
}

export interface Preset {
  id: string;
  name: string;
  type: 'TextPreset' | 'ShapePreset' | 'ButtonPreset';
  [key: string]: unknown;
}

export interface ProjectData {
  elements: CanvasElement[];
  page: PageSettings;
  assets: AssetRef[];
  presets: Preset[];
}

export interface Project {
  id: string;
  name: string;
  version: number;
  /** Tag libero del progetto; vuoto per i progetti salvati prima di W15. */
  tag?: string;
  dirty?: boolean;
  data: ProjectData;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectVersion {
  id: string;
  projectId: string;
  /** Timestamp epoch ms, monotono per progetto, usato per l'ordinamento. */
  createdAt: number;
  savedAt: string;
  project: Project;
}

export interface ProjectStore {
  project: Project | null;
  elements: CanvasElement[];
  selectedIds: string[];
  page: PageSettings;
  view: ViewSettings;
  dirty: boolean;
}
