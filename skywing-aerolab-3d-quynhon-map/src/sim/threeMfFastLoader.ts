import * as THREE from 'three';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import { strFromU8, unzip, unzipSync } from 'three/addons/libs/fflate.module.js';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DEFAULT_COLOR_HEX = 0xcbd5e1;
const TARGET_MAX_TRIANGLES = 180000;
const TEXTURE_FALLBACK_MAX_MODEL_BYTES = 18 * 1024 * 1024;

interface ParsedMeshSegment {
  colorHex: number;
  geometry: THREE.BufferGeometry;
}

interface ParsedComponentRef {
  path?: string;
  objectId: string;
  transform?: THREE.Matrix4;
}

interface ParsedObjectDef {
  id: string;
  name: string;
  pid?: string;
  pindex?: number;
  segments: ParsedMeshSegment[];
  components: ParsedComponentRef[];
}

interface ParsedBuildItem {
  path?: string;
  objectId: string;
  transform?: THREE.Matrix4;
}

interface ParsedModelPart {
  partPath: string;
  unitScale: number;
  palettes: Map<string, number[]>;
  objects: Map<string, ParsedObjectDef>;
  buildItems: ParsedBuildItem[];
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function normalizeZipPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
}

function unzipBufferAsync(buffer: ArrayBuffer): Promise<Record<string, Uint8Array>> {
  const bytes = new Uint8Array(buffer);
  return new Promise((resolve, reject) => {
    try {
      unzip(bytes, (err, files) => {
        if (err) {
          try {
            resolve(unzipSync(bytes));
          } catch (syncErr) {
            reject(syncErr);
          }
          return;
        }
        resolve(files);
      });
    } catch {
      try {
        resolve(unzipSync(bytes));
      } catch (syncErr) {
        reject(syncErr);
      }
    }
  });
}

function parseHexColor(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('#') || trimmed.length < 7) return null;
  const rgbHex = trimmed.slice(1, 7);
  const parsed = Number.parseInt(rgbHex, 16);
  return Number.isFinite(parsed) ? parsed : null;
}

function getUnitScaleToMeters(unitAttr: string | null): number {
  switch ((unitAttr ?? 'millimeter').toLowerCase()) {
    case 'micron':
      return 1e-6;
    case 'millimeter':
      return 0.001;
    case 'centimeter':
      return 0.01;
    case 'meter':
      return 1;
    case 'inch':
      return 0.0254;
    case 'foot':
      return 0.3048;
    default:
      return 0.001;
  }
}

function parseTransformString(raw: string | null): THREE.Matrix4 | undefined {
  if (!raw) return undefined;
  const parts = raw.trim().split(/\s+/);
  if (parts.length < 12) return undefined;
  const t: number[] = new Array(12);
  for (let i = 0; i < 12; i++) {
    const v = Number(parts[i]);
    if (!Number.isFinite(v)) return undefined;
    t[i] = v;
  }
  const m = new THREE.Matrix4();
  m.set(
    t[0], t[3], t[6], t[9],
    t[1], t[4], t[7], t[10],
    t[2], t[5], t[8], t[11],
    0, 0, 0, 1
  );
  return m;
}

/**
 * Reads an XML attribute value inside [tagStart, tagEnd] without allocating RegExp objects.
 */
function readAttr(xml: string, tagStart: number, tagEnd: number, attrName: string): string | null {
  let searchFrom = tagStart;
  const needle = `${attrName}=`;
  const needleLen = needle.length;

  while (searchFrom < tagEnd) {
    const idx = xml.indexOf(needle, searchFrom);
    if (idx === -1 || idx >= tagEnd) return null;

    const prevCode = idx > tagStart ? xml.charCodeAt(idx - 1) : 32;
    // Match exact attribute name or namespaced prefix like p:path
    if (prevCode <= 32 || prevCode === 58) {
      const quotePos = idx + needleLen;
      const quoteChar = xml.charAt(quotePos);
      if (quoteChar === '"' || quoteChar === "'") {
        const closeQuote = xml.indexOf(quoteChar, quotePos + 1);
        if (closeQuote !== -1 && closeQuote <= tagEnd) {
          return xml.slice(quotePos + 1, closeQuote);
        }
      }
    }
    searchFrom = idx + needleLen;
  }
  return null;
}

function parseColorPalettes(xml: string, resStart: number, resEnd: number): Map<string, number[]> {
  const palettes = new Map<string, number[]>();

  const scanGroup = (openTag: string, closeTag: string, itemTagA: string, itemTagB: string) => {
    let cursor = resStart;
    while (cursor < resEnd) {
      const start = xml.indexOf(openTag, cursor);
      if (start === -1 || start >= resEnd) break;
      const tagEnd = xml.indexOf('>', start);
      if (tagEnd === -1 || tagEnd >= resEnd) break;

      const id = readAttr(xml, start, tagEnd, 'id');
      const endBlock = xml.indexOf(closeTag, tagEnd);
      const blockLimit = endBlock !== -1 && endBlock < resEnd ? endBlock : resEnd;

      if (id) {
        const colors: number[] = [];
        let itemCursor = tagEnd + 1;
        while (itemCursor < blockLimit) {
          const idxA = xml.indexOf(itemTagA, itemCursor);
          const idxB = itemTagB ? xml.indexOf(itemTagB, itemCursor) : -1;
          let itemStart = -1;
          if (idxA !== -1 && idxA < blockLimit && (idxB === -1 || idxA <= idxB)) {
            itemStart = idxA;
          } else if (idxB !== -1 && idxB < blockLimit) {
            itemStart = idxB;
          }
          if (itemStart === -1) break;

          const itemEnd = xml.indexOf('>', itemStart);
          if (itemEnd === -1 || itemEnd > blockLimit) break;

          const hex =
            parseHexColor(readAttr(xml, itemStart, itemEnd, 'displaycolor')) ??
            parseHexColor(readAttr(xml, itemStart, itemEnd, 'color')) ??
            DEFAULT_COLOR_HEX;
          colors.push(hex);
          itemCursor = itemEnd + 1;
        }
        if (colors.length > 0) {
          palettes.set(id, colors);
        }
      }
      cursor = blockLimit + closeTag.length;
    }
  };

  scanGroup('<basematerials', '</basematerials>', '<base', '<m');
  scanGroup('<colorgroup', '</colorgroup>', '<color', '');
  return palettes;
}

async function parseMeshBlock(
  xml: string,
  meshStart: number,
  meshEnd: number,
  palettes: Map<string, number[]>,
  defaultPid: string | undefined,
  defaultPindex: number | undefined
): Promise<ParsedMeshSegment[]> {
  const vStart = xml.indexOf('<vertices', meshStart);
  const vEnd = vStart !== -1 ? xml.indexOf('</vertices>', vStart) : -1;
  const tStart = xml.indexOf('<triangles', meshStart);
  const tEnd = tStart !== -1 ? xml.indexOf('</triangles>', tStart) : -1;

  if (vStart === -1 || vEnd === -1 || vEnd > meshEnd || tStart === -1 || tEnd === -1 || tEnd > meshEnd) {
    return [];
  }

  let vCap = 16384;
  let vertices = new Float32Array(vCap * 3);
  let vCount = 0;

  let cursor = xml.indexOf('>', vStart) + 1;
  let iter = 0;
  while (cursor < vEnd) {
    const tagStart = xml.indexOf('<vertex', cursor);
    if (tagStart === -1 || tagStart >= vEnd) break;
    const tagEnd = xml.indexOf('>', tagStart);
    if (tagEnd === -1 || tagEnd > vEnd) break;

    const x = Number(readAttr(xml, tagStart, tagEnd, 'x') ?? 0);
    const y = Number(readAttr(xml, tagStart, tagEnd, 'y') ?? 0);
    const z = Number(readAttr(xml, tagStart, tagEnd, 'z') ?? 0);

    if (vCount >= vCap) {
      vCap *= 2;
      const next = new Float32Array(vCap * 3);
      next.set(vertices);
      vertices = next;
    }

    const base = vCount * 3;
    vertices[base] = Number.isFinite(x) ? x : 0;
    vertices[base + 1] = Number.isFinite(y) ? y : 0;
    vertices[base + 2] = Number.isFinite(z) ? z : 0;
    vCount += 1;

    cursor = tagEnd + 1;
    iter += 1;
    if ((iter & 0x3ffff) === 0) {
      await yieldToMain();
    }
  }

  if (vCount === 0) return [];
  const finalPositions = vertices.subarray(0, vCount * 3);

  const defaultPaletteColor =
    (defaultPid && defaultPindex !== undefined ? palettes.get(defaultPid)?.[defaultPindex] : undefined) ??
    DEFAULT_COLOR_HEX;

  // Bucket triangle indices by colorHex so each material color produces one clean indexed BufferGeometry
  const colorBuckets = new Map<number, { indices: Uint32Array; count: number; cap: number }>();

  const pushTriToBucket = (colorHex: number, i0: number, i1: number, i2: number) => {
    let bucket = colorBuckets.get(colorHex);
    if (!bucket) {
      const cap = 8192;
      bucket = { indices: new Uint32Array(cap * 3), count: 0, cap };
      colorBuckets.set(colorHex, bucket);
    }
    if (bucket.count >= bucket.cap) {
      bucket.cap *= 2;
      const next = new Uint32Array(bucket.cap * 3);
      next.set(bucket.indices);
      bucket.indices = next;
    }
    const base = bucket.count * 3;
    bucket.indices[base] = i0;
    bucket.indices[base + 1] = i1;
    bucket.indices[base + 2] = i2;
    bucket.count += 1;
  };

  cursor = xml.indexOf('>', tStart) + 1;
  iter = 0;
  while (cursor < tEnd) {
    const tagStart = xml.indexOf('<triangle', cursor);
    if (tagStart === -1 || tagStart >= tEnd) break;
    const tagEnd = xml.indexOf('>', tagStart);
    if (tagEnd === -1 || tagEnd > tEnd) break;

    const i0 = Number.parseInt(readAttr(xml, tagStart, tagEnd, 'v1') ?? '-1', 10);
    const i1 = Number.parseInt(readAttr(xml, tagStart, tagEnd, 'v2') ?? '-1', 10);
    const i2 = Number.parseInt(readAttr(xml, tagStart, tagEnd, 'v3') ?? '-1', 10);

    if (i0 >= 0 && i1 >= 0 && i2 >= 0 && i0 < vCount && i1 < vCount && i2 < vCount) {
      const triPid = readAttr(xml, tagStart, tagEnd, 'pid') ?? defaultPid;
      const triP1Raw = readAttr(xml, tagStart, tagEnd, 'p1');
      const triPIdx = triP1Raw !== null ? Number.parseInt(triP1Raw, 10) : defaultPindex;
      const triColor =
        (triPid && triPIdx !== undefined && Number.isFinite(triPIdx)
          ? palettes.get(triPid)?.[triPIdx]
          : undefined) ?? defaultPaletteColor;
      pushTriToBucket(triColor, i0, i1, i2);
    }

    cursor = tagEnd + 1;
    iter += 1;
    if ((iter & 0x3ffff) === 0) {
      await yieldToMain();
    }
  }

  const segments: ParsedMeshSegment[] = [];
  if (colorBuckets.size === 1) {
    const [onlyColor, bucket] = Array.from(colorBuckets.entries())[0];
    if (bucket.count > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(finalPositions), 3));
      geo.setIndex(new THREE.BufferAttribute(bucket.indices.slice(0, bucket.count * 3), 1));
      segments.push({ colorHex: onlyColor, geometry: geo });
    }
  } else {
    // Remap only vertices referenced by each color bucket so geometries stay compact & valid
    const remap = new Int32Array(vCount);
    for (const [colorHex, bucket] of colorBuckets.entries()) {
      if (bucket.count === 0) continue;
      remap.fill(-1);
      const triIndices = bucket.indices;
      const totalIdx = bucket.count * 3;
      let usedCount = 0;

      for (let i = 0; i < totalIdx; i++) {
        const oldIdx = triIndices[i];
        if (remap[oldIdx] === -1) {
          remap[oldIdx] = usedCount++;
        }
      }

      const subPos = new Float32Array(usedCount * 3);
      const subIdx = new Uint32Array(totalIdx);
      for (let oldIdx = 0; oldIdx < vCount; oldIdx++) {
        const mapped = remap[oldIdx];
        if (mapped !== -1) {
          subPos[mapped * 3] = finalPositions[oldIdx * 3];
          subPos[mapped * 3 + 1] = finalPositions[oldIdx * 3 + 1];
          subPos[mapped * 3 + 2] = finalPositions[oldIdx * 3 + 2];
        }
      }
      for (let i = 0; i < totalIdx; i++) {
        subIdx[i] = remap[triIndices[i]];
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(subPos, 3));
      geo.setIndex(new THREE.BufferAttribute(subIdx, 1));
      segments.push({ colorHex, geometry: geo });
    }
  }

  return segments;
}

async function parseModelPartXml(partPath: string, xml: string): Promise<ParsedModelPart> {
  const modelStart = xml.indexOf('<model');
  const modelTagEnd = modelStart !== -1 ? xml.indexOf('>', modelStart) : -1;
  const unitScale =
    modelStart !== -1 && modelTagEnd !== -1
      ? getUnitScaleToMeters(readAttr(xml, modelStart, modelTagEnd, 'unit'))
      : 0.001;

  const resStart = xml.indexOf('<resources');
  const resEnd = resStart !== -1 ? xml.indexOf('</resources>', resStart) : -1;
  const palettes =
    resStart !== -1 && resEnd !== -1
      ? parseColorPalettes(xml, resStart, resEnd)
      : new Map<string, number[]>();

  const objects = new Map<string, ParsedObjectDef>();

  if (resStart !== -1 && resEnd !== -1) {
    let cursor = resStart;
    while (cursor < resEnd) {
      const objStart = xml.indexOf('<object', cursor);
      if (objStart === -1 || objStart >= resEnd) break;
      const objTagEnd = xml.indexOf('>', objStart);
      if (objTagEnd === -1 || objTagEnd > resEnd) break;

      const isSelfClosing = xml.charCodeAt(objTagEnd - 1) === 47; // '/'
      const objClose = isSelfClosing ? objTagEnd + 1 : xml.indexOf('</object>', objTagEnd);
      const objBlockEnd = objClose !== -1 && objClose <= resEnd ? objClose : resEnd;

      const id = readAttr(xml, objStart, objTagEnd, 'id');
      if (id) {
        const name = readAttr(xml, objStart, objTagEnd, 'name') ?? `object_${id}`;
        const pid = readAttr(xml, objStart, objTagEnd, 'pid') ?? undefined;
        const pindexRaw = readAttr(xml, objStart, objTagEnd, 'pindex');
        const pindex = pindexRaw !== null ? Number.parseInt(pindexRaw, 10) : undefined;

        let segments: ParsedMeshSegment[] = [];
        const components: ParsedComponentRef[] = [];

        if (!isSelfClosing) {
          const meshStart = xml.indexOf('<mesh', objTagEnd);
          const meshEnd = meshStart !== -1 ? xml.indexOf('</mesh>', meshStart) : -1;
          if (meshStart !== -1 && meshEnd !== -1 && meshEnd < objBlockEnd) {
            segments = await parseMeshBlock(xml, meshStart, meshEnd, palettes, pid, pindex);
          }

          const compsStart = xml.indexOf('<components', objTagEnd);
          const compsEnd = compsStart !== -1 ? xml.indexOf('</components>', compsStart) : -1;
          if (compsStart !== -1 && compsEnd !== -1 && compsEnd < objBlockEnd) {
            let cCursor = compsStart;
            while (cCursor < compsEnd) {
              const compStart = xml.indexOf('<component', cCursor);
              if (compStart === -1 || compStart >= compsEnd) break;
              const compEnd = xml.indexOf('>', compStart);
              if (compEnd === -1 || compEnd > compsEnd) break;

              const compObjId = readAttr(xml, compStart, compEnd, 'objectid');
              if (compObjId) {
                const rawPath = readAttr(xml, compStart, compEnd, 'path');
                components.push({
                  objectId: compObjId,
                  path: rawPath ? normalizeZipPath(rawPath) : undefined,
                  transform: parseTransformString(readAttr(xml, compStart, compEnd, 'transform')),
                });
              }
              cCursor = compEnd + 1;
            }
          }
        }

        objects.set(id, { id, name, pid, pindex, segments, components });
      }

      cursor = isSelfClosing ? objTagEnd + 1 : objBlockEnd + '</object>'.length;
    }
  }

  const buildItems: ParsedBuildItem[] = [];
  const buildStart = xml.indexOf('<build');
  const buildEnd = buildStart !== -1 ? xml.indexOf('</build>', buildStart) : -1;
  if (buildStart !== -1 && buildEnd !== -1) {
    let cursor = buildStart;
    while (cursor < buildEnd) {
      const itemStart = xml.indexOf('<item', cursor);
      if (itemStart === -1 || itemStart >= buildEnd) break;
      const itemEnd = xml.indexOf('>', itemStart);
      if (itemEnd === -1 || itemEnd > buildEnd) break;

      const objectId = readAttr(xml, itemStart, itemEnd, 'objectid');
      if (objectId) {
        const rawPath = readAttr(xml, itemStart, itemEnd, 'path');
        buildItems.push({
          objectId,
          path: rawPath ? normalizeZipPath(rawPath) : undefined,
          transform: parseTransformString(readAttr(xml, itemStart, itemEnd, 'transform')),
        });
      }
      cursor = itemEnd + 1;
    }
  }

  return { partPath, unitScale, palettes, objects, buildItems };
}

function collectFlattenedSegments(
  partPath: string,
  objectId: string,
  parentMatrix: THREE.Matrix4,
  partsByPath: Map<string, ParsedModelPart>,
  bucketsByColor: Map<number, THREE.BufferGeometry[]>,
  depth = 0
): void {
  if (depth > 24) return;
  const part = partsByPath.get(partPath);
  if (!part) return;
  const def = part.objects.get(objectId);
  if (!def) return;

  for (let i = 0; i < def.segments.length; i++) {
    const seg = def.segments[i];
    const bakedGeo = seg.geometry.clone();
    bakedGeo.applyMatrix4(parentMatrix);
    let list = bucketsByColor.get(seg.colorHex);
    if (!list) {
      list = [];
      bucketsByColor.set(seg.colorHex, list);
    }
    list.push(bakedGeo);
  }

  for (let i = 0; i < def.components.length; i++) {
    const comp = def.components[i];
    const targetPath = comp.path ? comp.path : partPath;
    const childMatrix = comp.transform
      ? parentMatrix.clone().multiply(comp.transform)
      : parentMatrix;
    collectFlattenedSegments(
      targetPath,
      comp.objectId,
      childMatrix,
      partsByPath,
      bucketsByColor,
      depth + 1
    );
  }
}

function countGeoTriangles(geo: THREE.BufferGeometry): number {
  if (geo.index) return Math.floor(geo.index.count / 3);
  if (geo.attributes.position) return Math.floor(geo.attributes.position.count / 3);
  return 0;
}

/**
 * Merges meshes sharing the same material color and decimates heavy CAD/3MF maps
 * using Three.js MeshoptSimplifier (WASM) when triangle count exceeds TARGET_MAX_TRIANGLES.
 */
async function mergeAndDecimateColorBuckets(
  bucketsByColor: Map<number, THREE.BufferGeometry[]>
): Promise<THREE.Group> {
  const mergedEntries: Array<{ colorHex: number; geometry: THREE.BufferGeometry; tris: number }> = [];
  let totalTris = 0;

  for (const [colorHex, geos] of bucketsByColor.entries()) {
    if (geos.length === 0) continue;

    let merged: THREE.BufferGeometry;
    if (geos.length === 1) {
      merged = geos[0];
    } else {
      const hasNonIndexed = geos.some((g) => g.index === null);
      const normalizedGeos = hasNonIndexed
        ? geos.map((g) => {
            if (g.index !== null) {
              const ni = g.toNonIndexed();
              g.dispose();
              return ni;
            }
            return g;
          })
        : geos;

      merged = mergeGeometries(normalizedGeos, false);
      for (let i = 0; i < normalizedGeos.length; i++) {
        normalizedGeos[i].dispose();
      }
      if (!merged) continue;
    }

    const tris = countGeoTriangles(merged);
    if (tris > 0) {
      totalTris += tris;
      mergedEntries.push({ colorHex, geometry: merged, tris });
    } else {
      merged.dispose();
    }
  }

  // Auto-decimate if total triangles exceed WebGL comfort budget
  if (totalTris > TARGET_MAX_TRIANGLES) {
    const keepRatio = Math.max(0.08, TARGET_MAX_TRIANGLES / totalTris);
    const simplifier = new SimplifyModifier();

    for (let i = 0; i < mergedEntries.length; i++) {
      const entry = mergedEntries[i];
      if (entry.tris < 4000) continue;

      const posAttr = entry.geometry.getAttribute('position');
      if (!posAttr || posAttr.count < 12) continue;

      const removeCount = Math.floor(posAttr.count * (1 - keepRatio));
      if (removeCount <= 0) continue;

      try {
        const simplified = await simplifier.modify(entry.geometry, removeCount);
        const newTris = countGeoTriangles(simplified);
        if (newTris > 0) {
          entry.geometry.dispose();
          entry.geometry = simplified;
          entry.tris = newTris;
        } else {
          simplified.dispose();
        }
      } catch {
        // Keep merged geometry as-is if non-manifold CAD topology rejects simplification
      }
      await yieldToMain();
    }
  }

  const group = new THREE.Group();
  group.name = '3MF_Optimized_Group';

  for (let i = 0; i < mergedEntries.length; i++) {
    const { colorHex, geometry } = mergedEntries[i];
    if (!geometry.attributes.normal) {
      geometry.computeVertexNormals();
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.62,
      metalness: 0.08,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.name = `3MF_Merged_${i}`;
    group.add(mesh);
  }

  return group;
}

/**
 * Merges & decimates an already-constructed Three.js Object3D (e.g. from ThreeMFLoader fallback).
 */
async function optimizeExistingObject3D(root: THREE.Object3D): Promise<THREE.Group> {
  root.updateMatrixWorld(true);
  let totalTris = 0;
  const meshes: THREE.Mesh[] = [];

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      meshes.push(obj);
      totalTris += countGeoTriangles(obj.geometry);
    }
  });

  // If already compact and has few draw calls, keep original textures & materials intact
  if (totalTris <= TARGET_MAX_TRIANGLES && meshes.length <= 24) {
    const wrapper = new THREE.Group();
    wrapper.add(root);
    return wrapper;
  }

  // Otherwise merge by base color & decimate heavy meshes for smooth 60 FPS flight
  const buckets = new Map<number, THREE.BufferGeometry[]>();
  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i];
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const colorHex =
      mat && 'color' in mat && mat.color instanceof THREE.Color
        ? mat.color.getHex()
        : DEFAULT_COLOR_HEX;

    const geo = mesh.geometry.clone();
    // Strip extra attributes when merging heterogeneous meshes so mergeGeometries never fails
    for (const attrName of Object.keys(geo.attributes)) {
      if (attrName !== 'position') {
        geo.deleteAttribute(attrName);
      }
    }
    geo.applyMatrix4(mesh.matrixWorld);

    let list = buckets.get(colorHex);
    if (!list) {
      list = [];
      buckets.set(colorHex, list);
    }
    list.push(geo);
  }

  // Dispose original fallback meshes before returning merged group
  for (let i = 0; i < meshes.length; i++) {
    meshes[i].geometry?.dispose();
    const rawMat = meshes[i].material;
    const mats: THREE.Material[] = Array.isArray(rawMat) ? rawMat : rawMat ? [rawMat] : [];
    for (let j = 0; j < mats.length; j++) {
      const m = mats[j];
      for (const v of Object.values(m)) {
        if (v instanceof THREE.Texture) v.dispose();
      }
      m.dispose();
    }
  }

  return mergeAndDecimateColorBuckets(buckets);
}

/**
 * Loads a .3MF map file using manual fflate ZIP extraction + zero-DOM XML streaming parser,
 * automatically merges & simplifies heavy geometries, and rotates -90 deg on X (Z-up -> Y-up).
 */
export async function loadThreeMfMapFast(
  buffer: ArrayBuffer,
  manager: THREE.LoadingManager
): Promise<THREE.Group> {
  const zipEntries = await unzipBufferAsync(buffer);
  const entryKeys = Object.keys(zipEntries);

  let totalModelBytes = 0;
  let hasEmbeddedTextures = false;
  const modelEntries: Array<{ normPath: string; bytes: Uint8Array }> = [];

  for (let i = 0; i < entryKeys.length; i++) {
    const key = entryKeys[i];
    const norm = normalizeZipPath(key);
    if (norm.endsWith('.model') && !norm.includes('_rels/')) {
      const bytes = zipEntries[key];
      totalModelBytes += bytes.byteLength;
      modelEntries.push({ normPath: norm, bytes });
    } else if (
      norm.includes('textures/') ||
      /\.(png|jpe?g|webp)$/i.test(norm)
    ) {
      if (!norm.includes('thumbnail')) {
        hasEmbeddedTextures = true;
      }
    }
  }

  if (modelEntries.length === 0) {
    throw new Error('Không tìm thấy tệp mô hình .model bên trong tệp .3MF.');
  }

  // For compact textured .3MF files, preserve 2D textures with ThreeMFLoader first
  if (hasEmbeddedTextures && totalModelBytes <= TEXTURE_FALLBACK_MAX_MODEL_BYTES) {
    try {
      const threeMfLoader = new ThreeMFLoader(manager);
      const parsedGroup = threeMfLoader.parse(buffer);
      const optimized = await optimizeExistingObject3D(parsedGroup);
      // Convert 3MF Z-up coordinate system to Three.js Y-up (-90 deg around X)
      optimized.rotation.set(-Math.PI / 2, 0, 0);
      return optimized;
    } catch {
      // Fall through to manual fflate streaming parser if ThreeMFLoader fails on non-standard rels
    }
  }

  // Manual fflate streaming parse (zero DOMParser XML tree -> supports large 3MF files smoothly)
  const partsByPath = new Map<string, ParsedModelPart>();
  let rootPart: ParsedModelPart | null = null;

  for (let i = 0; i < modelEntries.length; i++) {
    const entry = modelEntries[i];
    const xmlText = strFromU8(entry.bytes);
    const parsedPart = await parseModelPartXml(entry.normPath, xmlText);
    partsByPath.set(entry.normPath, parsedPart);

    // Prefer root 3D/*.model (not nested under sub-folders) as primary build file
    if (
      !rootPart ||
      (/^3d\/[^/]+\.model$/i.test(entry.normPath) && parsedPart.buildItems.length > 0)
    ) {
      rootPart = parsedPart;
    }
    await yieldToMain();
  }

  if (!rootPart) {
    rootPart = Array.from(partsByPath.values())[0];
  }

  const unitScale = rootPart.unitScale || 0.001;
  const rootScaleMat = new THREE.Matrix4().makeScale(unitScale, unitScale, unitScale);
  const bucketsByColor = new Map<number, THREE.BufferGeometry[]>();

  if (rootPart.buildItems.length > 0) {
    for (let i = 0; i < rootPart.buildItems.length; i++) {
      const item = rootPart.buildItems[i];
      const targetPath = item.path ? item.path : rootPart.partPath;
      const itemMat = item.transform
        ? rootScaleMat.clone().multiply(item.transform)
        : rootScaleMat;
      collectFlattenedSegments(targetPath, item.objectId, itemMat, partsByPath, bucketsByColor);
    }
  } else {
    // Fallback when <build> is omitted: instantiate every top-level mesh object
    for (const part of partsByPath.values()) {
      for (const obj of part.objects.values()) {
        if (obj.segments.length > 0) {
          collectFlattenedSegments(part.partPath, obj.id, rootScaleMat, partsByPath, bucketsByColor);
        }
      }
    }
  }

  // Dispose original unmerged geometries that are no longer needed
  for (const part of partsByPath.values()) {
    for (const obj of part.objects.values()) {
      for (const seg of obj.segments) {
        seg.geometry.dispose();
      }
    }
  }

  if (bucketsByColor.size === 0) {
    throw new Error('Không tìm thấy lưới tam giác 3D hợp lệ trong tệp .3MF.');
  }

  const optimizedGroup = await mergeAndDecimateColorBuckets(bucketsByColor);
  // Convert 3MF Z-up coordinate system to Three.js Y-up (Rotation X -90 deg)
  optimizedGroup.rotation.set(-Math.PI / 2, 0, 0);
  return optimizedGroup;
}
