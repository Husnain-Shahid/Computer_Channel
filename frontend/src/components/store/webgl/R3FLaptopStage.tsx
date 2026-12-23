'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { LAPTOP_SCREEN_FRAGMENT, LAPTOP_SCREEN_VERTEX } from '@/components/store/webgl/shaders';
import { useAdaptiveGraphics, useViewportActive } from '@/hooks/useAdaptiveGraphics';
import { type Product } from '@/types';

export interface LaptopFinishOption {
  id: string;
  label: string;
  swatchHex: string;
  bodyHex: string;
  deckHex: string;
  metalness: number;
  roughness: number;
  keyGlowHex: string;
  primaryHex: string;
  accentHex: string;
}

export const LAPTOP_FINISHES: LaptopFinishOption[] = [
  {
    id: 'silver',
    label: 'Natural Silver',
    swatchHex: '#d5dbe3',
    bodyHex: '#d4dae2',
    deckHex: '#9ba6b5',
    metalness: 0.92,
    roughness: 0.2,
    keyGlowHex: '#e2e8f0',
    primaryHex: '#1d4ed8',
    accentHex: '#f45e0c',
  },
  {
    id: 'space-grey',
    label: 'Meteor Titanium',
    swatchHex: '#687486',
    bodyHex: '#596577',
    deckHex: '#3f4a59',
    metalness: 0.89,
    roughness: 0.22,
    keyGlowHex: '#f1f5f9',
    primaryHex: '#0b4392',
    accentHex: '#f45e0c',
  },
  {
    id: 'black',
    label: 'Nightfall Black',
    swatchHex: '#1f2530',
    bodyHex: '#1b2029',
    deckHex: '#131822',
    metalness: 0.82,
    roughness: 0.26,
    keyGlowHex: '#e8d7bd',
    primaryHex: '#1d4ed8',
    accentHex: '#f45e0c',
  },
  {
    id: 'cobalt',
    label: 'Dragonfly Slate',
    swatchHex: '#183766',
    bodyHex: '#16335d',
    deckHex: '#0e2342',
    metalness: 0.88,
    roughness: 0.22,
    keyGlowHex: '#93c5fd',
    primaryHex: '#1d4ed8',
    accentHex: '#f45e0c',
  },
];

export function matchFinishFromProduct(product: Product | null): LaptopFinishOption {
  if (!product?.specs) return LAPTOP_FINISHES[0];
  const colorEntry = Object.entries(product.specs).find(
    ([k]) => k.toLowerCase().trim() === 'color'
  );
  const raw = colorEntry ? String(colorEntry[1]).toLowerCase() : '';
  if (raw.includes('black') || raw.includes('obsidian')) return LAPTOP_FINISHES[2];
  if (raw.includes('grey') || raw.includes('gray')) return LAPTOP_FINISHES[1];
  if (raw.includes('blue') || raw.includes('navy') || raw.includes('cobalt')) {
    return LAPTOP_FINISHES[3];
  }
  return LAPTOP_FINISHES[0];
}

export interface HeroMotionState {
  entranceProgress: number; // 0 (closed) -> 1 (open interactive)
  scrollProgress: number; // 0 (top) -> 1 (end of scene)
  hoverX?: number; // -1 (left) -> +1 (right) mouseover horizontal offset
}

interface KeySpec {
  x: number;
  z: number;
  w: number;
  d: number;
}

function buildKeyboardLayout(): KeySpec[] {
  const keys: KeySpec[] = [];
  const totalSpan = 2.64;
  const gap = 0.018;

  const rows: Array<{ z: number; d: number; units: number[] }> = [
    // Row 0: Esc + F1..F12 + Power (14 slim keys)
    { z: -0.765, d: 0.088, units: Array(14).fill(1) },
    // Row 1: Number row + Backspace (1.85u)
    { z: -0.625, d: 0.128, units: [...Array(13).fill(1), 1.85] },
    // Row 2: Tab (1.5u) + QWERTY + Backslash (1.35u)
    { z: -0.475, d: 0.128, units: [1.5, ...Array(12).fill(1), 1.35] },
    // Row 3: Caps Lock (1.75u) + Home + Enter (2.1u)
    { z: -0.325, d: 0.128, units: [1.75, ...Array(11).fill(1), 2.1] },
    // Row 4: Left Shift (2.25u) + Z..M + Right Shift (2.6u)
    { z: -0.175, d: 0.128, units: [2.25, ...Array(10).fill(1), 2.6] },
    // Row 5: Bottom modifiers + wide Spacebar (5.6u) + Right modifiers & arrows
    { z: -0.02, d: 0.134, units: [1.1, 1.1, 1.1, 1.3, 5.6, 1.3, 1.1, 0.85, 0.85, 0.85] },
  ];

  for (const row of rows) {
    const sumUnits = row.units.reduce((acc, u) => acc + u, 0);
    const available = totalSpan - (row.units.length - 1) * gap;
    const unitWidth = available / sumUnits;
    let cursorX = -totalSpan / 2;

    for (const u of row.units) {
      const w = u * unitWidth;
      keys.push({
        x: cursorX + w / 2,
        z: row.z,
        w,
        d: row.d,
      });
      cursorX += w + gap;
    }
  }

  return keys;
}

function createRoundedPath(width: number, height: number, radius: number, cx = 0, cy = 0): THREE.Path {
  const path = new THREE.Path();
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);

  path.moveTo(cx - hw + r, cy - hh);
  path.lineTo(cx + hw - r, cy - hh);
  path.quadraticCurveTo(cx + hw, cy - hh, cx + hw, cy - hh + r);
  path.lineTo(cx + hw, cy + hh - r);
  path.quadraticCurveTo(cx + hw, cy + hh, cx + hw - r, cy + hh);
  path.lineTo(cx - hw + r, cy + hh);
  path.quadraticCurveTo(cx - hw, cy + hh, cx - hw, cy + hh - r);
  path.lineTo(cx - hw, cy - hh + r);
  path.quadraticCurveTo(cx - hw, cy - hh, cx - hw + r, cy - hh);

  return path;
}

function createUnibodyTopDeckGeometry(): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape(createRoundedPath(3.224, 2.144, 0.022).getPoints(16));
  // Shape Y maps to -world.Z when rotated -90deg around X
  outer.holes.push(createRoundedPath(2.78, 0.98, 0.02, 0, 0.34));
  outer.holes.push(createRoundedPath(1.24, 0.72, 0.022, 0, -0.62));

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.005,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.016,
    bevelSegments: 3,
    curveSegments: 10,
  });
  return geo;
}

function paintScreenOverlayCanvas(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  // Serene silk floral atmospheric glow inside bezel-less canvas
  const petalGrad = ctx.createRadialGradient(w * 0.56, h * 0.44, 40, w * 0.56, h * 0.44, 460);
  petalGrad.addColorStop(0, 'rgba(191, 219, 254, 0.25)');
  petalGrad.addColorStop(0.45, 'rgba(59, 130, 246, 0.13)');
  petalGrad.addColorStop(0.85, 'rgba(244, 94, 12, 0.06)');
  petalGrad.addColorStop(1, 'rgba(4, 18, 41, 0)');
  ctx.fillStyle = petalGrad;
  ctx.beginPath();
  ctx.ellipse(w * 0.56, h * 0.44, 460, 310, -0.25, 0, Math.PI * 2);
  ctx.fill();

  const innerBloom = ctx.createRadialGradient(w * 0.5, h * 0.46, 10, w * 0.5, h * 0.46, 240);
  innerBloom.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
  innerBloom.addColorStop(0.6, 'rgba(147, 197, 253, 0.10)');
  innerBloom.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = innerBloom;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.46, 280, 190, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Centered clean digital storefront technology showcase (no specific model)
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('SMART ONLINE TECHNOLOGY', w / 2, h * 0.41);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 58px system-ui, -apple-system, sans-serif';
  ctx.fillText('Computer Channel', w / 2, h * 0.50);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.font = '400 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('Live Hardware Inventory · Curated Computing', w / 2, h * 0.57);

  // Subtle frosted search bar chrome hinting the online platform
  const barW = 420;
  const barH = 44;
  const barX = (w - barW) / 2;
  const barY = h * 0.65;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
  ctx.font = '500 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('Laptops · Desktops · Gaming · Accessories', w / 2, barY + 27);
  ctx.textAlign = 'left';

  // Minimal frosted bottom dock capsule
  const dockW = 220;
  const dockH = 22;
  const dockX = (w - dockW) / 2;
  const dockY = h - 34;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(dockX, dockY, dockW, dockH, 11);
  ctx.fill();
  ctx.stroke();
}

export interface HotspotInfo {
  id: string;
  label: string;
  detail: string;
  position: [number, number, number];
}

export function buildLaptopHotspots(
  _product: Product | null,
  finishLabel: string
): HotspotInfo[] {
  return [
    {
      id: 'display',
      label: 'Bezel-Less Infinity Display',
      detail: 'Edge-to-edge optical glass calibrated for studio clarity and depth',
      position: [0, 1.38, -0.92],
    },
    {
      id: 'silicon',
      label: 'Live Inventory & Fulfillment',
      detail: 'Curated laptops & components synced straight from store shelves',
      position: [0.35, 0.14, -0.35],
    },
    {
      id: 'deck',
      label: 'Precision Milled Craft',
      detail: `${finishLabel} anodized unibody with edge-to-edge haptic trackpad`,
      position: [-0.25, 0.14, 0.58],
    },
    {
      id: 'ports',
      label: 'Verified Online Backing',
      detail: 'Digital invoices, warranty coverage & tracked nationwide dispatch',
      position: [-1.62, 0.05, -0.35],
    },
  ];
}

function LaptopRig({
  product,
  finish,
  motionRef,
}: {
  product: Product | null;
  finish: LaptopFinishOption;
  motionRef: React.MutableRefObject<HeroMotionState>;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const lidPivotRef = useRef<THREE.Group>(null);
  const keysRef = useRef<THREE.InstancedMesh>(null);
  const bodyMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const topDeckMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const deckMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const keyGlowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const shaderMatRef = useRef<THREE.ShaderMaterial>(null);
  const lookTargetRef = useRef(new THREE.Vector3(0, 0.42, 0));
  const hoverXSmooth = useRef(0);

  const keyLayout = useMemo(() => buildKeyboardLayout(), []);
  const keyGeo = useMemo(() => new THREE.BoxGeometry(1, 0.015, 1), []);
  const topDeckGeo = useMemo(() => createUnibodyTopDeckGeometry(), []);

  useEffect(() => {
    return () => {
      keyGeo.dispose();
      topDeckGeo.dispose();
    };
  }, [keyGeo, topDeckGeo]);

  // Populate realistic staggered 3D chiclet keycaps once
  useEffect(() => {
    const mesh = keysRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    keyLayout.forEach((key, idx) => {
      dummy.position.set(key.x, 0.0295, key.z);
      dummy.scale.set(key.w, 1, key.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [keyLayout]);

  // Screen overlay canvas & dynamic CanvasTexture initialized cleanly inside effect
  const screenResourcesRef = useRef<{
    canvas: HTMLCanvasElement;
    tex: THREE.CanvasTexture;
  } | null>(null);

  const shaderUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPowerOn: { value: 0 },
      uIntensity: { value: 1.0 },
      uPrimaryColor: { value: new THREE.Color('#1d4ed8') },
      uAccentColor: { value: new THREE.Color('#f45e0c') },
      uWallpaperTex: { value: null as THREE.CanvasTexture | null },
    }),
    []
  );

  useEffect(() => {
    if (!screenResourcesRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 800;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      screenResourcesRef.current = { canvas, tex };
    }
    const res = screenResourcesRef.current;
    paintScreenOverlayCanvas(res.canvas);
    res.tex.needsUpdate = true;
    if (shaderMatRef.current) {
      shaderMatRef.current.uniforms.uWallpaperTex.value = res.tex;
    }
  }, [product, finish]);

  useEffect(() => {
    return () => {
      screenResourcesRef.current?.tex.dispose();
    };
  }, []);


  const targetBody = useRef(new THREE.Color());
  const targetDeck = useRef(new THREE.Color());
  const targetGlow = useRef(new THREE.Color());
  const targetPrimary = useRef(new THREE.Color());
  const targetAccent = useRef(new THREE.Color());

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const { entranceProgress, scrollProgress } = motionRef.current;

    // 1. Frame-rate-independent material finish transitions
    const matAlpha = 1 - Math.exp(-5.5 * dt);
    if (bodyMatRef.current && deckMatRef.current && keyGlowMatRef.current) {
      targetBody.current.set(finish.bodyHex);
      targetDeck.current.set(finish.deckHex);
      targetGlow.current.set(finish.keyGlowHex);
      bodyMatRef.current.color.lerp(targetBody.current, matAlpha);
      bodyMatRef.current.metalness = THREE.MathUtils.damp(bodyMatRef.current.metalness, finish.metalness, 5.5, dt);
      bodyMatRef.current.roughness = THREE.MathUtils.damp(bodyMatRef.current.roughness, finish.roughness, 5.5, dt);
      if (topDeckMatRef.current) {
        topDeckMatRef.current.color.copy(bodyMatRef.current.color);
        topDeckMatRef.current.metalness = bodyMatRef.current.metalness;
        topDeckMatRef.current.roughness = bodyMatRef.current.roughness;
      }
      deckMatRef.current.color.lerp(targetDeck.current, matAlpha);
      keyGlowMatRef.current.color.lerp(targetGlow.current, matAlpha);
    }

    // 2. Gentle display boot illumination & calm organic screen breath
    const powerRamp = THREE.MathUtils.smoothstep(entranceProgress, 0.35, 0.94);
    const screenZoomIntensity = THREE.MathUtils.smoothstep(scrollProgress, 0.05, 0.55);
    if (shaderMatRef.current) {
      shaderMatRef.current.uniforms.uTime.value = t;
      shaderMatRef.current.uniforms.uPowerOn.value = powerRamp;
      shaderMatRef.current.uniforms.uIntensity.value = 1.0 + screenZoomIntensity * 0.32;
      targetPrimary.current.set(finish.primaryHex);
      targetAccent.current.set(finish.accentHex);
      shaderMatRef.current.uniforms.uPrimaryColor.value.lerp(targetPrimary.current, matAlpha);
      shaderMatRef.current.uniforms.uAccentColor.value.lerp(targetAccent.current, matAlpha);
    }

    if (keyGlowMatRef.current) {
      keyGlowMatRef.current.opacity = 0.04 + powerRamp * 0.24;
    }

    // 3. Fluid pneumatic lid opening (closed ~1.53 rad -> open -0.22 rad ~103deg)
    if (lidPivotRef.current) {
      const lidT = THREE.MathUtils.smoothstep(entranceProgress, 0.08, 0.86);
      const targetLidRot = THREE.MathUtils.lerp(Math.PI / 2 - 0.04, -0.22, lidT);
      lidPivotRef.current.rotation.x = THREE.MathUtils.damp(lidPivotRef.current.rotation.x, targetLidRot, 6.2, dt);
    }

    // 4. Responsive Perspective FOV so the full bezel-less laptop fits cleanly on mobile portrait & tablet
    const aspect = state.size.width / Math.max(state.size.height, 1);
    const isDesktopWide = state.size.width >= 1024;
    const isPortrait = aspect < 0.78;
    const targetFov =
      aspect >= 1.15
        ? 35
        : aspect >= 0.78
          ? 45
          : THREE.MathUtils.clamp((35 / Math.max(aspect, 0.44)) * 0.75, 48, 62);

    const perspCam = state.camera as THREE.PerspectiveCamera;
    if (typeof perspCam.fov === 'number' && Math.abs(perspCam.fov - targetFov) > 0.05) {
      perspCam.fov = THREE.MathUtils.damp(perspCam.fov, targetFov, 7.0, dt);
      perspCam.updateProjectionMatrix();
    }

    // 5. Scroll-Driven Screen Zoom + Smooth Horizontal Mouseover Movement
    const entCamT = THREE.MathUtils.smoothstep(entranceProgress, 0, 0.92);
    const zoomT = THREE.MathUtils.smoothstep(scrollProgress, 0.0, 0.56);

    hoverXSmooth.current = THREE.MathUtils.damp(
      hoverXSmooth.current,
      motionRef.current.hoverX || 0,
      5.2,
      dt
    );
    const hoverYaw = (1 - zoomT) * hoverXSmooth.current * 0.24;
    const hoverShiftX = (1 - zoomT) * hoverXSmooth.current * 0.14;

    const restCamZ = isPortrait ? 7.35 : aspect < 1.15 ? 6.3 : 5.75;
    const closeCamZ = isPortrait ? 1.05 : 0.52;
    const restPosY = isDesktopWide ? -0.2 : isPortrait ? 0.76 : 0.28;
    const restPosX = isDesktopWide ? THREE.MathUtils.lerp(0.5, state.size.width >= 1280 ? 0.96 : 0.78, entCamT) : 0;
    const restRotY = isDesktopWide ? -0.2 : 0;

    // Rest framing blends smoothly dead-center into the full-screen OLED display on scroll
    const desiredPosX = THREE.MathUtils.lerp(restPosX, 0, zoomT) + hoverShiftX;
    const desiredPosY = THREE.MathUtils.lerp(restPosY, -0.2, zoomT);
    const desiredCamX = 0;
    const desiredCamY = THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.42, 1.52, entCamT), 1.04, zoomT);
    const desiredCamZ = THREE.MathUtils.lerp(THREE.MathUtils.lerp(8.2, restCamZ, entCamT), closeCamZ, zoomT);

    const desiredLookX = 0;
    const desiredLookY = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.28, 0.54, entCamT), 1.02, zoomT);
    const desiredLookZ = THREE.MathUtils.lerp(0, -1.0, zoomT);

    const desiredRotY = THREE.MathUtils.lerp(restRotY, 0, zoomT) + hoverYaw;
    const desiredRotX = THREE.MathUtils.lerp(0.03, 0, zoomT);

    const camPos = state.camera.position;
    const camLambda = 7.2;
    camPos.x = THREE.MathUtils.damp(camPos.x, desiredCamX, camLambda, dt);
    camPos.y = THREE.MathUtils.damp(camPos.y, desiredCamY, camLambda, dt);
    camPos.z = THREE.MathUtils.damp(camPos.z, desiredCamZ, camLambda, dt);

    const lookVec = lookTargetRef.current;
    lookVec.x = THREE.MathUtils.damp(lookVec.x, desiredLookX, camLambda, dt);
    lookVec.y = THREE.MathUtils.damp(lookVec.y, desiredLookY, camLambda, dt);
    lookVec.z = THREE.MathUtils.damp(lookVec.z, desiredLookZ, camLambda, dt);
    state.camera.lookAt(lookVec);

    if (rootRef.current) {
      // Ultra-subtle vertical studio float only (zero horizontal X/Y-axis hover sway)
      const idleFloat = (1 - zoomT) * Math.sin(t * 0.72) * 0.02;
      rootRef.current.position.x = THREE.MathUtils.damp(rootRef.current.position.x, desiredPosX, 6.8, dt);
      rootRef.current.position.y = THREE.MathUtils.damp(rootRef.current.position.y, desiredPosY + idleFloat, 6.8, dt);
      rootRef.current.rotation.y = THREE.MathUtils.damp(rootRef.current.rotation.y, desiredRotY, 6.8, dt);
      rootRef.current.rotation.x = THREE.MathUtils.damp(rootRef.current.rotation.x, desiredRotX, 6.8, dt);
    }
  });

  return (
    <group ref={rootRef} position={[0, -0.22, 0]}>
      {/* Sculpted Beveled CNC Aluminum Lower Chassis */}
      <RoundedBox
        args={[3.26, 0.06, 2.18]}
        radius={0.026}
        smoothness={6}
        position={[0, -0.013, 0]}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          ref={bodyMatRef}
          color={finish.bodyHex}
          metalness={finish.metalness}
          roughness={finish.roughness}
          clearcoat={0.35}
          clearcoatRoughness={0.18}
          envMapIntensity={1.45}
        />
      </RoundedBox>

      {/* CNC Top Deck Shell with Physical Cutouts for Keyboard Well & Recessed Trackpad */}
      <mesh
        geometry={topDeckGeo}
        position={[0, 0.0175, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <meshPhysicalMaterial
          ref={topDeckMatRef}
          color={finish.bodyHex}
          metalness={finish.metalness}
          roughness={finish.roughness}
          clearcoat={0.35}
          clearcoatRoughness={0.18}
          envMapIntensity={1.45}
        />
      </mesh>

      {/* Recessed Keyboard Well Floor */}
      <RoundedBox
        args={[2.80, 0.004, 1.00]}
        radius={0.004}
        smoothness={2}
        position={[0, 0.0185, -0.34]}
        receiveShadow
      >
        <meshStandardMaterial color="#0b1220" metalness={0.42} roughness={0.55} />
      </RoundedBox>

      {/* Subtle Backlit Under-Glow (Zero Z-Fighting) */}
      <mesh position={[0, 0.0212, -0.34]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.68, 0.90]} />
        <meshBasicMaterial
          ref={keyGlowMatRef}
          color={finish.keyGlowHex}
          transparent
          opacity={0.26}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Real Multi-Row 3D Chiclet Keys */}
      <instancedMesh
        ref={keysRef}
        args={[keyGeo, undefined, keyLayout.length]}
        frustumCulled={false}
        receiveShadow
      >
        <meshStandardMaterial color="#18202e" metalness={0.22} roughness={0.52} />
      </instancedMesh>

      {/* Dual Minimalist Acoustic Speaker Strips flanking keyboard */}
      {[-1.47, 1.47].map((xPos) => (
        <RoundedBox key={xPos} args={[0.09, 0.004, 0.94]} radius={0.002} smoothness={2} position={[xPos, 0.024, -0.34]}>
          <meshStandardMaterial color="#2a3240" metalness={0.78} roughness={0.38} />
        </RoundedBox>
      ))}

      {/* Recessed / Embedded Precision Glass Trackpad Pocket */}
      <RoundedBox
        args={[1.23, 0.002, 0.71]}
        radius={0.018}
        smoothness={4}
        position={[0, 0.0178, 0.62]}
      >
        <meshStandardMaterial color="#0f172a" metalness={0.45} roughness={0.5} />
      </RoundedBox>
      <RoundedBox
        args={[1.20, 0.004, 0.68]}
        radius={0.016}
        smoothness={4}
        position={[0, 0.0195, 0.62]}
        receiveShadow
      >
        <meshPhysicalMaterial
          color="#242e3e"
          metalness={0.52}
          roughness={0.14}
          clearcoat={0.95}
          clearcoatRoughness={0.08}
        />
      </RoundedBox>

      {/* Front Ergonomic Opening Recess */}
      <RoundedBox args={[0.56, 0.012, 0.05]} radius={0.006} smoothness={3} position={[0, 0.016, 1.08]}>
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
      </RoundedBox>

      {/* Flush Precision Left & Right I/O Cutouts */}
      {[-0.64, -0.44, -0.22].map((zPos, i) => (
        <group key={zPos}>
          <RoundedBox args={[0.022, 0.018, i === 0 ? 0.12 : 0.09]} radius={0.005} smoothness={2} position={[-1.628, -0.014, zPos]}>
            <meshStandardMaterial color="#05080f" metalness={0.82} roughness={0.3} />
          </RoundedBox>
          <RoundedBox args={[0.022, 0.016, 0.085]} radius={0.005} smoothness={2} position={[1.628, -0.014, zPos]}>
            <meshStandardMaterial color="#05080f" metalness={0.82} roughness={0.3} />
          </RoundedBox>
        </group>
      ))}

      {/* Twin Split Chrome Hinges & Recessed Anodized Bridge */}
      <RoundedBox args={[2.54, 0.034, 0.064]} radius={0.014} smoothness={4} position={[0, 0.006, -1.07]}>
        <meshStandardMaterial ref={deckMatRef} color={finish.deckHex} metalness={0.88} roughness={0.22} />
      </RoundedBox>
      {[-0.96, 0.96].map((hx) => (
        <mesh key={hx} position={[hx, 0.01, -1.07]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.036, 0.036, 0.4, 20]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.96} roughness={0.14} />
        </mesh>
      ))}

      {/* True Bezel-Less Infinity Display Assembly (Drei RoundedBox + Edge-to-Edge OLED) */}
      <group ref={lidPivotRef} position={[0, 0.016, -1.07]} rotation={[Math.PI / 2 - 0.04, 0, 0]}>
        <RoundedBox
          args={[3.24, 2.04, 0.042]}
          radius={0.02}
          smoothness={6}
          position={[0, 1.04, -0.022]}
          castShadow
        >
          <meshPhysicalMaterial
            color={finish.bodyHex}
            metalness={finish.metalness}
            roughness={finish.roughness}
            clearcoat={0.35}
            clearcoatRoughness={0.18}
            envMapIntensity={1.45}
          />
        </RoundedBox>

        {/* Minimalist Architectural 4-Slash Chrome Emblem on Back Lid */}
        <group position={[0, 1.06, -0.045]} rotation={[0, Math.PI, -0.34]}>
          {[-0.095, -0.032, 0.032, 0.095].map((bx, idx) => (
            <mesh key={bx} position={[bx, idx % 2 === 0 ? 0.013 : -0.013, 0]}>
              <boxGeometry args={[0.02, idx === 1 || idx === 2 ? 0.22 : 0.135, 0.006]} />
              <meshStandardMaterial color="#f1f5f9" metalness={0.98} roughness={0.08} />
            </mesh>
          ))}
        </group>

        {/* Flush Optical Edge Glass (Hairline Micro-Border ~0.02) */}
        <RoundedBox
          args={[3.20, 2.00, 0.006]}
          radius={0.014}
          smoothness={4}
          position={[0, 1.04, 0.001]}
        >
          <meshPhysicalMaterial
            color="#04070e"
            metalness={0.12}
            roughness={0.08}
            clearcoat={1.0}
            clearcoatRoughness={0.04}
          />
        </RoundedBox>

        {/* Subtle Top Edge Pin-Lens */}
        <mesh position={[0, 2.022, 0.006]}>
          <circleGeometry args={[0.008, 16]} />
          <meshStandardMaterial color="#0b1324" metalness={0.9} roughness={0.1} />
        </mesh>

        {/* Full Edge-to-Edge Bezel-Less OLED Screen (97% Display Surface) */}
        <mesh position={[0, 1.04, 0.006]}>
          <planeGeometry args={[3.14, 1.94]} />
          <shaderMaterial
            ref={shaderMatRef}
            vertexShader={LAPTOP_SCREEN_VERTEX}
            fragmentShader={LAPTOP_SCREEN_FRAGMENT}
            uniforms={shaderUniforms}
          />
        </mesh>
      </group>

    </group>
  );
}

interface R3FLaptopStageProps {
  product: Product | null;
  finish: LaptopFinishOption;
  motionRef: React.MutableRefObject<HeroMotionState>;
}

export function R3FLaptopStage({
  product,
  finish,
  motionRef,
}: R3FLaptopStageProps) {
  const [webglError, setWebglError] = useState(false);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const isViewportActive = useViewportActive(stageWrapperRef);
  const adaptive = useAdaptiveGraphics();

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-3xl border border-white/10 bg-[#041229] text-white">
        <div className="text-center space-y-2 p-6">
          <div className="font-mono text-xs uppercase tracking-widest text-[#F45E0C]">
            {product?.brand || 'Computer Channel'}
          </div>
          <div className="font-display text-2xl font-bold">
            {product?.name || 'Smart Online Storefront'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={stageWrapperRef}
      className="h-full w-full select-none pointer-events-none"
      style={{ touchAction: 'pan-y' }}
    >
      <Canvas
        frameloop={isViewportActive ? 'always' : 'demand'}
        shadows={adaptive.enableShadows ? 'percentage' : false}
        dpr={[1, adaptive.maxDpr]}
        camera={{ position: [3.1, 1.45, 7.6], fov: 35, near: 0.1, far: 60 }}
        gl={{ antialias: adaptive.tier !== 'low', alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.18;
        }}
        onError={() => setWebglError(true)}
      >
        {/* Soft Neutral Studio Softbox Lighting Rig */}
        <ambientLight intensity={0.48} color="#dbeafe" />
        <directionalLight
          position={[4.5, 7.5, 5.5]}
          intensity={2.0}
          color="#fffcf7"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <spotLight
          position={[-5.2, 3.8, -3.5]}
          intensity={10}
          angle={Math.PI / 4}
          penumbra={0.85}
          color="#3b82f6"
        />
        <spotLight
          position={[5.2, 2.5, -3.2]}
          intensity={6.5}
          angle={Math.PI / 4}
          penumbra={0.85}
          color="#f59e0b"
        />

        {/* Lightweight Single-Pass Studio Environment Reflections */}
        <Environment resolution={128} frames={1}>
          <Lightformer
            form="rect"
            intensity={3.0}
            color="#ffffff"
            scale={[14, 4, 1]}
            position={[0, 7, 2]}
            rotation={[Math.PI / 2, 0, 0]}
          />
          <Lightformer
            form="rect"
            intensity={1.8}
            color="#93c5fd"
            scale={[10, 6, 1]}
            position={[-8, 3, 0]}
            rotation={[0, Math.PI / 2, 0]}
          />
          <Lightformer
            form="rect"
            intensity={1.2}
            color="#fde68a"
            scale={[8, 5, 1]}
            position={[8, 2.5, -1]}
            rotation={[0, -Math.PI / 2, 0]}
          />
          <Lightformer
            form="rect"
            intensity={1.4}
            color="#f8fafc"
            scale={[12, 3, 1]}
            position={[0, 3.5, 8]}
            rotation={[0, Math.PI, 0]}
          />
        </Environment>

        <LaptopRig
          product={product}
          finish={finish}
          motionRef={motionRef}
        />

        {adaptive.tier !== 'low' && (
          <ContactShadows
            frames={1}
            resolution={256}
            position={[0, -0.68, 0]}
            opacity={0.42}
            scale={10}
            blur={adaptive.tier === 'high' ? 2.4 : 1.6}
            far={4}
            color="#020817"
          />
        )}
      </Canvas>
    </div>
  );
}
