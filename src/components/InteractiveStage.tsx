import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Crosshair,
  Plus,
  Trash2,
  Layers,
  RotateCcw,
} from 'lucide-react';
import {
  BuiltInMetricId,
  CustomMetricDefinition,
  DataPoint,
  Dataset,
  DistanceMetricId,
  KValue,
  ScalingMode,
} from '../types/ml';
import {
  classifyWithNeighbors,
  computeDistance,
  computeInverseCovariance,
  estimateGaussianSigma,
  fitScaler,
  getMetricDisplayName,
  transformVector,
} from '../utils/mlEngine';
import { METRIC_DEFINITIONS } from '../data/metricGuide';
import { getClassStyle } from '../utils/classStyles';
import { computePCA3D } from '../utils/pca';
import { hexToRgba, useAccent } from '../theme/accent';

const ThreeDataPlot = lazy(() =>
  import('./ThreeDataPlot').then((m) => ({ default: m.ThreeDataPlot }))
);

interface InteractiveStageProps {
  dataset: Dataset;
  activeMetric: DistanceMetricId;
  activeK: KValue;
  scalingMode: ScalingMode;
  minkowskiP: number;
  gaussianMultiplier: number;
  customMetrics: CustomMetricDefinition[];
  onAddPoint: (features: number[], label: string) => void;
  onDeletePoint: (id: string) => void;
}

type CanvasMode = 'probe' | 'add' | 'delete';

export const InteractiveStage: React.FC<InteractiveStageProps> = ({
  dataset,
  activeMetric,
  activeK,
  scalingMode,
  minkowskiP,
  gaussianMultiplier,
  customMetrics,
  onAddPoint,
  onDeletePoint,
}) => {
  const accent = useAccent();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [xDim, setXDim] = useState(0);
  const [yDim, setYDim] = useState(1);
  const [zDim, setZDim] = useState(2);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [projectionMode, setProjectionMode] = useState<'features' | 'pca'>('features');
  const [mode, setMode] = useState<CanvasMode>('probe');
  const [showBoundary, setShowBoundary] = useState(true);
  const [showContour, setShowContour] = useState(true);
  const [isDraggingProbe, setIsDraggingProbe] = useState(false);

  const pcaResult = useMemo(
    () => computePCA3D(dataset.points, dataset.featureNames.length),
    [dataset.points, dataset.featureNames.length]
  );

  const classLabels = useMemo(
    () => Array.from(new Set(dataset.points.map((p) => p.label))).sort(),
    [dataset.points]
  );

  const [activeAddLabel, setActiveAddLabel] = useState<string>(classLabels[0] ?? 'Class A');

  useEffect(() => {
    const dims = dataset.featureNames.length;
    if (xDim >= dims) setXDim(0);
    if (yDim >= dims) setYDim(Math.min(1, dims - 1));
    if (zDim >= dims) setZDim(Math.min(2, dims - 1));
    if (classLabels.length > 0 && !classLabels.includes(activeAddLabel)) {
      setActiveAddLabel(classLabels[0]);
    }
  }, [dataset.featureNames.length, classLabels, xDim, yDim, zDim, activeAddLabel]);

  // Switch to 'add' automatically if dataset starts with 0 points so students can click right away
  useEffect(() => {
    if (dataset.points.length === 0) setMode('add');
  }, [dataset.id]);

  const { bounds, featureMedians } = useMemo(() => {
    const dims = dataset.featureNames.length;
    const mins = new Array<number>(dims).fill(0);
    const maxs = new Array<number>(dims).fill(100);
    const medians = new Array<number>(dims).fill(50);

    for (let d = 0; d < dims; d++) {
      const vals = dataset.points.map((p) => p.features[d]).sort((a, b) => a - b);
      if (vals.length > 0) {
        const min = vals[0];
        const max = vals[vals.length - 1];
        const span = max - min;
        const pad = span > 1e-6 ? span * 0.16 : Math.max(Math.abs(min) * 0.25, 10);
        mins[d] = min - pad;
        maxs[d] = max + pad;
        medians[d] = vals[Math.floor(vals.length / 2)];
      }
    }

    return { bounds: { mins, maxs }, featureMedians: medians };
  }, [dataset]);

  const [queryVec, setQueryVec] = useState<number[]>(featureMedians);

  useEffect(() => {
    setQueryVec(featureMedians);
  }, [dataset.id]);

  const modelContext = useMemo(() => {
    const scaler = fitScaler(dataset.points, scalingMode);
    const trainVectors = dataset.points.map((p) => transformVector(p.features, scaler));
    const invCov =
      activeMetric === 'mahalanobis' ? computeInverseCovariance(trainVectors) : undefined;
    const gaussianSigma =
      activeMetric === 'gaussian_rbf'
        ? estimateGaussianSigma(trainVectors, gaussianMultiplier)
        : 1;
    return { scaler, trainVectors, invCov, gaussianSigma };
  }, [dataset.points, scalingMode, activeMetric, gaussianMultiplier]);

  const distOptions = useMemo(
    () => ({
      minkowskiP,
      gaussianSigma: modelContext.gaussianSigma,
      customMetrics,
      invCov: modelContext.invCov,
    }),
    [minkowskiP, modelContext.gaussianSigma, modelContext.invCov, customMetrics]
  );

  const queryAnalysis = useMemo(() => {
    if (dataset.points.length === 0) return null;
    const safeQuery = dataset.featureNames.map((_, d) => queryVec[d] ?? featureMedians[d] ?? 0);
    const scaledQuery = transformVector(safeQuery, modelContext.scaler);
    return classifyWithNeighbors(
      scaledQuery,
      modelContext.trainVectors,
      dataset.points,
      activeK,
      activeMetric,
      distOptions
    );
  }, [
    dataset.points,
    dataset.featureNames,
    queryVec,
    featureMedians,
    modelContext,
    activeK,
    activeMetric,
    distOptions,
  ]);

  const PADDING = { top: 20, right: 20, bottom: 42, left: 48 };

  const [canvasSize, setCanvasSize] = useState({ width: 640, height: 380 });

  useEffect(() => {
    const updateSize = () => {
      const el = containerRef.current;
      const width = el ? Math.max(280, el.clientWidth - 2) : 640;
      const height = width < 480 ? 310 : Math.min(460, Math.max(360, Math.round(width * 0.58)));
      setCanvasSize({ width, height });
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const safeXDim = Math.min(xDim, Math.max(0, dataset.featureNames.length - 1));
  const safeYDim = Math.min(yDim, Math.max(0, dataset.featureNames.length - 1));

  const xMin = bounds.mins[safeXDim] ?? 0;
  const xMax = bounds.maxs[safeXDim] ?? 100;
  const yMin = bounds.mins[safeYDim] ?? 0;
  const yMax = bounds.maxs[safeYDim] ?? 100;

  const toPixelX = (val: number, width: number) => {
    const plotW = width - PADDING.left - PADDING.right;
    return PADDING.left + ((val - xMin) / Math.max(1e-9, xMax - xMin)) * plotW;
  };

  const toPixelY = (val: number, height: number) => {
    const plotH = height - PADDING.top - PADDING.bottom;
    return height - PADDING.bottom - ((val - yMin) / Math.max(1e-9, yMax - yMin)) * plotH;
  };

  const fromPixel = (px: number, py: number, width: number, height: number) => {
    const plotW = width - PADDING.left - PADDING.right;
    const plotH = height - PADDING.top - PADDING.bottom;
    const fx = xMin + ((px - PADDING.left) / Math.max(1, plotW)) * (xMax - xMin);
    const fy = yMin + ((height - PADDING.bottom - py) / Math.max(1, plotH)) * (yMax - yMin);
    return {
      x: Math.max(xMin, Math.min(xMax, Number(fx.toFixed(3)))),
      y: Math.max(yMin, Math.min(yMax, Number(fy.toFixed(3)))),
    };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const { width, height } = canvasSize;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const plotW = width - PADDING.left - PADDING.right;
    const plotH = height - PADDING.top - PADDING.bottom;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#FAF9F5';
    ctx.fillRect(PADDING.left, PADDING.top, plotW, plotH);

    // Decision boundary heatmap
    if (showBoundary && dataset.points.length >= 2) {
      const cols = 42;
      const rows = 30;
      const cellW = plotW / cols;
      const cellH = plotH / rows;
      const baseVec = dataset.featureNames.map((_, d) => queryVec[d] ?? featureMedians[d] ?? 0);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const px = PADDING.left + (c + 0.5) * cellW;
          const py = PADDING.top + (r + 0.5) * cellH;
          const { x, y } = fromPixel(px, py, width, height);
          const candidate = [...baseVec];
          candidate[safeXDim] = x;
          candidate[safeYDim] = y;
          const scaledCand = transformVector(candidate, modelContext.scaler);
          const pred = classifyWithNeighbors(
            scaledCand,
            modelContext.trainVectors,
            dataset.points,
            activeK,
            activeMetric,
            distOptions
          );
          const style = getClassStyle(pred.predictedLabel, classLabels);
          ctx.fillStyle = style.bgTint;
          ctx.fillRect(
            PADDING.left + c * cellW,
            PADDING.top + r * cellH,
            Math.ceil(cellW),
            Math.ceil(cellH)
          );
        }
      }
    }

    // Gridlines & ticks
    ctx.strokeStyle = '#E8E6DC';
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#87867F';

    const tickCount = 5;
    for (let i = 0; i <= tickCount; i++) {
      const frac = i / tickCount;
      const gx = PADDING.left + frac * plotW;
      const xVal = xMin + frac * (xMax - xMin);
      ctx.beginPath();
      ctx.moveTo(gx, PADDING.top);
      ctx.lineTo(gx, height - PADDING.bottom);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(formatAxisTick(xVal), gx, height - PADDING.bottom + 8);

      const gy = height - PADDING.bottom - frac * plotH;
      const yVal = yMin + frac * (yMax - yMin);
      ctx.beginPath();
      ctx.moveTo(PADDING.left, gy);
      ctx.lineTo(width - PADDING.right, gy);
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatAxisTick(yVal), PADDING.left - 8, gy);
    }

    ctx.strokeStyle = '#D6D3C8';
    ctx.strokeRect(PADDING.left, PADDING.top, plotW, plotH);

    // Axis titles
    ctx.fillStyle = '#3D3D3A';
    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(dataset.featureNames[safeXDim] ?? 'Feature 1', PADDING.left + plotW / 2, height - 4);

    ctx.save();
    ctx.translate(14, PADDING.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(dataset.featureNames[safeYDim] ?? 'Feature 2', 0, -10);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(PADDING.left, PADDING.top, plotW, plotH);
    ctx.clip();

    const safeQuery = dataset.featureNames.map((_, d) => queryVec[d] ?? featureMedians[d] ?? 0);
    const qx = toPixelX(safeQuery[safeXDim] ?? 0, width);
    const qy = toPixelY(safeQuery[safeYDim] ?? 0, height);

    // Iso-distance contour
    if (showContour && queryAnalysis && queryAnalysis.kthDistance > 0 && dataset.points.length > 0) {
      const targetDist = queryAnalysis.kthDistance;
      const scaledQuery = transformVector(safeQuery, modelContext.scaler);

      if (activeMetric === 'cosine' && dataset.featureNames.length >= 2) {
        const ox = toPixelX(0, width);
        const oy = toPixelY(0, height);
        const baseAngle = Math.atan2(safeQuery[safeYDim] ?? 0, safeQuery[safeXDim] ?? 0);
        const cosTheta = Math.max(-1, Math.min(1, 1 - targetDist));
        const deltaAngle = Math.acos(cosTheta);
        const rayLen = Math.hypot(xMax - xMin, yMax - yMin) * 1.5;

        ctx.strokeStyle = hexToRgba(accent.base, 0.55);
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.5;
        for (const sign of [-1, 1]) {
          const ang = baseAngle + sign * deltaAngle;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(
            toPixelX(rayLen * Math.cos(ang), width),
            toPixelY(rayLen * Math.sin(ang), height)
          );
          ctx.stroke();
        }
        ctx.setLineDash([]);
      } else if (activeMetric !== 'correlation' && activeMetric !== 'hamming') {
        const steps = 112;
        const maxSpanX = (xMax - xMin) * 1.4;
        const maxSpanY = (yMax - yMin) * 1.4;
        const contourPts: Array<{ px: number; py: number }> = [];

        for (let s = 0; s < steps; s++) {
          const theta = (s / steps) * Math.PI * 2;
          const dirX = Math.cos(theta) * maxSpanX;
          const dirY = Math.sin(theta) * maxSpanY;

          let lo = 0;
          let hi = 1;
          for (let iter = 0; iter < 20; iter++) {
            const mid = (lo + hi) * 0.5;
            const cand = [...safeQuery];
            cand[safeXDim] = safeQuery[safeXDim] + dirX * mid;
            cand[safeYDim] = safeQuery[safeYDim] + dirY * mid;
            const scaledCand = transformVector(cand, modelContext.scaler);
            const d = computeDistance(scaledQuery, scaledCand, activeMetric, distOptions);
            if (d < targetDist) lo = mid;
            else hi = mid;
          }
          const finalT = (lo + hi) * 0.5;
          const rx = safeQuery[safeXDim] + dirX * finalT;
          const ry = safeQuery[safeYDim] + dirY * finalT;
          contourPts.push({ px: toPixelX(rx, width), py: toPixelY(ry, height) });
        }

        if (contourPts.length > 2) {
          ctx.beginPath();
          ctx.moveTo(contourPts[0].px, contourPts[0].py);
          for (let i = 1; i < contourPts.length; i++) {
            ctx.lineTo(contourPts[i].px, contourPts[i].py);
          }
          ctx.closePath();
          ctx.fillStyle = hexToRgba(accent.base, 0.06);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(accent.base, 0.65);
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    const neighborIds = new Set(queryAnalysis?.neighbors.map((n) => n.point.id) ?? []);
    if (queryAnalysis) {
      for (const n of queryAnalysis.neighbors) {
        const nx = toPixelX(n.point.features[safeXDim] ?? 0, width);
        const ny = toPixelY(n.point.features[safeYDim] ?? 0, height);
        const style = getClassStyle(n.point.label, classLabels);

        ctx.beginPath();
        ctx.moveTo(qx, qy);
        ctx.lineTo(nx, ny);
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = 1.75;
        ctx.stroke();
      }
    }

    for (const pt of dataset.points) {
      const px = toPixelX(pt.features[safeXDim] ?? 0, width);
      const py = toPixelY(pt.features[safeYDim] ?? 0, height);
      const style = getClassStyle(pt.label, classLabels);
      const isNeighbor = neighborIds.has(pt.id);

      if (isNeighbor) {
        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      drawPointShape(ctx, px, py, style.shape, isNeighbor ? 5.8 : 4.8, style.fill, '#FFFFFF');
    }

    if (dataset.points.length > 0) {
      ctx.beginPath();
      ctx.arc(qx, qy, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#141413';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(qx - 13, qy);
      ctx.lineTo(qx + 13, qy);
      ctx.moveTo(qx, qy - 13);
      ctx.lineTo(qx, qy + 13);
      ctx.strokeStyle = '#141413';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }

    ctx.restore();
  }, [
    canvasSize,
    dataset,
    activeMetric,
    activeK,
    scalingMode,
    distOptions,
    queryVec,
    queryAnalysis,
    showBoundary,
    showContour,
    accent,
    safeXDim,
    safeYDim,
    xMin,
    xMax,
    yMin,
    yMax,
    classLabels,
    modelContext,
    featureMedians,
  ]);

  const handlePointerEvent = (e: React.PointerEvent<HTMLCanvasElement>, isDown: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { width, height } = canvasSize;

    if (
      px < PADDING.left ||
      px > width - PADDING.right ||
      py < PADDING.top ||
      py > height - PADDING.bottom
    ) {
      return;
    }

    if (mode === 'probe') {
      const { x, y } = fromPixel(px, py, width, height);
      const next = [...queryVec];
      while (next.length < dataset.featureNames.length) {
        next.push(featureMedians[next.length] ?? 0);
      }
      next[safeXDim] = x;
      next[safeYDim] = y;
      setQueryVec(next);
      if (isDown) setIsDraggingProbe(true);
    } else if (isDown && mode === 'add') {
      const { x, y } = fromPixel(px, py, width, height);
      const next = dataset.featureNames.map((_, d) => featureMedians[d] ?? 0);
      next[safeXDim] = x;
      next[safeYDim] = y;
      onAddPoint(next, activeAddLabel.trim() || 'Class A');
    } else if (isDown && mode === 'delete') {
      let closest: DataPoint | null = null;
      let bestPxDist = 16;
      for (const pt of dataset.points) {
        const ptX = toPixelX(pt.features[safeXDim] ?? 0, width);
        const ptY = toPixelY(pt.features[safeYDim] ?? 0, height);
        const d = Math.hypot(ptX - px, ptY - py);
        if (d < bestPxDist) {
          bestPxDist = d;
          closest = pt;
        }
      }
      if (closest) {
        onDeletePoint(closest.id);
      }
    }
  };

  const activeName = getMetricDisplayName(activeMetric, customMetrics, minkowskiP);
  const builtInDef =
    activeMetric in METRIC_DEFINITIONS
      ? METRIC_DEFINITIONS[activeMetric as BuiltInMetricId]
      : null;
  const predictedStyle = queryAnalysis
    ? getClassStyle(queryAnalysis.predictedLabel, classLabels)
    : null;

  return (
    <div className="liquid-glass rounded-[24px] overflow-hidden">
      {/* Frosted Toolbar */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3 bg-paper">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 liquid-glass-inset rounded-xl">
            <button
              type="button"
              onClick={() => setMode('probe')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                mode === 'probe'
                  ? 'bg-white/85 text-[#141413] shadow-xs'
                  : 'text-slate-600 hover:text-[#141413]'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              Test Point
            </button>
            <button
              type="button"
              onClick={() => setMode('add')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                mode === 'add'
                  ? 'bg-white/85 text-[#141413] shadow-xs'
                  : 'text-slate-600 hover:text-[#141413]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Point
            </button>
            <button
              type="button"
              onClick={() => setMode('delete')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                mode === 'delete'
                  ? 'bg-white/85 text-[#141413] shadow-xs'
                  : 'text-slate-600 hover:text-[#141413]'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          </div>

          {mode === 'add' && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-500 whitespace-nowrap">Group:</span>
              <input
                type="text"
                value={activeAddLabel}
                onChange={(e) => setActiveAddLabel(e.target.value)}
                list="canvas-class-labels"
                placeholder="Class A"
                className="w-28 sm:w-32 text-xs font-medium bg-white/85 border border-line rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-accent"
              />
              <datalist id="canvas-class-labels">
                {classLabels.map((lbl) => (
                  <option key={lbl} value={lbl} />
                ))}
              </datalist>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 2D vs 3D Space Toggle */}
          <div className="inline-flex items-center p-1 liquid-glass-inset rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                viewMode === '2d'
                  ? 'bg-white/85 text-[#141413] shadow-xs'
                  : 'text-slate-600 hover:text-[#141413]'
              }`}
            >
              2D Chart
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                viewMode === '3d'
                  ? 'bg-white/85 text-accent shadow-xs'
                  : 'text-slate-600 hover:text-[#141413]'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D Space
            </button>
          </div>

          {viewMode === '3d' && pcaResult && (
            <div className="inline-flex items-center p-1 liquid-glass-inset rounded-xl">
              <button
                type="button"
                onClick={() => setProjectionMode('features')}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  projectionMode === 'features'
                    ? 'bg-white/85 text-[#141413] shadow-xs'
                    : 'text-slate-600 hover:text-[#141413]'
                }`}
              >
                Features
              </button>
              <button
                type="button"
                onClick={() => setProjectionMode('pca')}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  projectionMode === 'pca'
                    ? 'bg-white/85 text-accent shadow-xs'
                    : 'text-slate-600 hover:text-[#141413]'
                }`}
              >
                PCA ({pcaResult.totalExplainedPct}%)
              </button>
            </div>
          )}

          {dataset.featureNames.length > 2 && !(viewMode === '3d' && projectionMode === 'pca') && (
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <select
                aria-label="X Axis Feature"
                value={safeXDim}
                onChange={(e) => setXDim(Number(e.target.value))}
                className="bg-white/85 border border-line rounded-lg px-2 py-1 text-xs text-slate-800 max-w-[100px] shadow-xs"
              >
                {dataset.featureNames.map((name, i) => (
                  <option key={name} value={i}>
                    X: {name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Y Axis Feature"
                value={safeYDim}
                onChange={(e) => setYDim(Number(e.target.value))}
                className="bg-white/85 border border-line rounded-lg px-2 py-1 text-xs text-slate-800 max-w-[100px] shadow-xs"
              >
                {dataset.featureNames.map((name, i) => (
                  <option key={name} value={i}>
                    Y: {name}
                  </option>
                ))}
              </select>
              {viewMode === '3d' && (
                <select
                  aria-label="Z Axis Feature"
                  value={Math.min(zDim, Math.max(0, dataset.featureNames.length - 1))}
                  onChange={(e) => setZDim(Number(e.target.value))}
                  className="bg-white/85 border border-line rounded-lg px-2 py-1 text-xs text-slate-800 max-w-[100px] shadow-xs"
                >
                  {dataset.featureNames.map((name, i) => (
                    <option key={name} value={i}>
                      Z: {name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {viewMode === '2d' && (
            <button
              type="button"
              onClick={() => setShowBoundary((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                showBoundary
                  ? 'bg-accent/12 border-accent/35 text-accent'
                  : 'bg-white/70 border-line text-slate-600 hover:text-[#141413]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Regions
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowContour((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
              showContour
                ? 'bg-accent/12 border-accent/35 text-accent'
                : 'bg-white/70 border-line text-slate-600 hover:text-[#141413]'
            }`}
          >
            {viewMode === '3d' ? '3D Shell' : 'Shape Ring'}
          </button>

          <button
            type="button"
            onClick={() => setQueryVec(featureMedians)}
            title="Center Test Point"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-line bg-white/80 text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 shadow-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Center
          </button>
        </div>
      </div>

      {/* Main Split: Canvas + Live Student Readout */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div
          ref={containerRef}
          className="lg:col-span-8 p-3 sm:p-4 border-b lg:border-b-0 lg:border-r border-line"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs text-slate-500">
            <span>
              {activeName} · k = {activeK}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {classLabels.map((lbl) => {
                const st = getClassStyle(lbl, classLabels);
                return (
                  <span key={lbl} className={`inline-flex items-center gap-1 font-medium ${st.textClass}`}>
                    <span aria-hidden="true">{st.glyph}</span>
                    <span>{lbl}</span>
                  </span>
                );
              })}
            </div>
          </div>

          {viewMode === '3d' ? (
            <Suspense
              fallback={
                <div className="w-full h-[340px] sm:h-[395px] rounded-2xl border border-line bg-white/60 flex items-center justify-center text-xs text-slate-500">
                  Loading 3D Space...
                </div>
              }
            >
              <ThreeDataPlot
                dataset={dataset}
                activeMetric={activeMetric}
                minkowskiP={minkowskiP}
                gaussianSigma={modelContext.gaussianSigma}
                invCov={modelContext.invCov}
                customMetrics={customMetrics}
                scaler={modelContext.scaler}
                bounds={bounds}
                featureMedians={featureMedians}
                xDim={safeXDim}
                yDim={safeYDim}
                zDim={zDim}
                projectionMode={projectionMode}
                pcaResult={pcaResult}
                queryVec={queryVec}
                onChangeQueryVec={setQueryVec}
                queryAnalysis={queryAnalysis}
                classLabels={classLabels}
                showContour={showContour}
              />
            </Suspense>
          ) : (
            <>
              <canvas
                ref={canvasRef}
                style={{ width: `${canvasSize.width}px`, height: `${canvasSize.height}px` }}
                className={`block w-full rounded-lg border border-slate-200 select-none touch-none ${
                  mode === 'probe' ? 'cursor-crosshair' : mode === 'add' ? 'cursor-cell' : 'cursor-pointer'
                }`}
                onPointerDown={(e) => handlePointerEvent(e, true)}
                onPointerMove={(e) => {
                  if (isDraggingProbe && mode === 'probe') handlePointerEvent(e, false);
                }}
                onPointerUp={() => setIsDraggingProbe(false)}
                onPointerLeave={() => setIsDraggingProbe(false)}
              />

              <p className="mt-2.5 text-xs text-slate-500">
                {mode === 'probe'
                  ? 'Tap or drag anywhere on the chart to move the black test point and see which neighbors vote for its group.'
                  : mode === 'add'
                  ? `Tap on the chart to add a "${activeAddLabel || 'Class A'}" point.`
                  : 'Tap an existing point on the chart to remove it.'}
              </p>
            </>
          )}
        </div>

        {/* Right: Simple Student Neighbor Readout */}
        <div className="lg:col-span-4 p-4 sm:p-5 bg-paper flex flex-col justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500 mb-1">
              Test Point Prediction
            </div>
            {queryAnalysis && predictedStyle ? (
              <div className="space-y-1.5 pb-3 border-b border-line">
                <div className={`text-lg font-display font-medium flex items-center gap-2 ${predictedStyle.textClass}`}>
                  <span aria-hidden="true">{predictedStyle.glyph}</span>
                  <span>{queryAnalysis.predictedLabel}</span>
                </div>
                <div className="text-xs text-slate-600">
                  {queryAnalysis.votes[queryAnalysis.predictedLabel] ?? 0} of{' '}
                  {queryAnalysis.neighbors.length} closest neighbors match this group.
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500 py-2">
                Add a few points on the chart or Data tab to see predictions.
              </p>
            )}

            {queryAnalysis && (
              <div className="mt-4">
                <div className="text-xs font-medium text-slate-700 mb-2">
                  Closest {queryAnalysis.neighbors.length} Neighbors ({activeName})
                </div>
                <div className="liquid-glass-inset rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-paper border-b border-line text-slate-500">
                      <tr>
                        <th className="text-left font-medium px-3 py-2">#</th>
                        <th className="text-left font-medium px-2 py-2">Group</th>
                        <th className="text-right font-medium px-3 py-2">Distance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line font-mono tabular-nums">
                      {queryAnalysis.neighbors.map((n) => {
                        const st = getClassStyle(n.point.label, classLabels);
                        return (
                          <tr key={n.point.id}>
                            <td className="px-3 py-1.5 text-slate-500">{n.rank}</td>
                            <td className={`px-2 py-1.5 font-sans font-medium ${st.textClass}`}>
                              <span aria-hidden="true" className="mr-1.5">{st.glyph}</span>
                              {n.point.label}
                            </td>
                            <td className="px-3 py-1.5 text-right text-slate-800">
                              {n.distance.toFixed(3)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {builtInDef && (
            <div className="pt-3 border-t border-line text-xs text-slate-600 leading-relaxed">
              <span className="font-medium text-slate-800">{builtInDef.name}: </span>
              {builtInDef.studentSummary}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

function formatAxisTick(val: number): string {
  if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(1)}k`;
  if (Math.abs(val) < 10) return val.toFixed(1);
  return Math.round(val).toString();
}

function drawPointShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  shape: 'circle' | 'triangle' | 'square' | 'diamond',
  r: number,
  fill: string,
  stroke: string
) {
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  } else if (shape === 'square') {
    ctx.rect(x - r, y - r, r * 2, r * 2);
  } else if (shape === 'triangle') {
    const h = r * 1.25;
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + h, y + h * 0.85);
    ctx.lineTo(x - h, y + h * 0.85);
    ctx.closePath();
  } else {
    const d = r * 1.25;
    ctx.moveTo(x, y - d);
    ctx.lineTo(x + d, y);
    ctx.lineTo(x, y + d);
    ctx.lineTo(x - d, y);
    ctx.closePath();
  }
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
