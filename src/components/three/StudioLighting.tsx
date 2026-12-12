import React, { useEffect, useMemo } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';

/**
 * Self-contained Three.js Studio Lighting & Procedural Environment
 * using Drei Lightformers (zero external HDR network fetches).
 */
export function StudioEnvironmentRig({ isSoftwareGl }: { isSoftwareGl: boolean }) {
  return (
    <>
      <ambientLight intensity={0.42} color="#CBD5E1" />
      <directionalLight
        position={[4, 6.5, 4.5]}
        intensity={1.7}
        color="#FFFFFF"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-4, 3, -3.5]} intensity={0.95} color="#7C3AED" />
      <directionalLight position={[0, 2.5, -5]} intensity={0.75} color="#38BDF8" />
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.9}
          color="#FFFFFF"
          position={[4, 5, 4]}
          scale={[6, 4, 1]}
          target={[0, 1, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.3}
          color="#8B5CF6"
          position={[-5, 3, -2]}
          scale={[5, 4, 1]}
          target={[0, 1, 0]}
        />
        <Lightformer
          form="ring"
          intensity={1.1}
          color="#38BDF8"
          position={[0, 6, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[6, 6, 1]}
        />
      </Environment>
    </>
  );
}

/**
 * Generates an sRGB CanvasTexture floor grid for the futuristic dark-navy office hall.
 */
export function useOfficeFloorTexture() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#081024';
      ctx.fillRect(0, 0, 512, 512);

      // Subtle architectural tile grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 512; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }

      // Fine inner hairline
      ctx.strokeStyle = 'rgba(124, 58, 237, 0.08)';
      ctx.lineWidth = 1;
      for (let i = 32; i < 512; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 10);
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return texture;
}
