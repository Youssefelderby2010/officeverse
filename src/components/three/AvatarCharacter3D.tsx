import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getDict } from '../../i18n';
import type { AvatarAction, AvatarConfig, Language, PresenceStatus } from '../../types';

// Pre-allocated math helpers outside useFrame to keep frame loop allocation-free
const TMP_POS = new THREE.Vector3();

export interface AvatarLabelInfo {
  name: string;
  title: string;
  presence: PresenceStatus;
  lang: Language;
}

export interface AvatarCharacter3DProps {
  config: AvatarConfig;
  action?: AvatarAction;
  position?: [number, number, number];
  rotationY?: number;
  targetPosition?: [number, number] | null;
  onArrive?: (x: number, z: number, yaw: number) => void;
  onClick?: () => void;
  isSelected?: boolean;
  isSelf?: boolean;
  showLabel?: boolean;
  label?: AvatarLabelInfo;
  scale?: number;
  seedPhase?: number;
}

const PRESENCE_DOT: Record<PresenceStatus, string> = {
  online: '#10B981',
  busy: '#F43F5E',
  away: '#F59E0B',
  offline: '#64748B',
};

function truncateCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function AvatarLabelSprite({
  label,
  presenceText,
  isSelected,
  onClick,
}: {
  label: AvatarLabelInfo;
  presenceText: string;
  isSelected: boolean;
  onClick?: () => void;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 176;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Rounded dark-navy card background
      const x = 12;
      const y = 12;
      const w = canvas.width - 24;
      const h = canvas.height - 24;
      const r = 24;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();

      ctx.fillStyle = isSelected ? 'rgba(11, 20, 48, 0.96)' : 'rgba(6, 11, 24, 0.92)';
      ctx.fill();
      ctx.lineWidth = isSelected ? 4 : 2.5;
      ctx.strokeStyle = isSelected ? '#38BDF8' : 'rgba(71, 85, 105, 0.85)';
      ctx.stroke();

      // Presence Dot
      ctx.beginPath();
      ctx.arc(canvas.width / 2 - 175, 58, 9, 0, Math.PI * 2);
      ctx.fillStyle = PRESENCE_DOT[label.presence];
      ctx.fill();

      // Name (supports Arabic RTL & English LTR)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.direction = label.lang === 'ar' ? 'rtl' : 'ltr';
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 28px system-ui, -apple-system, Segoe UI, sans-serif';
      const safeName = truncateCanvasText(ctx, label.name || 'Employee', 330);
      ctx.fillText(safeName, canvas.width / 2 + 8, 58);

      // Job Title
      if (label.title) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 21px system-ui, -apple-system, Segoe UI, sans-serif';
        const safeTitle = truncateCanvasText(ctx, label.title, 420);
        ctx.fillText(safeTitle, canvas.width / 2, 100);
      }

      // Real Presence Status
      ctx.fillStyle = '#38BDF8';
      ctx.font = '600 20px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText(presenceText, canvas.width / 2, label.title ? 136 : 114);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [label.name, label.title, label.presence, label.lang, presenceText, isSelected]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <sprite
      position={[0, 2.1, 0]}
      scale={[1.7, 0.58, 1]}
      onClick={(e) => {
        if (onClick) {
          e.stopPropagation();
          onClick();
        }
      }}
    >
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  );
}

export function AvatarCharacter3D({
  config,
  action = 'idle',
  position = [0, 0, 0],
  rotationY = 0,
  targetPosition = null,
  onArrive,
  onClick,
  isSelected = false,
  isSelf = false,
  showLabel = false,
  label,
  scale = 1,
  seedPhase = 0,
}: AvatarCharacter3DProps) {
  const rootRef = useRef<THREE.Group>(null);
  const hipsRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);

  const arrivingRef = useRef(false);
  const yawRef = useRef(rotationY);

  const dims = useMemo(() => {
    const isMasc = config.genderPresentation === 'masculine';
    const isFem = config.genderPresentation === 'feminine';
    return {
      shoulderW: isMasc ? 0.44 : isFem ? 0.35 : 0.39,
      chestW: isMasc ? 0.38 : isFem ? 0.31 : 0.35,
      waistW: isMasc ? 0.32 : isFem ? 0.25 : 0.29,
      hipW: isMasc ? 0.33 : isFem ? 0.35 : 0.33,
      armRadius: isMasc ? 0.056 : isFem ? 0.044 : 0.05,
      headScaleX:
        config.faceShape === 'square'
          ? 1.07
          : config.faceShape === 'defined'
            ? 0.96
            : config.faceShape === 'soft'
              ? 1.04
              : 1.0,
      headScaleY: config.faceShape === 'defined' ? 1.05 : 1.0,
    };
  }, [config.genderPresentation, config.faceShape]);

  const colors = useMemo(
    () => ({
      skin: config.skinTone,
      hair: config.hairColor,
      primary: config.outfitPrimary,
      secondary: config.outfitSecondary,
      accent: config.accentColor,
      pants: config.outfitStyle === 'formal_thobe' ? config.outfitPrimary : '#0F172A',
      shoe: '#111827',
    }),
    [config]
  );

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime + seedPhase;
    const root = rootRef.current;
    if (!root) return;

    let activePose: AvatarAction = action;

    // Navigable smooth floor motion when targetPosition is supplied
    if (targetPosition) {
      TMP_POS.set(targetPosition[0], position[1], targetPosition[1]);
      const dx = TMP_POS.x - root.position.x;
      const dz = TMP_POS.z - root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.08) {
        arrivingRef.current = true;
        activePose = 'walking';
        const speed = 2.9;
        const step = Math.min(dist, speed * dt);
        root.position.x += (dx / dist) * step;
        root.position.z += (dz / dist) * step;
        const desiredYaw = Math.atan2(dx, dz);
        // Shortest-arc yaw interpolation
        let diff = desiredYaw - yawRef.current;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        yawRef.current += diff * Math.min(1, dt * 10);
        root.rotation.y = yawRef.current;
      } else {
        root.position.x = TMP_POS.x;
        root.position.z = TMP_POS.z;
        if (arrivingRef.current) {
          arrivingRef.current = false;
          onArrive?.(TMP_POS.x, TMP_POS.z, yawRef.current);
        }
      }
    } else {
      let diff = rotationY - yawRef.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      yawRef.current += diff * Math.min(1, dt * 8);
      root.rotation.y = yawRef.current;
    }

    // Target joint values per animation
    let targetHipY = 0.88;
    let targetTorsoX = 0;
    let targetTorsoY = 0;
    let targetHeadX = 0;
    let targetHeadY = 0;
    let targetHeadZ = 0;
    let targetLLegX = 0;
    let targetRLegX = 0;
    let targetLKneeX = 0;
    let targetRKneeX = 0;
    let targetLArmX = 0;
    let targetRArmX = 0;
    let targetLArmZ = 0.12;
    let targetRArmZ = -0.12;
    let targetRForearmZ = 0;
    let targetRForearmX = -0.1;

    if (activePose === 'walking') {
      const cycle = t * 7.2;
      const swing = Math.sin(cycle) * 0.56;
      const bounce = Math.abs(Math.sin(cycle)) * 0.045;
      targetHipY = 0.88 + bounce;
      targetTorsoX = 0.06;
      targetTorsoY = Math.sin(cycle) * 0.06;
      targetLLegX = swing;
      targetRLegX = -swing;
      targetLKneeX = Math.max(0, -swing * 0.65);
      targetRKneeX = Math.max(0, swing * 0.65);
      targetLArmX = -swing * 0.72;
      targetRArmX = swing * 0.72;
      targetLArmZ = 0.1;
      targetRArmZ = -0.1;
      targetHeadY = Math.sin(cycle * 0.5) * 0.04;
    } else if (activePose === 'greeting') {
      const wave = Math.sin(t * 7.5) * 0.28;
      targetHipY = 0.88 + Math.sin(t * 2.1) * 0.012;
      targetTorsoY = -0.08;
      targetHeadZ = 0.05;
      targetHeadY = 0.08;
      targetRArmX = -0.35;
      targetRArmZ = -2.35 + wave * 0.35;
      targetRForearmZ = -0.4 + wave;
      targetRForearmX = -0.25;
      targetLArmX = 0.05;
      targetLArmZ = 0.16;
    } else if (activePose === 'sitting') {
      targetHipY = 0.46;
      targetTorsoX = -0.05;
      targetHeadX = 0.04;
      targetHeadY = Math.sin(t * 0.9) * 0.08;
      targetLLegX = -Math.PI / 2;
      targetRLegX = -Math.PI / 2;
      targetLKneeX = Math.PI / 2;
      targetRKneeX = Math.PI / 2;
      targetLArmX = -0.55;
      targetRArmX = -0.55;
      targetLArmZ = 0.18;
      targetRArmZ = -0.18;
      targetRForearmX = -0.5;
    } else {
      // Idle executive stance
      targetHipY = 0.88 + Math.sin(t * 1.8) * 0.012;
      targetTorsoX = Math.sin(t * 1.8) * 0.015;
      targetHeadY = Math.sin(t * 0.75) * 0.09;
      targetHeadX = Math.sin(t * 1.2) * 0.03;
      targetLArmZ = 0.12 + Math.sin(t * 1.8) * 0.015;
      targetRArmZ = -0.12 - Math.sin(t * 1.8) * 0.015;
    }

    const damp = 10;
    if (hipsRef.current) {
      hipsRef.current.position.y = THREE.MathUtils.damp(hipsRef.current.position.y, targetHipY, damp, dt);
    }
    if (torsoRef.current) {
      torsoRef.current.rotation.x = THREE.MathUtils.damp(torsoRef.current.rotation.x, targetTorsoX, damp, dt);
      torsoRef.current.rotation.y = THREE.MathUtils.damp(torsoRef.current.rotation.y, targetTorsoY, damp, dt);
    }
    if (headRef.current) {
      headRef.current.rotation.x = THREE.MathUtils.damp(headRef.current.rotation.x, targetHeadX, damp, dt);
      headRef.current.rotation.y = THREE.MathUtils.damp(headRef.current.rotation.y, targetHeadY, damp, dt);
      headRef.current.rotation.z = THREE.MathUtils.damp(headRef.current.rotation.z, targetHeadZ, damp, dt);
    }
    if (leftLegRef.current) {
      leftLegRef.current.rotation.x = THREE.MathUtils.damp(leftLegRef.current.rotation.x, targetLLegX, damp, dt);
    }
    if (rightLegRef.current) {
      rightLegRef.current.rotation.x = THREE.MathUtils.damp(rightLegRef.current.rotation.x, targetRLegX, damp, dt);
    }
    if (leftKneeRef.current) {
      leftKneeRef.current.rotation.x = THREE.MathUtils.damp(leftKneeRef.current.rotation.x, targetLKneeX, damp, dt);
    }
    if (rightKneeRef.current) {
      rightKneeRef.current.rotation.x = THREE.MathUtils.damp(rightKneeRef.current.rotation.x, targetRKneeX, damp, dt);
    }
    if (leftArmRef.current) {
      leftArmRef.current.rotation.x = THREE.MathUtils.damp(leftArmRef.current.rotation.x, targetLArmX, damp, dt);
      leftArmRef.current.rotation.z = THREE.MathUtils.damp(leftArmRef.current.rotation.z, targetLArmZ, damp, dt);
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.x = THREE.MathUtils.damp(rightArmRef.current.rotation.x, targetRArmX, damp, dt);
      rightArmRef.current.rotation.z = THREE.MathUtils.damp(rightArmRef.current.rotation.z, targetRArmZ, damp, dt);
    }
    if (rightForearmRef.current) {
      rightForearmRef.current.rotation.z = THREE.MathUtils.damp(
        rightForearmRef.current.rotation.z,
        targetRForearmZ,
        damp,
        dt
      );
      rightForearmRef.current.rotation.x = THREE.MathUtils.damp(
        rightForearmRef.current.rotation.x,
        targetRForearmX,
        damp,
        dt
      );
    }

    // Natural eye blink every ~4.2 seconds
    const blinkCycle = t % 4.2;
    const blinkScaleY = blinkCycle > 4.05 ? 0.15 : 1;
    if (leftEyeRef.current && rightEyeRef.current) {
      leftEyeRef.current.scale.y = THREE.MathUtils.damp(leftEyeRef.current.scale.y, blinkScaleY, 24, dt);
      rightEyeRef.current.scale.y = THREE.MathUtils.damp(rightEyeRef.current.scale.y, blinkScaleY, 24, dt);
    }
  });

  const dict = label ? getDict(label.lang) : null;
  const shoulderOffset = dims.shoulderW / 2 + dims.armRadius * 0.65;

  return (
    <group
      ref={rootRef}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
      onClick={(e) => {
        if (onClick) {
          e.stopPropagation();
          onClick();
        }
      }}
    >
      {/* Ground selection / self halo ring */}
      {(isSelected || isSelf) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
          <ringGeometry args={[0.34, 0.43, 36]} />
          <meshStandardMaterial
            color={isSelected ? '#38BDF8' : colors.accent}
            emissive={isSelected ? '#38BDF8' : colors.accent}
            emissiveIntensity={1.4}
            roughness={0.3}
          />
        </mesh>
      )}

      {/* Articulated Hips Root */}
      <group ref={hipsRef} position={[0, 0.88, 0]}>
        {/* Pelvis / Hip Block */}
        <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
          <boxGeometry args={[dims.hipW, 0.14, 0.2]} />
          <meshStandardMaterial color={colors.pants} roughness={0.68} metalness={0.05} />
        </mesh>

        {/* Left Leg (+X) */}
        <group ref={leftLegRef} position={[0.095, 0, 0]}>
          <mesh position={[0, -0.21, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[0.068, 0.28, 6, 12]} />
            <meshStandardMaterial color={colors.pants} roughness={0.68} metalness={0.05} />
          </mesh>
          <group ref={leftKneeRef} position={[0, -0.42, 0]}>
            <mesh position={[0, -0.19, 0]} castShadow receiveShadow>
              <capsuleGeometry args={[0.056, 0.27, 6, 12]} />
              <meshStandardMaterial color={colors.pants} roughness={0.68} metalness={0.05} />
            </mesh>
            {/* Left Shoe */}
            <mesh position={[0, -0.405, 0.04]} castShadow receiveShadow>
              <boxGeometry args={[0.11, 0.08, 0.22]} />
              <meshStandardMaterial color={colors.shoe} roughness={0.35} metalness={0.2} />
            </mesh>
          </group>
        </group>

        {/* Right Leg (-X) */}
        <group ref={rightLegRef} position={[-0.095, 0, 0]}>
          <mesh position={[0, -0.21, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[0.068, 0.28, 6, 12]} />
            <meshStandardMaterial color={colors.pants} roughness={0.68} metalness={0.05} />
          </mesh>
          <group ref={rightKneeRef} position={[0, -0.42, 0]}>
            <mesh position={[0, -0.19, 0]} castShadow receiveShadow>
              <capsuleGeometry args={[0.056, 0.27, 6, 12]} />
              <meshStandardMaterial color={colors.pants} roughness={0.68} metalness={0.05} />
            </mesh>
            {/* Right Shoe */}
            <mesh position={[0, -0.405, 0.04]} castShadow receiveShadow>
              <boxGeometry args={[0.11, 0.08, 0.22]} />
              <meshStandardMaterial color={colors.shoe} roughness={0.35} metalness={0.2} />
            </mesh>
          </group>
        </group>

        {/* Upper Torso */}
        <group ref={torsoRef} position={[0, 0.08, 0]}>
          {/* Lower Waist */}
          <mesh position={[0, 0.1, 0]} castShadow receiveShadow>
            <boxGeometry args={[dims.waistW, 0.22, 0.2]} />
            <meshStandardMaterial color={colors.primary} roughness={0.58} metalness={0.08} />
          </mesh>

          {/* Chest / Shoulders */}
          <mesh position={[0, 0.31, 0]} castShadow receiveShadow>
            <boxGeometry args={[dims.chestW, 0.26, 0.22]} />
            <meshStandardMaterial color={colors.primary} roughness={0.55} metalness={0.1} />
          </mesh>

          {/* Outfit Style Tailoring */}
          {config.outfitStyle === 'executive_suit' && (
            <group>
              {/* Shirt Front */}
              <mesh position={[0, 0.31, 0.105]} castShadow>
                <boxGeometry args={[0.13, 0.24, 0.025]} />
                <meshStandardMaterial color={colors.secondary} roughness={0.45} />
              </mesh>
              {/* Silk Tie */}
              <mesh position={[0, 0.26, 0.12]} castShadow>
                <boxGeometry args={[0.045, 0.26, 0.015]} />
                <meshStandardMaterial color={colors.accent} roughness={0.35} metalness={0.15} />
              </mesh>
              {/* Suit Lapels */}
              <mesh position={[0.075, 0.33, 0.115]} rotation={[0, 0, -0.18]}>
                <boxGeometry args={[0.05, 0.22, 0.02]} />
                <meshStandardMaterial color={colors.primary} roughness={0.45} />
              </mesh>
              <mesh position={[-0.075, 0.33, 0.115]} rotation={[0, 0, 0.18]}>
                <boxGeometry args={[0.05, 0.22, 0.02]} />
                <meshStandardMaterial color={colors.primary} roughness={0.45} />
              </mesh>
            </group>
          )}

          {config.outfitStyle === 'modern_blazer' && (
            <group>
              <mesh position={[0, 0.3, 0.108]}>
                <boxGeometry args={[0.14, 0.25, 0.02]} />
                <meshStandardMaterial color={colors.secondary} roughness={0.5} />
              </mesh>
              <mesh position={[0.09, 0.28, 0.118]}>
                <boxGeometry args={[0.035, 0.34, 0.018]} />
                <meshStandardMaterial color={colors.accent} roughness={0.4} metalness={0.2} />
              </mesh>
              <mesh position={[-0.09, 0.28, 0.118]}>
                <boxGeometry args={[0.035, 0.34, 0.018]} />
                <meshStandardMaterial color={colors.accent} roughness={0.4} metalness={0.2} />
              </mesh>
            </group>
          )}

          {config.outfitStyle === 'smart_vest' && (
            <group>
              {/* Shirt Collar & Sleeves Trim */}
              <mesh position={[0, 0.39, 0.09]}>
                <boxGeometry args={[0.16, 0.09, 0.06]} />
                <meshStandardMaterial color={colors.secondary} roughness={0.48} />
              </mesh>
              {/* Accent Vest Buttons */}
              <mesh position={[0, 0.26, 0.118]}>
                <boxGeometry args={[0.024, 0.18, 0.016]} />
                <meshStandardMaterial color={colors.accent} roughness={0.3} metalness={0.4} />
              </mesh>
            </group>
          )}

          {config.outfitStyle === 'formal_thobe' && (
            <group>
              {/* Extended Thobe Robe Skirt */}
              <mesh position={[0, -0.14, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.17, 0.21, 0.56, 16]} />
                <meshStandardMaterial color={colors.primary} roughness={0.55} />
              </mesh>
              {/* Collar & Placket Trim */}
              <mesh position={[0, 0.35, 0.114]}>
                <boxGeometry args={[0.045, 0.24, 0.018]} />
                <meshStandardMaterial color={colors.accent} roughness={0.35} metalness={0.4} />
              </mesh>
              {/* Bisht / Shoulder Accent Trim */}
              <mesh position={[0, 0.435, 0]}>
                <boxGeometry args={[dims.chestW + 0.02, 0.03, 0.23]} />
                <meshStandardMaterial color={colors.accent} roughness={0.35} metalness={0.5} />
              </mesh>
            </group>
          )}

          {config.outfitStyle === 'tech_jacket' && (
            <group>
              {/* Tech High Collar */}
              <mesh position={[0, 0.44, -0.01]}>
                <cylinderGeometry args={[0.095, 0.115, 0.09, 14, 1, true]} />
                <meshStandardMaterial color={colors.secondary} roughness={0.4} metalness={0.3} />
              </mesh>
              {/* Glowing Futuristic Chest Strip */}
              <mesh position={[0, 0.32, 0.116]}>
                <boxGeometry args={[0.24, 0.026, 0.016]} />
                <meshStandardMaterial
                  color={colors.accent}
                  emissive={colors.accent}
                  emissiveIntensity={1.1}
                  roughness={0.25}
                />
              </mesh>
              <mesh position={[0, 0.24, 0.116]}>
                <boxGeometry args={[0.03, 0.28, 0.015]} />
                <meshStandardMaterial color={colors.secondary} roughness={0.35} metalness={0.35} />
              </mesh>
            </group>
          )}

          {/* Accessory: Corporate ID Lanyard */}
          {config.accessory === 'id_lanyard' && (
            <group>
              <mesh position={[0.05, 0.31, 0.115]} rotation={[0, 0, 0.24]}>
                <boxGeometry args={[0.018, 0.24, 0.014]} />
                <meshStandardMaterial color={colors.accent} roughness={0.4} />
              </mesh>
              <mesh position={[-0.05, 0.31, 0.115]} rotation={[0, 0, -0.24]}>
                <boxGeometry args={[0.018, 0.24, 0.014]} />
                <meshStandardMaterial color={colors.accent} roughness={0.4} />
              </mesh>
              <mesh position={[0, 0.18, 0.125]}>
                <boxGeometry args={[0.07, 0.095, 0.014]} />
                <meshStandardMaterial color="#F8FAFC" roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.205, 0.133]}>
                <boxGeometry args={[0.048, 0.02, 0.005]} />
                <meshStandardMaterial color={colors.accent} emissive={colors.accent} emissiveIntensity={0.4} />
              </mesh>
            </group>
          )}

          {/* Left Arm (+X) */}
          <group ref={leftArmRef} position={[shoulderOffset, 0.4, 0]}>
            <mesh position={[0, -0.14, 0]} castShadow>
              <capsuleGeometry args={[dims.armRadius, 0.22, 6, 10]} />
              <meshStandardMaterial color={colors.primary} roughness={0.58} />
            </mesh>
            <mesh position={[0, -0.36, 0]} castShadow>
              <capsuleGeometry args={[dims.armRadius * 0.86, 0.19, 6, 10]} />
              <meshStandardMaterial color={colors.primary} roughness={0.58} />
            </mesh>
            <mesh position={[0, -0.5, 0]} castShadow>
              <sphereGeometry args={[dims.armRadius * 0.85, 10, 10]} />
              <meshStandardMaterial color={colors.skin} roughness={0.62} />
            </mesh>
          </group>

          {/* Right Arm (-X, waves during greeting) */}
          <group ref={rightArmRef} position={[-shoulderOffset, 0.4, 0]}>
            <mesh position={[0, -0.14, 0]} castShadow>
              <capsuleGeometry args={[dims.armRadius, 0.22, 6, 10]} />
              <meshStandardMaterial color={colors.primary} roughness={0.58} />
            </mesh>
            <group ref={rightForearmRef} position={[0, -0.26, 0]}>
              <mesh position={[0, -0.11, 0]} castShadow>
                <capsuleGeometry args={[dims.armRadius * 0.86, 0.19, 6, 10]} />
                <meshStandardMaterial color={colors.primary} roughness={0.58} />
              </mesh>
              <mesh position={[0, -0.24, 0]} castShadow>
                <sphereGeometry args={[dims.armRadius * 0.85, 10, 10]} />
                <meshStandardMaterial color={colors.skin} roughness={0.62} />
              </mesh>
            </group>
          </group>

          {/* Neck & Head */}
          <mesh position={[0, 0.47, 0]} castShadow>
            <cylinderGeometry args={[0.052, 0.06, 0.1, 12]} />
            <meshStandardMaterial color={colors.skin} roughness={0.62} />
          </mesh>

          <group ref={headRef} position={[0, 0.62, 0]}>
            {/* Head Base Mesh */}
            <mesh scale={[dims.headScaleX, dims.headScaleY, 0.96]} castShadow receiveShadow>
              <sphereGeometry args={[0.145, 22, 22]} />
              <meshStandardMaterial color={colors.skin} roughness={0.58} metalness={0.02} />
            </mesh>

            {/* Square / Defined Jawline Accent */}
            {config.faceShape === 'square' && (
              <mesh position={[0, -0.055, 0.015]}>
                <boxGeometry args={[0.19, 0.09, 0.17]} />
                <meshStandardMaterial color={colors.skin} roughness={0.58} />
              </mesh>
            )}

            {/* Ears */}
            {config.hairStyle !== 'hijab_drape' && config.hairStyle !== 'headscarf_tailored' && (
              <>
                <mesh position={[0.142 * dims.headScaleX, -0.01, 0]}>
                  <sphereGeometry args={[0.028, 10, 10]} />
                  <meshStandardMaterial color={colors.skin} roughness={0.62} />
                </mesh>
                <mesh position={[-0.142 * dims.headScaleX, -0.01, 0]}>
                  <sphereGeometry args={[0.028, 10, 10]} />
                  <meshStandardMaterial color={colors.skin} roughness={0.62} />
                </mesh>
              </>
            )}

            {/* Eyes & Eyebrows */}
            <mesh ref={leftEyeRef} position={[0.05, 0.018, 0.132]}>
              <sphereGeometry args={[0.018, 10, 10]} />
              <meshStandardMaterial color="#0F172A" roughness={0.2} metalness={0.2} />
            </mesh>
            <mesh ref={rightEyeRef} position={[-0.05, 0.018, 0.132]}>
              <sphereGeometry args={[0.018, 10, 10]} />
              <meshStandardMaterial color="#0F172A" roughness={0.2} metalness={0.2} />
            </mesh>
            {/* Eyebrows */}
            <mesh
              position={[0.05, 0.052, 0.132]}
              rotation={[0, 0, config.eyeStyle === 'focused' ? -0.14 : 0.04]}
            >
              <boxGeometry args={[0.044, 0.01, 0.012]} />
              <meshStandardMaterial color="#1A181D" roughness={0.7} />
            </mesh>
            <mesh
              position={[-0.05, 0.052, 0.132]}
              rotation={[0, 0, config.eyeStyle === 'focused' ? 0.14 : -0.04]}
            >
              <boxGeometry args={[0.044, 0.01, 0.012]} />
              <meshStandardMaterial color="#1A181D" roughness={0.7} />
            </mesh>

            {/* Nose & Subtle Smile */}
            <mesh position={[0, -0.01, 0.146]}>
              <coneGeometry args={[0.016, 0.042, 6]} />
              <meshStandardMaterial color={colors.skin} roughness={0.62} />
            </mesh>
            <mesh position={[0, -0.06, 0.134]}>
              <boxGeometry args={[0.05, 0.01, 0.01]} />
              <meshStandardMaterial color="#7C2D12" roughness={0.6} />
            </mesh>

            {/* Hairstyles & Headwear */}
            {config.hairStyle === 'executive_part' && (
              <group>
                <mesh position={[0, 0.055, -0.01]} castShadow>
                  <sphereGeometry args={[0.153, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.75} />
                </mesh>
                <mesh position={[0.03, 0.115, 0.045]} rotation={[0.15, 0, -0.25]} castShadow>
                  <boxGeometry args={[0.16, 0.06, 0.14]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.75} />
                </mesh>
              </group>
            )}

            {config.hairStyle === 'cropped_fade' && (
              <mesh position={[0, 0.045, -0.005]} castShadow>
                <sphereGeometry args={[0.152, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
                <meshStandardMaterial color={colors.hair} roughness={0.85} />
              </mesh>
            )}

            {config.hairStyle === 'sleek_bob' && (
              <group>
                <mesh position={[0, 0.05, -0.01]} castShadow>
                  <sphereGeometry args={[0.156, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.55} />
                </mesh>
                <mesh position={[0, -0.05, -0.05]} castShadow>
                  <cylinderGeometry args={[0.155, 0.162, 0.2, 18, 1, false, Math.PI * 0.35, Math.PI * 1.3]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.55} />
                </mesh>
              </group>
            )}

            {config.hairStyle === 'wavy_shoulder' && (
              <group>
                <mesh position={[0, 0.05, -0.01]} castShadow>
                  <sphereGeometry args={[0.158, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.62} />
                </mesh>
                <mesh position={[0, -0.11, -0.055]} castShadow>
                  <cylinderGeometry args={[0.152, 0.178, 0.32, 18, 1, false, Math.PI * 0.38, Math.PI * 1.24]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.62} />
                </mesh>
              </group>
            )}

            {config.hairStyle === 'high_bun' && (
              <group>
                <mesh position={[0, 0.05, -0.005]} castShadow>
                  <sphereGeometry args={[0.152, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.6} />
                </mesh>
                <mesh position={[0, 0.19, -0.055]} castShadow>
                  <sphereGeometry args={[0.072, 14, 14]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.6} />
                </mesh>
              </group>
            )}

            {config.hairStyle === 'hijab_drape' && (
              <group>
                <mesh position={[0, 0.03, -0.025]} castShadow>
                  <sphereGeometry args={[0.165, 22, 18]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.68} />
                </mesh>
                {/* Flowing drape over neck & upper shoulders */}
                <mesh position={[0, -0.14, -0.015]} castShadow>
                  <cylinderGeometry args={[0.135, 0.17, 0.2, 18]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.68} />
                </mesh>
              </group>
            )}

            {config.hairStyle === 'headscarf_tailored' && (
              <group>
                {/* Ghutra / Shemagh Crown */}
                <mesh position={[0, 0.055, -0.015]} castShadow>
                  <sphereGeometry args={[0.162, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.62} />
                </mesh>
                {/* Flowing Side & Back Drape */}
                <mesh position={[0, -0.08, -0.05]} castShadow>
                  <cylinderGeometry args={[0.155, 0.195, 0.34, 18, 1, false, Math.PI * 0.32, Math.PI * 1.36]} />
                  <meshStandardMaterial color={colors.hair} roughness={0.62} />
                </mesh>
                {/* Traditional Black Iqal Ring */}
                <mesh position={[0, 0.128, -0.005]} rotation={[Math.PI / 2 - 0.1, 0, 0]} castShadow>
                  <torusGeometry args={[0.138, 0.021, 10, 28]} />
                  <meshStandardMaterial color="#090D16" roughness={0.55} metalness={0.15} />
                </mesh>
              </group>
            )}

            {/* Face / Head Accessories */}
            {config.accessory === 'glasses_rect' && (
              <group position={[0, 0.018, 0.148]}>
                <mesh position={[0.05, 0, 0]}>
                  <boxGeometry args={[0.068, 0.044, 0.01]} />
                  <meshStandardMaterial color="#CBD5E1" roughness={0.2} metalness={0.75} wireframe />
                </mesh>
                <mesh position={[-0.05, 0, 0]}>
                  <boxGeometry args={[0.068, 0.044, 0.01]} />
                  <meshStandardMaterial color="#CBD5E1" roughness={0.2} metalness={0.75} wireframe />
                </mesh>
                <mesh position={[0, 0.006, 0]}>
                  <boxGeometry args={[0.032, 0.008, 0.008]} />
                  <meshStandardMaterial color="#CBD5E1" metalness={0.8} roughness={0.2} />
                </mesh>
              </group>
            )}

            {config.accessory === 'glasses_round' && (
              <group position={[0, 0.018, 0.15]}>
                <mesh position={[0.048, 0, 0]}>
                  <torusGeometry args={[0.029, 0.0045, 8, 20]} />
                  <meshStandardMaterial color="#FBBF24" metalness={0.85} roughness={0.2} />
                </mesh>
                <mesh position={[-0.048, 0, 0]}>
                  <torusGeometry args={[0.029, 0.0045, 8, 20]} />
                  <meshStandardMaterial color="#FBBF24" metalness={0.85} roughness={0.2} />
                </mesh>
                <mesh position={[0, 0.004, 0]}>
                  <boxGeometry args={[0.038, 0.007, 0.007]} />
                  <meshStandardMaterial color="#FBBF24" metalness={0.85} roughness={0.2} />
                </mesh>
              </group>
            )}

            {config.accessory === 'ar_visor' && (
              <mesh position={[0, 0.02, 0.144]}>
                <boxGeometry args={[0.21, 0.054, 0.045]} />
                <meshStandardMaterial
                  color="#38BDF8"
                  emissive={colors.accent}
                  emissiveIntensity={1.25}
                  transparent
                  opacity={0.78}
                  roughness={0.15}
                  metalness={0.7}
                />
              </mesh>
            )}

            {config.accessory === 'headset' && (
              <group>
                <mesh position={[0, 0.06, 0]} rotation={[0, 0, 0]}>
                  <torusGeometry args={[0.158, 0.012, 8, 24, Math.PI]} />
                  <meshStandardMaterial color="#94A3B8" metalness={0.65} roughness={0.3} />
                </mesh>
                <mesh position={[0.155, 0.0, 0]}>
                  <cylinderGeometry args={[0.034, 0.034, 0.03, 12]} />
                  <meshStandardMaterial color={colors.accent} roughness={0.35} metalness={0.3} />
                </mesh>
                <mesh position={[-0.155, 0.0, 0]}>
                  <cylinderGeometry args={[0.034, 0.034, 0.03, 12]} />
                  <meshStandardMaterial color={colors.accent} roughness={0.35} metalness={0.3} />
                </mesh>
                <mesh position={[-0.11, -0.05, 0.09]} rotation={[0.4, 0.7, 0]}>
                  <boxGeometry args={[0.01, 0.01, 0.14]} />
                  <meshStandardMaterial color="#CBD5E1" metalness={0.6} roughness={0.3} />
                </mesh>
              </group>
            )}
          </group>
        </group>
      </group>

      {/* Semantic Name, Job Title & Presence Tag (React 19 safe CanvasTexture Sprite) */}
      {showLabel && label && dict && (
        <AvatarLabelSprite
          label={label}
          presenceText={dict.presence[label.presence]}
          isSelected={isSelected}
          onClick={onClick}
        />
      )}
    </group>
  );
}
