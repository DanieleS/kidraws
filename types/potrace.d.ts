/**
 * potrace non ha tipi propri: qui c'e' solo la fetta che usa
 * tools/import-art.ts (la vettorizzazione di un buffer PNG).
 */
declare module 'potrace' {
  export interface TraceOptions {
    threshold?: number;
    turdSize?: number;
    alphaMax?: number;
    optTolerance?: number;
    optCurve?: boolean;
    blackOnWhite?: boolean;
    color?: string;
    background?: string;
    turnPolicy?: string;
  }

  export function trace(
    input: Buffer | string,
    options: TraceOptions,
    callback: (err: Error | null, svg: string) => void,
  ): void;
}
