'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { Expand, Minus, Plus, RotateCcw, Shrink } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { WarehouseLocationItem } from '../types/warehouse-location.types';
import type { RackGroup } from '../utils/location-view';
import {
  FLOOR_DEPTH_M,
  FLOOR_WIDTH_M,
  formatRackLabel,
  getRackLevelMeta,
  type RackMeta,
} from '../utils/rack-meta';
import {
  getLocationOccupancy,
  getLocationVisualPackages,
  getPackageKindDefaults,
  getRackOccupancy,
} from '../utils/occupancy';

interface Props {
  racks: RackGroup[];
  metas: Record<string, RackMeta>;
  onSelectRack: (rackKey: string) => void;
  contextLabel: string;
  selectedRackKey?: string | null;
}

interface SceneHandle {
  zoomBy: (factor: number) => void;
  reset: () => void;
}

const WORLD_SCALE = 0.4;
const BEAM_H = 0.035;
const FLOOR_W = FLOOR_WIDTH_M * WORLD_SCALE;
const FLOOR_D = FLOOR_DEPTH_M * WORLD_SCALE;
const UPRIGHT_COLOR = '#1f3a5f';
const BEAM_COLOR = '#284d78';
const SHELF_COLOR = '#d9e2ec';
const SHELF_EDGE_COLOR = '#94a3b8';
const BOX_TAPE_COLOR = '#f2e4cf';

function seedFromId(id: string): number {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) % 9973;
  }
  return hash;
}

function rackWorldHeight(meta: RackMeta): number {
  const heights = meta.levels.reduce(
    (sum, level) => sum + Math.max(0.1, level.height) * WORLD_SCALE + BEAM_H,
    0
  );
  return Math.max(0.5, heights + 0.08);
}

function CameraSetup({
  height,
  apiRef,
}: {
  height: number;
  apiRef: MutableRefObject<SceneHandle | null>;
}) {
  const { camera, size, invalidate } = useThree();
  const baseZoomRef = useRef(40);

  useEffect(() => {
    if (!(camera instanceof THREE.OrthographicCamera)) {
      return;
    }
    const direction = new THREE.Vector3(1, 0.92, 1).normalize();
    camera.position.copy(direction.multiplyScalar(26));
    camera.lookAt(0, height * 0.42, 0);
    const zoomX = size.width / (FLOOR_W * 1.34 + 1.8);
    const zoomY = size.height / (FLOOR_D * 0.96 + height * 1.08 + 1.6);
    const zoom = Math.max(8, Math.min(150, Math.min(zoomX, zoomY) * 0.98));
    baseZoomRef.current = zoom;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, height, invalidate, size.height, size.width]);

  useEffect(() => {
    apiRef.current = {
      zoomBy: (factor) => {
        if (!(camera instanceof THREE.OrthographicCamera)) {
          return;
        }
        camera.zoom = Math.max(8, Math.min(190, camera.zoom * factor));
        camera.updateProjectionMatrix();
        invalidate();
      },
      reset: () => {
        if (!(camera instanceof THREE.OrthographicCamera)) {
          return;
        }
        camera.zoom = baseZoomRef.current;
        camera.updateProjectionMatrix();
        invalidate();
      },
    };
  }, [apiRef, camera, invalidate]);

  return null;
}

function RackModel({
  rack,
  meta,
  selected,
  onSelectRack,
}: {
  rack: RackGroup;
  meta: RackMeta;
  selected: boolean;
  onSelectRack: () => void;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  const metrics = useMemo(() => getRackOccupancy(rack, meta), [meta, rack]);
  const tone = metrics.tone;
  const width = Math.max(0.3, meta.width * WORLD_SCALE);
  const depth = Math.max(0.2, meta.depth * WORLD_SCALE);

  const levels = useMemo(() => {
    const ascending = [...rack.levelGroups].reverse();
    let cursor = BEAM_H;
    return ascending.map((group) => {
      const config = getRackLevelMeta(
        meta,
        group.level === '—' ? '01' : group.level
      );
      const height = Math.max(0.12, config.height * WORLD_SCALE);
      const yBottom = cursor;
      cursor += height + BEAM_H;
      return { group, config, height, yBottom };
    });
  }, [meta, rack.levelGroups]);

  const totalHeight = Math.max(0.5, levels.length * BEAM_H + levels.reduce((sum, item) => sum + item.height, 0) + 0.06);
  const label = formatRackLabel(meta.rack);

  useEffect(() => {
    invalidate();
  }, [invalidate, meta, rack]);

  useEffect(() => {
    invalidate();
    if (!hoveredId) {
      document.body.style.cursor = '';
      return;
    }
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hoveredId, invalidate]);

  const rotationRad = (meta.layout.rotation * Math.PI) / 180;

  const selectedOutline =
    selected ? (
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width + 0.24, depth + 0.24]} />
        <meshBasicMaterial color="#3b82f6" transparent opacity={0.22} />
      </mesh>
    ) : null;

  return (
    <group
      position={[
        (meta.layout.x / 100 - 0.5) * FLOOR_W,
        0,
        (meta.layout.y / 100 - 0.5) * FLOOR_D,
      ]}
      rotation={[0, rotationRad, 0]}
    >
      {selectedOutline}

      {(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).map(([xSign, zSign]) => (
        <mesh
          key={`${xSign}-${zSign}`}
          position={[
            xSign * (width / 2 - 0.018),
            totalHeight / 2,
            zSign * (depth / 2 - 0.004),
          ]}
          castShadow
        >
          <boxGeometry args={[0.038, totalHeight + 0.05, 0.038]} />
          <meshStandardMaterial
            color={UPRIGHT_COLOR}
            roughness={0.52}
            metalness={0.28}
          />
        </mesh>
      ))}

      {(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).map(([xSign, zSign]) => (
        <mesh
          key={`foot-${xSign}-${zSign}`}
          position={[
            xSign * (width / 2 - 0.018),
            0.012,
            zSign * (depth / 2 - 0.004),
          ]}
        >
          <boxGeometry args={[0.075, 0.024, 0.075]} />
          <meshStandardMaterial color="#162b45" roughness={0.7} />
        </mesh>
      ))}

      <mesh position={[0, totalHeight + 0.02, depth / 2 - 0.004]} castShadow>
        <boxGeometry args={[width, 0.036, 0.03]} />
        <meshStandardMaterial
          color={BEAM_COLOR}
          roughness={0.48}
          metalness={0.25}
        />
      </mesh>
      <mesh position={[0, totalHeight + 0.02, -(depth / 2 - 0.004)]} castShadow>
        <boxGeometry args={[width, 0.036, 0.03]} />
        <meshStandardMaterial
          color={BEAM_COLOR}
          roughness={0.48}
          metalness={0.25}
        />
      </mesh>

      {levels.map(({ group, height, yBottom }) => {
        const slotCount = Math.max(1, group.slots.length);
        const sidePadding = 0.02;
        const gap = slotCount > 1 ? 0.022 : 0;
        const slotWidth =
          (width - sidePadding * 2 - gap * (slotCount - 1)) / slotCount;

        return (
          <group key={group.level}>
            <mesh
              position={[0, yBottom - 0.014, depth / 2 - 0.004]}
              castShadow
            >
              <boxGeometry args={[width, 0.032, 0.03]} />
              <meshStandardMaterial
                color={selected ? '#60a5fa' : BEAM_COLOR}
                roughness={0.5}
                metalness={0.22}
              />
            </mesh>
            <mesh
              position={[0, yBottom - 0.014, -(depth / 2 - 0.004)]}
              castShadow
            >
              <boxGeometry args={[width, 0.032, 0.03]} />
              <meshStandardMaterial
                color={selected ? '#60a5fa' : BEAM_COLOR}
                roughness={0.5}
                metalness={0.22}
              />
            </mesh>
            <mesh position={[0, yBottom, 0]} receiveShadow castShadow>
              <boxGeometry args={[width - 0.02, 0.02, depth - 0.03]} />
              <meshStandardMaterial
                color={SHELF_COLOR}
                roughness={0.78}
                metalness={0.08}
              />
            </mesh>
            <mesh position={[0, yBottom - 0.02, 0]}>
              <boxGeometry args={[width - 0.015, 0.008, depth - 0.025]} />
              <meshStandardMaterial color={SHELF_EDGE_COLOR} roughness={0.7} />
            </mesh>

            {group.slots.map((location, slotIndex) => {
              const slotCenterX =
                -width / 2 +
                sidePadding +
                slotWidth / 2 +
                slotIndex * (slotWidth + gap);
              const hovered = hoveredId === location.id;
              const slotMetrics = getLocationOccupancy(location, meta);
              const visualPackages = getLocationVisualPackages(location).slice(
                0,
                4
              );
              const seed = seedFromId(location.id);

              const columns =
                visualPackages.length <= 1
                  ? 1
                  : visualPackages.length <= 2
                    ? 2
                    : 2;
              const rows = Math.ceil(visualPackages.length / columns);
              const cellW = (slotWidth - 0.02 * (columns - 1)) / columns;
              const cellD = ((depth - 0.05) * 0.8 - 0.018 * (rows - 1)) / rows;

              return (
                <group
                  key={location.id}
                  position={[slotCenterX, 0, 0]}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelectRack();
                  }}
                  onPointerOver={(event) => {
                    event.stopPropagation();
                    setHoveredId(location.id);
                  }}
                  onPointerOut={(event) => {
                    event.stopPropagation();
                    setHoveredId((current) =>
                      current === location.id ? null : current
                    );
                  }}
                >
                  {hovered && (
                    <mesh
                      position={[0, yBottom + 0.012, 0]}
                      rotation={[-Math.PI / 2, 0, 0]}
                    >
                      <planeGeometry
                        args={[slotWidth - 0.01, depth - 0.035]}
                      />
                      <meshBasicMaterial
                        color="#93c5fd"
                        transparent
                        opacity={0.5}
                      />
                    </mesh>
                  )}

                  <mesh position={[0, yBottom + height / 2 + 0.01, 0]}>
                    <boxGeometry args={[slotWidth, height, depth - 0.04]} />
                    <meshBasicMaterial
                      transparent
                      opacity={0}
                      depthWrite={false}
                    />
                  </mesh>

                  {visualPackages.map((pkg, packageIndex) => {
                    const kindDefaults = getPackageKindDefaults(pkg.kind);
                    const baseColor = pkg.color ?? kindDefaults.color;
                    const col = packageIndex % columns;
                    const row = Math.floor(packageIndex / columns);
                    const heightFactor =
                      pkg.kind === 'STACK' ? 0.62 : pkg.kind === 'UNIT' ? 0.34 : 0.46;
                    const variation =
                      ((seed + packageIndex * 13) % 5) * 0.02 * height;
                    const boxHeight = Math.max(
                      0.05,
                      Math.min(height * 0.74, height * heightFactor + variation)
                    );
                    const fillRatio =
                      pkg.kind === 'STACK' ? 0.94 : pkg.kind === 'UNIT' ? 0.6 : 0.86;
                    const boxWidth = Math.max(0.05, cellW * fillRatio);
                    const boxDepth = Math.max(
                      0.05,
                      Math.min(cellW * 0.95, cellD * (pkg.kind === 'STACK' ? 0.9 : 0.82))
                    );
                    const jitterX = (((seed + packageIndex * 5) % 5) - 2) * 0.004;
                    const jitterZ = (((seed + packageIndex * 3) % 5) - 2) * 0.004;
                    const x =
                      (col - (columns - 1) / 2) * (cellW + 0.02) + jitterX;
                    const z =
                      (row - (rows - 1) / 2) * (cellD + 0.018) + jitterZ;
                    const y = yBottom + 0.01 + boxHeight / 2;

                    return (
                      <group
                        key={pkg.id}
                        position={[x, y, z]}
                        rotation={[
                          0,
                          (((seed + packageIndex) % 7) - 3) * 0.045,
                          0,
                        ]}
                      >
                        <mesh castShadow receiveShadow>
                          <boxGeometry args={[boxWidth, boxHeight, boxDepth]} />
                          <meshStandardMaterial
                            color={baseColor}
                            roughness={pkg.kind === 'UNIT' ? 0.55 : 0.86}
                            metalness={pkg.kind === 'UNIT' ? 0.15 : 0.02}
                          />
                        </mesh>
                        {pkg.kind === 'BOX' && (
                          <mesh
                            position={[
                              0,
                              boxHeight / 2 + 0.0015,
                              -boxDepth * 0.2,
                            ]}
                          >
                            <boxGeometry
                              args={[boxWidth * 0.18, 0.003, boxDepth * 0.36]}
                            />
                            <meshStandardMaterial
                              color={BOX_TAPE_COLOR}
                              roughness={0.9}
                            />
                          </mesh>
                        )}
                        {pkg.kind === 'STACK' && (
                          <mesh
                            position={[0, boxHeight * 0.12, boxDepth / 2 + 0.001]}
                          >
                            <planeGeometry
                              args={[boxWidth * 0.9, 0.012]}
                            />
                            <meshBasicMaterial
                              color="#ffffff"
                              transparent
                              opacity={0.22}
                            />
                          </mesh>
                        )}
                      </group>
                    );
                  })}

                  {hovered && (
                    <Html
                      position={[0, yBottom + height + 0.14, 0]}
                      center
                      zIndexRange={[15, 0]}
                    >
                      <div className="pointer-events-none whitespace-nowrap rounded-md border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 shadow-md dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                        <span className="font-mono font-semibold">
                          {location.code}
                        </span>{' '}
                        · {slotMetrics.occupancyPct}% ·{' '}
                        {location.physicalUnits} u.
                      </div>
                    </Html>
                  )}
                </group>
              );
            })}
          </group>
        );
      })}

      <Html
        position={[0, totalHeight + 0.22, 0]}
        center
        zIndexRange={[10, 0]}
      >
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onSelectRack();
          }}
          className={cn(
            'pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border bg-white/95 px-2.5 py-1 text-xs font-semibold shadow-sm backdrop-blur transition-colors dark:bg-slate-900/95',
            selected
              ? 'border-blue-500 text-blue-700 ring-2 ring-blue-200 dark:text-blue-300 dark:ring-blue-500/30'
              : 'border-gray-200 text-gray-700 hover:border-blue-300 dark:border-slate-700 dark:text-slate-200 dark:hover:border-blue-500/50'
          )}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: tone.hex }}
          />
          {label} · {metrics.occupancyPct}%
        </button>
      </Html>
    </group>
  );
}

function FloorDecor() {
  const gridGeometry = useMemo(() => {
    const points: number[] = [];
    const step = 0.8;
    for (let x = -FLOOR_W / 2; x <= FLOOR_W / 2 + 0.001; x += step) {
      points.push(x, 0, -FLOOR_D / 2, x, 0, FLOOR_D / 2);
    }
    for (let z = -FLOOR_D / 2; z <= FLOOR_D / 2 + 0.001; z += step) {
      points.push(-FLOOR_W / 2, 0, z, FLOOR_W / 2, 0, z);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(points, 3)
    );
    return geometry;
  }, []);

  useEffect(
    () => () => {
      gridGeometry.dispose();
    },
    [gridGeometry]
  );

  const boundaryGeometry = useMemo(() => {
    const hw = FLOOR_W / 2;
    const hd = FLOOR_D / 2;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          -hw, 0, -hd, hw, 0, -hd, hw, 0, -hd, hw, 0, hd, hw, 0, hd, -hw, 0, hd,
          -hw, 0, hd, -hw, 0, -hd,
        ],
        3
      )
    );
    return geometry;
  }, []);

  useEffect(
    () => () => {
      boundaryGeometry.dispose();
    },
    [boundaryGeometry]
  );

  return (
    <>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.03, 0]}
        receiveShadow
      >
        <planeGeometry args={[FLOOR_W + 3.2, FLOOR_D + 3.2]} />
        <meshStandardMaterial color="#eef2f7" roughness={1} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.022, 0]}
        receiveShadow
      >
        <planeGeometry args={[FLOOR_W, FLOOR_D]} />
        <meshStandardMaterial color="#e4eaf2" roughness={0.96} />
      </mesh>
      <lineSegments geometry={gridGeometry} position={[0, -0.016, 0]}>
        <lineBasicMaterial color="#cbd5e1" transparent opacity={0.55} />
      </lineSegments>
      <lineSegments geometry={boundaryGeometry} position={[0, -0.012, 0]}>
        <lineBasicMaterial color="#94a3b8" transparent opacity={0.65} />
      </lineSegments>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.014, FLOOR_D / 2 - 0.28]}
        receiveShadow
      >
        <planeGeometry args={[FLOOR_W - 0.2, 0.34]} />
        <meshStandardMaterial color="#dbe4ee" roughness={1} />
      </mesh>
    </>
  );
}

function SceneContent({
  racks,
  metas,
  selectedRackKey,
  onSelectRack,
  apiRef,
}: {
  racks: RackGroup[];
  metas: Record<string, RackMeta>;
  selectedRackKey?: string | null;
  onSelectRack: (rackKey: string) => void;
  apiRef: MutableRefObject<SceneHandle | null>;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const height = useMemo(
    () =>
      Math.max(
        2.2,
        ...racks.map((rack) => {
          const meta = metas[rack.key];
          return meta ? rackWorldHeight(meta) + 0.5 : 1.4;
        })
      ),
    [metas, racks]
  );

  useEffect(() => {
    invalidate();
  }, [invalidate, metas, racks]);

  return (
    <>
      <CameraSetup height={height} apiRef={apiRef} />
      <ambientLight intensity={0.72} />
      <hemisphereLight args={['#ffffff', '#cbd5e1', 0.5]} />
      <directionalLight
        position={[6.5, 10, 7.5]}
        intensity={1.35}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-7, 6, -5]} intensity={0.32} />

      <FloorDecor />

      {racks.map((rack) => {
        const meta = metas[rack.key];
        if (!meta) {
          return null;
        }
        return (
          <RackModel
            key={rack.key}
            rack={rack}
            meta={meta}
            selected={selectedRackKey === rack.key}
            onSelectRack={() => onSelectRack(rack.key)}
          />
        );
      })}
    </>
  );
}

export function RackIsometricScene({
  racks,
  metas,
  onSelectRack,
  contextLabel,
  selectedRackKey,
}: Props) {
  const apiRef = useRef<SceneHandle | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      apiRef.current?.zoomBy(event.deltaY < 0 ? 1.09 : 1 / 1.09);
    };
    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    const container = containerRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void container.requestFullscreen?.();
    }
  };

  if (racks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
          No hay racks en esta selección.
        </p>
        <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
          Cambia la bodega o la zona para visualizar la distribución.
        </p>
      </div>
    );
  }

  const selectedRack = selectedRackKey
    ? racks.find((rack) => rack.key === selectedRackKey)
    : null;

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div
        ref={containerRef}
        className="relative h-[380px] bg-gradient-to-br from-slate-50 via-white to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 sm:h-[480px] lg:h-[580px]"
      >
        <Canvas
          shadows
          orthographic
          frameloop="demand"
          dpr={[1, 1.75]}
          gl={{ antialias: true, alpha: true }}
          camera={{
            position: [16, 16, 16],
            zoom: 40,
            near: 0.01,
            far: 200,
          }}
          onPointerMissed={() => undefined}
        >
          <SceneContent
            racks={racks}
            metas={metas}
            selectedRackKey={selectedRackKey}
            onSelectRack={onSelectRack}
            apiRef={apiRef}
          />
        </Canvas>

        <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-md border border-gray-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-gray-600 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300">
          <span
            className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle"
            style={{ backgroundColor: '#3b82f6' }}
          />
          {contextLabel} · Vista isométrica en tiempo real
        </div>

        <div className="absolute right-3 top-3 z-20 flex flex-col overflow-hidden rounded-md border border-gray-200 bg-white/95 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/90">
          <button
            type="button"
            onClick={() => apiRef.current?.zoomBy(1.2)}
            aria-label="Acercar vista"
            className="flex h-9 w-9 items-center justify-center border-b border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => apiRef.current?.zoomBy(1 / 1.2)}
            aria-label="Alejar vista"
            className="flex h-9 w-9 items-center justify-center border-b border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => apiRef.current?.reset()}
            aria-label="Restablecer vista"
            className="flex h-9 w-9 items-center justify-center border-b border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={
              isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'
            }
            className="flex h-9 w-9 items-center justify-center text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {isFullscreen ? (
              <Shrink className="h-4 w-4" />
            ) : (
              <Expand className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-gray-300 dark:bg-slate-600" />
            Disponible
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            &lt; 70%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            70% - &lt; 90%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-orange-500" />
            90% - &lt; 100%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            Capacidad completa
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-blue-500" />
            Rack seleccionado
          </span>
        </div>
        <p className="text-xs text-gray-400 dark:text-slate-500">
          {selectedRack
            ? `Rack seleccionado: ${formatRackLabel(selectedRack.rack)}`
            : 'Ningún rack seleccionado'}
        </p>
      </div>
    </div>
  );
}
