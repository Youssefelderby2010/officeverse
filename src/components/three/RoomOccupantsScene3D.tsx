import React, { useMemo, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { getWebGLCapability, parseAvatarConfig } from '../../lib/avatarConfig';
import type { AvatarAction, Language, User } from '../../types';
import { Avatar2DFallback } from '../Avatar2DFallback';
import { PresenceLabel } from '../UiPrimitives';
import { AvatarCharacter3D } from './AvatarCharacter3D';
import { StudioEnvironmentRig, useOfficeFloorTexture } from './StudioLighting';
import { ThreeWebGLErrorBoundary } from './ThreeWebGLErrorBoundary';

function RoomFloor() {
  const tex = useOfficeFloorTexture();
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
      <planeGeometry args={[18, 12]} />
      <meshStandardMaterial map={tex} roughness={0.62} metalness={0.2} />
    </mesh>
  );
}

export function RoomOccupantsScene3D({
  lang,
  occupants,
  currentUserId,
}: {
  lang: Language;
  occupants: User[];
  currentUserId: string;
}) {
  const isAr = lang === 'ar';
  const webgl = useMemo(() => getWebGLCapability(), []);
  const [contextLost, setContextLost] = useState(false);

  const fallback2D = (
    <div className="p-4 rounded-xl bg-[#070E22] border border-slate-800 flex flex-wrap gap-3">
      {occupants.map((occ) => (
        <div
          key={occ.id}
          className="px-3 py-2 rounded-xl bg-[#0B142C] border border-slate-800 flex items-center gap-2.5"
        >
          <Avatar2DFallback
            config={occ.avatar_config_json}
            seedKey={occ.id}
            name={occ.full_name}
            presence={occ.presence_status}
            action={occ.avatar_action}
            size="md"
          />
          <div className="text-xs">
            <div className="font-semibold text-white">{occ.full_name}</div>
            <div className="text-[11px] text-slate-400">
              {isAr ? occ.job_title_ar : occ.job_title_en}
            </div>
            <PresenceLabel status={occ.presence_status} lang={lang} />
          </div>
        </div>
      ))}
    </div>
  );

  if (occupants.length === 0) {
    return (
      <div className="p-4 text-center text-xs text-slate-500 bg-[#070E22] border border-slate-800 rounded-xl">
        {isAr ? 'لا يوجد أعضاء داخل الغرفة حالياً — اضغط دخول الغرفة للانضمام' : 'No members in this room yet — click Enter Room to join.'}
      </div>
    );
  }

  if (!webgl.supported || contextLost) {
    return fallback2D;
  }

  const placed = occupants.slice(0, 12).map((occ, idx) => {
    const count = Math.min(12, occupants.length);
    const spacing = 1.65;
    const x = (idx - (count - 1) / 2) * spacing;
    const z = idx % 2 === 0 ? 0.3 : -0.4;
    return {
      user: occ,
      x,
      z,
      config: parseAvatarConfig(occ.avatar_config_json, occ.id),
      action: (occ.avatar_action || 'idle') as AvatarAction,
    };
  });

  return (
    <ThreeWebGLErrorBoundary fallback={fallback2D}>
      <div className="h-[240px] w-full rounded-xl overflow-hidden bg-[#060B1A] border border-slate-800">
        <Canvas
          dpr={webgl.isSoftwareGl ? [1, 1] : [1, 2]}
          shadows={false}
          camera={{ position: [0, 2.35, 5.4], fov: 40 }}
          gl={{ antialias: !webgl.isSoftwareGl, powerPreference: 'high-performance' }}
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
          <StudioEnvironmentRig isSoftwareGl={webgl.isSoftwareGl} />
          <RoomFloor />

          {placed.map((item, idx) => (
            <AvatarCharacter3D
              key={item.user.id}
              config={item.config}
              action={item.action}
              position={[item.x, 0, item.z]}
              rotationY={0}
              isSelf={item.user.id === currentUserId}
              seedPhase={idx * 0.8}
              showLabel
              label={{
                name: item.user.full_name,
                title: isAr ? item.user.job_title_ar : item.user.job_title_en,
                presence: item.user.presence_status,
                lang,
              }}
            />
          ))}

          <OrbitControls
            enablePan={false}
            enableDamping
            dampingFactor={0.08}
            minDistance={2.5}
            maxDistance={9}
            minPolarAngle={0.45}
            maxPolarAngle={Math.PI / 2 - 0.12}
            target={[0, 1.0, 0]}
          />
        </Canvas>
      </div>
    </ThreeWebGLErrorBoundary>
  );
}

export default RoomOccupantsScene3D;
