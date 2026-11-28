import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { loadThreeMfMapFast } from './threeMfFastLoader';
import type { CustomMapFormat, CustomMapInfo, CustomMapTransform } from './types';

export interface LoadedCustomMapHandle {
  rootGroup: THREE.Group;
  rawContentGroup: THREE.Group;
  rawBox: THREE.Box3;
  info: CustomMapInfo;
  sampler: (x: number, z: number) => number;
  applyTransform: (next: CustomMapTransform) => {
    info: CustomMapInfo;
    sampler: (x: number, z: number) => number;
  };
  dispose: () => void;
}

const DRACO_DECODER_URL = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

function getFileExtension(name: string): string {
  const clean = name.split('?')[0].split('#')[0];
  const idx = clean.lastIndexOf('.');
  return idx >= 0 ? clean.slice(idx + 1).toLowerCase() : '';
}

function getBaseName(path: string): string {
  const normalized = path.replace(/\\/g, '/').split('?')[0].split('#')[0];
  const idx = normalized.lastIndexOf('/');
  return (idx >= 0 ? normalized.slice(idx + 1) : normalized).toLowerCase();
}

function normalizeUrlLookupKey(url: string): string {
  return decodeURIComponent(url)
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .split('?')[0]
    .split('#')[0]
    .toLowerCase();
}

function pickPrimaryModelFile(files: File[]): {
  primaryFile: File;
  format: CustomMapFormat;
  mtlFile?: File;
} {
  const priority: Array<{ ext: string; format: CustomMapFormat }> = [
    { ext: 'glb', format: 'GLB' },
    { ext: 'gltf', format: 'GLTF' },
    { ext: 'fbx', format: 'FBX' },
    { ext: '3mf', format: '3MF' },
    { ext: 'obj', format: 'OBJ' },
  ];

  for (const p of priority) {
    const found = files.find((f) => getFileExtension(f.name) === p.ext);
    if (found) {
      const mtlFile =
        p.ext === 'obj' ? files.find((f) => getFileExtension(f.name) === 'mtl') : undefined;
      return { primaryFile: found, format: p.format, mtlFile };
    }
  }

  throw new Error(
    'Không tìm thấy tệp bản đồ 3D hợp lệ. Vui lòng chọn tệp .GLB, .GLTF, .OBJ, .FBX hoặc .3MF.'
  );
}

function prepareLoadedMeshes(
  root: THREE.Object3D,
  isSoftwareGl: boolean
): { meshCount: number; triangleCount: number } {
  let meshCount = 0;
  let triangleCount = 0;
  const meshes: THREE.Mesh[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    meshCount += 1;
    meshes.push(obj);

    const geo = obj.geometry;
    if (geo) {
      if (geo.index) {
        triangleCount += Math.round(geo.index.count / 3);
      } else if (geo.attributes.position) {
        triangleCount += Math.round(geo.attributes.position.count / 3);
      }
      if (!geo.attributes.normal) {
        geo.computeVertexNormals();
      }
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (!geo.boundingSphere) geo.computeBoundingSphere();
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i];
      if (!mat) continue;
      if ('map' in mat && mat.map && mat.map instanceof THREE.Texture) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.needsUpdate = true;
      }
      if ('emissiveMap' in mat && mat.emissiveMap && mat.emissiveMap instanceof THREE.Texture) {
        mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
        mat.emissiveMap.needsUpdate = true;
      }
    }
  });

  if (meshCount === 0) {
    throw new Error('Mô hình 3D không chứa lưới bề mặt (Mesh) nào.');
  }

  // Disable expensive shadow map re-renders on high-poly 3MF / CAD maps
  const allowCastShadow = !isSoftwareGl && triangleCount <= 150000;
  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i];
    mesh.castShadow = allowCastShadow;
    mesh.receiveShadow = !isSoftwareGl && triangleCount <= 350000;
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
  }

  return { meshCount, triangleCount };
}

/**
 * Fast O(triangles) triangle-to-grid heightfield rasterizer in rawContentGroup local space.
 * Avoids O(gridRes^2 * triangles) raycaster freezes on heavy .3MF / CAD models and allows
 * instant O(1) Scale / Yaw / Y-offset adjustments with zero re-baking.
 */
function bakeRawHeightfield(
  rawContentGroup: THREE.Group,
  triangleCount: number
): {
  rawSampler: (lx: number, lz: number) => number;
  rawBounds: THREE.Box3;
} {
  rawContentGroup.updateMatrixWorld(true);
  const rawBounds = new THREE.Box3().setFromObject(rawContentGroup);

  if (rawBounds.isEmpty()) {
    return {
      rawSampler: () => 0,
      rawBounds: new THREE.Box3(
        new THREE.Vector3(-1000, 0, -1000),
        new THREE.Vector3(1000, 10, 1000)
      ),
    };
  }

  const gridRes = triangleCount > 350000 ? 112 : triangleCount > 120000 ? 144 : 184;
  const heights = new Float32Array(gridRes * gridRes);
  heights.fill(-Infinity);

  const minX = rawBounds.min.x;
  const maxX = rawBounds.max.x;
  const minZ = rawBounds.min.z;
  const maxZ = rawBounds.max.z;
  const spanX = Math.max(1e-4, maxX - minX);
  const spanZ = Math.max(1e-4, maxZ - minZ);
  const floorFallbackY = rawBounds.min.y;
  const maxIdx = gridRes - 1;
  const invSpanX = maxIdx / spanX;
  const invSpanZ = maxIdx / spanZ;
  const cellStepX = spanX / maxIdx;
  const cellStepZ = spanZ / maxIdx;

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();

  rawContentGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    const geo = obj.geometry;
    if (!geo || !geo.attributes.position) return;

    const posAttr = geo.attributes.position;
    const index = geo.index;
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);
    const matWorld = obj.matrixWorld;

    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      v0.fromBufferAttribute(posAttr, i0).applyMatrix4(matWorld);
      v1.fromBufferAttribute(posAttr, i1).applyMatrix4(matWorld);
      v2.fromBufferAttribute(posAttr, i2).applyMatrix4(matWorld);

      const x0 = v0.x;
      const y0 = v0.y;
      const z0 = v0.z;
      const x1 = v1.x;
      const y1 = v1.y;
      const z1 = v1.z;
      const x2 = v2.x;
      const y2 = v2.y;
      const z2 = v2.z;

      const denom = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
      if (Math.abs(denom) < 1e-10) continue;
      const invDenom = 1 / denom;

      const tMinX = x0 < x1 ? (x0 < x2 ? x0 : x2) : (x1 < x2 ? x1 : x2);
      const tMaxX = x0 > x1 ? (x0 > x2 ? x0 : x2) : (x1 > x2 ? x1 : x2);
      const tMinZ = z0 < z1 ? (z0 < z2 ? z0 : z2) : (z1 < z2 ? z1 : z2);
      const tMaxZ = z0 > z1 ? (z0 > z2 ? z0 : z2) : (z1 > z2 ? z1 : z2);

      const ixStart = Math.max(0, Math.ceil((tMinX - minX) * invSpanX));
      const ixEnd = Math.min(maxIdx, Math.floor((tMaxX - minX) * invSpanX));
      if (ixStart > ixEnd) continue;

      const izStart = Math.max(0, Math.ceil((tMinZ - minZ) * invSpanZ));
      const izEnd = Math.min(maxIdx, Math.floor((tMaxZ - minZ) * invSpanZ));
      if (izStart > izEnd) continue;

      const dz12 = z1 - z2;
      const dx21 = x2 - x1;
      const dz20 = z2 - z0;
      const dx02 = x0 - x2;

      for (let iz = izStart; iz <= izEnd; iz++) {
        const wz = minZ + iz * cellStepZ;
        const dz = wz - z2;
        const rowOffset = iz * gridRes;

        for (let ix = ixStart; ix <= ixEnd; ix++) {
          const wx = minX + ix * cellStepX;
          const dx = wx - x2;

          const w0 = (dz12 * dx + dx21 * dz) * invDenom;
          if (w0 < -1e-4) continue;
          const w1 = (dz20 * dx + dx02 * dz) * invDenom;
          if (w1 < -1e-4) continue;
          const w2 = 1 - w0 - w1;
          if (w2 < -1e-4) continue;

          const hitY = w0 * y0 + w1 * y1 + w2 * y2;
          const cell = rowOffset + ix;
          if (hitY > heights[cell]) {
            heights[cell] = hitY;
          }
        }
      }
    }
  });

  for (let i = 0; i < heights.length; i++) {
    if (heights[i] === -Infinity) {
      heights[i] = floorFallbackY;
    }
  }

  // Zero-GC O(1) bilinear terrain sampler in raw local coordinates
  const rawSampler = (lx: number, lz: number): number => {
    if (lx < minX || lx > maxX || lz < minZ || lz > maxZ) {
      return floorFallbackY;
    }
    const gx = Math.max(0, Math.min(maxIdx - 0.0001, (lx - minX) * invSpanX));
    const gz = Math.max(0, Math.min(maxIdx - 0.0001, (lz - minZ) * invSpanZ));
    const ix = gx | 0;
    const iz = gz | 0;
    const fx = gx - ix;
    const fz = gz - iz;

    const row0 = iz * gridRes;
    const row1 = (iz + 1) * gridRes;
    const h00 = heights[row0 + ix];
    const h10 = heights[row0 + ix + 1];
    const h01 = heights[row1 + ix];
    const h11 = heights[row1 + ix + 1];

    const h0 = h00 + (h10 - h00) * fx;
    const h1 = h01 + (h11 - h01) * fx;
    return h0 + (h1 - h0) * fz;
  };

  return {
    rawSampler,
    rawBounds,
  };
}

export function disposeObject3DResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.geometry?.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i];
      if (!mat) continue;
      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture) {
          value.dispose();
        }
      }
      mat.dispose();
    }
  });
}

export async function loadCustomMapFromFiles(
  fileList: FileList | File[],
  isSoftwareGl: boolean
): Promise<LoadedCustomMapHandle> {
  const files = Array.from(fileList);
  if (files.length === 0) {
    throw new Error('Chưa có tệp nào được chọn.');
  }

  const { primaryFile, format, mtlFile } = pickPrimaryModelFile(files);

  const blobUrls: string[] = [];
  const exactLookup = new Map<string, string>();
  const baseLookup = new Map<string, string>();

  for (const file of files) {
    const url = URL.createObjectURL(file);
    blobUrls.push(url);

    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
    if (rel) {
      exactLookup.set(normalizeUrlLookupKey(rel), url);
    }
    exactLookup.set(normalizeUrlLookupKey(file.name), url);
    baseLookup.set(getBaseName(file.name), url);
  }

  const revokeAllBlobUrls = () => {
    for (const url of blobUrls) {
      URL.revokeObjectURL(url);
    }
    blobUrls.length = 0;
  };

  try {
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((requestedUrl) => {
      if (requestedUrl.startsWith('blob:') || requestedUrl.startsWith('data:')) {
        return requestedUrl;
      }
      const norm = normalizeUrlLookupKey(requestedUrl);
      if (exactLookup.has(norm)) {
        return exactLookup.get(norm)!;
      }
      const base = getBaseName(requestedUrl);
      if (baseLookup.has(base)) {
        return baseLookup.get(base)!;
      }
      return requestedUrl;
    });

    const primaryUrl = exactLookup.get(normalizeUrlLookupKey(primaryFile.name))!;
    let loadedRoot: THREE.Object3D;

    if (format === 'GLB' || format === 'GLTF') {
      const dracoLoader = new DRACOLoader(manager);
      dracoLoader.setDecoderPath(DRACO_DECODER_URL);
      const gltfLoader = new GLTFLoader(manager);
      gltfLoader.setDRACOLoader(dracoLoader);
      try {
        const gltf = await gltfLoader.loadAsync(primaryUrl);
        loadedRoot = gltf.scene || gltf.scenes[0];
      } finally {
        dracoLoader.dispose();
      }
    } else if (format === 'FBX') {
      const fbxLoader = new FBXLoader(manager);
      loadedRoot = await fbxLoader.loadAsync(primaryUrl);
    } else if (format === '3MF') {
      const buffer = await primaryFile.arrayBuffer();
      loadedRoot = await loadThreeMfMapFast(buffer, manager);
    } else {
      const objLoader = new OBJLoader(manager);
      if (mtlFile) {
        const mtlLoader = new MTLLoader(manager);
        const mtlUrl = exactLookup.get(normalizeUrlLookupKey(mtlFile.name))!;
        const materials = await mtlLoader.loadAsync(mtlUrl);
        materials.preload();
        objLoader.setMaterials(materials);
      }
      loadedRoot = await objLoader.loadAsync(primaryUrl);
    }

    if (!loadedRoot) {
      throw new Error('Không thể dựng cảnh 3D từ tệp đã chọn.');
    }

    const { meshCount, triangleCount } = prepareLoadedMeshes(loadedRoot, isSoftwareGl);

    // Wrap in rawContentGroup centered at X=0, Z=0 with bottom resting on Y=0
    const rawContentGroup = new THREE.Group();
    rawContentGroup.add(loadedRoot);
    rawContentGroup.updateMatrixWorld(true);

    const initialBox = new THREE.Box3().setFromObject(rawContentGroup);
    const initialCenter = new THREE.Vector3();
    const initialSize = new THREE.Vector3();
    initialBox.getCenter(initialCenter);
    initialBox.getSize(initialSize);

    loadedRoot.position.x -= initialCenter.x;
    loadedRoot.position.z -= initialCenter.z;
    loadedRoot.position.y -= initialBox.min.y;
    rawContentGroup.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(rawContentGroup);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    const maxHorizSpan = Math.max(rawSize.x, rawSize.z);
    let initialScale = 1;
    let autoNormalized = false;
    if (maxHorizSpan < 180) {
      initialScale = Number((3000 / Math.max(0.05, maxHorizSpan)).toFixed(2));
      autoNormalized = true;
    } else if (maxHorizSpan > 32000) {
      initialScale = Number((4500 / maxHorizSpan).toFixed(4));
      autoNormalized = true;
    }

    const rootGroup = new THREE.Group();
    rootGroup.name = `CustomMap3D_${primaryFile.name}`;
    rootGroup.add(rawContentGroup);

    // Bake heightfield once in raw local space for instant Scale/Yaw/Y-offset transforms
    const { rawSampler } = bakeRawHeightfield(rawContentGroup, triangleCount);

    const buildInfoAndSampler = (
      transform: CustomMapTransform
    ): { info: CustomMapInfo; sampler: (x: number, z: number) => number } => {
      const s = transform.scale;
      const yawRad = THREE.MathUtils.degToRad(transform.yawDeg);
      const yOff = transform.yOffsetM;

      rootGroup.scale.setScalar(s);
      rootGroup.rotation.set(0, yawRad, 0);
      rootGroup.position.set(0, yOff, 0);
      rootGroup.updateMatrixWorld(true);

      const cosY = Math.cos(yawRad);
      const sinY = Math.sin(yawRad);
      const invS = 1 / Math.max(1e-5, s);

      // Zero-GC O(1) inverse-transformed sampler
      const sampler = (wx: number, wz: number): number => {
        const lx = (wx * cosY - wz * sinY) * invS;
        const lz = (wx * sinY + wz * cosY) * invS;
        return rawSampler(lx, lz) * s + yOff;
      };

      const rotated90 = transform.yawDeg === 90 || transform.yawDeg === 270;
      const widthM = (rotated90 ? rawSize.z : rawSize.x) * s;
      const depthM = (rotated90 ? rawSize.x : rawSize.z) * s;
      const minY = rawBox.min.y * s + yOff;
      const maxY = rawBox.max.y * s + yOff;
      const halfExtentM = Math.max(1500, Math.max(widthM, depthM) * 0.55 + 450);

      let spawnY = sampler(0, 0);
      for (let oz = -120; oz <= 120; oz += 40) {
        for (let ox = -120; ox <= 120; ox += 40) {
          const h = sampler(ox, oz);
          if (h > spawnY) spawnY = h;
        }
      }

      const info: CustomMapInfo = {
        name: primaryFile.name,
        format,
        fileCount: files.length,
        meshCount,
        triangleCount,
        rawWidthM: rawSize.x,
        rawDepthM: rawSize.z,
        rawHeightM: rawSize.y,
        widthM,
        depthM,
        minY,
        maxY,
        halfExtentM,
        spawnX: 0,
        spawnY,
        spawnZ: 0,
        autoNormalized,
        transform: { ...transform },
      };

      return { info, sampler };
    };

    const initialTransform: CustomMapTransform = {
      scale: initialScale,
      yawDeg: 0,
      yOffsetM: 0,
    };

    const initialBuilt = buildInfoAndSampler(initialTransform);

    return {
      rootGroup,
      rawContentGroup,
      rawBox,
      info: initialBuilt.info,
      sampler: initialBuilt.sampler,
      applyTransform: (nextTransform: CustomMapTransform) => {
        const res = buildInfoAndSampler(nextTransform);
        return res;
      },
      dispose: () => {
        disposeObject3DResources(rootGroup);
        revokeAllBlobUrls();
      },
    };
  } catch (err) {
    revokeAllBlobUrls();
    throw err;
  }
}

/**
 * Nạp bản đồ 3D được đóng gói sẵn trong dự án (thư mục public) qua URL.
 */
export async function loadCustomMapFromUrl(
  url: string,
  fileName: string,
  isSoftwareGl: boolean
): Promise<LoadedCustomMapHandle> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Không tải được bản đồ mặc định (${res.status}): ${url}`);
  }
  const blob = await res.blob();
  const file = new File([blob], fileName, { type: 'model/gltf-binary' });
  return loadCustomMapFromFiles([file], isSoftwareGl);
}
