/**
 * bridge.d.ts — il "ponte" che l'app appende a `window`.
 *
 * Serve ai test in tools/ (che guidano l'app da fuori con Playwright) e per
 * smanettare dalla console del browser. Sta in un file di tipi perche' lo
 * usano due mondi diversi: main.ts lo assegna, gli script di tools/ lo
 * leggono; se cambia il ponte, tutti e due smettono di compilare.
 */

import type { ToolId } from './brushes.js';
import type { Page } from './pages.js';
import type { RegionMap } from './regions.js';
import type { Sounds } from './sounds.js';

/** Lo stato dell'app: strumento, colore, misura, adesivo, palm rejection. */
export interface AppState {
  page: Page | null;
  tool: ToolId;
  color: string;
  /** moltiplicatore dello spessore (le tre misure S/M/L) */
  size: number;
  sticker: string;
  penOnly: boolean;
}

export interface AppBridge {
  state: AppState;
  /** la mappa delle aree del disegno aperto, null mentre carica */
  regions(): RegionMap | null;
  openPage(page: Page): Promise<void>;
  undo(): void;
  clearAll(): void;
  setTool(tool: ToolId): void;
  sounds: Sounds;
  layers: {
    view: HTMLCanvasElement;
    art: HTMLCanvasElement;
    paint: HTMLCanvasElement;
    stroke: HTMLCanvasElement;
    masked: HTMLCanvasElement;
  };
  labelAt(x: number, y: number): number | null;
  size: { W: number; H: number };
}

declare global {
  interface Window {
    __pastellandia: AppBridge;
    /** Safari vecchi: il contesto audio sta ancora dietro al prefisso */
    webkitAudioContext?: typeof AudioContext;
  }
}
