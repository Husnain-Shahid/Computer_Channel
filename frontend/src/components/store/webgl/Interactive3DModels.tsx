'use client';

import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { useAdaptiveGraphics, useViewportActive } from '@/hooks/useAdaptiveGraphics';

export type Supported3DMode = 'laptop' | 'pc' | 'gaming' | 'keyboard' | 'audio';

export function resolveCategory3DMode(categoryName: string): Supported3DMode | null {
  const lower = (categoryName || '').toLowerCase();
  if (/laptop|notebook|ultrabook|macbook/i.test(lower)) return 'laptop';
  if (/\bpc\b|desktop|workstation|tower/i.test(lower)) return 'pc';
  if (/gam|esport|mouse|rtx/i.test(lower)) return 'gaming';
  if (/key\s*board|keyboard|periph|accessor/i.test(lower)) return 'keyboard';
  if (/headphone|headset|audio|speaker/i.test(lower)) return 'audio';
  return null;
}

/* -------------------------------------------------------------------------- */
/* 1. Exploded & 360° Laptop Model                                            */
/* -------------------------------------------------------------------------- */
function ExplodedLaptopMesh({ explode }: { explode: number }) {
  const chassisRef = useRef<THREE.Group>(null);
  const pcbRef = useRef<THREE.Group>(null);
  const deckRef = useRef<THREE.Group>(null);
  const lidRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (chassisRef.current) {
      chassisRef.current.position.y = THREE.MathUtils.damp(
        chassisRef.current.position.y,
        -0.18 - explode * 0.42,
        7.5,
        dt
      );
    }
    if (pcbRef.current) {
      pcbRef.current.position.y = THREE.MathUtils.damp(
        pcbRef.current.position.y,
        -0.06 - explode * 0.04,
        7.5,
        dt
      );
    }
    if (deckRef.current) {
      deckRef.current.position.y = THREE.MathUtils.damp(
        deckRef.current.position.y,
        0.04 + explode * 0.34,
        7.5,
        dt
      );
    }
    if (lidRef.current) {
      lidRef.current.position.y = THREE.MathUtils.damp(
        lidRef.current.position.y,
        0.08 + explode * 0.72,
        7.5,
        dt
      );
    }
  });

  return (
    <group position={[0, -0.25, 0]}>
      {/* Bottom Aluminum Shell */}
      <group ref={chassisRef}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2.8, 0.08, 1.9]} />
          <meshPhysicalMaterial color="#94a3b8" metalness={0.88} roughness={0.24} clearcoat={0.25} />
        </mesh>
      </group>

      {/* Internal Logic Board + Dual Vapor Chamber Fans + Copper Heatpipes */}
      <group ref={pcbRef}>
        <mesh>
          <boxGeometry args={[2.45, 0.03, 1.55]} />
          <meshStandardMaterial color="#0b1220" metalness={0.35} roughness={0.55} />
        </mesh>
        {/* Copper Heatpipe */}
        <mesh position={[0, 0.03, -0.25]}>
          <boxGeometry args={[1.45, 0.02, 0.14]} />
          <meshStandardMaterial color="#d97706" metalness={0.92} roughness={0.22} />
        </mesh>
        {/* Silicon Die + Dual Cooling Fans */}
        <mesh position={[0, 0.035, -0.25]}>
          <boxGeometry args={[0.36, 0.025, 0.36]} />
          <meshStandardMaterial color="#1d4ed8" metalness={0.75} roughness={0.25} />
        </mesh>
        {[-0.82, 0.82].map((x) => (
          <mesh key={x} position={[x, 0.03, -0.25]} rotation={[-Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.3, 0.3, 0.03, 24]} />
            <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.3} />
          </mesh>
        ))}
        {/* Battery Cells */}
        <mesh position={[0, 0.025, 0.42]}>
          <boxGeometry args={[1.95, 0.028, 0.56]} />
          <meshStandardMaterial color="#041229" metalness={0.2} roughness={0.6} />
        </mesh>
      </group>

      {/* Keyboard Deck & Glass Trackpad */}
      <group ref={deckRef}>
        <mesh castShadow>
          <boxGeometry args={[2.8, 0.04, 1.9]} />
          <meshPhysicalMaterial color="#cbd5e1" metalness={0.86} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.028, -0.24]}>
          <boxGeometry args={[2.3, 0.02, 0.85]} />
          <meshStandardMaterial color="#0f172a" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.026, 0.54]}>
          <boxGeometry args={[0.96, 0.014, 0.56]} />
          <meshPhysicalMaterial color="#334155" metalness={0.6} roughness={0.12} clearcoat={1} />
        </mesh>
        {/* B&O Acoustic Grilles flanking keyboard */}
        {[-1.24, 1.24].map((x) => (
          <mesh key={x} position={[x, 0.025, -0.24]}>
            <boxGeometry args={[0.1, 0.01, 0.82]} />
            <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.35} />
          </mesh>
        ))}
      </group>

      {/* Lid & Display (HP Precision Aluminum) */}
      <group ref={lidRef} position={[0, 0.08, -0.92]} rotation={[-0.28, 0, 0]}>
        <mesh position={[0, 0.92, 0]} castShadow>
          <boxGeometry args={[2.78, 1.8, 0.05]} />
          <meshPhysicalMaterial color="#d4dae2" metalness={0.9} roughness={0.21} clearcoat={0.28} />
        </mesh>
        {/* HP 4-Slash Chrome Emblem */}
        <group position={[0, 0.94, -0.03]} rotation={[0, Math.PI, -0.34]}>
          {[-0.09, -0.03, 0.03, 0.09].map((bx, idx) => (
            <mesh key={bx} position={[bx, idx % 2 === 0 ? 0.012 : -0.012, 0]}>
              <boxGeometry args={[0.02, idx === 1 || idx === 2 ? 0.2 : 0.125, 0.006]} />
              <meshStandardMaterial color="#f8fafc" metalness={0.98} roughness={0.08} />
            </mesh>
          ))}
        </group>
        <mesh position={[0, 0.92, 0.03]}>
          <planeGeometry args={[2.56, 1.62]} />
          <meshStandardMaterial
            color="#0B4392"
            emissive="#1D4ED8"
            emissiveIntensity={0.48}
            roughness={0.14}
          />
        </mesh>
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Exploded-View Workstation PC Tower                                      */
/* -------------------------------------------------------------------------- */
function ExplodedPCMesh({ explode }: { explode: number }) {
  const glassRef = useRef<THREE.Mesh>(null);
  const gpuRef = useRef<THREE.Group>(null);
  const coolerRef = useRef<THREE.Group>(null);
  const ramGroupRef = useRef<THREE.Group>(null);
  const fan1Ref = useRef<THREE.Mesh>(null);
  const fan2Ref = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    const k = Math.min(1, delta * 8);
    if (glassRef.current) {
      glassRef.current.position.x += (0.64 + explode * 1.35 - glassRef.current.position.x) * k;
    }
    if (gpuRef.current) {
      gpuRef.current.position.x += (0.08 + explode * 0.78 - gpuRef.current.position.x) * k;
    }
    if (coolerRef.current) {
      coolerRef.current.position.x += (0.04 + explode * 0.52 - coolerRef.current.position.x) * k;
    }
    if (ramGroupRef.current) {
      ramGroupRef.current.position.x += (-0.12 + explode * 0.36 - ramGroupRef.current.position.x) * k;
    }
    if (fan1Ref.current) fan1Ref.current.rotation.z += delta * 5.5;
    if (fan2Ref.current) fan2Ref.current.rotation.z += delta * 5.5;
  });

  return (
    <group position={[-explode * 0.25, -0.05, 0]}>
      {/* Main Chassis Frame */}
      <mesh position={[0, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.22, 2.35, 2.1]} />
        <meshPhysicalMaterial color="#0b1220" metalness={0.78} roughness={0.32} />
      </mesh>
      {/* Front Mesh + Orange Signal Strip */}
      <mesh position={[0, 0, 1.07]}>
        <boxGeometry args={[1.1, 2.2, 0.04]} />
        <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.45} />
      </mesh>
      <mesh position={[-0.5, 0, 1.095]}>
        <boxGeometry args={[0.04, 1.95, 0.02]} />
        <meshBasicMaterial color="#F45E0C" />
      </mesh>

      {/* Bottom PSU Shroud */}
      <mesh position={[0, -0.88, 0]}>
        <boxGeometry args={[1.1, 0.45, 1.95]} />
        <meshStandardMaterial color="#041229" metalness={0.5} roughness={0.5} />
      </mesh>

      {/* Motherboard Backplate */}
      <mesh position={[-0.45, 0.16, -0.15]}>
        <boxGeometry args={[0.05, 1.45, 1.25]} />
        <meshStandardMaterial color="#0f172a" metalness={0.4} roughness={0.5} />
      </mesh>

      {/* CPU Cooler Tower */}
      <group ref={coolerRef} position={[0.04, 0.48, -0.15]}>
        <mesh castShadow>
          <boxGeometry args={[0.48, 0.44, 0.44]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 0.24]}>
          <cylinderGeometry args={[0.18, 0.18, 0.04, 24]} />
          <meshBasicMaterial color="#1D4ED8" />
        </mesh>
      </group>

      {/* DDR5 RAM Modules */}
      <group ref={ramGroupRef} position={[-0.12, 0.48, 0.26]}>
        {[0, 0.09, 0.18].map((zOff) => (
          <mesh key={zOff} position={[0, 0, zOff]} castShadow>
            <boxGeometry args={[0.22, 0.36, 0.04]} />
            <meshPhysicalMaterial color="#0B4392" metalness={0.75} roughness={0.25} />
          </mesh>
        ))}
      </group>

      {/* Dual-Fan Discrete GPU */}
      <group ref={gpuRef} position={[0.08, -0.12, 0.08]}>
        <mesh castShadow>
          <boxGeometry args={[0.58, 0.18, 1.38]} />
          <meshPhysicalMaterial color="#1e293b" metalness={0.8} roughness={0.28} />
        </mesh>
        <mesh position={[0.3, 0, 0]}>
          <boxGeometry args={[0.02, 0.04, 1.22]} />
          <meshBasicMaterial color="#F45E0C" />
        </mesh>
        <mesh ref={fan1Ref} position={[0, -0.1, -0.32]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.2, 0.2, 0.02, 16]} />
          <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh ref={fan2Ref} position={[0, -0.1, 0.32]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.2, 0.2, 0.02, 16]} />
          <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.3} />
        </mesh>
      </group>

      {/* Tempered Glass Side Panel */}
      <mesh ref={glassRef} position={[0.64, 0, 0]}>
        <boxGeometry args={[0.04, 2.24, 1.98]} />
        <meshPhysicalMaterial
          color="#bae6fd"
          transparent
          opacity={0.28}
          roughness={0.05}
          metalness={0.1}
          clearcoat={1.0}
        />
      </mesh>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Interactive Rotating Gaming Mouse                                       */
/* -------------------------------------------------------------------------- */
function GamingMouseMesh({ dpiBoost }: { dpiBoost: boolean }) {
  const wheelRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (wheelRef.current) {
      wheelRef.current.rotation.x += delta * (dpiBoost ? 4.5 : 1.2);
    }
  });

  return (
    <group position={[0, -0.15, 0]}>
      {/* Main Sculpted Chassis */}
      <mesh scale={[0.92, 0.56, 1.55]} castShadow receiveShadow>
        <sphereGeometry args={[0.85, 42, 32]} />
        <meshPhysicalMaterial
          color="#0f172a"
          metalness={0.45}
          roughness={0.22}
          clearcoat={0.85}
          clearcoatRoughness={0.12}
        />
      </mesh>

      {/* Contoured Left & Right Click Paddles */}
      {[-0.24, 0.24].map((x) => (
        <mesh key={x} position={[x, 0.24, 0.52]} rotation={[0.24, 0, 0]} castShadow>
          <boxGeometry args={[0.38, 0.08, 0.85]} />
          <meshPhysicalMaterial color="#1e293b" metalness={0.6} roughness={0.25} clearcoat={0.6} />
        </mesh>
      ))}

      {/* Precision Knurled Scroll Wheel */}
      <mesh ref={wheelRef} position={[0, 0.34, 0.62]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.14, 0.14, 0.11, 24]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.9}
          roughness={0.2}
          emissive={dpiBoost ? '#F45E0C' : '#1D4ED8'}
          emissiveIntensity={dpiBoost ? 0.9 : 0.45}
        />
      </mesh>

      {/* Underglow Accent Ring */}
      <mesh position={[0, -0.26, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.76, 0.02, 12, 48]} />
        <meshBasicMaterial color={dpiBoost ? '#F45E0C' : '#1D4ED8'} />
      </mesh>

      {/* DPI Button */}
      <mesh position={[0, 0.38, 0.2]}>
        <boxGeometry args={[0.09, 0.05, 0.16]} />
        <meshBasicMaterial color="#F45E0C" />
      </mesh>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Interactive Mechanical Keyboard (Key-Press Spring Animation)            */
/* -------------------------------------------------------------------------- */
function MechanicalKeyboardMesh({
  pressedKeys,
  onPressKey,
}: {
  pressedKeys: Set<number>;
  onPressKey: (idx: number) => void;
}) {
  const rows = 5;
  const cols = 13;
  const keyRefs = useRef<Array<THREE.Mesh | null>>([]);
  const keyOffsets = useRef<Float32Array>(new Float32Array(rows * cols));

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    const waveIdx = Math.floor((t * 6) % (rows * cols));
    for (let i = 0; i < rows * cols; i += 1) {
      const targetDown = pressedKeys.has(i) || i === waveIdx ? -0.055 : 0;
      keyOffsets.current[i] += (targetDown - keyOffsets.current[i]) * Math.min(1, delta * 18);
      const m = keyRefs.current[i];
      if (m) {
        m.position.y = 0.13 + keyOffsets.current[i];
      }
    }
  });

  const keys = useMemo(() => {
    const list: Array<{ idx: number; x: number; z: number; isAccent: boolean; wide?: boolean }> = [];
    let idx = 0;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (r === rows - 1 && c >= 4 && c <= 7) {
          if (c === 5) {
            list.push({
              idx: idx++,
              x: -1.44 + 5.5 * 0.24,
              z: -0.48 + r * 0.24,
              isAccent: true,
              wide: true,
            });
          } else {
            idx++;
          }
          continue;
        }
        const isEsc = r === 0 && c === 0;
        const isEnter = r === 2 && c === cols - 1;
        list.push({
          idx: idx++,
          x: -1.44 + c * 0.24,
          z: -0.48 + r * 0.24,
          isAccent: isEsc || isEnter,
        });
      }
    }
    return list;
  }, []);

  return (
    <group rotation={[0.14, 0, 0]} position={[0, -0.05, 0]}>
      {/* CNC Aluminum Housing */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[3.45, 0.16, 1.38]} />
        <meshPhysicalMaterial color="#0b1220" metalness={0.82} roughness={0.28} />
      </mesh>
      {/* Switch Plate Glow */}
      <mesh position={[0, 0.085, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.22, 1.18]} />
        <meshBasicMaterial color="#1D4ED8" transparent opacity={0.35} />
      </mesh>

      {keys.map((k) => (
        <mesh
          key={k.idx}
          ref={(el) => {
            keyRefs.current[k.idx] = el;
          }}
          position={[k.x, 0.13, k.z]}
          onPointerDown={(e) => {
            e.stopPropagation();
            onPressKey(k.idx);
          }}
          castShadow
        >
          <boxGeometry args={[k.wide ? 0.92 : 0.2, 0.09, 0.2]} />
          <meshStandardMaterial
            color={k.isAccent ? '#F45E0C' : '#e2e8f0'}
            metalness={0.18}
            roughness={0.42}
          />
        </mesh>
      ))}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Floating Headphones (only rendered if audio category exists in DB)      */
/* -------------------------------------------------------------------------- */
function FloatingHeadphonesMesh() {
  return (
    <group position={[0, 0.05, 0]}>
      <mesh position={[0, 0.55, 0]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.82, 0.075, 20, 48, Math.PI]} />
        <meshPhysicalMaterial color="#0b1220" metalness={0.65} roughness={0.3} clearcoat={0.5} />
      </mesh>
      {[-0.82, 0.82].map((x) => (
        <group key={x} position={[x, 0.05, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.42, 0.42, 0.2, 32]} />
            <meshPhysicalMaterial color="#1e293b" metalness={0.85} roughness={0.22} />
          </mesh>
          <mesh position={[x > 0 ? 0.11 : -0.11, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <ringGeometry args={[0.22, 0.28, 32]} />
            <meshBasicMaterial color="#F45E0C" side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* Reusable 360° Interactive Canvas Wrapper                                   */
/* -------------------------------------------------------------------------- */
export function Interactive3DShowcaseCanvas({
  mode,
  explode = 0,
  dpiBoost = false,
  pressedKeys,
  onPressKey,
}: {
  mode: Supported3DMode;
  explode?: number;
  dpiBoost?: boolean;
  pressedKeys?: Set<number>;
  onPressKey?: (idx: number) => void;
}) {
  const [failed, setFailed] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const isViewportActive = useViewportActive(wrapperRef);
  const adaptive = useAdaptiveGraphics();

  if (failed) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-2xl bg-[#041229] text-xs font-mono text-slate-300">
        3D Preview Active
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="h-full w-full">
      <Canvas
        frameloop={isViewportActive ? 'always' : 'demand'}
        shadows={adaptive.enableShadows ? 'percentage' : false}
        dpr={[1, adaptive.maxDpr]}
        camera={{
          position: mode === 'pc' ? [2.8, 1.1, 3.8] : [2.4, 1.65, 3.6],
          fov: 38,
        }}
        gl={{ antialias: adaptive.tier !== 'low', alpha: true, powerPreference: 'high-performance' }}
        onError={() => setFailed(true)}
      >
      <ambientLight intensity={0.45} color="#cbd5e1" />
      <directionalLight position={[4, 6, 5]} intensity={2.1} castShadow />
      <spotLight position={[-4, 3, -3]} intensity={10} color="#1D4ED8" />
      <spotLight position={[4, 2, -3]} intensity={8} color="#F45E0C" />

      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={3}
          color="#ffffff"
          scale={[10, 4, 1]}
          position={[0, 6, 2]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2}
          color="#1D4ED8"
          scale={[8, 5, 1]}
          position={[-7, 2, 0]}
          rotation={[0, Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#F45E0C"
          scale={[8, 4, 1]}
          position={[7, 2, 0]}
          rotation={[0, -Math.PI / 2, 0]}
        />
      </Environment>

      {mode === 'laptop' && <ExplodedLaptopMesh explode={explode} />}
      {mode === 'pc' && <ExplodedPCMesh explode={explode} />}
      {mode === 'gaming' && <GamingMouseMesh dpiBoost={dpiBoost} />}
      {mode === 'keyboard' && (
        <MechanicalKeyboardMesh
          pressedKeys={pressedKeys || new Set()}
          onPressKey={onPressKey || (() => {})}
        />
      )}
      {mode === 'audio' && <FloatingHeadphonesMesh />}

      {adaptive.tier !== 'low' && (
        <ContactShadows frames={1} resolution={256} position={[0, -1.25, 0]} opacity={0.42} scale={8} blur={2.2} />
      )}
      <OrbitControls
        enablePan={false}
        enableZoom={false}
        autoRotate={!adaptive.reducedMotion && (mode === 'gaming' || mode === 'audio')}
        autoRotateSpeed={1.8}
      />
    </Canvas>
    </div>
  );
}
