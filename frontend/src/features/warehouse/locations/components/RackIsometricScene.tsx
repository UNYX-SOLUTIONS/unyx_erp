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
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { WarehouseLocationItem } from '../types/warehouse-location.types';
import type { RackGroup } from '../utils/location-view';
import {
  FLOOR_DEPTH_M,
  FLOOR_WIDTH_M,
  formatRackLabel,
  type RackMeta,
} from '../utils/rack-meta';

interface Props {
  racks: RackGroup[];
  metas: Record<string, RackMeta>;
  onSelectRack: (rackKey: string) => void;
  contextLabel: string;
}

interface SceneHandle {
  zoomBy: (factor: number) => void;
  reset: () => void;
}

const WORLD_SCALE = 0.4;
const LEVEL_SPACING = 0.62;
const RACK_WIDTH = 4 * WORLD_SCALE;
const RACK_DEPTH = 1.5 * WORLD_SCALE;
const FLOOR_W = FLOOR_WIDTH_M * WORLD_SCALE;
const FLOOR_D = FLOOR_DEPTH_M * WORLD_SCALE;
const UPRIGHT_COLOR = '#1e3a5f';
const SHELF_COLOR = '#cbd5e1';
const SHELF_HOVER_COLOR = '#bfdbfe';
const SHELF_INACTIVE_COLOR = '#e2e8f0';
const BOX_COLOR = '#d6a36a';
const BOX_HOVER_COLOR = '#e2b783';
const BOX_TAPE_COLOR = '#b98953';

function boxesForLocation(location: WarehouseLocationItem): number {
  if (location.physicalUnits <= 0) {
    return 0;
  }
  if (location.physicalUnits >= 20) {
    return 3;
  }
  if (location.physicalUnits >= 6) {
    return 2;
  }
  return 1;
}

function seedFromId(id: string): number {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) % 1000;
  }
  return hash;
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
    const direction = new THREE.Vector3(1, 0.95, 1).normalize();
    camera.position.copy(direction.multiplyScalar(26));
    camera.lookAt(0, height * 0.42, 0);
    const zoomX = size.width / (FLOOR_W * 1.28 + 1.6);
    const zoomY = size.height / (FLOOR_D * 0.92 + height * 1.02 + 1.4);
    const zoom = Math.max(8, Math.min(140, Math.min(zoomX, zoomY) * 0.96));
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
        camera.zoom = Math.max(8, Math.min(180, camera.zoom * factor));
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
  onSelectRack,
}: {
  rack: RackGroup;
  meta: RackMeta;
  onSelectRack: () => void;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  const visualLevels = useMemo(
    () => [...rack.levelGroups].reverse(),
    [rack.levelGroups]
  );
  const levelCount = Math.max(1, visualLevels.length);
  const rackHeight = levelCount * LEVEL_SPACING + 0.2;
  const fillPercent =
    rack.locations.length > 0
      ? Math.round((rack.stocked / rack.locations.length) * 100)
      : 0;
  const hasStock = rack.stocked > 0;
  const label = formatRackLabel(meta.rack);
  const scaleX = Math.max(0.5, meta.width / 4);
  const scaleZ = Math.max(0.4, meta.depth / 1.5);

  useEffect(() => {
    invalidate();
  }, [invalidate, meta.width, meta.depth, rack]);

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

  return (
    <group
      position={[
        (meta.layout.x / 100 - 0.5) * FLOOR_W,
        0,
        (meta.layout.y / 100 - 0.5) * FLOOR_D,
      ]}
      rotation={[0, rotationRad, 0]}
    >
      <group scale={[scaleX, 1, scaleZ]}>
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
              xSign * (RACK_WIDTH / 2 - 0.035),
              rackHeight / 2,
              zSign * (RACK_DEPTH / 2 - 0.03),
            ]}
          >
            <boxGeometry args={[0.06, rackHeight, 0.06]} />
            <meshStandardMaterial
              color={UPRIGHT_COLOR}
              roughness={0.55}
              metalness={0.15}
            />
          </mesh>
        ))}

        <mesh position={[0, rackHeight - 0.025, RACK_DEPTH / 2 - 0.03]}>
          <boxGeometry args={[RACK_WIDTH, 0.045, 0.045]} />
          <meshStandardMaterial color={UPRIGHT_COLOR} roughness={0.6} />
        </mesh>
        <mesh position={[0, rackHeight - 0.025, -(RACK_DEPTH / 2 - 0.03)]}>
          <boxGeometry args={[RACK_WIDTH, 0.045, 0.045]} />
          <meshStandardMaterial color={UPRIGHT_COLOR} roughness={0.6} />
        </mesh>

        {visualLevels.map((levelGroup, levelIndex) => {
          const shelfY = 0.16 + levelIndex * LEVEL_SPACING;
          const slotCount = Math.max(1, levelGroup.slots.length);
          const gap = slotCount > 1 ? 0.05 : 0;
          const slotWidth = (RACK_WIDTH - gap * (slotCount - 1)) / slotCount;
          const anyHovered = levelGroup.slots.some(
            (slot) => slot.id === hoveredId
          );

          return (
            <group key={levelGroup.level}>
              <mesh position={[0, shelfY, 0]}>
                <boxGeometry args={[RACK_WIDTH, 0.05, RACK_DEPTH]} />
                <meshStandardMaterial
                  color={anyHovered ? SHELF_HOVER_COLOR : SHELF_COLOR}
                  roughness={0.75}
                />
              </mesh>

              {levelGroup.slots.map((location, slotIndex) => {
                const slotCenterX =
                  -RACK_WIDTH / 2 +
                  slotWidth / 2 +
                  slotIndex * (slotWidth + gap);
                const hovered = hoveredId === location.id;
                const boxCount = boxesForLocation(location);
                const seed = seedFromId(location.id);
                const spread = boxCount > 1 ? slotWidth * 0.27 : 0;
                const offsets =
                  boxCount === 1
                    ? [0]
                    : boxCount === 2
                      ? [-spread, spread]
                      : [-spread, 0, spread];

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
                        position={[0, shelfY + 0.032, 0]}
                        rotation={[-Math.PI / 2, 0, 0]}
                      >
                        <planeGeometry args={[slotWidth - 0.02, RACK_DEPTH - 0.02]} />
                        <meshBasicMaterial
                          color="#93c5fd"
                          transparent
                          opacity={0.55}
                        />
                      </mesh>
                    )}

                    <mesh position={[0, shelfY + 0.28, 0]}>
                      <boxGeometry args={[slotWidth, 0.56, RACK_DEPTH]} />
                      <meshBasicMaterial
                        transparent
                        opacity={0}
                        depthWrite={false}
                      />
                    </mesh>

                    {offsets.slice(0, boxCount).map((offsetX, boxIndex) => {
                      const boxHeight =
                        0.2 + ((seed + boxIndex * 7) % 4) * 0.012;
                      const boxWidth = Math.min(
                        Math.max(0.14, slotWidth * 0.36),
                        0.3
                      );
                      return (
                        <group
                          key={boxIndex}
                          position={[
                            offsetX,
                            shelfY + 0.03 + boxHeight / 2,
                            (boxIndex % 2 === 0 ? -0.05 : 0.05) +
                              ((seed % 5) - 2) * 0.018,
                          ]}
                          rotation={[
                            0,
                            (((seed + boxIndex) % 7) - 3) * 0.05,
                            0,
                          ]}
                        >
                          <mesh>
                            <boxGeometry
                              args={[boxWidth, boxHeight, 0.26]}
                            />
                            <meshStandardMaterial
                              color={
                                hovered ? BOX_HOVER_COLOR : BOX_COLOR
                              }
                              roughness={0.85}
                            />
                          </mesh>
                          <mesh
                            position={[0, boxHeight / 2 + 0.002, 0]}
                          >
                            <boxGeometry
                              args={[boxWidth + 0.008, 0.004, 0.05]}
                            />
                            <meshStandardMaterial
                              color={BOX_TAPE_COLOR}
                              roughness={0.9}
                            />
                          </mesh>
                        </group>
                      );
                    })}

                    {hovered && (
                      <Html
                        position={[0, shelfY + 0.62, 0]}
                        center
                        zIndexRange={[15, 0]}
                      >
                        <div className="pointer-events-none whitespace-nowrap rounded-md border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                          {location.code} · {location.physicalUnits} u.
                        </div>
                      </Html>
                    )}
                  </group>
                );
              })}
            </group>
          );
        })}
      </group>

      <Html
        position={[0, rackHeight + 0.42, 0]}
        center
        zIndexRange={[10, 0]}
      >
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onSelectRack();
          }}
          className="pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-gray-200 bg-white/95 px-2.5 py-1 text-xs font-semibold text-gray-700 shadow-sm transition-colors hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
        >
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              hasStock ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-slate-600'
            )}
          />
          {label} · {fillPercent}%
        </button>
      </Html>
    </group>
  );
}

function SceneContent({
  racks,
  metas,
  onSelectRack,
  apiRef,
}: {
  racks: RackGroup[];
  metas: Record<string, RackMeta>;
  onSelectRack: (rackKey: string) => void;
  apiRef: MutableRefObject<SceneHandle | null>;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const maxLevels = Math.max(
    1,
    ...racks.map((rack) => rack.levelGroups.length)
  );
  const height = maxLevels * LEVEL_SPACING + 0.8;

  useEffect(() => {
    invalidate();
  }, [invalidate, metas, racks]);

  return (
    <>
      <CameraSetup height={height} apiRef={apiRef} />
      <ambientLight intensity={0.95} />
      <directionalLight position={[8, 12, 8]} intensity={1.3} />
      <directionalLight position={[-8, 6, -6]} intensity={0.35} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[FLOOR_W + 2.4, FLOOR_D + 2.4]} />
        <meshStandardMaterial
          color="#94a3b8"
          transparent
          opacity={0.22}
          roughness={1}
        />
      </mesh>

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
}: Props) {
  const apiRef = useRef<SceneHandle | null>(null);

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

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="relative h-[360px] bg-gradient-to-br from-slate-50 via-white to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 sm:h-[460px] lg:h-[560px]">
        <Canvas
          orthographic
          frameloop="demand"
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true }}
          camera={{
            position: [16, 16, 16],
            zoom: 40,
            near: 0.1,
            far: 200,
          }}
          onPointerMissed={() => undefined}
        >
          <SceneContent
            racks={racks}
            metas={metas}
            onSelectRack={onSelectRack}
            apiRef={apiRef}
          />
        </Canvas>

        <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-md border border-gray-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-gray-600 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300">
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-500 align-middle" />
          {contextLabel} · Vista isométrica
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
            className="flex h-9 w-9 items-center justify-center text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Con existencias
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-gray-300 dark:bg-slate-600" />
            Vacía
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-gray-400 dark:bg-slate-500" />
            Inactiva
          </span>
        </div>
        <p className="text-xs text-gray-400 dark:text-slate-500">
          Haz clic en un rack o nivel para ver su detalle
        </p>
      </div>
    </div>
  );
}
