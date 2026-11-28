import * as THREE from 'three';
import { RESIDENTIAL_ZONES } from './airfields';
import {
  isNearAnyAirfield,
  isPhuongMaiSandDune,
  MAP_SIZE_M,
  SEA_LEVEL,
  terrainMeshHeightAt,
} from './terrainMath';
import type { CheckpointGate, VortexField, WeatherSettings } from './types';
import { createWorldScenery } from './worldScenery';

export interface WorldEnvironment {
  sunLight: THREE.DirectionalLight;
  vortexVisualsGroup: THREE.Group;
  gateMeshes: THREE.Group[];
  setCustomMapGroup: (group: THREE.Group | null) => void;
  update: (
    aircraftPos: THREE.Vector3,
    weather: WeatherSettings,
    gates: CheckpointGate[],
    showVortexZones: boolean,
    elapsedTime: number
  ) => void;
  dispose: () => void;
}

function createSkyDome(disposables: Array<{ dispose: () => void }>): THREE.Mesh {
  const geo = new THREE.SphereGeometry(24000, 28, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(0x0c2d57) },
      uMidColor: { value: new THREE.Color(0x3b82c4) },
      uHorizonColor: { value: new THREE.Color(0xbcd9ec) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.42, -0.72).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uTopColor, smoothstep(0.22, 0.85, h));
        float sunAmt = max(dot(dir, uSunDir), 0.0);
        sky += vec3(1.0, 0.88, 0.68) * pow(sunAmt, 16.0) * 0.35;
        sky += vec3(1.0, 0.96, 0.88) * pow(sunAmt, 240.0) * 1.1;
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  disposables.push(geo, mat);
  return new THREE.Mesh(geo, mat);
}

function createOceanShaderMaterial(
  horizonHex: number,
  fogDensity: number,
  disposables: Array<{ dispose: () => void }>
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(horizonHex) },
      uFogDensity: { value: fogDensity },
      uDeepColor: { value: new THREE.Color(0x084c73) },
      uCrestColor: { value: new THREE.Color(0x168aad) },
      uSkyColor: { value: new THREE.Color(0x8ad0f5) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.42, -0.72).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uDeepColor;
      uniform vec3 uCrestColor;
      uniform vec3 uSkyColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;

      void main() {
        vec3 viewVec = cameraPosition - vWorldPos;
        float dist = length(viewVec);
        vec3 viewDir = viewVec / max(dist, 0.001);

        // Smooth analytical ocean swells in world space (zero UV tiling or precision banding)
        float detailFade = 1.0 - smoothstep(400.0, 4200.0, dist);
        vec2 p = vWorldPos.xz;
        float w1 = sin(p.x * 0.022 + p.y * 0.014 + uTime * 1.15);
        float w2 = sin(p.x * -0.017 + p.y * 0.029 - uTime * 0.85) * 0.65;
        float swell = (w1 + w2) * 0.5 * detailFade;

        vec3 n = normalize(vec3(-swell * 0.09, 1.0, swell * 0.08));
        float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);

        vec3 water = mix(uDeepColor, uCrestColor, clamp(swell * 0.5 + 0.45, 0.0, 1.0));
        water = mix(water, uSkyColor, fresnel * 0.42);

        // Subtle solar glint on nearby swells
        vec3 halfVec = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 42.0) * 0.28 * detailFade;
        water += vec3(1.0, 0.94, 0.82) * spec;

        // Exact exponential squared fog matching Three.js FogExp2
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        vec3 col = mix(water, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  disposables.push(mat);
  return mat;
}

export function createWorldEnvironment(
  scene: THREE.Scene,
  vortices: VortexField[],
  gates: CheckpointGate[],
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  isCompactViewport = false
): WorldEnvironment {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Atmospheric horizon fog tuned for 15x15 km Quy Nhon bay visibility
  const horizonHex = 0xc3e1f2;
  const fogDensity = 0.000062;
  scene.background = new THREE.Color(horizonHex);
  scene.fog = new THREE.FogExp2(horizonHex, fogDensity);

  // Sky Dome (tracks aircraft so horizon never clips)
  const skyDome = createSkyDome(disposables);
  scene.add(skyDome);

  // 3-Point Warm/Cool Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0xa5d8ff, 0x3b4d36, 0.92);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sunLight.position.set(160, 140, -180);
  sunLight.castShadow = !isSoftwareGl;
  const shadowRes = isCompactViewport ? 1024 : 2048;
  sunLight.shadow.mapSize.width = shadowRes;
  sunLight.shadow.mapSize.height = shadowRes;
  const shadowBounds = 65;
  sunLight.shadow.camera.left = -shadowBounds;
  sunLight.shadow.camera.right = shadowBounds;
  sunLight.shadow.camera.top = shadowBounds;
  sunLight.shadow.camera.bottom = -shadowBounds;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 480;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.42);
  rimLight.position.set(-120, 80, 160);
  scene.add(rimLight);

  // Quy Nhon 15x15 km World Group (toggled off cleanly when a custom 3D map is loaded)
  const quynhonWorldGroup = new THREE.Group();
  scene.add(quynhonWorldGroup);

  const customMapContainer = new THREE.Group();
  customMapContainer.visible = false;
  scene.add(customMapContainer);
  let hasCustomMap = false;

  // 1. High-resolution 15x15 km Quy Nhon Terrain Mesh
  const terrainSize = MAP_SIZE_M; // 15000m x 15000m
  const terrainSegs = isCompactViewport ? 224 : 260;
  const terrainGeo = track(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const _c = new THREE.Color();
  const _urbanC = new THREE.Color(0x6b7075);
  const _duneC = new THREE.Color(0xead7a4);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = terrainMeshHeightAt(x, z);
    posAttr.setY(i, y);

    if (y <= SEA_LEVEL + 2.3) {
      // Warm Quy Nhon golden coastal sand beach
      _c.setHex(0xe8d5a2);
    } else if (isNearAnyAirfield(x, z, 20)) {
      const stripe = Math.sin((x + z) * 0.03) * 0.02;
      _c.setHSL(0.31, 0.48, 0.33 + stripe);
    } else if (y < 60) {
      const fieldPatch =
        0.035 * Math.sin(x * 0.0042) * Math.cos(z * 0.0038) +
        0.02 * Math.sin((x - z) * 0.009);
      _c.setHSL(0.28 + fieldPatch * 0.4, 0.5, 0.3 + fieldPatch);
    } else if (y < 200) {
      const t = (y - 60) / 140;
      _c.setHSL(
        THREE.MathUtils.lerp(0.29, 0.27, t),
        THREE.MathUtils.lerp(0.5, 0.38, t),
        THREE.MathUtils.lerp(0.28, 0.23, t)
      );
    } else {
      const t = Math.min(1, (y - 200) / 170);
      _c.setRGB(
        THREE.MathUtils.lerp(0.22, 0.42, t),
        THREE.MathUtils.lerp(0.32, 0.44, t),
        THREE.MathUtils.lerp(0.21, 0.38, t)
      );
    }

    // Phuong Mai white-gold coastal sand dunes
    if (y > SEA_LEVEL + 1.5 && y < 52 && isPhuongMaiSandDune(x, z)) {
      const duneBlend = Math.max(0, Math.min(1, 1 - (y - 18) / 34));
      _c.lerp(_duneC, duneBlend * 0.85);
    }

    // Urban concrete/pavement tint across central Quy Nhon wards (Hai Cang, Le Loi, Dong Da, Nguyen Tat Thanh)
    if (y > SEA_LEVEL + 1.8 && y < 18) {
      let maxUrban = 0;
      for (let r = 0; r < RESIDENTIAL_ZONES.length; r++) {
        const rz = RESIDENTIAL_ZONES[r];
        if (rz.style === 'quynhon-village') continue;
        const dNorm = Math.hypot((x - rz.x) / rz.rx, (z - rz.z) / rz.rz);
        if (dNorm < 1.15) {
          const blend = Math.max(0, Math.min(1, 1 - (dNorm - 0.35) / 0.8));
          if (blend > maxUrban) maxUrban = blend;
        }
      }
      if (maxUrban > 0) {
        _c.lerp(_urbanC, maxUrban * 0.72);
      }
    }

    colors[i * 3] = _c.r;
    colors[i * 3 + 1] = _c.g;
    colors[i * 3 + 2] = _c.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const gridStride = terrainSegs + 1;
  const halfMap = terrainSize * 0.5;
  const cellStep = terrainSize / terrainSegs;
  const sampleRenderedTerrainY = (wx: number, wz: number): number => {
    const fx = THREE.MathUtils.clamp((wx + halfMap) / cellStep, 0, terrainSegs - 0.0001);
    const fz = THREE.MathUtils.clamp((wz + halfMap) / cellStep, 0, terrainSegs - 0.0001);
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const u = fx - ix;
    const v = fz - iz;
    const aIdx = iz * gridStride + ix;
    const bIdx = (iz + 1) * gridStride + ix;
    const cIdx = (iz + 1) * gridStride + (ix + 1);
    const dIdx = iz * gridStride + (ix + 1);
    const hA = posAttr.getY(aIdx);
    const hB = posAttr.getY(bIdx);
    const hC = posAttr.getY(cIdx);
    const hD = posAttr.getY(dIdx);
    if (u + v <= 1) {
      return hA * (1 - u - v) + hD * u + hB * v;
    }
    return hC * (u + v - 1) + hB * (1 - u) + hD * (1 - v);
  };

  // Gentle grass grain texture (moderate 48x48 tiling over 15x15 km avoids moire)
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 128;
  grassCanvas.height = 128;
  const gCtx = grassCanvas.getContext('2d')!;
  gCtx.fillStyle = '#ffffff';
  gCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const gx = (i * 41) % 128;
    const gy = (i * 79) % 128;
    const shade = 228 + (i % 26);
    gCtx.fillStyle = `rgb(${shade - 8},${shade},${shade - 10})`;
    gCtx.fillRect(gx, gy, 2, 2);
  }
  const grassTex = track(new THREE.CanvasTexture(grassCanvas));
  grassTex.colorSpace = THREE.SRGBColorSpace;
  grassTex.wrapS = THREE.RepeatWrapping;
  grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(48, 48);
  grassTex.anisotropy = Math.min(4, maxAnisotropy);

  const terrainMat = track(
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      map: grassTex,
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  quynhonWorldGroup.add(terrainMesh);

  // 2. Smooth Analytical GLSL Ocean (Quy Nhon Bay, Dam Thi Nai & East Sea)
  const oceanGeo = track(new THREE.PlaneGeometry(36000, 36000, 28, 28));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = createOceanShaderMaterial(horizonHex, fogDensity, disposables);
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = SEA_LEVEL;
  oceanMesh.receiveShadow = false;
  quynhonWorldGroup.add(oceanMesh);

  // 3. Quy Nhon Landmarks, Streets, Cau Thi Nai, Urban Districts & Airstrips
  const scenery = createWorldScenery(
    quynhonWorldGroup,
    track,
    Math.min(4, maxAnisotropy),
    sampleRenderedTerrainY
  );
  const dummy = new THREE.Object3D();

  // 4. Instanced Volumetric Cumulus Clouds over 15x15 km Quy Nhon
  const cloudClusterCount = 28;
  const cloudPuffCount = cloudClusterCount * 5;
  const cloudGeo = track(new THREE.IcosahedronGeometry(1, 1));
  const cloudMat = track(
    new THREE.MeshLambertMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.86,
    })
  );
  const cloudMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudPuffCount);
  for (let i = 0; i < cloudClusterCount; i++) {
    const cx = Math.sin(i * 4.17 + 0.8) * 6800;
    const cz = Math.cos(i * 2.91 - 0.5) * 6800;
    const cy = 620 + (i % 6) * 95;
    for (let p = 0; p < 5; p++) {
      const idx = i * 5 + p;
      dummy.position.set(
        cx + Math.cos(p * 1.4) * 75,
        cy + (p === 0 ? 20 : -5),
        cz + Math.sin(p * 1.7) * 68
      );
      dummy.scale.set(110 + p * 14, 42 + (p % 2) * 14, 88 + p * 11);
      dummy.rotation.set(0, p * 0.6, 0);
      dummy.updateMatrix();
      cloudMesh.setMatrixAt(idx, dummy.matrix);
    }
  }
  cloudMesh.instanceMatrix.needsUpdate = true;
  cloudMesh.computeBoundingSphere();
  scene.add(cloudMesh);

  // 5. Visible 3D Atmospheric Vortex Filaments & Thermal Updraft Ribbons
  const vortexVisualsGroup = new THREE.Group();
  const vortexSpinGroups: Array<{ group: THREE.Group; sign: number }> = [];

  vortices.forEach((v) => {
    const holder = new THREE.Group();
    holder.position.copy(v.center);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.axis);
    holder.quaternion.copy(quat);

    const spinGroup = new THREE.Group();
    holder.add(spinGroup);

    const color = v.type === 'vortex' ? 0x38bdf8 : 0xfbbf24;
    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    const strands = 3;
    const swirlSign = Math.sign(v.circulation) || 1;
    for (let s = 0; s < strands; s++) {
      const pts: THREE.Vector3[] = [];
      const phase = (s * Math.PI * 2) / strands;
      const steps = 28;
      for (let k = 0; k <= steps; k++) {
        const u = k / steps;
        const y = (u - 0.5) * v.radius * 2.2;
        const r = v.radius * (v.type === 'vortex' ? 0.52 + 0.18 * Math.sin(u * Math.PI) : 0.45 + 0.3 * u);
        const theta = phase + u * Math.PI * 4 * swirlSign;
        pts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = track(new THREE.TubeGeometry(curve, 32, 2.2, 6, false));
      const tubeMesh = new THREE.Mesh(tubeGeo, ringMat);
      spinGroup.add(tubeMesh);
    }

    vortexSpinGroups.push({ group: spinGroup, sign: swirlSign });
    vortexVisualsGroup.add(holder);
  });
  scene.add(vortexVisualsGroup);

  // 6. Aerial Slalom Checkpoint Ring Gates
  const gateMeshes: THREE.Group[] = [];
  const gateTorusGeo = track(new THREE.TorusGeometry(58, 2.6, 10, 32));
  const activeGateMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.5,
    })
  );
  const nextGateMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.1,
      roughness: 0.25,
      metalness: 0.5,
    })
  );
  const passedGateMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.5,
      roughness: 0.35,
      metalness: 0.3,
      transparent: true,
      opacity: 0.45,
    })
  );

  gates.forEach((g) => {
    const grp = new THREE.Group();
    grp.position.copy(g.position);
    grp.lookAt(g.lookAt);
    const torus = new THREE.Mesh(gateTorusGeo, activeGateMat);
    grp.add(torus);
    scene.add(grp);
    gateMeshes.push(grp);
  });

  const setCustomMapGroup = (group: THREE.Group | null) => {
    customMapContainer.clear();
    if (group) {
      customMapContainer.add(group);
      customMapContainer.visible = true;
      quynhonWorldGroup.visible = false;
      hasCustomMap = true;
    } else {
      customMapContainer.visible = false;
      quynhonWorldGroup.visible = true;
      hasCustomMap = false;
    }
  };

  const update = (
    aircraftPos: THREE.Vector3,
    weather: WeatherSettings,
    currentGates: CheckpointGate[],
    showVortexZones: boolean,
    elapsedTime: number
  ) => {
    skyDome.position.copy(aircraftPos);
    if (!hasCustomMap) {
      oceanMat.uniforms.uTime.value = elapsedTime;
    }

    sunLight.position.set(aircraftPos.x + 140, aircraftPos.y + 130, aircraftPos.z - 160);
    sunLight.target.position.copy(aircraftPos);
    sunLight.target.updateMatrixWorld();

    if (!hasCustomMap) {
      scenery.update(aircraftPos, weather.windDirectionDeg, weather.windSpeedKts, elapsedTime);
    }

    vortexVisualsGroup.visible = showVortexZones && !hasCustomMap;
    if (vortexVisualsGroup.visible) {
      for (let i = 0; i < vortexSpinGroups.length; i++) {
        const vs = vortexSpinGroups[i];
        vs.group.rotation.y = elapsedTime * 1.15 * weather.vortexStrength * vs.sign;
      }
    }

    let foundNext = false;
    for (let i = 0; i < gateMeshes.length; i++) {
      const grp = gateMeshes[i];
      if (i >= currentGates.length) {
        grp.visible = false;
        continue;
      }
      grp.visible = true;
      const g = currentGates[i];
      if (grp.position.distanceToSquared(g.position) > 0.25) {
        grp.position.copy(g.position);
        grp.lookAt(g.lookAt);
      }
      const mesh = grp.children[0] as THREE.Mesh;
      if (g.passed) {
        mesh.material = passedGateMat;
      } else if (!foundNext) {
        mesh.material = nextGateMat;
        foundNext = true;
      } else {
        mesh.material = activeGateMat;
      }
    }
  };

  const dispose = () => {
    customMapContainer.clear();
    disposables.forEach((d) => d.dispose());
  };

  return {
    sunLight,
    vortexVisualsGroup,
    gateMeshes,
    setCustomMapGroup,
    update,
    dispose,
  };
}
