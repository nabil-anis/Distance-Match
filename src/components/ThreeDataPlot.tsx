import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CustomMetricDefinition,
  Dataset,
  DistanceMetricId,
  QueryAnalysis,
} from '../types/ml';
import { ScalerParams, computeDistance, transformVector } from '../utils/mlEngine';
import { getClassStyle } from '../utils/classStyles';
import { PCAResult } from '../utils/pca';
import { useAccent } from '../theme/accent';

interface ThreeDataPlotProps {
  dataset: Dataset;
  activeMetric: DistanceMetricId;
  minkowskiP: number;
  gaussianSigma: number;
  invCov?: number[][];
  customMetrics: CustomMetricDefinition[];
  scaler: ScalerParams;
  bounds: { mins: number[]; maxs: number[] };
  featureMedians: number[];
  xDim: number;
  yDim: number;
  zDim: number;
  projectionMode: 'pca' | 'features';
  pcaResult: PCAResult | null;
  queryVec: number[];
  onChangeQueryVec: (vec: number[]) => void;
  queryAnalysis: QueryAnalysis | null;
  classLabels: string[];
  showContour: boolean;
}

const WORLD_HALF = 1.25;
const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();

function mapToWorld(val: number, min: number, max: number): number {
  const span = Math.max(1e-9, max - min);
  return ((val - min) / span) * (WORLD_HALF * 2) - WORLD_HALF;
}

function createCircleLoopGeometry(radius: number, segments = 64): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

export const ThreeDataPlot: React.FC<ThreeDataPlotProps> = ({
  dataset,
  activeMetric,
  minkowskiP,
  gaussianSigma,
  invCov,
  customMetrics,
  scaler,
  bounds,
  featureMedians,
  xDim,
  yDim,
  zDim,
  projectionMode,
  pcaResult,
  queryVec,
  onChangeQueryVec,
  queryAnalysis,
  classLabels,
  showContour,
}) => {
  const accent = useAccent();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const dims = dataset.featureNames.length;
  const safeXDim = Math.min(xDim, Math.max(0, dims - 1));
  const safeYDim = Math.min(yDim, Math.max(0, dims - 1));
  const safeZDim = dims >= 3 ? Math.min(zDim, dims - 1) : -1;

  const usePCA = projectionMode === 'pca' && pcaResult !== null;

  const safeQuery = useMemo(
    () => dataset.featureNames.map((_, d) => queryVec[d] ?? featureMedians[d] ?? 0),
    [dataset.featureNames, queryVec, featureMedians]
  );

  // Compute PCA 3D bounds when in PCA mode
  const pcaBounds = useMemo(() => {
    if (!pcaResult || pcaResult.projectedPoints.length === 0) {
      return { mins: [-2, -2, -2], maxs: [2, 2, 2] };
    }
    const mins = [Infinity, Infinity, Infinity];
    const maxs = [-Infinity, -Infinity, -Infinity];
    for (const p of pcaResult.projectedPoints) {
      for (let a = 0; a < 3; a++) {
        if (p[a] < mins[a]) mins[a] = p[a];
        if (p[a] > maxs[a]) maxs[a] = p[a];
      }
    }
    const qPca = pcaResult.projectVector(safeQuery);
    for (let a = 0; a < 3; a++) {
      if (qPca[a] < mins[a]) mins[a] = qPca[a];
      if (qPca[a] > maxs[a]) maxs[a] = qPca[a];
      const span = maxs[a] - mins[a];
      const pad = span > 1e-5 ? span * 0.16 : 1;
      mins[a] -= pad;
      maxs[a] += pad;
    }
    return { mins, maxs };
  }, [pcaResult, safeQuery]);

  // Estimate normalized 3D radii for active metric's kthDistance shell
  const shellRadii = useMemo(() => {
    if (!showContour || !queryAnalysis || queryAnalysis.kthDistance <= 0 || dataset.points.length === 0) {
      return null;
    }

    if (usePCA && pcaResult) {
      // Measure actual world radius to the k-th neighbor in PCA 3D projection space
      const qPca = pcaResult.projectVector(safeQuery);
      const qWorld = new THREE.Vector3(
        mapToWorld(qPca[0], pcaBounds.mins[0], pcaBounds.maxs[0]),
        mapToWorld(qPca[1], pcaBounds.mins[1], pcaBounds.maxs[1]),
        mapToWorld(qPca[2], pcaBounds.mins[2], pcaBounds.maxs[2])
      );
      const kthNeighbor = queryAnalysis.neighbors[queryAnalysis.neighbors.length - 1];
      const idx = kthNeighbor ? dataset.points.findIndex((p) => p.id === kthNeighbor.point.id) : -1;
      if (idx >= 0 && pcaResult.projectedPoints[idx]) {
        const nPca = pcaResult.projectedPoints[idx];
        const nWorld = new THREE.Vector3(
          mapToWorld(nPca[0], pcaBounds.mins[0], pcaBounds.maxs[0]),
          mapToWorld(nPca[1], pcaBounds.mins[1], pcaBounds.maxs[1]),
          mapToWorld(nPca[2], pcaBounds.mins[2], pcaBounds.maxs[2])
        );
        const r = Math.max(0.12, Math.min(2.1, qWorld.distanceTo(nWorld)));
        return { rx: r, ry: r, rz: r };
      }
      return { rx: 0.45, ry: 0.45, rz: 0.45 };
    }

    const targetDist = queryAnalysis.kthDistance;
    const scaledQuery = transformVector(safeQuery, scaler);
    const distOptions = { minkowskiP, gaussianSigma, customMetrics, invCov };

    const measureAxisWorldRadius = (dimIdx: number, fallbackSpan: number): number => {
      if (dimIdx < 0) return fallbackSpan;
      const min = bounds.mins[dimIdx] ?? 0;
      const max = bounds.maxs[dimIdx] ?? 100;
      const span = Math.max(1e-6, max - min);

      let lo = 0;
      let hi = span * 2.5;
      for (let i = 0; i < 18; i++) {
        const mid = (lo + hi) * 0.5;
        const cand = [...safeQuery];
        cand[dimIdx] = safeQuery[dimIdx] + mid;
        const scaledCand = transformVector(cand, scaler);
        const d = computeDistance(scaledQuery, scaledCand, activeMetric, distOptions);
        if (d < targetDist) lo = mid;
        else hi = mid;
      }
      const featureDelta = (lo + hi) * 0.5;
      return Math.max(0.08, Math.min(2.1, (featureDelta / span) * (WORLD_HALF * 2)));
    };

    const rx = measureAxisWorldRadius(safeXDim, 0.5);
    const ry = measureAxisWorldRadius(safeYDim, 0.5);
    const rz = safeZDim >= 0 ? measureAxisWorldRadius(safeZDim, 0.5) : (rx + ry) * 0.5;
    return { rx, ry, rz };
  }, [
    showContour,
    queryAnalysis,
    dataset.points,
    usePCA,
    pcaResult,
    pcaBounds,
    safeQuery,
    scaler,
    minkowskiP,
    gaussianSigma,
    customMetrics,
    invCov,
    bounds,
    safeXDim,
    safeYDim,
    safeZDim,
    activeMetric,
  ]);

  const threeContextRef = useRef<{
    dynamicGroup: THREE.Group;
    requestRender: () => void;
    disposeGroup: (group: THREE.Group) => void;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const probe = document.createElement('canvas');
    const glProbe = probe.getContext('webgl2');
    if (!glProbe) {
      setWebglUnsupported(true);
      return;
    }
    const debugInfo = glProbe.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = String(
      glProbe.getParameter(debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : glProbe.RENDERER)
    );
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuStr);
    glProbe.getExtension('WEBGL_lose_context')?.loseContext();

    const width = Math.max(280, container.clientWidth);
    const height = Math.max(300, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(37, width / height, 0.1, 40);
    camera.position.set(3.2, 2.3, 3.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.09;
    controls.minDistance = 1.9;
    controls.maxDistance = 8.0;

    scene.add(new THREE.HemisphereLight(0xfaf9f5, 0xd6d3c8, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 1.3);
    key.position.set(5, 7, 5);
    scene.add(key);

    const staticDisposables: Array<{ dispose: () => void }> = [];
    const grid = new THREE.GridHelper(WORLD_HALF * 2.2, 10, 0xd6d3c8, 0xe8e6dc);
    grid.position.y = -WORLD_HALF;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.55;
      staticDisposables.push(m);
    });
    staticDisposables.push(grid.geometry);
    scene.add(grid);

    const cageGeo = new THREE.BoxGeometry(WORLD_HALF * 2, WORLD_HALF * 2, WORLD_HALF * 2);
    const cageEdges = new THREE.EdgesGeometry(cageGeo);
    cageGeo.dispose();
    const cageMat = new THREE.LineBasicMaterial({
      color: 0xd6d3c8,
      transparent: true,
      opacity: 0.65,
    });
    staticDisposables.push(cageEdges, cageMat);
    scene.add(new THREE.LineSegments(cageEdges, cageMat));

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    const disposeGroup = (group: THREE.Group) => {
      while (group.children.length > 0) {
        const child = group.children[0];
        group.remove(child);
        child.traverse((obj) => {
          const maybeGeo = (obj as THREE.Mesh).geometry;
          if (maybeGeo) maybeGeo.dispose();
          const maybeMat = (obj as THREE.Mesh).material;
          if (Array.isArray(maybeMat)) {
            maybeMat.forEach((m) => m.dispose());
          } else if (maybeMat) {
            maybeMat.dispose();
          }
        });
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const glCtx = renderer.getContext() as WebGL2RenderingContext;
      const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
      glCtx.flush();
      const poll = () => {
        if (disposed) {
          if (sync) glCtx.deleteSync(sync);
          return;
        }
        const st = sync && glCtx.getSyncParameter(sync, glCtx.SYNC_STATUS);
        if (st === glCtx.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) glCtx.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const moved = controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || moved)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    controls.addEventListener('change', requestRender);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    const onContextRestored = () => requestRender();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(280, Math.floor(entry.contentRect.width));
        const h = Math.max(300, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      }
    });
    ro.observe(container);

    threeContextRef.current = { dynamicGroup, requestRender, disposeGroup };
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      disposeGroup(dynamicGroup);
      staticDisposables.forEach((d) => d.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      threeContextRef.current = null;
    };
  }, []);

  // Populate / update points with InstancedMesh (max 4 draw calls for any N) + Fiber-Glass neighbor strands
  useEffect(() => {
    const ctx = threeContextRef.current;
    if (!ctx) return;

    const { dynamicGroup, requestRender, disposeGroup } = ctx;
    disposeGroup(dynamicGroup);

    const pointToWorld = (vec: number[], pointIdx?: number): THREE.Vector3 => {
      if (usePCA && pcaResult) {
        const coords =
          pointIdx !== undefined && pcaResult.projectedPoints[pointIdx]
            ? pcaResult.projectedPoints[pointIdx]
            : pcaResult.projectVector(vec);
        return new THREE.Vector3(
          mapToWorld(coords[0], pcaBounds.mins[0], pcaBounds.maxs[0]),
          mapToWorld(coords[1], pcaBounds.mins[1], pcaBounds.maxs[1]),
          mapToWorld(coords[2], pcaBounds.mins[2], pcaBounds.maxs[2])
        );
      }
      return new THREE.Vector3(
        mapToWorld(vec[safeXDim] ?? 0, bounds.mins[safeXDim] ?? 0, bounds.maxs[safeXDim] ?? 100),
        mapToWorld(vec[safeYDim] ?? 0, bounds.mins[safeYDim] ?? 0, bounds.maxs[safeYDim] ?? 100),
        safeZDim >= 0
          ? mapToWorld(vec[safeZDim] ?? 0, bounds.mins[safeZDim] ?? 0, bounds.maxs[safeZDim] ?? 100)
          : 0
      );
    };

    const neighborIds = new Set(queryAnalysis?.neighbors.map((n) => n.point.id) ?? []);

    // Group points by shape for InstancedMesh batching
    type ShapeBucket = 'circle' | 'triangle' | 'square' | 'diamond';
    const buckets: Record<ShapeBucket, Array<{ pos: THREE.Vector3; color: string; scale: number }>> = {
      circle: [],
      triangle: [],
      square: [],
      diamond: [],
    };

    dataset.points.forEach((pt, idx) => {
      const st = getClassStyle(pt.label, classLabels);
      const pos = pointToWorld(pt.features, idx);
      const isNeighbor = neighborIds.has(pt.id);
      buckets[st.shape].push({
        pos,
        color: st.fill,
        scale: isNeighbor ? 1.32 : 1.0,
      });
    });

    const shapeGeos: Record<ShapeBucket, () => THREE.BufferGeometry> = {
      circle: () => new THREE.SphereGeometry(0.044, 16, 12),
      square: () => new THREE.BoxGeometry(0.072, 0.072, 0.072),
      diamond: () => new THREE.OctahedronGeometry(0.055, 0),
      triangle: () => new THREE.ConeGeometry(0.05, 0.092, 12),
    };

    (Object.keys(buckets) as ShapeBucket[]).forEach((shape) => {
      const items = buckets[shape];
      if (items.length === 0) return;

      const geo = shapeGeos[shape]();
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.24,
        metalness: 0.1,
      });
      const inst = new THREE.InstancedMesh(geo, mat, items.length);
      inst.renderOrder = 1;

      items.forEach((item, i) => {
        _dummy.position.copy(item.pos);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(item.scale);
        _dummy.updateMatrix();
        inst.setMatrixAt(i, _dummy.matrix);
        _tmpColor.set(item.color);
        inst.setColorAt(i, _tmpColor);
      });

      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      dynamicGroup.add(inst);
    });

    // Query Probe + Neighbor Fiber-Glass Strands + 3D Iso-Distance Shell
    if (dataset.points.length > 0) {
      const qPos = pointToWorld(safeQuery);

      const qMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.066, 20, 14),
        new THREE.MeshStandardMaterial({ color: 0x141413, roughness: 0.26, metalness: 0.14 })
      );
      qMesh.position.copy(qPos);
      qMesh.renderOrder = 1;
      dynamicGroup.add(qMesh);

      const qCollar = new THREE.LineLoop(
        createCircleLoopGeometry(0.105, 32),
        new THREE.LineBasicMaterial({ color: 0x141413 })
      );
      qCollar.position.copy(qPos);
      dynamicGroup.add(qCollar);

      if (queryAnalysis) {
        const pointIdxMap = new Map(dataset.points.map((p, i) => [p.id, i]));
        queryAnalysis.neighbors.forEach((n) => {
          const nPos = pointToWorld(n.point.features, pointIdxMap.get(n.point.id));
          const st = getClassStyle(n.point.label, classLabels);

          // Inner bright optical fiber core + class-colored outer strand
          const strandGeo = new THREE.BufferGeometry().setFromPoints([qPos, nPos]);
          const strandMat = new THREE.LineBasicMaterial({
            color: new THREE.Color(st.stroke),
            transparent: true,
            opacity: 0.9,
          });
          const strand = new THREE.Line(strandGeo, strandMat);
          strand.renderOrder = 2;
          dynamicGroup.add(strand);

          // Neighbor highlight ring
          const ring = new THREE.LineLoop(
            createCircleLoopGeometry(0.082, 24),
            new THREE.LineBasicMaterial({ color: new THREE.Color(st.stroke) })
          );
          ring.position.copy(nPos);
          dynamicGroup.add(ring);
        });
      }

      if (shellRadii && activeMetric !== 'correlation' && activeMetric !== 'hamming') {
        const shellMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(accent.base),
          transparent: true,
          opacity: 0.11,
          roughness: 0.16,
          metalness: 0.06,
          side: THREE.FrontSide,
          depthWrite: false,
        });
        const edgeMat = new THREE.LineBasicMaterial({
          color: new THREE.Color(accent.base),
          transparent: true,
          opacity: 0.72,
        });

        if (activeMetric === 'manhattan' || activeMetric === 'canberra' || activeMetric === 'bray_curtis') {
          const octGeo = new THREE.OctahedronGeometry(1, 0);
          octGeo.scale(shellRadii.rx, shellRadii.ry, shellRadii.rz);
          const mesh = new THREE.Mesh(octGeo, shellMat);
          mesh.position.copy(qPos);
          mesh.renderOrder = 3;
          const edges = new THREE.LineSegments(new THREE.EdgesGeometry(octGeo, 1), edgeMat);
          edges.position.copy(qPos);
          edges.renderOrder = 3;
          dynamicGroup.add(mesh, edges);
        } else if (activeMetric === 'chebyshev') {
          const box = new THREE.BoxGeometry(
            shellRadii.rx * 2,
            shellRadii.ry * 2,
            shellRadii.rz * 2
          );
          const mesh = new THREE.Mesh(box, shellMat);
          mesh.position.copy(qPos);
          mesh.renderOrder = 3;
          const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box, 1), edgeMat);
          edges.position.copy(qPos);
          edges.renderOrder = 3;
          dynamicGroup.add(mesh, edges);
        } else {
          const sph = new THREE.SphereGeometry(1, 28, 20);
          sph.scale(shellRadii.rx, shellRadii.ry, shellRadii.rz);
          const mesh = new THREE.Mesh(sph, shellMat);
          mesh.position.copy(qPos);
          mesh.renderOrder = 3;

          const eqGeo = createCircleLoopGeometry(1, 56);
          eqGeo.scale(shellRadii.rx, 1, shellRadii.rz);
          const eq = new THREE.LineLoop(eqGeo, edgeMat);
          eq.position.copy(qPos);
          eq.renderOrder = 3;
          dynamicGroup.add(mesh, eq);
        }
      }
    }

    requestRender();
  }, [
    dataset.points,
    classLabels,
    safeXDim,
    safeYDim,
    safeZDim,
    usePCA,
    pcaResult,
    pcaBounds,
    bounds,
    safeQuery,
    queryAnalysis,
    accent,
    shellRadii,
    activeMetric,
  ]);

  if (webglUnsupported) {
    return (
      <div className="w-full h-[360px] rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-500 p-4">
        3D Space view requires WebGL2 support. Switch back to 2D Chart above.
      </div>
    );
  }

  const updateAxisQuery = (dimIdx: number, val: number) => {
    const next = [...safeQuery];
    next[dimIdx] = Number(val.toFixed(3));
    onChangeQueryVec(next);
  };

  return (
    <div className="space-y-3">
      <div className="relative w-full h-[340px] sm:h-[395px] rounded-2xl border border-line bg-gradient-to-b from-white/95 to-slate-100/85 overflow-hidden shadow-inner">
        <div
          ref={containerRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          aria-label="Interactive 3D dataset scatter plot"
        />
        <div className="pointer-events-none absolute bottom-2 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-mono">
          <span>Drag to orbit · Scroll to zoom</span>
          {usePCA && pcaResult ? (
            <span>
              PC1 ({Math.round(pcaResult.explainedVarianceRatio[0] * 100)}%) · PC2 (
              {Math.round(pcaResult.explainedVarianceRatio[1] * 100)}%) · PC3 (
              {Math.round(pcaResult.explainedVarianceRatio[2] * 100)}%)
            </span>
          ) : (
            <span>
              X: {dataset.featureNames[safeXDim]} · Y: {dataset.featureNames[safeYDim]}
              {safeZDim >= 0 ? ` · Z: ${dataset.featureNames[safeZDim]}` : ' · Z: 0'}
            </span>
          )}
        </div>
      </div>

      {/* Crisp Feature Query Sliders for 3D Probing */}
      {dataset.points.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 liquid-glass-inset rounded-xl p-3">
          {[safeXDim, safeYDim, ...(safeZDim >= 0 ? [safeZDim] : [])]
            .filter((v, idx, arr) => arr.indexOf(v) === idx)
            .map((dimIdx) => {
              const min = bounds.mins[dimIdx] ?? 0;
              const max = bounds.maxs[dimIdx] ?? 100;
              const step = Math.max(0.01, Number(((max - min) / 100).toFixed(3)));
              const val = safeQuery[dimIdx] ?? min;
              return (
                <div key={dimIdx} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-slate-600 truncate pr-2">
                      Test {dataset.featureNames[dimIdx]}
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 font-semibold">
                      {val.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={val}
                    onChange={(e) => updateAxisQuery(dimIdx, Number(e.target.value))}
                    className="w-full accent-accent"
                  />
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
};
