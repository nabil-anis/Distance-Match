import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getAccent } from '../theme/accent';

export type DistanceConceptId = 'euclidean' | 'manhattan' | 'chebyshev' | 'gaussian';

interface ThreeDistanceConceptProps {
  concept: DistanceConceptId;
  paused?: boolean;
}

const SAMPLE_POINTS: Array<{ pos: [number, number, number]; cls: 'A' | 'B'; inside: boolean }> = [
  { pos: [0.46, 0.34, 0.32], cls: 'A', inside: true },
  { pos: [-0.42, 0.28, 0.44], cls: 'A', inside: true },
  { pos: [0.35, -0.32, -0.36], cls: 'A', inside: true },
  { pos: [-0.3, -0.36, 0.25], cls: 'B', inside: true },
  { pos: [0.95, 0.72, -0.45], cls: 'B', inside: false },
  { pos: [-0.88, -0.58, -0.55], cls: 'B', inside: false },
];

function createCircleLoopGeometry(radius: number, segments = 64): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

export const ThreeDistanceConcept: React.FC<ThreeDistanceConceptProps> = ({
  concept,
  paused = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const conceptRef = useRef<DistanceConceptId>(concept);
  const pausedRef = useRef<boolean>(paused);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const sceneRefs = useRef<{
    groups: Record<DistanceConceptId, THREE.Group>;
    requestRender: () => void;
    scaleMix: number;
  } | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
    if (!paused && sceneRefs.current) {
      sceneRefs.current.requestRender();
    }
  }, [paused]);

  useEffect(() => {
    conceptRef.current = concept;
    const refs = sceneRefs.current;
    if (!refs) return;
    (Object.keys(refs.groups) as DistanceConceptId[]).forEach((key) => {
      refs.groups[key].visible = key === concept;
    });
    refs.scaleMix = 0.88;
    refs.requestRender();
  }, [concept]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // WebGL2 & software-GL probe (immediately release probe context)
    const probeCanvas = document.createElement('canvas');
    const glProbe = probeCanvas.getContext('webgl2');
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

    const width = Math.max(240, container.clientWidth);
    const height = Math.max(220, container.clientHeight);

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

    const accentTheme = getAccent();
    const accentHex = {
      base: new THREE.Color(accentTheme.base),
      deep: new THREE.Color(accentTheme.deep),
      soft: new THREE.Color(accentTheme.soft),
    };

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 30);
    camera.position.set(2.55, 1.92, 2.72);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.09;
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 5.4;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.minPolarAngle = Math.PI * 0.14;

    scene.add(new THREE.HemisphereLight(0xfaf9f5, 0xd6d3c8, 0.85));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.3);
    keyLight.position.set(4, 6, 4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(accentHex.soft, 0.55);
    rimLight.position.set(-4, 2, -3);
    scene.add(rimLight);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Subtle precision reference grid floor
    const gridHelper = new THREE.GridHelper(3.0, 10, 0xd6d3c8, 0xe8e6dc);
    gridHelper.position.y = -1.12;
    const gridMats = Array.isArray(gridHelper.material)
      ? gridHelper.material
      : [gridHelper.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.55;
      track(m);
    });
    track(gridHelper.geometry);
    rootGroup.add(gridHelper);

    // Sleek calibrated 3D coordinate axes
    const axesGeo = track(new THREE.BufferGeometry());
    axesGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          -1.25, 0, 0, 1.25, 0, 0,
          0, -1.1, 0, 0, 1.25, 0,
          0, 0, -1.25, 0, 0, 1.25,
        ]),
        3
      )
    );
    const axesMat = track(
      new THREE.LineBasicMaterial({ color: 0xa8a69d, transparent: true, opacity: 0.5 })
    );
    rootGroup.add(new THREE.LineSegments(axesGeo, axesMat));

    // Clean FrontSide translucent shell (zero DoubleSide sorting glitches)
    const shellMat = track(
      new THREE.MeshStandardMaterial({
        color: accentHex.base,
        transparent: true,
        opacity: 0.12,
        roughness: 0.16,
        metalness: 0.08,
        side: THREE.FrontSide,
        depthWrite: false,
      })
    );

    const edgeLineMat = track(
      new THREE.LineBasicMaterial({
        color: accentHex.base,
        transparent: true,
        opacity: 0.84,
      })
    );

    const ringLineMat = track(
      new THREE.LineBasicMaterial({
        color: accentHex.base,
        transparent: true,
        opacity: 0.72,
      })
    );

    const pathMat = track(new THREE.LineBasicMaterial({ color: accentHex.deep }));

    // 1. Euclidean L2 (Sphere + crisp LineLoop meridians)
    const euclideanGroup = new THREE.Group();
    const sphereGeo = track(new THREE.SphereGeometry(0.92, 32, 24));
    const sphereMesh = new THREE.Mesh(sphereGeo, shellMat);
    sphereMesh.renderOrder = 3;
    euclideanGroup.add(sphereMesh);

    const loopGeo = track(createCircleLoopGeometry(0.922, 64));
    const ringXY = new THREE.LineLoop(loopGeo, ringLineMat);
    const ringXZ = new THREE.LineLoop(loopGeo, ringLineMat);
    ringXZ.rotation.x = Math.PI / 2;
    const ringYZ = new THREE.LineLoop(loopGeo, ringLineMat);
    ringYZ.rotation.y = Math.PI / 2;
    euclideanGroup.add(ringXY, ringXZ, ringYZ);

    const eucPathGeo = track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.46, 0.34, 0.32),
      ])
    );
    euclideanGroup.add(new THREE.Line(eucPathGeo, pathMat));
    rootGroup.add(euclideanGroup);

    // 2. Manhattan L1 (Crisp Octahedron + Edges + Axis-Aligned City-Block Step Path)
    const manhattanGroup = new THREE.Group();
    const octaGeo = track(new THREE.OctahedronGeometry(1.02, 0));
    const octaMesh = new THREE.Mesh(octaGeo, shellMat);
    octaMesh.renderOrder = 3;
    manhattanGroup.add(octaMesh);
    const octaEdges = track(new THREE.EdgesGeometry(octaGeo, 1));
    manhattanGroup.add(new THREE.LineSegments(octaEdges, edgeLineMat));

    const manhattanPathGeo = track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.46, 0, 0),
        new THREE.Vector3(0.46, 0.34, 0),
        new THREE.Vector3(0.46, 0.34, 0.32),
      ])
    );
    manhattanGroup.add(new THREE.Line(manhattanPathGeo, pathMat));
    rootGroup.add(manhattanGroup);

    // 3. Chebyshev L-inf (Crisp Cube + Edges)
    const chebyshevGroup = new THREE.Group();
    const boxGeo = track(new THREE.BoxGeometry(1.48, 1.48, 1.48));
    const boxMesh = new THREE.Mesh(boxGeo, shellMat);
    boxMesh.renderOrder = 3;
    chebyshevGroup.add(boxMesh);
    const boxEdges = track(new THREE.EdgesGeometry(boxGeo, 1));
    chebyshevGroup.add(new THREE.LineSegments(boxEdges, edgeLineMat));

    const chebMaxGeo = track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.74, 0, 0),
      ])
    );
    chebyshevGroup.add(new THREE.Line(chebMaxGeo, pathMat));
    rootGroup.add(chebyshevGroup);

    // 4. Gaussian RBF (Nested ordered FrontSide shells + crisp equatorial rings)
    const gaussianGroup = new THREE.Group();
    const gInnerMat = track(
      new THREE.MeshStandardMaterial({
        color: accentHex.base,
        transparent: true,
        opacity: 0.22,
        roughness: 0.16,
        side: THREE.FrontSide,
        depthWrite: false,
      })
    );
    const gOuterMat = track(
      new THREE.MeshStandardMaterial({
        color: accentHex.soft,
        transparent: true,
        opacity: 0.08,
        roughness: 0.2,
        side: THREE.FrontSide,
        depthWrite: false,
      })
    );

    const gInnerMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.45, 24, 18)), gInnerMat);
    gInnerMesh.renderOrder = 2;
    const gOuterMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.95, 32, 24)), gOuterMat);
    gOuterMesh.renderOrder = 3;

    const gRing1 = new THREE.LineLoop(track(createCircleLoopGeometry(0.452, 56)), ringLineMat);
    gRing1.rotation.x = Math.PI / 2;
    const gRing2 = new THREE.LineLoop(track(createCircleLoopGeometry(0.72, 64)), ringLineMat);
    gRing2.rotation.x = Math.PI / 2;
    const gRing3 = new THREE.LineLoop(track(createCircleLoopGeometry(0.952, 64)), ringLineMat);
    gRing3.rotation.x = Math.PI / 2;

    gaussianGroup.add(gInnerMesh, gOuterMesh, gRing1, gRing2, gRing3);
    rootGroup.add(gaussianGroup);

    const groups: Record<DistanceConceptId, THREE.Group> = {
      euclidean: euclideanGroup,
      manhattan: manhattanGroup,
      chebyshev: chebyshevGroup,
      gaussian: gaussianGroup,
    };

    (Object.keys(groups) as DistanceConceptId[]).forEach((k) => {
      groups[k].visible = k === conceptRef.current;
    });

    // Center Query Marker + crisp collar
    const queryMesh = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.064, 20, 14)),
      track(new THREE.MeshStandardMaterial({ color: 0x141413, roughness: 0.28, metalness: 0.12 }))
    );
    queryMesh.renderOrder = 1;
    rootGroup.add(queryMesh);

    const collar = new THREE.LineLoop(
      track(createCircleLoopGeometry(0.105, 32)),
      track(new THREE.LineBasicMaterial({ color: 0x141413 }))
    );
    collar.rotation.x = Math.PI / 2;
    rootGroup.add(collar);

    // Floating 3D Neighbor Points + Fiber-glass connector lines
    const ptSphereGeo = track(new THREE.SphereGeometry(0.048, 16, 12));
    const ptOctaGeo = track(new THREE.OctahedronGeometry(0.06, 0));
    const classAMat = track(
      new THREE.MeshStandardMaterial({ color: accentHex.base, roughness: 0.25, metalness: 0.1 })
    );
    const classBMat = track(
      new THREE.MeshStandardMaterial({ color: 0xa8801f, roughness: 0.25, metalness: 0.1 })
    );
    const fiberConnectorMat = track(
      new THREE.LineBasicMaterial({ color: accentHex.soft, transparent: true, opacity: 0.72 })
    );

    SAMPLE_POINTS.forEach((pt) => {
      const mesh = new THREE.Mesh(
        pt.cls === 'A' ? ptSphereGeo : ptOctaGeo,
        pt.cls === 'A' ? classAMat : classBMat
      );
      mesh.position.set(pt.pos[0], pt.pos[1], pt.pos[2]);
      mesh.renderOrder = 1;
      rootGroup.add(mesh);

      if (pt.inside) {
        const lineGeo = track(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(pt.pos[0], pt.pos[1], pt.pos[2]),
          ])
        );
        const line = new THREE.Line(lineGeo, fiberConnectorMat);
        line.renderOrder = 2;
        rootGroup.add(line);
      }
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Strict On-Demand Rendering (0% idle CPU/GPU, zero lag)
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let disposed = false;

    const stateObj = {
      groups,
      scaleMix: 1,
      requestRender: () => {},
    };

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
      if (disposed || pausedRef.current) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const activeGroup = groups[conceptRef.current];
        let transitioning = false;
        if (stateObj.scaleMix < 0.998) {
          stateObj.scaleMix = THREE.MathUtils.damp(stateObj.scaleMix, 1, 16, dt);
          activeGroup.scale.setScalar(stateObj.scaleMix);
          transitioning = true;
        } else if (activeGroup.scale.x !== 1) {
          activeGroup.scale.setScalar(1);
        }

        const moved = controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || transitioning || moved)) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };

    stateObj.requestRender = requestRender;
    sceneRefs.current = stateObj;

    controls.addEventListener('change', requestRender);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (frameId) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
      }
    };
    const onContextRestored = () => {
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, Math.floor(entry.contentRect.width));
        const h = Math.max(220, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      }
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTarget.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRefs.current = null;
    };
  }, []);

  if (webglUnsupported) {
    return (
      <div className="w-full h-[250px] bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center p-4 text-xs text-slate-500">
        3D preview requires WebGL2 support in your browser.
      </div>
    );
  }

  return (
    <div className="relative w-full h-[255px] sm:h-[270px] bg-gradient-to-b from-white/90 to-slate-100/80 border border-line rounded-2xl overflow-hidden shadow-inner">
      <div
        ref={containerRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label={`Interactive 3D ${concept} distance unit shape`}
      />
      <div className="pointer-events-none absolute bottom-2 left-3 right-3 flex items-center justify-between text-[11px] text-slate-500">
        <span className="font-mono">Drag to rotate · Scroll to zoom</span>
        <span className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-accent" />
            Class A
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rotate-45 bg-[#A8801F]" />
            Class B
          </span>
        </span>
      </div>
    </div>
  );
};
