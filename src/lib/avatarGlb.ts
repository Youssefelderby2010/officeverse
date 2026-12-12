import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AvatarConfig } from '../types';

/**
 * Constructs a lightweight, optimized Three.js Group matching AvatarConfig
 * suitable for binary .glb export via GLTFExporter.
 */
export function buildStandaloneAvatarGroup(config: AvatarConfig): THREE.Group {
  const root = new THREE.Group();
  root.name = 'OfficeverseAvatar';

  const isMasc = config.genderPresentation === 'masculine';
  const isFem = config.genderPresentation === 'feminine';
  const chestW = isMasc ? 0.38 : isFem ? 0.31 : 0.35;
  const hipW = isMasc ? 0.33 : isFem ? 0.35 : 0.33;

  const skinMat = new THREE.MeshStandardMaterial({ color: config.skinTone, roughness: 0.58 });
  const primaryMat = new THREE.MeshStandardMaterial({ color: config.outfitPrimary, roughness: 0.55, metalness: 0.08 });
  const secondaryMat = new THREE.MeshStandardMaterial({ color: config.outfitSecondary, roughness: 0.48 });
  const accentMat = new THREE.MeshStandardMaterial({ color: config.accentColor, roughness: 0.35, metalness: 0.25 });
  const hairMat = new THREE.MeshStandardMaterial({ color: config.hairColor, roughness: 0.68 });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: config.outfitStyle === 'formal_thobe' ? config.outfitPrimary : '#0F172A',
    roughness: 0.68,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.35, metalness: 0.2 });

  const hips = new THREE.Group();
  hips.position.y = 0.88;
  root.add(hips);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(hipW, 0.14, 0.2), pantsMat);
  pelvis.position.y = 0.03;
  hips.add(pelvis);

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.55, 6, 10), pantsMat);
    leg.position.set(side * 0.095, -0.39, 0);
    hips.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.22), shoeMat);
    shoe.position.set(side * 0.095, -0.825, 0.04);
    hips.add(shoe);
  }

  const torso = new THREE.Mesh(new THREE.BoxGeometry(chestW, 0.44, 0.22), primaryMat);
  torso.position.y = 0.3;
  hips.add(torso);

  if (config.outfitStyle === 'formal_thobe') {
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.56, 16), primaryMat);
    robe.position.y = -0.06;
    hips.add(robe);
  } else {
    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.24, 0.025), secondaryMat);
    shirt.position.set(0, 0.39, 0.105);
    hips.add(shirt);
  }

  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.02), accentMat);
  tie.position.set(0, 0.34, 0.118);
  hips.add(tie);

  const shoulderOffset = chestW / 2 + 0.055;
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.38, 6, 10), primaryMat);
    arm.position.set(side * shoulderOffset, 0.26, 0);
    hips.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), skinMat);
    hand.position.set(side * shoulderOffset, 0.02, 0);
    hips.add(hand);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.1, 12), skinMat);
  neck.position.y = 0.55;
  hips.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 20), skinMat);
  head.position.y = 0.7;
  hips.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(0, 0.74, -0.008);
  hips.add(hair);

  if (config.hairStyle === 'headscarf_tailored') {
    const iqal = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.02, 8, 24), shoeMat);
    iqal.position.set(0, 0.82, -0.005);
    iqal.rotation.x = Math.PI / 2 - 0.1;
    hips.add(iqal);
  }

  if (config.accessory !== 'none') {
    const acc = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.04, 0.02), accentMat);
    acc.position.set(0, 0.71, 0.145);
    hips.add(acc);
  }

  return root;
}

export async function exportAvatarAsGlb(config: AvatarConfig, fileName = 'officeverse-avatar.glb'): Promise<void> {
  const group = buildStandaloneAvatarGroup(config);
  const exporter = new GLTFExporter();

  const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      group,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const enc = new TextEncoder().encode(JSON.stringify(result));
          resolve(enc.buffer);
        }
      },
      (err) => reject(err),
      { binary: true }
    );
  });

  // Dispose temporary geometries & materials after serialization
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });

  const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let cachedPedestalGlbPromise: Promise<THREE.Group> | null = null;

/**
 * Generates an in-memory binary GLB pedestal asset via GLTFExporter and parses it via GLTFLoader,
 * delivering lightweight, zero-404 GLB model rendering in the Avatar Studio & Inspection modals.
 */
export function loadStudioPedestalGlb(): Promise<THREE.Group> {
  if (cachedPedestalGlbPromise) return cachedPedestalGlbPromise;

  cachedPedestalGlbPromise = (async () => {
    const source = new THREE.Group();
    source.name = 'StudioPedestal';

    const baseGeo = new THREE.CylinderGeometry(0.95, 1.08, 0.12, 36);
    const baseMat = new THREE.MeshStandardMaterial({ color: '#0B132B', roughness: 0.38, metalness: 0.65 });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.06;
    source.add(baseMesh);

    const rimGeo = new THREE.TorusGeometry(0.96, 0.018, 10, 48);
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#7C3AED',
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.8,
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = 0.002;
    source.add(rimMesh);

    const exporter = new GLTFExporter();
    const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        source,
        (res) => resolve(res as ArrayBuffer),
        (err) => reject(err),
        { binary: true }
      );
    });

    baseGeo.dispose();
    baseMat.dispose();
    rimGeo.dispose();
    rimMat.dispose();

    const loader = new GLTFLoader();
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(glbBuffer, '', (parsed) => resolve(parsed), reject);
    });

    gltf.scene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.receiveShadow = true;
      }
    });
    return gltf.scene;
  })();

  return cachedPedestalGlbPromise;
}
