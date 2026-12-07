import {
  BuiltInMetricId,
  CustomMetricDefinition,
  DataPoint,
  Dataset,
  DatasetProfile,
  DistanceMetricId,
  KValue,
  MLReasoningReport,
  ModelEvaluation,
  QueryAnalysis,
  ScalingMode,
} from '../types/ml';
import { METRIC_DEFINITIONS, METRIC_ORDER } from '../data/metricGuide';
import { evaluateCustomFormula } from './formulaParser';

export const K_VALUES: KValue[] = [3, 5, 7];

export interface ScalerParams {
  mode: ScalingMode;
  means: number[];
  stds: number[];
  mins: number[];
  ranges: number[];
}

export interface DistanceOptions {
  minkowskiP?: number;
  gaussianSigma?: number;
  customMetrics?: CustomMetricDefinition[];
  invCov?: number[][];
}

export function getMetricDisplayName(
  metric: DistanceMetricId,
  customMetrics: CustomMetricDefinition[] = [],
  minkowskiP = 1.5
): string {
  if (metric in METRIC_DEFINITIONS) {
    const def = METRIC_DEFINITIONS[metric as BuiltInMetricId];
    return metric === 'minkowski' ? `Minkowski (p=${minkowskiP})` : def.shortName;
  }
  const found = customMetrics.find((m) => m.id === metric);
  return found ? found.name : 'Custom Metric';
}

export function fitScaler(points: DataPoint[], mode: ScalingMode): ScalerParams {
  const dims = points[0]?.features.length ?? 0;
  const means = new Array<number>(dims).fill(0);
  const stds = new Array<number>(dims).fill(1);
  const mins = new Array<number>(dims).fill(0);
  const ranges = new Array<number>(dims).fill(1);

  if (mode === 'raw' || points.length === 0) {
    return { mode, means, stds, mins, ranges };
  }

  const n = points.length;
  for (let d = 0; d < dims; d++) {
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < n; i++) {
      const v = points[i].features[d];
      sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    const mean = sum / n;
    let sqSum = 0;
    for (let i = 0; i < n; i++) {
      const diff = points[i].features[d] - mean;
      sqSum += diff * diff;
    }
    const std = Math.sqrt(sqSum / n);
    means[d] = mean;
    stds[d] = std > 1e-9 ? std : 1;
    mins[d] = min;
    ranges[d] = max - min > 1e-9 ? max - min : 1;
  }

  return { mode, means, stds, mins, ranges };
}

export function transformVector(vec: number[], scaler: ScalerParams): number[] {
  if (scaler.mode === 'raw') return vec;
  if (scaler.mode === 'zscore') {
    return vec.map((v, d) => (v - scaler.means[d]) / scaler.stds[d]);
  }
  return vec.map((v, d) => (v - scaler.mins[d]) / scaler.ranges[d]);
}

export function estimateGaussianSigma(vectors: number[][], multiplier = 1): number {
  const n = vectors.length;
  const d = vectors[0]?.length ?? 0;
  if (n < 2 || d === 0) return Math.max(0.1, multiplier);
  let totalVar = 0;
  for (let dim = 0; dim < d; dim++) {
    let mean = 0;
    for (let i = 0; i < n; i++) mean += vectors[i][dim];
    mean /= n;
    let v = 0;
    for (let i = 0; i < n; i++) {
      const diff = vectors[i][dim] - mean;
      v += diff * diff;
    }
    totalVar += v / n;
  }
  const rmsDist = Math.sqrt(Math.max(1e-6, totalVar));
  return Math.max(1e-4, rmsDist * 0.65 * Math.max(0.1, multiplier));
}

export function computeInverseCovariance(vectors: number[][]): number[][] {
  const n = vectors.length;
  const d = vectors[0]?.length ?? 0;
  if (d === 0) return [];
  if (n < 3) {
    return Array.from({ length: d }, (_, i) =>
      Array.from({ length: d }, (__, j) => (i === j ? 1 : 0))
    );
  }

  const means = new Array<number>(d).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < d; j++) means[j] += vectors[i][j];
  }
  for (let j = 0; j < d; j++) means[j] /= n;

  const cov: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  for (let i = 0; i < n; i++) {
    for (let r = 0; r < d; r++) {
      const dr = vectors[i][r] - means[r];
      for (let c = r; c < d; c++) {
        cov[r][c] += dr * (vectors[i][c] - means[c]);
      }
    }
  }

  for (let r = 0; r < d; r++) {
    for (let c = r; c < d; c++) {
      const val = cov[r][c] / Math.max(1, n - 1);
      cov[r][c] = val;
      cov[c][r] = val;
    }
    const diagScale = Math.max(1e-4, Math.abs(cov[r][r]) * 1e-3);
    cov[r][r] += diagScale;
  }

  return invertMatrix(cov);
}

function invertMatrix(matrix: number[][]): number[][] {
  const n = matrix.length;
  const aug: number[][] = matrix.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);

  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(aug[k][i]) > Math.abs(aug[maxRow][i])) maxRow = k;
    }
    const tmp = aug[i];
    aug[i] = aug[maxRow];
    aug[maxRow] = tmp;

    const pivot = aug[i][i];
    if (Math.abs(pivot) < 1e-12) {
      return Array.from({ length: n }, (_, r) =>
        Array.from({ length: n }, (__, c) => (r === c ? 1 : 0))
      );
    }

    for (let j = 0; j < 2 * n; j++) aug[i][j] /= pivot;
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const factor = aug[k][i];
      for (let j = 0; j < 2 * n; j++) aug[k][j] -= factor * aug[i][j];
    }
  }

  return aug.map((row) => row.slice(n));
}

export function computeDistance(
  a: number[],
  b: number[],
  metric: DistanceMetricId,
  options: DistanceOptions = {}
): number {
  const len = a.length;
  const minkowskiP = options.minkowskiP ?? 1.5;
  const gaussianSigma = options.gaussianSigma ?? 1.0;

  switch (metric) {
    case 'euclidean': {
      let sum = 0;
      for (let i = 0; i < len; i++) {
        const d = a[i] - b[i];
        sum += d * d;
      }
      return Math.sqrt(sum);
    }
    case 'squared_euclidean': {
      let sum = 0;
      for (let i = 0; i < len; i++) {
        const d = a[i] - b[i];
        sum += d * d;
      }
      return sum;
    }
    case 'manhattan': {
      let sum = 0;
      for (let i = 0; i < len; i++) sum += Math.abs(a[i] - b[i]);
      return sum;
    }
    case 'minkowski': {
      const p = Math.max(0.25, minkowskiP);
      let sum = 0;
      for (let i = 0; i < len; i++) sum += Math.pow(Math.abs(a[i] - b[i]), p);
      return Math.pow(sum, 1 / p);
    }
    case 'chebyshev': {
      let max = 0;
      for (let i = 0; i < len; i++) {
        const d = Math.abs(a[i] - b[i]);
        if (d > max) max = d;
      }
      return max;
    }
    case 'cosine': {
      let dot = 0;
      let normA = 0;
      let normB = 0;
      for (let i = 0; i < len; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
      }
      const denom = Math.sqrt(normA) * Math.sqrt(normB);
      if (denom < 1e-12) return normA < 1e-12 && normB < 1e-12 ? 0 : 1;
      return 1 - Math.max(-1, Math.min(1, dot / denom));
    }
    case 'correlation': {
      if (len < 2) return computeDistance(a, b, 'cosine', options);
      let meanA = 0;
      let meanB = 0;
      for (let i = 0; i < len; i++) {
        meanA += a[i];
        meanB += b[i];
      }
      meanA /= len;
      meanB /= len;
      let num = 0;
      let varA = 0;
      let varB = 0;
      for (let i = 0; i < len; i++) {
        const da = a[i] - meanA;
        const db = b[i] - meanB;
        num += da * db;
        varA += da * da;
        varB += db * db;
      }
      const denom = Math.sqrt(varA) * Math.sqrt(varB);
      if (denom < 1e-12) return varA < 1e-12 && varB < 1e-12 ? 0 : 1;
      return 1 - Math.max(-1, Math.min(1, num / denom));
    }
    case 'gaussian_rbf': {
      let sqDist = 0;
      for (let i = 0; i < len; i++) {
        const d = a[i] - b[i];
        sqDist += d * d;
      }
      const sigma = Math.max(1e-4, gaussianSigma);
      const kernelSim = Math.exp(-sqDist / (2 * sigma * sigma));
      return Math.sqrt(Math.max(0, 2 - 2 * kernelSim));
    }
    case 'canberra': {
      let sum = 0;
      for (let i = 0; i < len; i++) {
        const denom = Math.abs(a[i]) + Math.abs(b[i]);
        if (denom > 1e-12) sum += Math.abs(a[i] - b[i]) / denom;
      }
      return sum;
    }
    case 'bray_curtis': {
      let num = 0;
      let denom = 0;
      for (let i = 0; i < len; i++) {
        num += Math.abs(a[i] - b[i]);
        denom += Math.abs(a[i] + b[i]);
      }
      return denom < 1e-12 ? 0 : num / denom;
    }
    case 'hamming': {
      let mismatches = 0;
      for (let i = 0; i < len; i++) {
        if (Math.abs(a[i] - b[i]) > 1e-4) mismatches++;
      }
      return len > 0 ? mismatches / len : 0;
    }
    case 'mahalanobis': {
      const invCov = options.invCov;
      if (!invCov || invCov.length !== len) {
        return computeDistance(a, b, 'euclidean', options);
      }
      const diff = new Array<number>(len);
      for (let i = 0; i < len; i++) diff[i] = a[i] - b[i];
      let quad = 0;
      for (let i = 0; i < len; i++) {
        let rowDot = 0;
        for (let j = 0; j < len; j++) rowDot += invCov[i][j] * diff[j];
        quad += diff[i] * rowDot;
      }
      return Math.sqrt(Math.max(0, quad));
    }
    default: {
      const custom = options.customMetrics?.find((m) => m.id === metric);
      if (custom) {
        try {
          return evaluateCustomFormula(custom.formula, a, b);
        } catch {
          return 1e6;
        }
      }
      return computeDistance(a, b, 'euclidean', options);
    }
  }
}

export function classifyWithNeighbors(
  queryVec: number[],
  trainVectors: number[][],
  trainPoints: DataPoint[],
  k: number,
  metric: DistanceMetricId,
  options: DistanceOptions = {}
): QueryAnalysis {
  const effectiveK = Math.max(1, Math.min(k, trainPoints.length));
  const dists = trainPoints.map((pt, idx) => ({
    point: pt,
    distance: computeDistance(queryVec, trainVectors[idx], metric, options),
  }));

  dists.sort((a, b) => a.distance - b.distance);
  const topK = dists.slice(0, effectiveK);

  const votes: Record<string, number> = {};
  const distSum: Record<string, number> = {};

  for (const item of topK) {
    votes[item.point.label] = (votes[item.point.label] || 0) + 1;
    distSum[item.point.label] = (distSum[item.point.label] || 0) + item.distance;
  }

  const sortedClasses = Object.keys(votes).sort((a, b) => {
    if (votes[b] !== votes[a]) return votes[b] - votes[a];
    return distSum[a] / votes[a] - distSum[b] / votes[b];
  });

  return {
    predictedLabel: sortedClasses[0] ?? '',
    votes,
    neighbors: topK.map((item, idx) => ({
      point: item.point,
      distance: item.distance,
      rank: idx + 1,
    })),
    kthDistance: topK[topK.length - 1]?.distance ?? 0,
  };
}

export function evaluateSingleModel(
  dataset: Dataset,
  metric: DistanceMetricId,
  k: KValue,
  scalingMode: ScalingMode,
  options: { minkowskiP?: number; gaussianMultiplier?: number; customMetrics?: CustomMetricDefinition[] } = {}
): ModelEvaluation {
  const points = dataset.points;
  const n = points.length;
  const classLabels = Array.from(new Set(points.map((p) => p.label))).sort();
  const labelToIdx = new Map(classLabels.map((lbl, i) => [lbl, i]));
  const confusionMatrix: number[][] = Array.from({ length: classLabels.length }, () =>
    new Array<number>(classLabels.length).fill(0)
  );
  const predictions = new Array<string>(n);
  const minkowskiP = options.minkowskiP ?? 1.5;
  const gaussianMult = options.gaussianMultiplier ?? 1.0;

  const useLOOCV = n <= 120;

  if (useLOOCV) {
    for (let i = 0; i < n; i++) {
      const trainPoints = points.filter((_, idx) => idx !== i);
      const scaler = fitScaler(trainPoints, scalingMode);
      const trainVectors = trainPoints.map((p) => transformVector(p.features, scaler));
      const testVec = transformVector(points[i].features, scaler);
      const invCov =
        metric === 'mahalanobis' ? computeInverseCovariance(trainVectors) : undefined;
      const gaussianSigma =
        metric === 'gaussian_rbf' ? estimateGaussianSigma(trainVectors, gaussianMult) : 1;

      const res = classifyWithNeighbors(testVec, trainVectors, trainPoints, k, metric, {
        minkowskiP,
        gaussianSigma,
        customMetrics: options.customMetrics,
        invCov,
      });
      predictions[i] = res.predictedLabel;
      const actualIdx = labelToIdx.get(points[i].label) ?? 0;
      const predIdx = labelToIdx.get(res.predictedLabel) ?? 0;
      confusionMatrix[actualIdx][predIdx]++;
    }
  } else {
    const folds = 10;
    const foldAssignment = new Array<number>(n);
    const classBuckets: Record<string, number[]> = {};
    for (let i = 0; i < n; i++) {
      const lbl = points[i].label;
      if (!classBuckets[lbl]) classBuckets[lbl] = [];
      classBuckets[lbl].push(i);
    }
    for (const lbl of classLabels) {
      classBuckets[lbl].forEach((origIdx, pos) => {
        foldAssignment[origIdx] = pos % folds;
      });
    }

    for (let f = 0; f < folds; f++) {
      const trainPoints: DataPoint[] = [];
      const testIndices: number[] = [];
      for (let i = 0; i < n; i++) {
        if (foldAssignment[i] === f) testIndices.push(i);
        else trainPoints.push(points[i]);
      }

      const scaler = fitScaler(trainPoints, scalingMode);
      const trainVectors = trainPoints.map((p) => transformVector(p.features, scaler));
      const invCov =
        metric === 'mahalanobis' ? computeInverseCovariance(trainVectors) : undefined;
      const gaussianSigma =
        metric === 'gaussian_rbf' ? estimateGaussianSigma(trainVectors, gaussianMult) : 1;

      for (const testIdx of testIndices) {
        const testVec = transformVector(points[testIdx].features, scaler);
        const res = classifyWithNeighbors(testVec, trainVectors, trainPoints, k, metric, {
          minkowskiP,
          gaussianSigma,
          customMetrics: options.customMetrics,
          invCov,
        });
        predictions[testIdx] = res.predictedLabel;
        const actualIdx = labelToIdx.get(points[testIdx].label) ?? 0;
        const predIdx = labelToIdx.get(res.predictedLabel) ?? 0;
        confusionMatrix[actualIdx][predIdx]++;
      }
    }
  }

  let correctCount = 0;
  for (let i = 0; i < classLabels.length; i++) correctCount += confusionMatrix[i][i];

  let f1Sum = 0;
  for (let c = 0; c < classLabels.length; c++) {
    const tp = confusionMatrix[c][c];
    let fp = 0;
    let fn = 0;
    for (let r = 0; r < classLabels.length; r++) {
      if (r !== c) {
        fp += confusionMatrix[r][c];
        fn += confusionMatrix[c][r];
      }
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    f1Sum += f1;
  }

  const accuracy = n > 0 ? (correctCount / n) * 100 : 0;
  const macroF1 = classLabels.length > 0 ? (f1Sum / classLabels.length) * 100 : 0;

  return {
    metric,
    metricName: getMetricDisplayName(metric, options.customMetrics, minkowskiP),
    k,
    accuracy: Number(accuracy.toFixed(1)),
    macroF1: Number(macroF1.toFixed(1)),
    correctCount,
    totalCount: n,
    confusionMatrix,
    classLabels,
    predictions,
  };
}

export function evaluateFullGrid(
  dataset: Dataset,
  scalingMode: ScalingMode,
  options: { minkowskiP?: number; gaussianMultiplier?: number; customMetrics?: CustomMetricDefinition[] } = {}
): ModelEvaluation[] {
  const allMetricIds: DistanceMetricId[] = [
    ...METRIC_ORDER,
    ...(options.customMetrics ?? []).map((c) => c.id),
  ];
  const results: ModelEvaluation[] = [];
  for (const metric of allMetricIds) {
    for (const k of K_VALUES) {
      results.push(evaluateSingleModel(dataset, metric, k, scalingMode, options));
    }
  }
  return results;
}

export function profileDataset(dataset: Dataset): DatasetProfile {
  const points = dataset.points;
  const n = points.length;
  const d = dataset.featureNames.length;

  const classCounts: Record<string, number> = {};
  for (const p of points) {
    classCounts[p.label] = (classCounts[p.label] || 0) + 1;
  }
  const classCount = Object.keys(classCounts).length;

  const stds: number[] = [];
  const means: number[] = [];
  const outlierPointIndices = new Set<number>();

  for (let dim = 0; dim < d; dim++) {
    const vals = points.map((p) => p.features[dim]);
    const mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, n);
    means.push(mean);
    const variance = vals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / Math.max(1, n);
    stds.push(Math.sqrt(variance));

    const sorted = [...vals].sort((a, b) => a - b);
    const q1 = sorted[Math.floor(sorted.length * 0.25)] ?? 0;
    const q3 = sorted[Math.floor(sorted.length * 0.75)] ?? 0;
    const iqr = q3 - q1;
    if (iqr > 1e-9) {
      vals.forEach((v, idx) => {
        if (v < q1 - 1.5 * iqr || v > q3 + 1.5 * iqr) outlierPointIndices.add(idx);
      });
    }
  }

  let maxStd = 0;
  let minStd = Infinity;
  let maxScaleFeature = dataset.featureNames[0] ?? 'F1';
  let minScaleFeature = dataset.featureNames[0] ?? 'F1';
  stds.forEach((s, idx) => {
    if (s > maxStd) {
      maxStd = s;
      maxScaleFeature = dataset.featureNames[idx];
    }
    if (s > 1e-6 && s < minStd) {
      minStd = s;
      minScaleFeature = dataset.featureNames[idx];
    }
  });
  const scaleDisparityRatio =
    minStd < Infinity && minStd > 1e-6 ? Number((maxStd / minStd).toFixed(1)) : 1;

  let maxPairwiseCorrelation = 0;
  let correlatedPair: [string, string] | null = null;
  for (let i = 0; i < d; i++) {
    for (let j = i + 1; j < d; j++) {
      if (stds[i] < 1e-9 || stds[j] < 1e-9) continue;
      let cov = 0;
      for (let row = 0; row < n; row++) {
        cov += (points[row].features[i] - means[i]) * (points[row].features[j] - means[j]);
      }
      const r = Math.abs(cov / (n * stds[i] * stds[j]));
      if (r > maxPairwiseCorrelation) {
        maxPairwiseCorrelation = r;
        correlatedPair = [dataset.featureNames[i], dataset.featureNames[j]];
      }
    }
  }

  let angularCorrect = 0;
  let radialCorrect = 0;
  for (let i = 0; i < n; i++) {
    let bestCos = Infinity;
    let bestCosLbl = '';
    let bestEuc = Infinity;
    let bestEucLbl = '';
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const dc = computeDistance(points[i].features, points[j].features, 'cosine');
      if (dc < bestCos) {
        bestCos = dc;
        bestCosLbl = points[j].label;
      }
      const de = computeDistance(points[i].features, points[j].features, 'euclidean');
      if (de < bestEuc) {
        bestEuc = de;
        bestEucLbl = points[j].label;
      }
    }
    if (bestCosLbl === points[i].label) angularCorrect++;
    if (bestEucLbl === points[i].label) radialCorrect++;
  }

  return {
    sampleCount: n,
    featureCount: d,
    classCount,
    classCounts,
    scaleDisparityRatio,
    maxScaleFeature,
    minScaleFeature,
    outlierPercentage: Number(((outlierPointIndices.size / Math.max(1, n)) * 100).toFixed(1)),
    maxPairwiseCorrelation: Number(maxPairwiseCorrelation.toFixed(2)),
    correlatedPair,
    angularPurityScore: Number(((angularCorrect / Math.max(1, n)) * 100).toFixed(1)),
    radialPurityScore: Number(((radialCorrect / Math.max(1, n)) * 100).toFixed(1)),
    isHighDimensional: d >= 6,
    cvMethod: n <= 120 ? 'LOOCV' : '10-Fold Stratified CV',
  };
}

export function generateMLReasoning(
  dataset: Dataset,
  results: ModelEvaluation[],
  profile: DatasetProfile,
  scalingMode: ScalingMode,
  minkowskiP: number,
  customMetrics: CustomMetricDefinition[] = []
): MLReasoningReport {
  const sorted = [...results].sort((a, b) => {
    if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
    if (b.macroF1 !== a.macroF1) return b.macroF1 - a.macroF1;
    return a.k - b.k;
  });

  const winner = sorted[0];
  const bestK = winner.k;

  const kAverages = { 3: 0, 5: 0, 7: 0 } as Record<KValue, number>;
  for (const k of K_VALUES) {
    const subset = results.filter((r) => r.k === k);
    kAverages[k] = Number(
      (subset.reduce((acc, r) => acc + r.accuracy, 0) / Math.max(1, subset.length)).toFixed(1)
    );
  }

  const metricAverages: Record<string, number> = {};
  const uniqueMetricIds = Array.from(new Set(results.map((r) => r.metric)));
  for (const m of uniqueMetricIds) {
    const subset = results.filter((r) => r.metric === m);
    metricAverages[m] = Number(
      (subset.reduce((acc, r) => acc + r.accuracy, 0) / Math.max(1, subset.length)).toFixed(1)
    );
  }

  const bestForMetric = (m: DistanceMetricId) =>
    [...results.filter((r) => r.metric === m)].sort((a, b) => b.accuracy - a.accuracy)[0];

  const euclideanEval = bestForMetric('euclidean');
  const manhattanEval = bestForMetric('manhattan');
  const euclideanScaledEval = evaluateSingleModel(dataset, 'euclidean', euclideanEval.k, 'zscore', {
    minkowskiP,
    customMetrics,
  });

  let euclideanVerdict: 'optimal' | 'competitive' | 'unsuitable' = 'competitive';
  const accGap = winner.accuracy - euclideanEval.accuracy;
  if (winner.metric === 'euclidean' || accGap <= 1.5) {
    euclideanVerdict = 'optimal';
  } else if (accGap >= 6.0 || (scalingMode === 'raw' && profile.scaleDisparityRatio >= 5)) {
    euclideanVerdict = 'unsuitable';
  }

  const winnerName = winner.metricName;
  const headlineSummary = `${winnerName} with k = ${winner.k} gives the highest accuracy on your data (${winner.accuracy.toFixed(1)}%).`;

  let whyWinnerWon = '';
  if (winner.metric === 'gaussian_rbf') {
    whyWinnerWon = `Gaussian (RBF) Theorem wins by giving very close neighbors high influence while smoothly capping far-away points using a bell curve, so distant noisy samples cannot pull your predictions off course.`;
  } else if (winner.metric === 'cosine' || winner.metric === 'correlation') {
    whyWinnerWon = `Your groups separate best by pattern/direction rather than raw size (direction match ${profile.angularPurityScore}% vs straight-line ${profile.radialPurityScore}%). ${winnerName} focuses on angle and trend shape.`;
  } else if (winner.metric === 'canberra' || winner.metric === 'bray_curtis') {
    whyWinnerWon = `Your columns have different number ranges (${profile.scaleDisparityRatio}x gap between "${profile.maxScaleFeature}" and "${profile.minScaleFeature}"). ${winnerName} automatically balances each column so smaller numbers still count.`;
  } else if (winner.metric === 'mahalanobis') {
    whyWinnerWon = `Your columns move together (correlation ${profile.maxPairwiseCorrelation}) or have uneven spreads. Mahalanobis rotates and stretches the grid automatically to fit your data's true shape.`;
  } else if (winner.metric === 'manhattan') {
    whyWinnerWon =
      profile.outlierPercentage >= 8 || profile.isHighDimensional
        ? `Your data has ${profile.outlierPercentage}% extreme points (outliers) or many columns (${profile.featureCount}). Manhattan adds differences calmly (|x - y|) instead of squaring them, so one big spike doesn't ruin the prediction.`
        : `Your groups line up well along straight grid directions (up/down and left/right), so Manhattan's city-block path fits the boundaries cleanly.`;
  } else if (winner.metric === 'euclidean' || winner.metric === 'squared_euclidean') {
    whyWinnerWon = `Your columns have balanced ranges (${profile.scaleDisparityRatio}x difference) and clean round clusters, so straight-line Pythagorean distance captures true closeness accurately.`;
  } else if (winner.metric === 'chebyshev') {
    whyWinnerWon = `Judging closeness by the single largest column gap fits the box-like boundaries in your data better than summing all columns.`;
  } else if (winner.metric === 'hamming') {
    whyWinnerWon = `Your data behaves like discrete/categorical matches, where counting exact matching columns works better than measuring decimal gaps.`;
  } else {
    whyWinnerWon = `${winnerName} fits the geometric shape of your classes better than standard straight-line Euclidean distance on this dataset.`;
  }

  let euclideanAnalysis = '';
  if (euclideanVerdict === 'optimal') {
    euclideanAnalysis = `Euclidean works great here (${euclideanEval.accuracy.toFixed(1)}% at k = ${euclideanEval.k}). `;
    euclideanAnalysis +=
      scalingMode === 'raw' && profile.scaleDisparityRatio < 3
        ? `Your feature columns are already on similar scales (${profile.scaleDisparityRatio}x range difference) with low outliers (${profile.outlierPercentage}%), so straight-line distance is reliable.`
        : `With feature scaling turned on, each column contributes fairly to straight-line Euclidean distance.`;
  } else {
    euclideanAnalysis = `Euclidean struggles here (${euclideanEval.accuracy.toFixed(1)}% vs ${winner.accuracy.toFixed(1)}% for ${winnerName}). `;
    const reasons: string[] = [];
    if (scalingMode === 'raw' && profile.scaleDisparityRatio >= 3) {
      reasons.push(
        `"${profile.maxScaleFeature}" has a ${profile.scaleDisparityRatio}x wider spread than "${profile.minScaleFeature}", making Euclidean ignore the smaller column`
      );
    }
    if (profile.outlierPercentage >= 8) {
      reasons.push(
        `squaring differences blows up ${profile.outlierPercentage}% outlier points`
      );
    }
    if (profile.angularPurityScore > profile.radialPurityScore + 8) {
      reasons.push(`groups depend on angle/ratio rather than straight-line size`);
    }
    if (profile.isHighDimensional) {
      reasons.push(`with ${profile.featureCount} columns, straight-line distances crowd together`);
    }
    euclideanAnalysis +=
      reasons.length > 0
        ? `Why: ${reasons.join('; ')}.`
        : `Straight circular rings do not match your data's real shape.`;
  }

  const manhattanDiff = Number((manhattanEval.accuracy - euclideanEval.accuracy).toFixed(1));
  const manhattanLead =
    manhattanDiff > 0
      ? `Manhattan beats Euclidean by +${manhattanDiff}% here (${manhattanEval.accuracy.toFixed(1)}% vs ${euclideanEval.accuracy.toFixed(1)}%). `
      : manhattanDiff === 0
      ? `Manhattan ties Euclidean here (${manhattanEval.accuracy.toFixed(1)}%). `
      : `Manhattan scores ${manhattanEval.accuracy.toFixed(1)}% here (${manhattanDiff}% vs Euclidean). `;

  const manhattanGuidance =
    manhattanLead +
    `Rule of thumb for students: choose Manhattan instead of Euclidean whenever your data has outliers (it doesn't square errors), when you have 6+ columns, or when features move along grid steps instead of smooth straight lines.`;

  let kSelectionAnalysis = `Across your tests, k = ${bestK} produced the top score (${winner.accuracy.toFixed(1)}%). `;
  if (bestK === 3) {
    kSelectionAnalysis += `Smaller k = 3 won because your groups sit close together with sharp local pockets, so looking at 5 or 7 neighbors starts pulling in votes from the wrong group.`;
  } else if (bestK === 5) {
    kSelectionAnalysis += `Middle k = 5 won because it balances noise and detail: k = 3 can get tricked by one stray point, while k = 7 can blur tight corners.`;
  } else {
    kSelectionAnalysis += `Larger k = 7 won because your borders overlap a bit, and polling 7 neighbors smooths out noisy borderline samples.`;
  }

  let scalingImpactNote = '';
  if (scalingMode === 'raw' && euclideanScaledEval.accuracy > euclideanEval.accuracy + 2) {
    scalingImpactNote = `Tip: Turning on Z-Score scaling in Advanced Options raises Euclidean accuracy from ${euclideanEval.accuracy.toFixed(1)}% to ${euclideanScaledEval.accuracy.toFixed(1)}%.`;
  } else if (scalingMode !== 'raw') {
    scalingImpactNote = `Feature scaling (${scalingMode === 'zscore' ? 'Z-Score' : 'Min-Max'}) is active, putting all columns on equal footing.`;
  } else {
    scalingImpactNote = `Your columns already have similar number ranges (${profile.scaleDisparityRatio}x difference).`;
  }

  return {
    winner,
    bestK,
    kAverages,
    metricAverages,
    euclideanEval,
    manhattanEval,
    euclideanScaledEval,
    euclideanVerdict,
    headlineSummary,
    whyWinnerWon,
    euclideanAnalysis,
    manhattanGuidance,
    kSelectionAnalysis,
    scalingImpactNote,
  };
}
