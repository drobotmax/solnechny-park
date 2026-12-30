import * as THREE from './vendor/three-bundle.js';

/**
 * Lightweight Depth-Buffer Screen-Space Ambient Occlusion (SSAO) Pass for EffectComposer.
 * Zero extra scene render calls: reads linear depth directly from RenderPass's DepthTexture!
 * Adds realistic contact darkening in building-ground crevices, balconies, curbs, stairs & under cars.
 */
export class FastSSAOPass {
  constructor(camera, width, height) {
    this.camera = camera;
    this.enabled = true;
    this.needsSwap = true;
    this.clear = false;
    this.renderToScreen = false;

    this.uniforms = {
      tDiffuse: { value: null },
      tDepth: { value: null },
      uHasDepth: { value: 0.0 },
      uResolution: { value: new THREE.Vector2(width, height) },
      uCameraNear: { value: camera.near },
      uCameraFar: { value: camera.far },
      uStrength: { value: 0.48 },
      uRadius: { value: 4.5 },
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D tDepth;
        uniform float uHasDepth;
        uniform vec2 uResolution;
        uniform float uCameraNear;
        uniform float uCameraFar;
        uniform float uStrength;
        uniform float uRadius;
        varying vec2 vUv;

        float linearizeDepth(float d) {
          float z = d * 2.0 - 1.0;
          return (2.0 * uCameraNear * uCameraFar) / (uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear));
        }

        // Fast interleaved gradient noise for banding-free per-pixel kernel rotation
        float ign(vec2 p) {
          return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
        }

        void main() {
          vec4 base = texture2D(tDiffuse, vUv);
          if (uHasDepth < 0.5) {
            gl_FragColor = base;
            return;
          }
          float rawD = texture2D(tDepth, vUv).r;
          if (rawD >= 0.9999) {
            gl_FragColor = base;
            return;
          }

          float z = linearizeDepth(rawD);
          // Fade out smoothly over distance so distant buildings & horizon haze stay crisp & airy
          float distFade = 1.0 - smoothstep(45.0, 190.0, z);
          if (distFade <= 0.005) {
            gl_FragColor = base;
            return;
          }

          // Estimate screen-space surface normal from depth derivatives to skip flat grazing planes (prevents road self-occlusion!)
          vec2 texel = 1.0 / uResolution;
          float zR = linearizeDepth(texture2D(tDepth, vUv + vec2(texel.x, 0.0)).r);
          float zL = linearizeDepth(texture2D(tDepth, vUv - vec2(texel.x, 0.0)).r);
          float zU = linearizeDepth(texture2D(tDepth, vUv + vec2(0.0, texel.y)).r);
          float zD = linearizeDepth(texture2D(tDepth, vUv - vec2(0.0, texel.y)).r);
          float slopeX = abs(zR - z) < abs(zL - z) ? (zR - z) : (z - zL);
          float slopeY = abs(zU - z) < abs(zD - z) ? (zU - z) : (z - zD);

          // Perspective-scaled pixel radius clamped for fast cache-friendly taps
          float pxRad = clamp((uRadius * 140.0) / max(z, 2.0), 3.0, 22.0);
          float rot = ign(gl_FragCoord.xy) * 6.2831853;
          float cr = cos(rot), sr = sin(rot);
          mat2 R = mat2(cr, -sr, sr, cr);

          // 12-tap Golden-Angle spiral sampling kernel
          float occ = 0.0;
          float rangeLim = max(0.9, z * 0.065);
          float bias = max(0.035, z * 0.0022);

          for (int i = 0; i < 12; i++) {
            float fi = float(i) + 0.5;
            float r = sqrt(fi / 12.0) * pxRad;
            float a = fi * 2.3999632;
            vec2 offPx = R * vec2(cos(a), sin(a)) * r;
            vec2 suv = clamp(vUv + offPx * texel, vec2(0.001), vec2(0.999));
            float sz = linearizeDepth(texture2D(tDepth, suv).r);

            // Expected depth on the local tangent plane -> eliminates false darkening on sloped asphalt & walls!
            float planeZ = z + slopeX * offPx.x + slopeY * offPx.y;
            float diff = planeZ - sz;
            if (diff > bias && diff < rangeLim) {
              float w = 1.0 - smoothstep(rangeLim * 0.35, rangeLim, diff);
              occ += w * smoothstep(bias, bias * 4.0, diff);
            }
          }

          occ = clamp((occ / 12.0) * 2.15, 0.0, 0.72) * uStrength * distFade;
          // Slightly cool-tinted ambient occlusion shadow (physically grounded sky shadow color)
          vec3 aoTint = mix(vec3(1.0), vec3(0.84, 0.88, 0.96), occ);
          gl_FragColor = vec4(base.rgb * (1.0 - occ) * aoTint, base.a);
        }
      `,
    });

    this._scene = new THREE.Scene();
    this._cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this._quad.frustumCulled = false;
    this._scene.add(this._quad);
  }

  setSize(width, height) {
    this.uniforms.uResolution.value.set(width, height);
  }

  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    const hasD = !!readBuffer.depthTexture && writeBuffer.depthTexture !== readBuffer.depthTexture;
    this.uniforms.uHasDepth.value = hasD ? 1.0 : 0.0;
    this.uniforms.tDepth.value = hasD ? readBuffer.depthTexture : null;
    this.uniforms.uCameraNear.value = this.camera.near;
    this.uniforms.uCameraFar.value = this.camera.far;

    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
    }
    renderer.render(this._scene, this._cam);
  }

  dispose() {
    this.material.dispose();
    this._quad.geometry.dispose();
  }
}
