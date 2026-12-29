import * as THREE from './vendor/three-bundle.js';

/**
 * Crisp PBR multi-material terrain for Solnechny Island:
 * blends high-res tiled Poly Haven cobblestone, wet asphalt, woodland grass,
 * and macro satellite color using the real park/ground.png RGBA splat mask.
 * Clips cleanly at park.json bounds & manifest.parkCut for a seamless handoff to city tiles.
 */
export function buildSolnechnyTerrain(parent, rx, rz, asphPBR, pavePBR) {
  const loader = new THREE.TextureLoader();

  const macroTex = loader.load('./assets/solnechny-island-ground.webp');
  macroTex.colorSpace = THREE.SRGBColorSpace;
  macroTex.anisotropy = 16;

  const splatTex = loader.load('./assets/solnechny-ground-splat.png');
  splatTex.minFilter = THREE.LinearMipmapLinearFilter;
  splatTex.magFilter = THREE.LinearFilter;

  const grassTex = loader.load('../park/woodland-floor.webp');
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.colorSpace = THREE.SRGBColorSpace;
  grassTex.anisotropy = 16;

  const mat = new THREE.MeshStandardMaterial({
    map: macroTex,
    roughness: 0.84,
    metalness: 0.04,
    transparent: true,
    alphaTest: 0.35,
  });

  mat.onBeforeCompile = shader => {
    shader.uniforms.uSplat = { value: splatTex };
    shader.uniforms.uPave = { value: pavePBR.map };
    shader.uniforms.uAsph = { value: asphPBR.map };
    shader.uniforms.uGrass = { value: grassTex };
    shader.uniforms.uWorldSize = { value: new THREE.Vector2(rx * 2, rz * 2) };

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_pars_fragment>',
        `#include <map_pars_fragment>
        uniform sampler2D uSplat;
        uniform sampler2D uPave;
        uniform sampler2D uAsph;
        uniform sampler2D uGrass;
        uniform vec2 uWorldSize;`
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          // Map UV -> local world XZ (plane centered at 0,0 with size uWorldSize)
          vec2 localXZ = vec2((vMapUv.x - 0.5) * uWorldSize.x, (0.5 - vMapUv.y) * uWorldSize.y);
          // Discard outside park.json north edge (z=-192.1) and city parkCut (x<-148, z<29)
          if (localXZ.y < -192.0 || (localXZ.x < -148.0 && localXZ.y < 29.0)) discard;

          vec4 splat = texture2D(uSplat, vMapUv);
          if (splat.a < 0.35) discard;
          vec4 macroCol = texture2D(map, vMapUv);
          vec2 worldUV = vMapUv * uWorldSize;

          vec3 paveCol = texture2D(uPave, worldUV / 3.2).rgb;
          vec3 asphCol = texture2D(uAsph, worldUV / 4.8).rgb * 0.72;
          vec3 grassCol = texture2D(uGrass, worldUV / 5.5).rgb * vec3(0.86, 1.04, 0.82);

          float wPave = splat.r;
          float wAsph = splat.g;
          float wGrass = splat.b;
          float wSum = max(0.001, wPave + wAsph + wGrass);
          vec3 detailCol = (paveCol * wPave + asphCol * wAsph + grassCol * wGrass) / wSum;
          float hasDetail = clamp(wPave + wAsph + wGrass, 0.0, 1.0);

          // Blend sharp tiled PBR surface with real satellite macro color variation
          vec3 blended = mix(macroCol.rgb, detailCol * mix(vec3(1.0), macroCol.rgb * 1.45, 0.38), hasDetail * 0.82);
          diffuseColor *= vec4(blended, splat.a);
        #endif`
      );
  };

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.032;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
