export interface RGBHistogram {
  r: number[];
  g: number[];
  b: number[];
}

export interface HueHistogram {
  bins: number[];
}

export interface ColorStats {
  dominantColor: string;
  meanR: number;
  meanG: number;
  meanB: number;
  redPinkPercentage: number;
}

export interface AnalysisResult {
  correctedImage: string;
  annotatedImage: string;
  croppedTLine: string;
  rgbHistogram: RGBHistogram;
  hueHistogram: HueHistogram;
  stats: ColorStats;
  tLineDetected: boolean;
  blurWarning: boolean;
  lowContrastWarning: boolean;
  multipleKitsWarning: boolean;
  warnings: string[];
}

export type ProcessingStatus = 'idle' | 'loading-cv' | 'processing' | 'done' | 'error';
