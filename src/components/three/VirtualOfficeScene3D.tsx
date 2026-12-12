import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Compass,
  Hand,
  MessageSquare,
  RotateCcw,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getDict } from '../../i18n';
import { apiFetch } from '../../lib/api';
import { getWebGLCapability, parseAvatarConfig } from '../../lib/avatarConfig';
import type { AvatarAction, Language, User } from '../../types';
import { Avatar2DFallback } from '../Avatar2DFallback';
import { PresenceLabel } from '../UiPrimitives';
import { AvatarCharacter3D } from './AvatarCharacter3D';
import { StudioEnvironmentRig, useOfficeFloorTexture } from './StudioLighting';
import { ThreeWebGLErrorBoundary } from './ThreeWebGLErrorBoundary';

interface OfficeSeat {
  id: string;
  x: number;
  z: number;
  yaw: number;
  labelAr: string;
  labelEn: string;
}

const OFFICE_SEATS: OfficeSeat[] = [
  { id: 'seat_lounge_1', x: -5.4, z: 2.2, yaw: 0.7, labelAr: 'صالة الضيافة 1', labelEn: 'Lounge Seat 1' },
  { id: 'seat_lounge_2', x: -3.6, z: 3.6, yaw: 0.25, labelAr: 'صالة الضيافة 2', labelEn: 'Lounge Seat 2' },
  { id: 'seat_conf_1', x: 5.2, z: -1.4, yaw: -Math.PI / 2, labelAr: 'طاولة النقاش 1', labelEn: 'Briefing Seat 1' },
  { id: 'seat_conf_2', x: 3.0, z: -1.4, yaw: Math.PI / 2, labelAr: 'طاولة النقاش 2', labelEn: 'Briefing Seat 2' },
  { id: 'seat_focus_1', x: 5.2, z: 3.1, yaw: -0.6, labelAr: 'محطة التركيز 1', labelEn: 'Focus Pod 1' },
  { id: 'seat_focus_2', x: 3.2, z: 3.5, yaw: 0.4, labelAr: 'محطة التركيز 2', labelEn: 'Focus Pod 2' },
];

function clampOfficePos(x: number, z: number): [number, number] {
  return [
    Math.max(-11.2, Math.min(11.2, Math.round(x * 100) / 100)),
    Math.max(-7.5, Math.min(7.5, Math.round(z * 100) / 100)),
  ];
}

function OfficeArchitecture({
  brandColor,
  onWalkFloor,
  onSelectSeat,
}: {
  brandColor: string;
  onWalkFloor: (x: number, z: number) => void;
  onSelectSeat: (seat: OfficeSeat) => void;
}) {
  const floorTex = useOfficeFloorTexture();

  return (
    <group>
      {/* Navigable Floor Plane */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onWalkFloor(e.point.x, e.point.z);
        }}
      >
        <planeGeometry args={[28, 20]} />
        <meshStandardMaterial map={floorTex} roughness={0.62} metalness={0.22} />
      </mesh>

      {/* Perimeter Illuminated Floor Trim */}
      <mesh position={[0, 0.04, -8.5]}>
        <boxGeometry args={[24.5, 0.08, 0.14]} />
        <meshStandardMaterial color="#2563EB" emissive="#2563EB" emissiveIntensity={0.85} />
      </mesh>
      <mesh position={[0, 0.04, 8.5]}>
        <boxGeometry args={[24.5, 0.08, 0.14]} />
        <meshStandardMaterial color="#7C3AED" emissive="#7C3AED" emissiveIntensity={0.85} />
      </mesh>
      <mesh position={[-12.2, 0.04, 0]}>
        <boxGeometry args={[0.14, 0.08, 17.1]} />
        <meshStandardMaterial color="#2563EB" emissive="#2563EB" emissiveIntensity={0.65} />
      </mesh>
      <mesh position={[12.2, 0.04, 0]}>
        <boxGeometry args={[0.14, 0.08, 17.1]} />
        <meshStandardMaterial color="#7C3AED" emissive="#7C3AED" emissiveIntensity={0.65} />
      </mesh>

      {/* Main Reception Desk (Back Center) */}
      <group position={[0, 0, -5.6]}>
        <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.4, 1.04, 1.05]} />
          <meshStandardMaterial color="#0E1730" roughness={0.38} metalness={0.55} />
        </mesh>
        <mesh position={[0, 1.06, 0]}>
          <boxGeometry args={[4.6, 0.08, 1.2]} />
          <meshStandardMaterial color="#1E293B" roughness={0.25} metalness={0.75} />
        </mesh>
        <mesh position={[0, 0.65, 0.54]}>
          <boxGeometry args={[3.6, 0.06, 0.03]} />
          <meshStandardMaterial color={brandColor || '#7C3AED'} emissive={brandColor || '#7C3AED'} emissiveIntensity={1.2} />
        </mesh>
        {/* Holographic Reception Backdrop */}
        <mesh position={[0, 1.9, -0.7]}>
          <boxGeometry args={[5.2, 1.9, 0.08]} />
          <meshStandardMaterial color="#0A1329" roughness={0.22} metalness={0.6} />
        </mesh>
        <mesh position={[0, 1.9, -0.64]}>
          <boxGeometry args={[4.8, 1.55, 0.02]} />
          <meshStandardMaterial color="#1D4ED8" emissive="#2563EB" emissiveIntensity={0.35} roughness={0.2} />
        </mesh>
      </group>

      {/* Briefing Table (Right Zone) */}
      <group position={[4.1, 0, -1.4]}>
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.6, 0.08, 2.5]} />
          <meshStandardMaterial color="#13203E" roughness={0.25} metalness={0.6} />
        </mesh>
        <mesh position={[0, 0.36, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.28, 0.7, 16]} />
          <meshStandardMaterial color="#1E293B" roughness={0.4} metalness={0.7} />
        </mesh>
      </group>

      {/* Architectural Glass Pillars */}
      {[
        [-7.8, -5.2],
        [7.8, -5.2],
        [-7.8, 5.2],
        [7.8, 5.2],
      ].map(([px, pz], idx) => (
        <group key={idx} position={[px, 0, pz]}>
          <mesh position={[0, 2.1, 0]} castShadow>
            <boxGeometry args={[0.45, 4.2, 0.45]} />
            <meshStandardMaterial color="#0F1B36" roughness={0.32} metalness={0.7} />
          </mesh>
          <mesh position={[0, 0.14, 0]}>
            <boxGeometry args={[0.62, 0.08, 0.62]} />
            <meshStandardMaterial color="#38BDF8" emissive="#38BDF8" emissiveIntensity={0.8} />
          </mesh>
        </group>
      ))}

      {/* Lounge Rug */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-4.5, 0.008, 2.9]} receiveShadow>
        <circleGeometry args={[2.3, 36]} />
        <meshStandardMaterial color="#171E3E" roughness={0.85} />
      </mesh>

      {/* Interactive Executive Seats (Click to Walk & Sit) */}
      {OFFICE_SEATS.map((seat) => (
        <group
          key={seat.id}
          position={[seat.x, 0, seat.z]}
          rotation={[0, seat.yaw, 0]}
          onClick={(e) => {
            e.stopPropagation();
            onSelectSeat(seat);
          }}
        >
          {/* Chair Pedestal */}
          <mesh position={[0, 0.21, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.22, 0.42, 16]} />
            <meshStandardMaterial color="#1E293B" roughness={0.35} metalness={0.75} />
          </mesh>
          {/* Seat Cushion */}
          <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.5, 0.08, 0.5]} />
            <meshStandardMaterial color="#1D2948" roughness={0.5} metalness={0.2} />
          </mesh>
          {/* Backrest */}
          <mesh position={[0, 0.72, -0.22]} castShadow>
            <boxGeometry args={[0.48, 0.5, 0.08]} />
            <meshStandardMaterial color="#253459" roughness={0.48} metalness={0.25} />
          </mesh>
          {/* Interactive Seat Ring */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.014, 0]}>
            <ringGeometry args={[0.32, 0.38, 24]} />
            <meshStandardMaterial color="#38BDF8" emissive="#38BDF8" emissiveIntensity={0.6} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function OfficeCameraFollow({
  controlsRef,
  focusSignal,
  selfPosRef,
}: {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  focusSignal: number;
  selfPosRef: React.MutableRefObject<[number, number]>;
}) {
  const { camera } = useThree();
  const resettingRef = useRef(false);
  const targetVec = useRef(new THREE.Vector3());
  const camVec = useRef(new THREE.Vector3());

  useEffect(() => {
    if (focusSignal > 0) {
      resettingRef.current = true;
    }
  }, [focusSignal]);

  useFrame((_, rawDelta) => {
    if (!resettingRef.current || !controlsRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    const [sx, sz] = selfPosRef.current;
    targetVec.current.set(sx, 1.0, sz);
    camVec.current.set(sx, 5.2, sz + 7.4);

    controlsRef.current.target.lerp(targetVec.current, Math.min(1, dt * 6));
    camera.position.lerp(camVec.current, Math.min(1, dt * 6));
    controlsRef.current.update();

    if (camera.position.distanceTo(camVec.current) < 0.06) {
      resettingRef.current = false;
    }
  });

  return null;
}

export function VirtualOfficeScene3D({
  lang,
  currentUser,
  employees,
  brandColor,
  onOpenAvatarStudio,
  onStartDirectChat,
  onRefreshSession,
}: {
  lang: Language;
  currentUser: User;
  employees: User[];
  brandColor: string;
  onOpenAvatarStudio: () => void;
  onStartDirectChat?: (userId: string) => void;
  onRefreshSession: () => Promise<void>;
}) {
  const isAr = lang === 'ar';
  const dict = getDict(lang);
  const webgl = useMemo(() => getWebGLCapability(), []);

  const [use2DMap, setUse2DMap] = useState(!webgl.supported);
  const [contextLost, setContextLost] = useState(false);

  const [selfPos, setSelfPos] = useState<[number, number]>(() =>
    clampOfficePos(currentUser.avatar_x ?? 0, currentUser.avatar_z ?? 1.8)
  );
  const [selfYaw, setSelfYaw] = useState<number>(currentUser.avatar_yaw ?? 0);
  const [selfAction, setSelfAction] = useState<AvatarAction>(currentUser.avatar_action ?? 'idle');
  const [targetPos, setTargetPos] = useState<[number, number] | null>(null);
  const [pendingSeatId, setPendingSeatId] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const selfPosRef = useRef<[number, number]>(selfPos);
  const lastSavedRef = useRef<number>(0);

  useEffect(() => {
    selfPosRef.current = selfPos;
  }, [selfPos]);

  const persistState = useCallback(
    async (x: number, z: number, yaw: number, action: AvatarAction) => {
      try {
        await apiFetch('/api/avatar/state', {
          method: 'PUT',
          body: JSON.stringify({ x, z, yaw, action }),
        });
      } catch {
        // Ignore transient network failures during rapid movement
      }
    },
    []
  );

  const moveByStep = useCallback(
    (dx: number, dz: number) => {
      const [curX, curZ] = selfPosRef.current;
      const [nx, nz] = clampOfficePos(curX + dx, curZ + dz);
      const yaw = Math.atan2(dx, dz);
      setTargetPos([nx, nz]);
      setSelfPos([nx, nz]);
      setSelfYaw(yaw);
      setSelfAction('walking');
      setPendingSeatId(null);

      const now = Date.now();
      if (now - lastSavedRef.current > 650) {
        lastSavedRef.current = now;
        persistState(nx, nz, yaw, 'idle');
      }
    },
    [persistState]
  );

  // Keyboard WASD / Arrow navigation when 3D lobby is mounted (skip if user is typing in an input)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const step = 0.85;
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        e.preventDefault();
        moveByStep(0, -step);
      } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
        e.preventDefault();
        moveByStep(0, step);
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        e.preventDefault();
        moveByStep(-step, 0);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        e.preventDefault();
        moveByStep(step, 0);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [moveByStep]);

  function handleWalkFloor(x: number, z: number) {
    const [nx, nz] = clampOfficePos(x, z);
    setPendingSeatId(null);
    setTargetPos([nx, nz]);
    setSelfAction('walking');
  }

  function handleSelectSeat(seat: OfficeSeat) {
    setPendingSeatId(seat.id);
    setTargetPos([seat.x, seat.z]);
    setSelfAction('walking');
  }

  function handleArrive(x: number, z: number, yaw: number) {
    const [cx, cz] = clampOfficePos(x, z);
    setSelfPos([cx, cz]);
    setTargetPos(null);

    if (pendingSeatId) {
      const seat = OFFICE_SEATS.find((s) => s.id === pendingSeatId);
      const seatYaw = seat ? seat.yaw : yaw;
      setSelfYaw(seatYaw);
      setSelfAction('sitting');
      setPendingSeatId(null);
      persistState(cx, cz, seatYaw, 'sitting').then(() => onRefreshSession().catch(() => undefined));
    } else {
      setSelfYaw(yaw);
      setSelfAction('idle');
      persistState(cx, cz, yaw, 'idle').then(() => onRefreshSession().catch(() => undefined));
    }
  }

  function handleQuickAction(nextAction: AvatarAction) {
    setTargetPos(null);
    setPendingSeatId(null);
    setSelfAction(nextAction);
    persistState(selfPos[0], selfPos[1], selfYaw, nextAction).then(() => onRefreshSession().catch(() => undefined));
  }

  const allColleagues = useMemo(() => {
    const others = employees.filter((e) => e.id !== currentUser.id);
    return others.map((emp, idx) => {
      const fallbackX = ((idx % 4) - 1.5) * 2.2;
      const fallbackZ = Math.floor(idx / 4) * 2.1 - 0.8;
      return {
        user: emp,
        x: emp.avatar_x ?? fallbackX,
        z: emp.avatar_z ?? fallbackZ,
        yaw: emp.avatar_yaw ?? 0,
        action: (emp.avatar_action || 'idle') as AvatarAction,
        config: parseAvatarConfig(emp.avatar_config_json, emp.id),
      };
    });
  }, [employees, currentUser.id]);

  const selfConfig = useMemo(
    () => parseAvatarConfig(currentUser.avatar_config_json, currentUser.id),
    [currentUser.avatar_config_json, currentUser.id]
  );

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedUserId) || null,
    [employees, selectedUserId]
  );

  // Interactive 2D Office Floor Fallback (also available via toggle or non-WebGL devices)
  const fallback2DFloor = (
    <div
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const relX = ((e.clientX - rect.left) / rect.width) * 24 - 12;
        const relZ = ((e.clientY - rect.top) / rect.height) * 16 - 8;
        const [nx, nz] = clampOfficePos(relX, relZ);
        setSelfPos([nx, nz]);
        setSelfAction('idle');
        persistState(nx, nz, 0, 'idle');
      }}
      className="relative h-[410px] sm:h-[470px] w-full rounded-xl overflow-hidden bg-[#060C1D] border border-slate-800 cursor-crosshair select-none"
      style={{
        backgroundImage:
          'linear-gradient(rgba(56,189,248,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.08) 1px, transparent 1px)',
        backgroundSize: '32px 32px',
      }}
    >
      {/* Reception Desk Zone */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 px-6 py-2.5 rounded-xl bg-[#0D1734] border border-sky-500/40 text-xs font-semibold text-sky-200 shadow-lg">
        {isAr ? 'مكتب الاستقبال الرئيسي' : 'Main Reception Desk'}
      </div>

      {/* Seats */}
      {OFFICE_SEATS.map((seat) => (
        <button
          key={seat.id}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelfPos([seat.x, seat.z]);
            setSelfYaw(seat.yaw);
            setSelfAction('sitting');
            persistState(seat.x, seat.z, seat.yaw, 'sitting');
          }}
          style={{
            left: `${((seat.x + 12) / 24) * 100}%`,
            top: `${((seat.z + 8) / 16) * 100}%`,
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded-md bg-slate-900/90 border border-sky-500/40 text-[10px] text-sky-300 hover:border-sky-300"
        >
          {isAr ? seat.labelAr : seat.labelEn}
        </button>
      ))}

      {/* Colleagues */}
      {allColleagues.map((c) => (
        <button
          key={c.user.id}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedUserId(c.user.id);
          }}
          style={{
            left: `${((c.x + 12) / 24) * 100}%`,
            top: `${((c.z + 8) / 16) * 100}%`,
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1"
        >
          <Avatar2DFallback
            config={c.config}
            seedKey={c.user.id}
            name={c.user.full_name}
            presence={c.user.presence_status}
            action={c.action}
            size="md"
          />
          <span className="px-2 py-0.5 rounded bg-[#060B18]/95 border border-slate-700 text-[10px] text-white whitespace-nowrap">
            {c.user.full_name}
          </span>
        </button>
      ))}

      {/* Self Avatar */}
      <div
        style={{
          left: `${((selfPos[0] + 12) / 24) * 100}%`,
          top: `${((selfPos[1] + 8) / 16) * 100}%`,
        }}
        className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 transition-all duration-300"
      >
        <div className="ring-2 ring-violet-400 rounded-lg">
          <Avatar2DFallback
            config={selfConfig}
            seedKey={currentUser.id}
            name={currentUser.full_name}
            presence={currentUser.presence_status}
            action={selfAction}
            size="lg"
          />
        </div>
        <span className="px-2 py-0.5 rounded bg-violet-950 border border-violet-400 text-[10px] font-semibold text-white whitespace-nowrap">
          {currentUser.full_name}
        </span>
      </div>
    </div>
  );

  return (
    <div className="bg-[#0B1226] border border-slate-800/90 rounded-2xl p-4 sm:p-5 space-y-3.5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-400" />
            <span>
              {isAr
                ? 'بيئة المقر الافتراضي التفاعلية ثلاثية الأبعاد'
                : 'Interactive 3D Virtual Headquarters Floor'}
            </span>
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {isAr
              ? 'انقر على الأرضية للتحرك، أو على أي مقعد للجلوس، أو استخدم مفاتيح WASD / الأسهم.'
              : 'Click floor tiles to walk, click lounge chairs to sit, or steer with WASD / Arrow keys.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setUse2DMap((v) => !v)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#080E1E] border border-slate-700 hover:border-sky-400 text-slate-200 transition-colors"
          >
            {use2DMap ? (isAr ? 'تفعيل العرض 3D' : 'Enable 3D Floor') : isAr ? 'خريطة 2D الخفيفة' : '2D Floor Plan'}
          </button>
          <button
            type="button"
            onClick={onOpenAvatarStudio}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500 transition-all"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isAr ? 'تخصيص الأفاتار' : 'Customize Avatar'}</span>
          </button>
        </div>
      </div>

      {/* Interactive 3D / 2D Canvas */}
      <div className="relative">
        {use2DMap || !webgl.supported || contextLost ? (
          fallback2DFloor
        ) : (
          <ThreeWebGLErrorBoundary fallback={fallback2DFloor}>
            <div className="h-[420px] sm:h-[490px] w-full relative rounded-xl overflow-hidden bg-[#050A17] border border-slate-800/90">
              <Canvas
                dpr={webgl.isSoftwareGl ? [1, 1] : [1, 2]}
                shadows={!webgl.isSoftwareGl}
                camera={{ position: [selfPos[0], 5.6, selfPos[1] + 7.8], fov: 44 }}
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
                <color attach="background" args={['#050A17']} />
                <fog attach="fog" args={['#050A17', 12, 32]} />

                <StudioEnvironmentRig isSoftwareGl={webgl.isSoftwareGl} />
                <OfficeCameraFollow
                  controlsRef={controlsRef}
                  focusSignal={focusSignal}
                  selfPosRef={selfPosRef}
                />

                <OfficeArchitecture
                  brandColor={brandColor}
                  onWalkFloor={handleWalkFloor}
                  onSelectSeat={handleSelectSeat}
                />

                {/* Destination Marker Ring */}
                {targetPos && (
                  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[targetPos[0], 0.025, targetPos[1]]}>
                    <ringGeometry args={[0.25, 0.36, 28]} />
                    <meshStandardMaterial color="#38BDF8" emissive="#38BDF8" emissiveIntensity={1.6} />
                  </mesh>
                )}

                {/* Other Company Employees (Real DB Positions & Presence) */}
                {allColleagues.map((c, idx) => (
                  <AvatarCharacter3D
                    key={c.user.id}
                    config={c.config}
                    action={c.action}
                    position={[c.x, 0, c.z]}
                    rotationY={c.yaw}
                    isSelected={selectedUserId === c.user.id}
                    showLabel
                    seedPhase={idx * 1.15}
                    label={{
                      name: c.user.full_name,
                      title: isAr ? c.user.job_title_ar : c.user.job_title_en,
                      presence: c.user.presence_status,
                      lang,
                    }}
                    onClick={() => setSelectedUserId(c.user.id)}
                  />
                ))}

                {/* Current User Interactive Avatar */}
                <AvatarCharacter3D
                  config={selfConfig}
                  action={selfAction}
                  position={[selfPos[0], 0, selfPos[1]]}
                  rotationY={selfYaw}
                  targetPosition={targetPos}
                  onArrive={handleArrive}
                  isSelf
                  isSelected={selectedUserId === currentUser.id}
                  showLabel
                  label={{
                    name: currentUser.full_name,
                    title: isAr ? currentUser.job_title_ar : currentUser.job_title_en,
                    presence: currentUser.presence_status,
                    lang,
                  }}
                  onClick={() => setSelectedUserId(currentUser.id)}
                />

                <OrbitControls
                  ref={controlsRef}
                  enableDamping
                  dampingFactor={0.08}
                  minDistance={3.2}
                  maxDistance={17}
                  minPolarAngle={0.35}
                  maxPolarAngle={Math.PI / 2 - 0.12}
                  target={[selfPos[0], 0.9, selfPos[1]]}
                />
              </Canvas>
            </div>
          </ThreeWebGLErrorBoundary>
        )}

        {/* Selected Employee Inspection Overlay Card (Solid background, no backdrop-blur over WebGL) */}
        {selectedEmployee && (
          <div className="mt-3 p-3.5 rounded-xl bg-[#070E22] border border-sky-500/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar2DFallback
                config={selectedEmployee.avatar_config_json}
                seedKey={selectedEmployee.id}
                name={selectedEmployee.full_name}
                presence={selectedEmployee.presence_status}
                action={selectedEmployee.avatar_action}
                size="lg"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-white truncate">{selectedEmployee.full_name}</span>
                  <PresenceLabel status={selectedEmployee.presence_status} lang={lang} />
                </div>
                <div className="text-xs text-slate-400 truncate">
                  {(isAr ? selectedEmployee.job_title_ar : selectedEmployee.job_title_en) ||
                    dict.roles[selectedEmployee.role]}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {selectedEmployee.id === currentUser.id ? (
                <button
                  type="button"
                  onClick={onOpenAvatarStudio}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-violet-600/30 border border-violet-400 text-white"
                >
                  {isAr ? 'تعديل أفاتاري' : 'Edit My Avatar'}
                </button>
              ) : (
                onStartDirectChat && (
                  <button
                    type="button"
                    onClick={() => onStartDirectChat(selectedEmployee.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600/30 border border-sky-400 text-white"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{isAr ? 'مراسلة مباشرة' : 'Direct Message'}</span>
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls Dock: Pose Actions + Mobile Touch D-Pad */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleQuickAction('idle')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              selfAction === 'idle'
                ? 'bg-blue-600/25 border-sky-400 text-white'
                : 'bg-[#080F22] border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>{isAr ? 'وقوف' : 'Stand'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickAction('greeting')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              selfAction === 'greeting'
                ? 'bg-violet-600/30 border-violet-400 text-white'
                : 'bg-[#080F22] border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            <span>{isAr ? 'إلقاء التحية' : 'Greet Team'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const nearestSeat = OFFICE_SEATS[0];
              handleSelectSeat(nearestSeat);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              selfAction === 'sitting'
                ? 'bg-emerald-600/25 border-emerald-400 text-white'
                : 'bg-[#080F22] border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            {isAr ? 'جلوس بالصالة' : 'Sit in Lounge'}
          </button>

          {!use2DMap && (
            <button
              type="button"
              onClick={() => setFocusSignal((s) => s + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#080F22] border border-slate-800 text-slate-300 hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isAr ? 'توسيط الكاميرا' : 'Center View'}</span>
            </button>
          )}
        </div>

        {/* Touch-friendly D-Pad for mobile & quick stepping */}
        <div className="flex items-center gap-1.5" dir="ltr">
          <button
            type="button"
            onClick={() => moveByStep(-1.1, 0)}
            className="p-2 rounded-lg bg-[#080F22] border border-slate-700 hover:border-sky-400 text-slate-200"
            aria-label="Move Left"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => moveByStep(0, -1.1)}
            className="p-2 rounded-lg bg-[#080F22] border border-slate-700 hover:border-sky-400 text-slate-200"
            aria-label="Move Forward"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => moveByStep(0, 1.1)}
            className="p-2 rounded-lg bg-[#080F22] border border-slate-700 hover:border-sky-400 text-slate-200"
            aria-label="Move Back"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => moveByStep(1.1, 0)}
            className="p-2 rounded-lg bg-[#080F22] border border-slate-700 hover:border-sky-400 text-slate-200"
            aria-label="Move Right"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default VirtualOfficeScene3D;
