export type BuiltInMetricId =
  | 'euclidean'
  | 'squared_euclidean'
  | 'manhattan'
  | 'minkowski'
  | 'chebyshev'
  | 'cosine'
  | 'correlation'
  | 'gaussian_rbf'
  | 'canberra'
  | 'bray_curtis'
  | 'hamming'
  | 'mahalanobis';

export type DistanceMetricId = BuiltInMetricId | (string & {});

export type KValue = 3 | 5 | 7;

export type ScalingMode = 'raw' | 'zscore' | 'minmax';

export interface CustomMetricDefinition {
  id: string;
  name: string;
  formula: string;
  description: string;
  createdAt: number;
}

export interface DataPoint {
  id: string;
  features: number[];
  label: string;
}

export interface Dataset {
  id: string;
  name: string;
  description: string;
  featureNames: string[];
  points: DataPoint[];
}

export interface ModelEvaluation {
  metric: DistanceMetricId;
  metricName: string;
  k: KValue;
  accuracy: number;
  macroF1: number;
  correctCount: number;
  totalCount: number;
  confusionMatrix: number[][];
  classLabels: string[];
  predictions: string[];
}

export interface DatasetProfile {
  sampleCount: number;
  featureCount: number;
  classCount: number;
  classCounts: Record<string, number>;
  scaleDisparityRatio: number;
  maxScaleFeature: string;
  minScaleFeature: string;
  outlierPercentage: number;
  maxPairwiseCorrelation: number;
  correlatedPair: [string, string] | null;
  angularPurityScore: number;
  radialPurityScore: number;
  isHighDimensional: boolean;
  cvMethod: 'LOOCV' | '10-Fold Stratified CV';
}

export interface MLReasoningReport {
  winner: ModelEvaluation;
  bestK: KValue;
  kAverages: Record<KValue, number>;
  metricAverages: Record<string, number>;
  euclideanEval: ModelEvaluation;
  manhattanEval: ModelEvaluation;
  euclideanScaledEval: ModelEvaluation;
  euclideanVerdict: 'optimal' | 'competitive' | 'unsuitable';
  headlineSummary: string;
  whyWinnerWon: string;
  euclideanAnalysis: string;
  manhattanGuidance: string;
  kSelectionAnalysis: string;
  scalingImpactNote: string;
}

export interface NeighborDetail {
  point: DataPoint;
  distance: number;
  rank: number;
}

export interface QueryAnalysis {
  predictedLabel: string;
  votes: Record<string, number>;
  neighbors: NeighborDetail[];
  kthDistance: number;
}

export interface MetricDefinition {
  id: BuiltInMetricId;
  name: string;
  shortName: string;
  category: 'Geometric' | 'Kernel & Theorem' | 'Angular & Statistical' | 'Discrete & Ratio';
  normLabel: string;
  formulaText: string;
  geometryShape: string;
  outlierSensitivity: 'Low' | 'Moderate' | 'High' | 'Very High';
  scaleSensitivity: 'Invariant' | 'Moderate' | 'High';
  studentSummary: string;
  whenToUse: string[];
  whenToAvoid: string[];
  mlUseCases: string;
}
