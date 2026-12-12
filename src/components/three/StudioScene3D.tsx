import React, { useEffect, useRef, useState } from 'react';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getWebGLCapability } from '../../lib/avatarConfig';
import { loadStudioPedestalGlb } from '../../lib/avatarGlb';
import type { AvatarAction, AvatarConfig } from '../../types';
import { Avatar2DFallback } from '../Avatar2DFallback';
import { AvatarCharacter3D } from './AvatarCharacter3D';
import { StudioEnvironmentRig } from './StudioLighting';
import { ThreeWebGLErrorBoundary } from './ThreeWebGLErrorBoundary';

export type StudioCameraPreset = 'full' | 'portrait' | 'angle';

const PRESET_VIEWS: Record<StudioCameraPreset, { cam: [number, number, number]; target: [number, number, number] }> = {
  full: { cam: [0, 1.38, 3.05], target: [0, 0.94, 0] },
  portrait: { cam: [0.18, 1.56, 1.28], target: [0, 1.48, 0] },
  angle: { cam: [2.15, 1.45, 2.35], target: [0, 0.94, 0] },
};

function StudioGlbPedestal() {
  const [pedestal, setPedestal] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let active = true;
    loadStudioPedestalGlb()
      .then((group) => {
        if (active) setPedestal(group.clone());
      })
      .catch(() => {
        // Fallback primitive pedestal if GLTFLoader fails
      });
    return () => {
      active = false;
    };
  }, []);

  if (pedestal) {
    return <primitive object={pedestal} dispose={null} />;
  }

  return (
    <mesh position={[0, -0.06, 0]} receiveShadow>
      <cylinderGeometry args={[0.95, 1.08, 0.12, 32]} />
      <meshStandardMaterial color="#0B132B" roughness={0.38} metalness={0.65} />
    </mesh>
  );
}

function CameraPresetRig({
  preset,
  controlsRef,
}: {
  preset: StudioCameraPreset;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const desiredCamRef = useRef(new THREE.Vector3(...PRESET_VIEWS.full.cam));
  const desiredTargetRef = useRef(new THREE.Vector3(...PRESET_VIEWS.full.target));
  const animatingRef = useRef(false);

  useEffect(() => {
    const view = PRESET_VIEWS[preset];
    desiredCamRef.current.set(...view.cam);
    desiredTargetRef.current.set(...view.target);
    animatingRef.current = true;
  }, [preset]);

  useFrame((_, rawDelta) => {
    if (!animatingRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    camera.position.lerp(desiredCamRef.current, Math.min(1, dt * 6));
    if (controlsRef.current) {
      controlsRef.current.target.lerp(desiredTargetRef.current, Math.min(1, dt * 6));
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(desiredCamRef.current) < 0.02) {
      animatingRef.current = false;
    }
  });

  return null;
}

export function StudioScene3D({
  config,
  action,
  preset = 'full',
  seedKey,
  name,
  autoRotate = false,
  heightClass = 'h-[430px] sm:h-[500px]',
}: {
  config: AvatarConfig;
  action: AvatarAction;
  preset?: StudioCameraPreset;
  seedKey?: string;
  name?: string;
  autoRotate?: boolean;
  heightClass?: string;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const { supported, isSoftwareGl } = getWebGLCapability();

  const fallbackNode = (
    <div className={`${heightClass} w-full flex flex-col items-center justify-center bg-[#070D20] rounded-xl border border-slate-800/80 p-6`}>
      <Avatar2DFallback config={config} seedKey={seedKey} name={name} action={action} size="2xl" />
      {name && <div className="mt-3 text-sm font-semibold text-white">{name}</div>}
    </div>
  );

  if (!supported || contextLost) {
    return fallbackNode;
  }

  return (
    <ThreeWebGLErrorBoundary fallback={fallbackNode}>
      <div className={`${heightClass} w-full relative rounded-xl overflow-hidden bg-[#060B1A] border border-slate-800/90`}>
        <Canvas
          dpr={isSoftwareGl ? [1, 1] : [1, 2]}
          shadows={!isSoftwareGl}
          camera={{ position: PRESET_VIEWS[preset].cam, fov: 38 }}
          gl={{ antialias: !isSoftwareGl, powerPreference: 'high-performance' }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            canvas.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLost(true);
            });
            canvas.addEventListener('webglcontextrestored', () => setContextLost(false));
          }}
        >
          <color attach="background" args={['#060B1A']} />
          <fog attach="fog" args={['#060B1A', 7, 16]} />

          <StudioEnvironmentRig isSoftwareGl={isSoftwareGl} />
          <CameraPresetRig preset={preset} controlsRef={controlsRef} />

          <group position={[0, 0, 0]}>
            <StudioGlbPedestal />
            <AvatarCharacter3D
              config={config}
              action={action}
              position={[0, action === 'sitting' ? 0.04 : 0, 0]}
            />
            {action === 'sitting' && (
              <mesh position={[0, 0.21, -0.02]} receiveShadow>
                <cylinderGeometry args={[0.25, 0.28, 0.42, 20]} />
                <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.4} />
              </mesh>
            )}
          </group>

          {!isSoftwareGl && (
            <ContactShadows position={[0, 0.004, 0]} opacity={0.45} scale={5} blur={1.8} far={2.4} />
          )}

          <OrbitControls
            ref={controlsRef}
            enablePan={false}
            enableDamping
            dampingFactor={0.08}
            autoRotate={autoRotate}
            autoRotateSpeed={1.4}
            minDistance={1.05}
            maxDistance={5.2}
            minPolarAngle={0.45}
            maxPolarAngle={Math.PI / 2 - 0.05}
            target={PRESET_VIEWS[preset].target}
          />
        </Canvas>
      </div>
    </ThreeWebGLErrorBoundary>
  );
}

export default StudioScene3D;
