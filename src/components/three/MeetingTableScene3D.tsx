import React, { useMemo, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { getWebGLCapability, parseAvatarConfig } from '../../lib/avatarConfig';
import type { Language, MeetingParticipant } from '../../types';
import { Avatar2DFallback } from '../Avatar2DFallback';
import { PresenceLabel } from '../UiPrimitives';
import { AvatarCharacter3D } from './AvatarCharacter3D';
import { StudioEnvironmentRig } from './StudioLighting';
import { ThreeWebGLErrorBoundary } from './ThreeWebGLErrorBoundary';

export function MeetingTableScene3D({
  lang,
  participants,
  heightClass = 'h-[360px] sm:h-[420px]',
}: {
  lang: Language;
  participants: MeetingParticipant[];
  heightClass?: string;
}) {
  const isAr = lang === 'ar';
  const webgl = useMemo(() => getWebGLCapability(), []);
  const [contextLost, setContextLost] = useState(false);
  const [use2D, setUse2D] = useState(!webgl.supported);

  const seatedPositions = useMemo(() => {
    const count = Math.max(1, Math.min(10, participants.length));
    return participants.slice(0, 10).map((p, idx) => {
      const angle = (idx / count) * Math.PI * 2;
      const rx = 2.45;
      const rz = 1.65;
      const x = Math.cos(angle) * rx;
      const z = Math.sin(angle) * rz;
      // Face toward table center (0, 0)
      const yaw = Math.atan2(-x, -z);
      return { participant: p, x, z, yaw, config: parseAvatarConfig(p.avatar_config_json, p.user_id) };
    });
  }, [participants]);

  const fallback2D = (
    <div className="rounded-xl bg-[#070E22] border border-slate-800 p-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {participants.map((p) => (
          <div
            key={p.user_id}
            className="p-3 rounded-xl bg-[#0B142C] border border-slate-800 flex items-center gap-3"
          >
            <Avatar2DFallback
              config={p.avatar_config_json}
              seedKey={p.user_id}
              name={p.full_name}
              presence={p.presence_status || 'offline'}
              action="sitting"
              size="lg"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{p.full_name}</div>
              <div className="text-[11px] text-slate-400 truncate">
                {isAr ? p.job_title_ar : p.job_title_en}
              </div>
              {p.presence_status && <PresenceLabel status={p.presence_status} lang={lang} />}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-400">
          {isAr
            ? `قاعة الاجتماعات الافتراضية (${participants.length} مشارك)`
            : `3D Virtual Conference Table (${participants.length} participants)`}
        </span>
        <button
          type="button"
          onClick={() => setUse2D((v) => !v)}
          className="px-2.5 py-1 text-[11px] rounded-lg bg-[#080E1E] border border-slate-700 text-slate-200 hover:border-sky-400"
        >
          {use2D ? (isAr ? 'عرض 3D' : '3D Table') : isAr ? 'عرض 2D' : '2D Roster'}
        </button>
      </div>

      {use2D || !webgl.supported || contextLost ? (
        fallback2D
      ) : (
        <ThreeWebGLErrorBoundary fallback={fallback2D}>
          <div className={`${heightClass} w-full rounded-xl overflow-hidden bg-[#060B1A] border border-slate-800`}>
            <Canvas
              dpr={webgl.isSoftwareGl ? [1, 1] : [1, 2]}
              shadows={!webgl.isSoftwareGl}
              camera={{ position: [0, 3.8, 6.2], fov: 42 }}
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
              <fog attach="fog" args={['#060B1A', 9, 22]} />
              <StudioEnvironmentRig isSoftwareGl={webgl.isSoftwareGl} />

              {/* Conference Floor */}
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
                <circleGeometry args={[7.5, 48]} />
                <meshStandardMaterial color="#091128" roughness={0.7} metalness={0.2} />
              </mesh>

              {/* Executive Oval Conference Table */}
              <group position={[0, 0, 0]}>
                <mesh position={[0, 0.72, 0]} scale={[1.45, 1, 0.95]} castShadow receiveShadow>
                  <cylinderGeometry args={[1.45, 1.45, 0.08, 40]} />
                  <meshStandardMaterial color="#111C38" roughness={0.22} metalness={0.65} />
                </mesh>
                <mesh position={[0, 0.36, 0]} scale={[1.2, 1, 0.8]}>
                  <cylinderGeometry args={[0.35, 0.5, 0.7, 24]} />
                  <meshStandardMaterial color="#1E293B" roughness={0.4} metalness={0.7} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.765, 0]} scale={[1.45, 0.95, 1]}>
                  <ringGeometry args={[1.38, 1.44, 48]} />
                  <meshStandardMaterial color="#7C3AED" emissive="#38BDF8" emissiveIntensity={0.9} />
                </mesh>
              </group>

              {/* Seated Participants */}
              {seatedPositions.map((item, idx) => (
                <group key={item.participant.user_id}>
                  <group position={[item.x, 0, item.z]} rotation={[0, item.yaw, 0]}>
                    <mesh position={[0, 0.21, 0]}>
                      <cylinderGeometry args={[0.06, 0.2, 0.42, 14]} />
                      <meshStandardMaterial color="#1E293B" metalness={0.7} roughness={0.35} />
                    </mesh>
                    <mesh position={[0, 0.43, 0]}>
                      <boxGeometry args={[0.48, 0.07, 0.48]} />
                      <meshStandardMaterial color="#1D2948" roughness={0.5} />
                    </mesh>
                    <mesh position={[0, 0.7, -0.21]}>
                      <boxGeometry args={[0.46, 0.46, 0.07]} />
                      <meshStandardMaterial color="#253459" roughness={0.48} />
                    </mesh>
                  </group>

                  <AvatarCharacter3D
                    config={item.config}
                    action="sitting"
                    position={[item.x, 0, item.z]}
                    rotationY={item.yaw}
                    seedPhase={idx * 0.9}
                    showLabel
                    label={{
                      name: item.participant.full_name,
                      title: isAr
                        ? item.participant.job_title_ar || ''
                        : item.participant.job_title_en || '',
                      presence: item.participant.presence_status || 'offline',
                      lang,
                    }}
                  />
                </group>
              ))}

              <OrbitControls
                enablePan={false}
                enableDamping
                dampingFactor={0.08}
                minDistance={3}
                maxDistance={10}
                minPolarAngle={0.4}
                maxPolarAngle={Math.PI / 2 - 0.1}
                target={[0, 0.85, 0]}
              />
            </Canvas>
          </div>
        </ThreeWebGLErrorBoundary>
      )}
    </div>
  );
}

export default MeetingTableScene3D;
