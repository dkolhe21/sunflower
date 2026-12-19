import * as THREE from 'three';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~137.508 deg

/**
 * Shared custom ShaderMaterial for instanced word quads.
 * - Atlas UV slicing via aUvRect (u0, v0, u1, v1)
 * - Per-instance tinting via instanceColor
 * - Vertex-shader wind sway via uTime, aPhase, aBendFactor
 * - Language filter dimming/highlighting via aHighlight & uFilterActive
 * - Cheap transparency: alphaTest 0.35, depthWrite true, DoubleSide
 */
export function createWordMaterial(atlasTexture, uniforms, { additiveGlow = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uTime: uniforms.uTime,
      uSwayStrength: uniforms.uSwayStrength,
      uFilterActive: uniforms.uFilterActive,
      uOpacity: { value: additiveGlow ? 0.2 : 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aUvRect;
      attribute float aPhase;
      attribute float aBendFactor;
      attribute float aHighlight;

      uniform float uTime;
      uniform float uSwayStrength;

      varying vec2 vUv;
      varying vec3 vColor;
      varying float vHighlight;

      void main() {
        vUv = mix(aUvRect.xy, aUvRect.zw, uv);
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0);
        #endif
        vHighlight = aHighlight;

        vec4 worldPos = instanceMatrix * vec4(position, 1.0);
        worldPos = modelMatrix * worldPos;

        // Smooth GPU wind sway scaled by height/bend factor
        float t = uTime * 1.15 + aPhase;
        float swayX = sin(t) * 0.14 + sin(t * 2.1 + 1.3) * 0.05;
        float swayZ = cos(t * 0.85 + 0.7) * 0.10;
        worldPos.x += swayX * aBendFactor * uSwayStrength;
        worldPos.z += swayZ * aBendFactor * uSwayStrength;
        worldPos.y += sin(t * 1.6) * 0.03 * aBendFactor * uSwayStrength;

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uFilterActive;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vColor;
      varying float vHighlight;

      void main() {
        vec4 tex = texture2D(uAtlas, vUv);
        if (tex.a < ${additiveGlow ? '0.15' : '0.26'}) discard;

        // When a language filter is active, dim non-matching words and boost matching ones
        float dim = mix(1.0, mix(0.14, 1.45, vHighlight), uFilterActive);
        vec3 col = vColor * dim;

        gl_FragColor = vec4(col, tex.a * uOpacity);
      }
    `,
    side: THREE.DoubleSide,
    transparent: additiveGlow,
    depthWrite: !additiveGlow,
    blending: additiveGlow ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

/**
 * Builds one 3D word-sunflower with 3 InstancedMeshes:
 * 1. Seed disk (Fibonacci phyllotaxis)
 * 2. Petals (multi-ring arched ray florets)
 * 3. Stem & leaves (Bezier curve + leaf clusters)
 * Returns { group, pickables, meshes, setLanguageFilter(langIndexOrNull) }
 */
export function createSunflower({
  headPos,
  basePos,
  lookTarget,
  scale = 1.0,
  atlas,
  tier,
  uniforms,
  seedOffset = 0,
}) {
  const group = new THREE.Group();
  const baseGeo = new THREE.PlaneGeometry(1, 0.34);

  const headGroup = new THREE.Group();
  headGroup.position.copy(headPos);
  headGroup.lookAt(lookTarget);
  // Slight upward tilt so they gaze warmly at each other
  headGroup.rotateX(-0.08);
  group.add(headGroup);

  const entries = atlas.entries;
  const pickables = []; // { worldPos: THREE.Vector3, entryIndex: number }
  const meshes = [];

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const worldVec = new THREE.Vector3();

  // Helper to allocate & populate an InstancedMesh
  function buildPartMesh(instances, parentGroup, { additiveGlow = false } = {}) {
    const count = instances.length;
    const mat = createWordMaterial(atlas.texture, uniforms, { additiveGlow });
    const mesh = new THREE.InstancedMesh(baseGeo, mat, count);

    const uvRects = new Float32Array(count * 4);
    const phases = new Float32Array(count);
    const bends = new Float32Array(count);
    const highlights = new Float32Array(count);
    const entryIndices = new Uint16Array(count);

    parentGroup.updateMatrixWorld(true);

    for (let i = 0; i < count; i++) {
      const inst = instances[i];
      const entry = entries[inst.entryIndex];

      dummy.position.copy(inst.pos);
      dummy.rotation.copy(inst.rot);
      const glowScale = additiveGlow ? 1.18 : 1.0;
      dummy.scale.set(inst.sx * entry.aspect * glowScale, inst.sy * glowScale, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, inst.color);

      uvRects[i * 4 + 0] = entry.uvRect.x;
      uvRects[i * 4 + 1] = entry.uvRect.y;
      uvRects[i * 4 + 2] = entry.uvRect.z;
      uvRects[i * 4 + 3] = entry.uvRect.w;

      phases[i] = inst.phase;
      bends[i] = inst.bend;
      highlights[i] = 1.0;
      entryIndices[i] = inst.entryIndex;

      if (!additiveGlow) {
        worldVec.copy(inst.pos).applyMatrix4(parentGroup.matrixWorld);
        pickables.push({
          worldPos: worldVec.clone(),
          entryIndex: inst.entryIndex,
        });
      }
    }

    mesh.geometry = baseGeo.clone();
    mesh.geometry.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));
    mesh.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    mesh.geometry.setAttribute('aBendFactor', new THREE.InstancedBufferAttribute(bends, 1));
    const hlAttr = new THREE.InstancedBufferAttribute(highlights, 1);
    mesh.geometry.setAttribute('aHighlight', hlAttr);

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;

    parentGroup.add(mesh);
    meshes.push({ mesh, entryIndices, hlAttr });
    return mesh;
  }

  // 1. SEED DISK (Fibonacci phyllotaxis — tight, crisp spiral)
  const seedInstances = [];
  const diskRadius = 0.98 * scale;
  for (let i = 0; i < tier.seedCount; i++) {
    const frac = i / tier.seedCount;
    const r = diskRadius * Math.sqrt(frac);
    const theta = i * GOLDEN_ANGLE + seedOffset;
    const x = Math.cos(theta) * r;
    const y = Math.sin(theta) * r;
    const z = Math.cos(frac * Math.PI * 0.5) * 0.2 * scale;

    // Deep espresso center -> warm copper -> amber-gold rim
    if (frac < 0.38) {
      tmpColor.setHSL(0.06 + frac * 0.03, 0.72, 0.14 + frac * 0.18);
    } else if (frac < 0.85) {
      tmpColor.setHSL(0.08 + (frac - 0.38) * 0.04, 0.84, 0.24 + (frac - 0.38) * 0.24);
    } else {
      tmpColor.setHSL(0.11, 0.95, 0.48);
    }

    const sz = (0.042 + frac * 0.024) * scale;
    seedInstances.push({
      pos: new THREE.Vector3(x, y, z),
      rot: new THREE.Euler(0, 0, theta + Math.PI * 0.5),
      sx: sz,
      sy: sz,
      color: tmpColor.clone(),
      entryIndex: (i + seedOffset) % entries.length,
      phase: seedOffset + frac * 1.4,
      bend: 1.0,
    });
  }
  buildPartMesh(seedInstances, headGroup);

  // 2. PETALS (Distinct, tapered golden rays with clear gaps between petals)
  const petalInstances = [];
  for (let ring = 0; ring < tier.petalRings; ring++) {
    const ringFrac = ring / Math.max(1, tier.petalRings - 1);
    const numPetals = tier.petalsPerRing[ring];
    const baseR = (0.98 + ring * 0.12) * scale;
    const petalLen = (1.15 + ring * 0.18) * scale;

    for (let p = 0; p < numPetals; p++) {
      const angle = (p / numPetals) * Math.PI * 2 + ring * (Math.PI / numPetals) + seedOffset * 0.2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const perpX = -sinA;
      const perpY = cosA;

      for (let w = 0; w < tier.wordsPerPetal; w++) {
        const wf = (w + 0.5) / tier.wordsPerPetal;
        const r = baseR + wf * petalLen;
        // Gentle petal cup forward, then soft curl back at tips
        const archZ = (Math.sin(wf * Math.PI) * 0.2 - wf * wf * 0.18 - ring * 0.09) * scale;
        // Slight width swell in middle of each petal (leaf-shaped ray)
        const taper = Math.sin(wf * Math.PI);

        // Amber-orange base -> sunflower gold -> luminous yellow tip
        const hue = 0.105 + wf * 0.032 - ringFrac * 0.01;
        const sat = 0.96;
        const light = 0.48 + wf * 0.16 - ringFrac * 0.05;
        tmpColor.setHSL(hue, sat, light);

        // Place 2 side-by-side words in the widest middle of the petal for fuller silhouette
        const subOffsets = taper > 0.65 ? [-0.045 * scale, 0.045 * scale] : [0];
        for (let s = 0; s < subOffsets.length; s++) {
          const off = subOffsets[s];
          const sz = (0.062 + taper * 0.026) * scale;
          petalInstances.push({
            pos: new THREE.Vector3(cosA * r + perpX * off, sinA * r + perpY * off, archZ),
            rot: new THREE.Euler(
              Math.sin(angle) * 0.08,
              -Math.cos(angle) * 0.08,
              angle
            ),
            sx: sz,
            sy: sz,
            color: tmpColor.clone(),
            entryIndex: (p * 3 + w + s + ring * 7 + seedOffset) % entries.length,
            phase: seedOffset + angle * 0.6 + wf * 0.9,
            bend: 1.0 + wf * 0.55,
          });
        }
      }
    }
  }
  buildPartMesh(petalInstances, headGroup);
  if (tier.useFakeGlow) {
    buildPartMesh(petalInstances, headGroup, { additiveGlow: true });
  }

  // 3. STEM & LEAVES (Delicate, natural green curve)
  const stemInstances = [];
  const stemStart = basePos.clone();
  const stemEnd = headPos.clone().add(new THREE.Vector3(0, -0.35 * scale, 0));
  const midCtrl = stemStart
    .clone()
    .lerp(stemEnd, 0.52)
    .add(new THREE.Vector3(Math.sign(basePos.x) * 0.4, 0.25, -0.25));
  const stemCurve = new THREE.QuadraticBezierCurve3(stemStart, midCtrl, stemEnd);

  for (let i = 0; i < tier.stemWords; i++) {
    const t = i / Math.max(1, tier.stemWords - 1);
    const pt = stemCurve.getPoint(t);
    const tangent = stemCurve.getTangent(t);
    const jitterAngle = (i * 2.39996) % (Math.PI * 2);
    const thick = (0.065 - t * 0.015) * scale;
    pt.x += Math.cos(jitterAngle) * thick;
    pt.z += Math.sin(jitterAngle) * thick;

    tmpColor.setHSL(0.32 + (i % 4) * 0.012, 0.58, 0.24 + t * 0.12);

    const stemTiltZ = Math.atan2(tangent.y, tangent.x);
    stemInstances.push({
      pos: pt,
      rot: new THREE.Euler(0, jitterAngle * 0.4, stemTiltZ),
      sx: 0.062 * scale,
      sy: 0.062 * scale,
      color: tmpColor.clone(),
      entryIndex: (i + seedOffset * 5) % entries.length,
      phase: seedOffset + t * 0.4,
      bend: t,
    });
  }

  // Two delicate word-leaves along the stem
  const leafConfigs = [
    { t: 0.36, side: -Math.sign(headPos.x || 1), tilt: 0.35 },
    { t: 0.6, side: Math.sign(headPos.x || 1), tilt: -0.3 },
  ];
  const wordsPerLeaf = Math.floor(tier.leafWords / leafConfigs.length);

  for (const leaf of leafConfigs) {
    const anchor = stemCurve.getPoint(leaf.t);
    for (let i = 0; i < wordsPerLeaf; i++) {
      const f = (i + 1) / wordsPerLeaf;
      const spread = Math.sin(f * Math.PI) * 0.28 * scale;
      const lx = anchor.x + leaf.side * f * 1.05 * scale;
      const ly =
        anchor.y +
        Math.sin(f * Math.PI * 0.7) * 0.32 * scale +
        (i % 2 === 0 ? spread * 0.45 : -spread * 0.45);
      const lz = anchor.z + ((i % 3) - 1) * 0.1 * scale;

      tmpColor.setHSL(0.3 + f * 0.035, 0.65, 0.26 + f * 0.14);

      const sz = (0.055 + Math.sin(f * Math.PI) * 0.025) * scale;
      stemInstances.push({
        pos: new THREE.Vector3(lx, ly, lz),
        rot: new THREE.Euler(0.18 * leaf.side, leaf.tilt, leaf.side * 0.28),
        sx: sz,
        sy: sz,
        color: tmpColor.clone(),
        entryIndex: (i * 3 + seedOffset) % entries.length,
        phase: seedOffset + leaf.t + f * 0.5,
        bend: leaf.t + f * 0.22,
      });
    }
  }

  buildPartMesh(stemInstances, group);

  /**
   * Filters highlighted languages by updating only the aHighlight buffer attribute.
   */
  function setLanguageFilter(matchingIndicesSet) {
    const active = matchingIndicesSet !== null;
    for (const { entryIndices, hlAttr } of meshes) {
      const arr = hlAttr.array;
      for (let i = 0; i < arr.length; i++) {
        arr[i] = !active || matchingIndicesSet.has(entryIndices[i]) ? 1.0 : 0.0;
      }
      hlAttr.needsUpdate = true;
    }
  }

  return { group, pickables, setLanguageFilter };
}
