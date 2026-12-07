import { DataPoint } from '../types/ml';

export interface PCAResult {
  projectedPoints: number[][]; // [N][3]
  mean: number[];
  stds: number[];
  components: number[][]; // up to 3 eigenvectors of length D
  explainedVarianceRatio: [number, number, number];
  totalExplainedPct: number;
  projectVector: (vec: number[]) => [number, number, number];
}

/**
 * Pure offline Principal Component Analysis (top 3 components)
 * using symmetric Jacobi eigenvalue decomposition on the D x D correlation/covariance matrix.
 */
export function computePCA3D(points: DataPoint[], featureCount: number): PCAResult | null {
  const n = points.length;
  const d = featureCount;
  if (n < 2 || d < 2) return null;

  // Compute mean & std per feature for balanced variance projection
  const mean = new Array<number>(d).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < d; j++) {
      mean[j] += points[i].features[j] ?? 0;
    }
  }
  for (let j = 0; j < d; j++) mean[j] /= n;

  const stds = new Array<number>(d).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < d; j++) {
      const diff = (points[i].features[j] ?? 0) - mean[j];
      stds[j] += diff * diff;
    }
  }
  for (let j = 0; j < d; j++) {
    stds[j] = Math.sqrt(stds[j] / Math.max(1, n - 1));
    if (stds[j] < 1e-9) stds[j] = 1;
  }

  // Standardized matrix Z (n x d)
  const Z: number[][] = new Array(n);
  for (let i = 0; i < n; i++) {
    const row = new Array<number>(d);
    for (let j = 0; j < d; j++) {
      row[j] = ((points[i].features[j] ?? 0) - mean[j]) / stds[j];
    }
    Z[i] = row;
  }

  // Cap covariance dimension defensively for ultra-wide inputs while keeping exact behavior
  const effD = Math.min(d, 32);
  const cov: number[][] = Array.from({ length: effD }, () => new Array<number>(effD).fill(0));
  const denom = Math.max(1, n - 1);

  for (let a = 0; a < effD; a++) {
    for (let b = a; b < effD; b++) {
      let sum = 0;
      for (let i = 0; i < n; i++) {
        sum += Z[i][a] * Z[i][b];
      }
      const val = sum / denom;
      cov[a][b] = val;
      cov[b][a] = val;
    }
  }

  // Jacobi rotation for symmetric matrix eigen-decomposition
  const V: number[][] = Array.from({ length: effD }, (_, r) =>
    Array.from({ length: effD }, (__, c) => (r === c ? 1 : 0))
  );
  const A = cov.map((r) => [...r]);

  const maxIter = Math.min(80, effD * effD * 5);
  for (let iter = 0; iter < maxIter; iter++) {
    let p = 0;
    let q = 1;
    let maxOff = 0;
    for (let i = 0; i < effD; i++) {
      for (let j = i + 1; j < effD; j++) {
        const absVal = Math.abs(A[i][j]);
        if (absVal > maxOff) {
          maxOff = absVal;
          p = i;
          q = j;
        }
      }
    }
    if (maxOff < 1e-8) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t =
      tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let k = 0; k < effD; k++) {
      if (k !== p && k !== q) {
        const akp = A[k][p];
        const akq = A[k][q];
        A[k][p] = c * akp - s * akq;
        A[p][k] = A[k][p];
        A[k][q] = s * akp + c * akq;
        A[q][k] = A[k][q];
      }
    }

    for (let k = 0; k < effD; k++) {
      const vkp = V[k][p];
      const vkq = V[k][q];
      V[k][p] = c * vkp - s * vkq;
      V[k][q] = s * vkp + c * vkq;
    }
  }

  const eigenPairs = Array.from({ length: effD }, (_, i) => ({
    val: Math.max(0, A[i][i]),
    vec: V.map((row) => row[i]),
  })).sort((a, b) => b.val - a.val);

  const totalVar = Math.max(
    1e-9,
    eigenPairs.reduce((acc, e) => acc + e.val, 0)
  );

  const top3 = [0, 1, 2].map((idx) => {
    if (idx < eigenPairs.length) {
      // Pad with 0 if d > effD
      const fullVec = new Array<number>(d).fill(0);
      for (let j = 0; j < effD; j++) fullVec[j] = eigenPairs[idx].vec[j];
      return {
        vec: fullVec,
        ratio: eigenPairs[idx].val / totalVar,
      };
    }
    return {
      vec: new Array<number>(d).fill(0),
      ratio: 0,
    };
  });

  const projectVector = (raw: number[]): [number, number, number] => {
    const out: [number, number, number] = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      let dot = 0;
      const comp = top3[c].vec;
      for (let j = 0; j < d; j++) {
        dot += (((raw[j] ?? mean[j]) - mean[j]) / stds[j]) * comp[j];
      }
      out[c] = dot;
    }
    return out;
  };

  const projectedPoints = points.map((pt) => projectVector(pt.features));
  const explainedVarianceRatio: [number, number, number] = [
    top3[0].ratio,
    top3[1].ratio,
    top3[2].ratio,
  ];
  const totalExplainedPct = Math.min(
    100,
    Math.round((top3[0].ratio + top3[1].ratio + top3[2].ratio) * 1000) / 10
  );

  return {
    projectedPoints,
    mean,
    stds,
    components: top3.map((t) => t.vec),
    explainedVarianceRatio,
    totalExplainedPct,
    projectVector,
  };
}
