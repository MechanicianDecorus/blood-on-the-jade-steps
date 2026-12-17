/**
 * @module engine/DioramaPreview
 * Milestone 0 rendering smoke scene: a tiny stone terrace diorama, one
 * billboarded text-art sprite casting an alpha-tested shadow, a flickering
 * lantern, and the HD-2D post stack (bloom → tilt-shift → tone map → vignette).
 * Proves the stack compiles and renders; real zones arrive in M2 (docs/08).
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, TiltShift2, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { OUTER_DISCIPLE } from './assets/sprites/outerDisciple.ts';
import { rasterizeFrame } from './sprites/pixelArt.ts';

const PIXELS_PER_UNIT = 16;

function useSpriteTexture(): THREE.DataTexture {
  return useMemo(() => {
    const frame = OUTER_DISCIPLE.frames['idle']?.[0];
    if (!frame) throw new Error('outer disciple sprite has no idle frame');
    const img = rasterizeFrame(OUTER_DISCIPLE, frame);
    // DataTexture rows are bottom-up; flip so the art reads top-down.
    const flipped = new Uint8Array(img.data.length);
    const rowBytes = img.width * 4;
    for (let y = 0; y < img.height; y++) {
      flipped.set(img.data.subarray(y * rowBytes, (y + 1) * rowBytes), (img.height - 1 - y) * rowBytes);
    }
    const tex = new THREE.DataTexture(flipped, img.width, img.height, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);
}

/** Cylindrical billboard: rotates around Y only so sprites stay upright (docs/02 §3.2). */
function BillboardSprite({ position }: { position: [number, number, number] }) {
  const ref = useRef<THREE.Mesh>(null);
  const tex = useSpriteTexture();
  const camera = useThree((s) => s.camera);
  const w = OUTER_DISCIPLE.width / PIXELS_PER_UNIT;
  const h = OUTER_DISCIPLE.height / PIXELS_PER_UNIT;
  const depthMat = useMemo(
    () => new THREE.MeshDepthMaterial({ map: tex, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking }),
    [tex],
  );
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.rotation.y = Math.atan2(camera.position.x - mesh.position.x, camera.position.z - mesh.position.z);
  });
  return (
    <mesh ref={ref} position={[position[0], position[1] + h / 2, position[2]]} castShadow customDepthMaterial={depthMat}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial map={tex} alphaTest={0.5} side={THREE.DoubleSide} roughness={0.9} />
    </mesh>
  );
}

function Lantern({ position, freeze }: { position: [number, number, number]; freeze: boolean }) {
  const light = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (!light.current || freeze) return;
    const t = clock.elapsedTime;
    light.current.intensity = 6 + Math.sin(t * 9.1) * 0.6 + Math.sin(t * 23.7) * 0.3;
  });
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.25, 0]}>
        <boxGeometry args={[0.08, 0.5, 0.08]} />
        <meshStandardMaterial color="#3a2a1e" />
      </mesh>
      <mesh position={[0, 0.62, 0]}>
        <boxGeometry args={[0.26, 0.3, 0.26]} />
        <meshStandardMaterial color="#ff9a4a" emissive="#ff7a2a" emissiveIntensity={3} toneMapped={false} />
      </mesh>
      <pointLight ref={light} position={[0, 0.65, 0]} color="#ffb070" intensity={6} distance={5} decay={2} />
    </group>
  );
}

function Terraces() {
  // Two stone terraces and a moss strip: placeholder for the ASCII-map builder (docs/02 §3.1).
  return (
    <group>
      <mesh receiveShadow position={[0, -0.25, 0]}>
        <boxGeometry args={[8, 0.5, 6]} />
        <meshStandardMaterial color="#8c8778" roughness={0.95} />
      </mesh>
      <mesh receiveShadow castShadow position={[-1.5, 0.25, -1.5]}>
        <boxGeometry args={[5, 0.5, 3]} />
        <meshStandardMaterial color="#a39d8a" roughness={0.9} />
      </mesh>
      <mesh receiveShadow castShadow position={[-2.5, 0.75, -2.25]}>
        <boxGeometry args={[3, 0.5, 1.5]} />
        <meshStandardMaterial color="#b3ad98" roughness={0.9} />
      </mesh>
      <mesh receiveShadow position={[2.75, 0.01, 1.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.5, 3]} />
        <meshStandardMaterial color="#3d5a3a" roughness={1} />
      </mesh>
    </group>
  );
}

export interface DioramaPreviewProps {
  /** Test mode: render on demand with no animated flicker (deterministic frames). */
  readonly freeze: boolean;
  readonly onReady?: () => void;
}

export function DioramaPreview({ freeze, onReady }: DioramaPreviewProps) {
  return (
    <Canvas
      shadows="percentage"
      flat
      dpr={freeze ? 1 : [1, 2]}
      frameloop={freeze ? 'demand' : 'always'}
      gl={{ antialias: false, preserveDrawingBuffer: freeze }}
      camera={{ fov: 22, position: [9, 8, 11], near: 0.1, far: 100 }}
      onCreated={({ camera, gl }) => {
        camera.lookAt(-0.5, 0.4, -0.5);
        gl.setClearColor('#1a1d2b');
        onReady?.();
      }}
    >
      <hemisphereLight args={['#c9d6ff', '#4a3f35', 0.6]} />
      <directionalLight
        castShadow
        position={[6, 9, 4]}
        intensity={2.2}
        color="#ffe2b8"
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0005}
      />
      <Terraces />
      <BillboardSprite position={[0.5, 0, 0.5]} />
      <Lantern position={[-0.8, 0.5, -0.6]} freeze={freeze} />
      <EffectComposer multisampling={0}>
        <Bloom luminanceThreshold={0.85} intensity={0.7} mipmapBlur />
        <TiltShift2 blur={0.12} taper={0.6} />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <Vignette offset={0.3} darkness={0.55} />
      </EffectComposer>
    </Canvas>
  );
}
