// "Молоко для малыша": a solid pram inspired by Карасунский.spz rolling
// through Солнечный остров (Krasnodar), collecting milk bottles.
//
// Same pipeline as the viewer: plain WebGL2 into a low-res buffer scaled up
// with image-rendering: pixelated, one colour stage (palettes, dithering)
// shared by everything. The ground is one quad sampling two maps built by
// tools/gen_park.py at 0.4 m per cell: surface categories from OpenStreetMap
// plus tree cover classified from satellite imagery (ground.png) and the
// satellite colour itself (albedo.jpg). Trees, buildings, rides and props are
// point clouds baked from park/park.json and streamed by sector. Landmarks
// and the pram use lit triangle meshes in the same colour stage.
(function () {
  'use strict';

  // Surface categories, as written by tools/gen_park.py (low 5 bits).
  var LAWN = 1, PATH = 2, ROAD = 3, WATER = 4, BUILDING = 5, SAND = 6, PITCH = 7, WOOD = 8, PARKING = 9,
    OUTSIDE = 10, PLAZA = 11, RIDE = 12, FENCE = 13;
  var UNREACHABLE = 32, IN_PARK = 64;
  var SOLID = {}; [WATER, BUILDING, RIDE, FENCE].forEach(function (c) { SOLID[c] = 1; });
  // per surface: top-speed factor, rolling resistance when coasting (m/s²)
  var SURF = {};
  SURF[PATH] = [1, 0.5]; SURF[ROAD] = [1, 0.45]; SURF[PLAZA] = [1, 0.6]; SURF[PARKING] = [1, 0.6];
  SURF[LAWN] = [0.62, 2.2]; SURF[WOOD] = [0.5, 2.8]; SURF[OUTSIDE] = [0.55, 2.4]; SURF[SAND] = [0.4, 3.5]; SURF[PITCH] = [0.8, 1.4];
  // Boundary traced from the user's marked aerial view; the whole forecourt is asphalt.
  var plazaAsphaltFootprint = [[53.71,-380.09],[57.96,-397.52],[52.15,-398.55],[38.61,-401.02],[16.09,-400.4],[1.04,-399.32],[-15.77,-392.47],[-16.52,-385.3],[6.47,-367.62],[34.97,-371.43]];
  // The filmed asphalt continues between the bridge landing and the square.
  var plazaApproachAsphaltFootprint = [[4.94,-407.78],[20.6,-411.04],[23.05,-399.3],[7.39,-396.04]];

  // Stroller physics, at speed ×1. Running pace with a parent behind it, a
  // short sprint on turbo; a stroller pivots on the spot, so steering works
  // at rest and tightens less than a car's.
  var RUN = 4.0, TURBO = 7.0, REVERSE = 1.8;          // m/s
  var PUSH = 3.5, BRAKE = 8;                          // m/s²
  var STAMINA = 4, REGEN = 0.5;                       // s of turbo, s regained per s
  var TURN_PIVOT = 1.9, TURN_MAX = 2.4;               // rad/s
  var STEP = 1 / 120;                                 // fixed physics step, s

  var MILK_START = 60, MILK_PER_BOTTLE = 60, MILK_CAP = 120, BOTTLES = 5;
  var FOV0 = 55 * Math.PI / 180;
  var MIN_ALPHA = 0.1;

  var PALETTES = {
    pico8: ['000000', '1d2b53', '7e2553', '008751', 'ab5236', '5f574f', 'c2c3c7', 'fff1e8',
            'ff004d', 'ffa300', 'ffec27', '00e436', '29adff', '83769c', 'ff77a8', 'ffccaa'],
    gameboy: ['0f380f', '306230', '8bac0f', '9bbc0f'],
    cga: ['000000', '55ffff', 'ff55ff', 'ffffff'],
    mono: ['000000', 'ffffff'],
  };
  var PALETTE_FLAT = {};
  Object.keys(PALETTES).forEach(function (name) {
    var pal = PALETTES[name], flat = new Float32Array(48);
    pal.forEach(function (c, i) {
      flat[i * 3] = parseInt(c.substr(0, 2), 16) / 255;
      flat[i * 3 + 1] = parseInt(c.substr(2, 2), 16) / 255;
      flat[i * 3 + 2] = parseInt(c.substr(4, 2), 16) / 255;
    });
    PALETTE_FLAT[name] = flat;
  });
  var accentCacheKey = '', accentCacheVal = [0, 0, 0];
  var SPREAD = { pico8: 0.18, gameboy: 0.3, cga: 0.45, mono: 0.6 };
  var DEFAULTS = { pix: 1, adaptive: true, speedMul: 1, palette: 'source', accent: '#e4342a', dither: false, natural: true, night: false, grain: false, mini: true, sound: true, masterVolume:82, environmentVolume:72, aimSensitivity:100 };
  var state = Object.assign({}, DEFAULTS, readSaved(), readQuery());
  state.aimSensitivity=Number.isFinite(state.aimSensitivity)?Math.max(40,Math.min(180,state.aimSensitivity)):100;
  var doomMode = false, cheatBuffer = '', cheatAt = 0, doomHorde = null, doomCorpses = [], doomKills = 0, doomGunGPU = null, doomBarrelGPU = null, doomFlameGPU = null;
  var doomMusic = new Audio();
  doomMusic.loop = true; doomMusic.volume = 0.32; doomMusic.preload = 'none';
  doomMusic.src='assets/audio/at-dooms-gate-8bit.mp3';
  var musicActive = false;
  function syncDoomMusic() {
    var active = doomMode && state.sound && state.masterVolume>0 && !document.hidden && (game.mode === 'play' || game.mode === 'free');
    if (active === musicActive) return;
    musicActive = active;
    if (active) doomMusic.play().catch(function () { musicActive = false; });
    else doomMusic.pause();
  }
  function toggleDoom() {
    if (!stroller || playerMode()) return;
    doomMode = !doomMode; document.body.classList.toggle('doom', doomMode);
    Object.keys(keys).forEach(function (k) { keys[k] = false; });
    syncDoomMusic();
    if (doomMode) doomHorde = DoomBirds.create([
      { kind: 'waterbird', birds: mallards.birds }, { kind: 'pigeon', birds: pigeons.birds },
      { kind: 'gull', birds: gulls.birds }, { kind: 'forest', birds: forestBirds.birds },
      { kind: 'small', birds: smallWildlife.birds }
    ], doomGround, rng(901 + doomKills), car);
    $('doomScore').hidden = !doomMode;
    $('modeToast').textContent = doomMode ? 'DOOM ON' : 'DOOM OFF';
    $('modeToast').classList.add('show');
    clearTimeout(toggleDoom.toast); toggleDoom.toast = setTimeout(function () { $('modeToast').classList.remove('show'); }, 2200);
  }

  var stage = document.getElementById('stage');
  var canvas = document.getElementById('c');
  var statusEl = document.getElementById('status');
  var gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: false });
  if (!gl) { statusEl.textContent = 'WebGL2 недоступен'; return; }

  function readSaved() { try { return JSON.parse(localStorage.getItem('pixel-park') || '{}'); } catch (e) { return {}; } }
  function readQuery() {
    var q = new URLSearchParams(location.search), out = {};
    Object.keys(DEFAULTS).forEach(function (k) {
      if (!q.has(k)) return;
      var v = q.get(k), d = DEFAULTS[k];
      out[k] = typeof d === 'number' ? Number(v) : typeof d === 'boolean' ? v !== '0' && v !== 'false' : v;
    });
    return out;
  }
  function save() { try { localStorage.setItem('pixel-park', JSON.stringify(state)); } catch (e) { /* private mode */ } }

  // ------------------------------------------------------------- shaders ---

  // One colour stage for points and ground: fog, then accent / source /
  // nearest-palette with an optional 4x4 Bayer offset in buffer pixels.
  var COLOR = '' +
    'uniform int uMode, uPalN;\n' +
    'uniform vec3 uAccent, uBg;\n' +
    'uniform vec3 uPal[16];\n' +
    'uniform float uDither, uSpread, uNatural, uDay;\n' +
    'const float B[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);\n' +
    'float bayer() { ivec2 q = ivec2(gl_FragCoord.xy) & 3; return (B[q.x + 4 * q.y] + 0.5) / 16.0; }\n' +
    'vec3 acesTone(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }\n' +
    'vec3 colorize(vec3 c, float fog) {\n' +
    '  float t = uDither > 0.5 ? bayer() : 0.5;\n' +
    '  if (uMode == 0) {\n' +
    '    float k = (0.25 + 0.9 * dot(c, vec3(0.299, 0.587, 0.114))) * (1.0 - 0.85 * fog);\n' +
    '    if (uDither > 0.5) k = floor(k * 4.0 + t) / 4.0;\n' +
    '    return uAccent * k;\n' +
    '  }\n' +
    '  c = mix(c, uBg, fog);\n' +
    '  if (uMode == 1) {\n' +
    '    if (uNatural > 0.5) {\n' +
    '      vec3 lin = max(c, 0.0); lin *= lin;\n' +
    '      vec3 mapped = acesTone(lin * 0.78) * 1.064;\n' +
    '      c = sqrt(clamp(mapped, 0.0, 1.0));\n' +
    '    }\n' +
    '    return c;\n' +
    '  }\n' +
    '  c += (t - 0.5) * uSpread;\n' +
    '  vec3 best = uPal[0]; float bd = 1e9;\n' +
    '  for (int i = 0; i < 16; i++) {\n' +
    '    if (i >= uPalN) break;\n' +
    '    vec3 e = c - uPal[i]; float dd = dot(e, e);\n' +
    '    if (dd < bd) { bd = dd; best = uPal[i]; }\n' +
    '  }\n' +
    '  return best;\n' +
    '}\n' +
    'vec3 colorizeFog(vec3 c, float fog, vec3 fogCol) {\n' +
    '  if (uMode == 1 && uNatural > 0.5) return colorize(mix(c, fogCol, fog), 0.0);\n' +
    '  return colorize(c, fog);\n' +
    '}\n';

  var SHADOW_SAMPLE_GLSL = `
    uniform highp sampler2DShadow uSunShadow;
    uniform mat4 uSunMatrix;
    uniform float uSunShadowStrength, uSunTexel;
    vec2 sampleSunShadow(vec3 worldPos, float bias) {
      if (uSunShadowStrength <= 0.001) return vec2(1.0, 0.0);
      vec4 lp = uSunMatrix * vec4(worldPos, 1.0);
      vec3 sc = lp.xyz / lp.w * 0.5 + 0.5;
      float edge = max(abs(sc.x * 2.0 - 1.0), abs(sc.y * 2.0 - 1.0));
      if (edge >= 0.996 || sc.z >= 1.0) return vec2(1.0, 0.0);
      float z = sc.z - bias;
      float r = uSunTexel * 1.35;
      float vis = 0.25 * (
        texture(uSunShadow, vec3(sc.xy + vec2(-0.62, -0.24) * r, z)) +
        texture(uSunShadow, vec3(sc.xy + vec2( 0.24, -0.62) * r, z)) +
        texture(uSunShadow, vec3(sc.xy + vec2( 0.62,  0.24) * r, z)) +
        texture(uSunShadow, vec3(sc.xy + vec2(-0.24,  0.62) * r, z))
      );
      float cover = (1.0 - smoothstep(0.80, 0.996, edge)) * uSunShadowStrength;
      return vec2(mix(1.0, vis, cover), cover);
    }
  `;

  // Points. Alpha below 0.75 marks emissive points (lamps, beacons) that
  // ignore the night dimming. uAnim 1 = fountain: aPos.xz is a jet's reach,
  // aPos.y its phase, the drop flies a parabola over time.
  var PTS_VS = '#version 300 es\n' +
    'layout(location = 0) in vec3 aPos;\n' +
    'layout(location = 1) in vec4 aCol;\n' +
    'layout(location = 2) in float aSize;\n' +
    'layout(location = 3) in mat4 aInstance;\n' +
    'uniform bool uInstanced;\n' +
    'uniform float uDensity;\n' +
    'uniform mat4 uModel, uView, uProj;\n' +
    'uniform vec3 uEye, uBg;\n' +
    'uniform float uFocal, uFogNear, uFogFar, uMaxPt, uLight, uTime, uAnim, uNatural, uRound, uDay;\n' +
    'flat out vec3 vCol, vFogCol;\n' +
    'flat out vec2 vRot;\n' +
    'flat out float vFog, vOrganic, vPointSize, vPhase;\n' +
    'void main() {\n' +
    '  vec3 p = aPos;\n' +
    '  vOrganic = aCol.a > 0.9 && aCol.a < 0.98 ? 1.0 : 0.0;\n' +
    '  float seed = fract(sin(dot(aPos.xz,vec2(12.9898,78.233)))*43758.5453);\n' +
    '  float a = seed * 6.2831853;\n' +
    '  vRot = vec2(cos(a), sin(a));\n' +
    '  vPhase = seed * 30.0;\n' +
    '  if (vOrganic > 0.5 && uNatural > 0.5) {\n' +
    '    float wind = sin(uTime * 1.1 + aPos.y * .7 + aPos.x * .3) * .045;\n' +
    '    p.xz += vec2(wind, wind * .6) * smoothstep(3., 15., aPos.y);\n' +
    '  }\n' +
    '  if (uAnim > 0.5) {\n' +
    '    float ph = fract(aPos.y + uTime * 0.55), reach = length(aPos.xz);\n' +
    '    p = vec3(aPos.x * ph, 0.6 + (5.5 - reach) * 4.0 * ph * (1.0 - ph), aPos.z * ph);\n' +
    '  }\n' +
    '  vec4 world = (uInstanced ? aInstance : uModel) * vec4(p, 1.0);\n' +
    '  vec4 v = uView * world;\n' +
    '  gl_Position = uProj * v;\n' +
    '  gl_PointSize = clamp(2.0 * aSize * uDensity * uFocal / max(-v.z, 1e-3) * mix(1., 1.18, uNatural * max(vOrganic,uRound)), 1.0, uMaxPt);\n' +
    '  vPointSize = gl_PointSize;\n' +
    '  float em = aCol.a < 0.75 ? 1.0 : 0.0;\n' +
    '  vCol = aCol.rgb * mix(uLight, 1.15, em);\n' +
    '  float dist = -v.z;\n' +
    '  float fogT = uNatural > 0.5 ? clamp((dist - uFogNear * 0.45) / max(uFogFar - uFogNear * 0.45, 1.0), 0.0, 1.0) : smoothstep(uFogNear, uFogFar, dist);\n' +
    '  float fogCurve = uNatural > 0.5 ? clamp((fogT * fogT * (3.0 - 2.0 * fogT)) * 0.84 + fogT * fogT * 0.16, 0.0, 1.0) : fogT;\n' +
    '  vFog = fogCurve * (1.0 - 0.6 * em);\n' +
    '  vec3 ray = normalize(world.xyz - uEye);\n' +
    '  vec3 horizon = mix(vec3(.76,.83,.89), vec3(.48,.66,.84), smoothstep(0., .28, max(ray.y, 0.)));\n' +
    '  float sun = max(dot(ray, normalize(vec3(-.45,.82,-.32))), 0.);\n' +
    '  horizon += vec3(1.,.87,.62) * (.12 * pow(sun, 5.) + .14 * pow(sun, 24.));\n' +
    '  vFogCol = mix(uBg, horizon, uDay);\n' +
    '}\n';
  var PTS_FS = '#version 300 es\n' +
    'precision highp float;\n' +
    'flat in vec3 vCol, vFogCol;\n' +
    'flat in vec2 vRot;\n' +
    'flat in float vFog, vOrganic, vPointSize, vPhase;\n' +
    'uniform float uRound;\n' +
    'uniform sampler2D uFoliage;\n' +
    'uniform vec3 uPointSun;\n' + COLOR +
    'out vec4 o;\n' +
    'void main() {\n' +
    '  vec3 c = vCol; float coverage = 1.;\n' +
    '  if (uNatural > .5 && vPointSize > 1.5 && max(vOrganic,uRound) > .5) {\n' +
    '    vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q,q);\n' +
    '    float edge = max(.025, 2. / vPointSize);\n' +
    '    coverage = 1. - smoothstep(1. - edge, 1., r);\n' +
    '    if (coverage < .05) discard;\n' +
    '    if (vOrganic > .5) {\n' +
    '      vec3 n = vec3(q.x,-q.y,sqrt(max(0.,1.-r)));\n' +
    '      float sunShade = .94 + .16 * max(0.,dot(n,uPointSun));\n' +
    '      if (vPointSize > 3.0) {\n' +
    '        float angle = atan(q.y,q.x);\n' +
    '        float outline = r * (1. + .13 * sin(angle * 7. + vPhase));\n' +
    '        coverage *= 1. - smoothstep(.78,1.,outline);\n' +
    '        vec2 uv = vec2(vRot.x * q.x - vRot.y * q.y, vRot.y * q.x + vRot.x * q.y) * .5 + .5;\n' +
    '        vec2 leaf = texture(uFoliage, uv).rg;\n' +
    '        float leafMix = smoothstep(3.,14.,vPointSize);\n' +
    '        coverage *= mix(1.,leaf.r,leafMix);\n' +
    '        c *= sunShade * mix(1.,.74 + leaf.g * .4,leafMix);\n' +
    '      } else {\n' +
    '        c *= sunShade;\n' +
    '      }\n' +
    '      if (coverage < .05) discard;\n' +
    '    }\n' +
    '  }\n' +
    '  o = vec4(colorizeFog(c, vFog, vFogCol), coverage);\n' +
    '}\n';

  var GROUND_VS = '#version 300 es\n' +
    'layout(location = 0) in vec2 aXZ;\n' +
    'uniform mat4 uView, uProj;\n' +
    'uniform vec4 uRampFrame, uRampShape;\n' +
    'uniform int uRampPass;\n' +
    'out vec2 vXZ;\n' +
    'out float vDist;\n' +
    'out float vRampHeight;\n' +
    'float ease(float t){t=clamp(t,0.,1.);return t*t*(3.-2.*t);}\n' +
    'void main() {\n' +
    '  float height=0.;\n' +
    '  if(uRampPass==1){\n' +
    '    vec2 delta=aXZ-uRampFrame.xy;\n' +
    '    float s=dot(delta,uRampFrame.zw),l=abs(delta.x*uRampFrame.w-delta.y*uRampFrame.z);\n' +
    '    float widening=ease((s+8.)/10.),core=7.5+8.5*widening,outer=9.5+12.5*widening;\n' +
    '    height=uRampShape.z*min(ease((s-uRampShape.x)/14.),1.-ease(s/uRampShape.y))*(1.-ease((l-core)/(outer-core)));\n' +
    '  }\n' +
    '  vec4 v = uView * vec4(aXZ.x, height+float(uRampPass)*0.012, aXZ.y, 1.0);\n' +
    '  gl_Position = uProj * v;\n' +
    '  vXZ = aXZ; vDist = -v.z; vRampHeight=height;\n' +
    '}\n';
  var GROUND_FS = `#version 300 es
    precision highp float;
    precision highp int;
    in vec2 vXZ;
    in float vDist;
    in float vRampHeight;
    uniform int uRampPass;
    uniform sampler2D uGround,uAlbedo,uShadow,uAsphaltDetail,uEarthDetail,uPavementDistance,uForestContacts;
    uniform sampler2D uWaterMirror;
    uniform vec2 uScenePixel,uGroundSize;
    uniform float uMirrorStrength;
    uniform vec4 uWakeRegion,uWakeSamples[${ParkWake.capacity}];
    uniform vec3 uEye;
    uniform vec4 uStroller;
    uniform vec4 uTrainContact[4],uFrame,uPavementFrame,uForestContactFrame;
    uniform vec4 uRampFrame,uRampShape;
    uniform float uTime,uFogNear,uFogFar,uLight;
  ` + COLOR + ParkAtmosphere.glsl + SHADOW_SAMPLE_GLSL + `
    out vec4 o;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    int groundCell(vec2 uv){return int(texture(uGround,uv).r*255.+.5);}
    int category(vec2 uv){return groundCell(uv)&31;}
    bool paved(int c){return c==2||c==3||c==9||c==11;}
    float boatWake(vec2 p,float pixel){
      vec2 domain=p-uWakeRegion.xy;
      if(uWakeRegion.w<=0.||dot(domain,domain)>uWakeRegion.z)return 0.;
      float wake=0.;
      for(int i=0;i<${ParkWake.capacity};i++){
        if(float(i)>=uWakeRegion.w)break;
        vec4 samplePoint=uWakeSamples[i];
        vec2 delta=p-samplePoint.xy;
        if(dot(delta,delta)>5.)continue;
        float age=samplePoint.w;
        vec2 direction=vec2(sin(samplePoint.z),-cos(samplePoint.z));
        float across=abs(dot(delta,vec2(-direction.y,direction.x))),back=-dot(delta,direction);
        float spread=.32+age*.76;
        float curve=across*across/(across+.18);
        float crest=abs(back-.07-age*.28+curve*.33);
        float fade=1.-smoothstep(.08,${ParkWake.lifetime},age);
        float side=(1.-smoothstep(spread*.44,spread,across))*(.32+.68*smoothstep(.03,.24,across));
        float width=.026+age*.023;
        float a=(1.-smoothstep(width,width+max(.027,pixel*.65),crest))*side*fade;
        wake=max(wake,a);
      }
      return wake*(1.-smoothstep(.08,.29,pixel));
    }
    float recordedAsphalt(vec2 p,float along,float across){
      float bridge=smoothstep(uRampShape.x-9.,uRampShape.x+2.,along)*
        (1.-smoothstep(22.,32.,along))*(1.-smoothstep(6.5,11.,across));
      float plaza=smoothstep(-30.,-20.,p.x)*(1.-smoothstep(60.,67.,p.x))*
        smoothstep(-441.,-428.,p.y)*(1.-smoothstep(-366.,-349.,p.y));
      float avenueX=19.06+.22*(p.y+369.17);
      float avenue=smoothstep(-393.,-380.,p.y)*(1.-smoothstep(-294.,-275.,p.y))*
        (1.-smoothstep(5.5,12.,abs(p.x-avenueX)));
      return max(bridge,max(plaza,avenue));
    }
    float asphaltCrack(vec2 p,float pixel){
      vec2 tile=floor(p/6.);
      float gate=step(.82,hash(tile+vec2(19.,7.)));
      vec2 local=fract(p/6.);
      float seed=hash(tile+vec2(3.,23.));
      float center=.18+.64*seed+(local.y-.5)*(.32*(hash(tile+vec2(7.,13.))-.5))
        +.025*sin(local.y*15.+seed*9.);
      float distance=abs(local.x-center)*6.;
      float lengthMask=smoothstep(.06,.19,local.y)*(1.-smoothstep(.75,.91,local.y));
      return gate*lengthMask*(1.-smoothstep(.012,.022+pixel,distance));
    }
    vec3 trailAsphalt(int trail,float pixel,float grain){
      float wear=skyNoise(vXZ*.82),broad=skyNoise(vXZ*.20);
      float detail=1.-smoothstep(.07,.30,pixel);
      float aggregate=texture(uAsphaltDetail,vXZ/1.22).r-.5;
      float repairs=smoothstep(.56,.66,wear)*smoothstep(.44,.60,broad);
      vec3 base=trail==1?vec3(.455,.440,.411):
        trail==2?vec3(.365,.393,.428):vec3(.438,.425,.405);
      vec3 color=base*(.91+.17*broad)+aggregate*.16*detail+grain*.054;
      color+=vec3(.11,.10,.086)*repairs*(trail==2?.5:1.);
      if(trail!=2)color*=1.-asphaltCrack(vXZ,pixel)*.15*detail;
      return color;
    }
    vec3 vergeColor(int cat,vec3 sat,float near,float h,float canopy){
      vec3 base=cat==8?mix(vec3(.26,.25,.15),sat,.25)*(.85+.3*h*near):
        mix(vec3(.33,.50,.22),sat,.45)*(.92+.16*h*near);
      if(uNatural<.5){
        if(cat==8&&h>.88)base=mix(base,h>.96?vec3(.78,.55,.22):vec3(.52,.40,.20),near*.6);
        return base;
      }
      vec2 t=texture(uEarthDetail,mat2(.93,.37,-.37,.93)*vXZ/2.35).rg;
      float field=skyNoise(vXZ*.28);
      vec3 turf=mix(vec3(.25,.36,.16),vec3(.38,.49,.215),field);
      vec3 earth=mix(vec3(.22,.245,.13),vec3(.33,.34,.18),field);
      vec3 leaf=mix(vec3(.42,.29,.13),vec3(.64,.50,.24),t.x);
      float cover=smoothstep(.12,.64,canopy);
      vec3 undergrowth=mix(mix(turf,earth,cover),leaf,t.y*mix(.24,.85,cover));
      return mix(undergrowth*(.82+.34*t.x),sat,.15);
    }
    vec3 landPaint(int paintCat,vec3 sat,float near,float pixel,float grain,float h,float canopy,float bridgeS,float bridgeL){
      if(paintCat==2||paintCat==11){
        vec2 size=paintCat==11?vec2(.48,.48):vec2(.6,.3);
        vec2 p=vXZ;
        p.x+=mod(floor(p.y/size.y),2.)*size.x*.5;
        vec2 cell=floor(p/size),edge=min(fract(p/size),1.-fract(p/size))*size;
        float joint=1.-smoothstep(.009,.009+max(pixel,.004),min(edge.x,edge.y));
        float jointFade=1.-smoothstep(.06,.25,pixel);
        float tile=hash(cell);
        vec3 stone=paintCat==11?mix(vec3(.58,.54,.48),vec3(.72,.68,.59),tile):mix(vec3(.62,.61,.55),vec3(.77,.73,.65),tile);
        stone=mix(stone,vec3(.57,.43,.34),step(.91,tile)*.35);
        vec3 col=mix(vec3(.67,.64,.57),stone,jointFade);
        col*=1.-joint*.25*jointFade;
        return col+grain*.10;
      }
      if(paintCat==3||paintCat==9){
        float wear=skyNoise(vXZ*.35);
        float fine=hash(floor(vXZ/.09))-.5;
        vec3 col=vec3(.43,.44,.45)*(.96+.07*wear)+fine*.018*(1.-smoothstep(.08,.2,pixel));
        if(paintCat==3&&uNatural>.5){
          float weight=recordedAsphalt(vXZ,bridgeS,bridgeL);
          if(weight>.001){
            float aggregate=texture(uAsphaltDetail,vXZ/1.24).r-.5;
            vec3 photographed=vec3(.565,.555,.53)*(.965+.065*wear)+aggregate*.28;
            col=mix(col,photographed,weight);
          }
        }
        bool entrance=vXZ.x>-24.&&vXZ.x<60.&&vXZ.y>-444.&&vXZ.y<-365.;
        if(paintCat==3&&entrance&&vDist<45.){
          float detail=1.-smoothstep(25.,45.,vDist);
          col*=1.-.23*asphaltCrack(vXZ,pixel)*detail;
        }
        return col;
      }
      if(paintCat==1||paintCat==8)return vergeColor(paintCat,sat,near,h,canopy);
      if(paintCat==7)return mix(sat,vec3(.25,.58,.28),.3)*(mod(floor(vXZ.x/4.),2.)>.5?1.:.9);
      return sat*(.94+grain*.15);
    }
    vec3 waterSurface(vec2 uv,vec3 sat,float pixel){
      float w=sin(vXZ.x*.45+uTime*.9)*sin(vXZ.y*.6-uTime*1.2);
      vec3 col=mix(vec3(.17,.32,.30),sat,.35)+(w>.82?vec3(.18):vec3(0.));
      if(uNatural>.5){
        vec3 v=normalize(uEye-vec3(vXZ.x,0.,vXZ.y));
        float shallow=0.,nearLand=0.;
        if(vDist<120.){
          vec2 o1=vec2(.75)/uFrame.zw,o2=vec2(2.3)/uFrame.zw;
          nearLand=.25*((category(uv+vec2(o1.x,0.))!=4?1.:0.)+(category(uv-vec2(o1.x,0.))!=4?1.:0.)+
            (category(uv+vec2(0.,o1.y))!=4?1.:0.)+(category(uv-vec2(0.,o1.y))!=4?1.:0.));
          float midLand=.25*((category(uv+vec2(o2.x,o2.y))!=4?1.:0.)+(category(uv+vec2(-o2.x,o2.y))!=4?1.:0.)+
            (category(uv+vec2(o2.x,-o2.y))!=4?1.:0.)+(category(uv+vec2(-o2.x,-o2.y))!=4?1.:0.));
          shallow=clamp(nearLand*.68+midLand*.42,0.,1.);
        }
        float distortion=skyNoise(vXZ*.13)*3.;
        float a=dot(vXZ,vec2(.74,.32))*2.1+uTime*.75+distortion;
        float b=dot(vXZ,vec2(-.38,.93))*3.7-uTime*1.1+distortion*.7;
        float ripple=dot(vXZ,vec2(.31,-.84))*6.2+uTime*1.3+distortion*1.6;
        float detail=(1.-smoothstep(45.,125.,vDist))*(1.-smoothstep(.13,.56,pixel));
        float amp=mix(1.,.55,shallow)*detail;
        vec3 n=normalize(vec3((cos(a)*.013+cos(b)*.009+sin(ripple)*.006)*amp,1.,
          (sin(a)*.016+cos(b)*.007+cos(ripple)*.006)*amp));
        float fresnel=.025+.975*pow(1.-max(0.,dot(n,v)),5.);
        vec3 reflection=daylightSky(reflect(-v,n),uTime);
        reflection=mix(vec3(.035,.055,.075),reflection,uDay);
        if(uMirrorStrength>0. && vDist<100.){
          vec2 mirrorUV=gl_FragCoord.xy*uScenePixel;
          vec2 border=min(mirrorUV,1.-mirrorUV);
          float rippleScale=smoothstep(0.,.035,min(border.x,border.y));
          vec4 mirror=texture(uWaterMirror,mirrorUV+n.xz*.37*rippleScale);
          reflection+=(mirror.rgb-reflection*mirror.a)*uMirrorStrength*(1.-smoothstep(45.,100.,vDist));
        }
        vec3 deep=mix(vec3(.065,.20,.205),sat,.14);
        vec3 shallowTint=mix(vec3(.13,.25,.20),sat,.22);
        vec3 waterBody=mix(deep,shallowTint,smoothstep(0.,.85,shallow));
        col=mix(waterBody,reflection,mix(.22,.14,shallow)+.75*fresnel);
        float glint=pow(max(0.,dot(n,normalize(v+SUN))),190.);
        col+=vec3(1.,.88,.64)*glint*.8*uDay*detail;
        if(shallow>.08&&vDist<75.){
          float lap=sin(uTime*1.5-shallow*13.+skyNoise(vXZ*.9)*3.2);
          float foam=smoothstep(.65,.98,lap)*smoothstep(.15,.75,nearLand)*(1.-smoothstep(35.,75.,vDist));
          col=mix(col,vec3(.56,.68,.64),foam*.24*uDay);
        }
      }
      return mix(col,vec3(.57,.73,.72),boatWake(vXZ,pixel)*.40);
    }
    void main(){
      vec2 uv=(vXZ-uFrame.xy)/uFrame.zw;
      int cell=groundCell(uv),cat=cell&31,trail=cell>>5;
      if(uRampPass==1&&(vRampHeight<.002||cat==4))discard;
      vec3 shading=texture(uShadow,uv).rgb;
      // Collision cells are wider than the rail meshes; keep their exposed edges asphalt.
      vec2 bridgeDelta=vXZ-uRampFrame.xy;
      float bridgeS=dot(bridgeDelta,uRampFrame.zw);
      float bridgeL=abs(bridgeDelta.x*uRampFrame.w-bridgeDelta.y*uRampFrame.z);
      bool onBridge=bridgeS>=uRampShape.x&&bridgeS<=0.&&bridgeL<5.;
      if(cat==13&&onBridge)cat=3;
      vec3 sat=pow(texture(uAlbedo,uv).rgb,vec3(.8))*1.2;
      float near=1.-smoothstep(12.,45.,vDist);
      // Fade subpixel grain and joints before they shimmer while moving.
      float pixel=max(length(dFdx(vXZ)),length(dFdy(vXZ)));
      float grain=(hash(floor(vXZ/.06))-.5)*(1.-smoothstep(.025,.12,pixel));
      float h=hash(floor(vXZ/.15));
      int paintCat=trail>=6&&!paved(cat)?(trail==6?3:2):cat;
      vec3 c=cat==4?waterSurface(uv,sat,pixel):landPaint(paintCat,sat,near,pixel,grain,h,shading.r,bridgeS,bridgeL);
      // Smooth 0.4 m raster stair-stepping at surface and shoreline borders.
      if(uNatural>.5&&vDist<80.&&trail==0&&!onBridge&&uGroundSize.x>1.){
        vec2 gp=uv*uGroundSize-.5;
        vec2 f=fract(gp);
        vec2 b=(floor(gp)+.5)/uGroundSize;
        vec2 stepUV=1./uGroundSize;
        int c00=category(b),c10=category(b+vec2(stepUV.x,0.)),
            c01=category(b+vec2(0.,stepUV.y)),c11=category(b+stepUV);
        if(c00!=c10||c00!=c01||c00!=c11){
          float jitter=(skyNoise(vXZ*3.6)-.5)*.22;
          vec2 fj=clamp(f+vec2(jitter,-jitter),0.,1.);
          float w00=(1.-fj.x)*(1.-fj.y),w10=fj.x*(1.-fj.y),w01=(1.-fj.x)*fj.y,w11=fj.x*fj.y;
          float wSelf=(c00==cat?w00:0.)+(c10==cat?w10:0.)+(c01==cat?w01:0.)+(c11==cat?w11:0.);
          int other=c00!=cat?c00:c10!=cat?c10:c01!=cat?c01:c11;
          float wOther=1.-wSelf;
          if(cat==4||other==4){
            int landCat=cat==4?other:cat;
            vec3 bankCol=landPaint(landCat,sat,near,pixel,grain,h,shading.r,bridgeS,bridgeL)*vec3(.82,.84,.78);
            vec3 waterCol=cat==4?c:waterSurface(uv,sat,pixel);
            float waterWeight=cat==4?wSelf:wOther;
            float shoreBlend=smoothstep(.16,.84,waterWeight);
            c=mix(bankCol,waterCol,shoreBlend);
          }else if(wOther>.01){
            vec3 otherCol=landPaint(other,sat,near,pixel,grain,h,shading.r,bridgeS,bridgeL);
            c=mix(otherCol,c,smoothstep(.22,.78,wSelf));
          }
        }
      }
      if(trail==0||trail==4){
        if(trail==4&&cat!=4)c=vergeColor(cat,sat,near,h,shading.r);
      }else{
        float distance=textureLod(uPavementDistance,(vXZ-uPavementFrame.xy)/uPavementFrame.zw,0.).r*2.-1.;
        float edge=clamp(pixel*.65,.055,.26), coverage=smoothstep(-edge,edge,distance);
        bool pavedJunction=cat==9||(cat==11&&trail!=1)||(trail==1&&cat==3)||(trail==3&&cat==2)||(trail==5&&cat==3);
        vec3 surface=c;
        if(coverage>0.){
          if(trail<4)surface=trailAsphalt(trail,pixel,grain);
          else if(trail==5){
            vec2 p=vXZ*5.1;
            p.x+=.5*mod(floor(p.y),2.);
            vec2 seam=min(fract(p),1.-fract(p));
            float tone=hash(floor(p)),joint=1.-smoothstep(.033,.13,min(seam.x,seam.y));
            float detail=1.-smoothstep(.05,.22,pixel);
            surface=mix(vec3(.44,.38,.33),mix(vec3(.39,.30,.25),vec3(.57,.52,.47),tone),detail);
            surface*=1.-joint*.26*detail;
          }else{
            float curb=smoothstep(-.05,edge,distance)*(1.-smoothstep(.11,.23+edge,distance));
            surface=mix(surface,vec3(.57,.55,.49),curb*.54*(1.-smoothstep(22.,52.,vDist)));
          }
        }
        vec3 border=trail<6&&pavedJunction?c:surface;
        if(coverage<1.&&!(trail<6&&pavedJunction))border=vergeColor(cat,sat,near,h,shading.r);
        c=mix(border,surface,coverage);
      }
      float contact=shading.b;
      for(int i=0;i<4;i++){
        vec2 d=(vXZ-uTrainContact[i].xy)/uTrainContact[i].zw;
        contact=max(contact,(1.-smoothstep(.65,1.3,length(d)))*.20);
      }
      float furnitureShade=0.;
      vec2 contactUV=vXZ-uForestContactFrame.xy;
      if(cat!=4&&all(greaterThanEqual(contactUV,vec2(0.)))&&all(lessThan(contactUV,uForestContactFrame.zw))){
        furnitureShade=textureLod(uForestContacts,contactUV/uForestContactFrame.zw,0.).r;
      }
      if(uNatural>.5&&cat!=4){
        float dapple=.78+.22*skyNoise(vXZ*1.7+vec2(sin(uTime*.5)*.12,0.));
        vec2 dyn=sampleSunShadow(vec3(vXZ.x,vRampHeight+.03,vXZ.y),.00075);
        float solidShade=mix(shading.g,(1.-dyn.x)*.82,dyn.y);
        float occlusion=max(shading.r*dapple,solidShade);
        c*=mix(vec3(1.06,1.03,.96),vec3(.50,.60,.76),occlusion*uDay);
        vec2 actorDelta=vXZ-uStroller.xy;
        vec2 d=mat2(cos(uStroller.z),-sin(uStroller.z),sin(uStroller.z),cos(uStroller.z))*actorDelta;
        vec2 footprint=uStroller.w<.5?vec2(.42,.78):uStroller.w<1.5?vec2(.38,.35):vec2(.73,1.18);
        float actorShade=(1.-smoothstep(.35,1.,length(d/footprint)))*(dyn.y>.5?.16:.27);
        if(dyn.y<.5&&uStroller.w>.5&&uStroller.w<1.5&&dot(actorDelta,actorDelta)<2.4){
          vec2 away=normalize(-SUN.xz);
          float reach=clamp(dot(actorDelta,away),0.,1.14);
          float width=mix(.20,.31,reach/1.14);
          float softShadow=(1.-smoothstep(.08,width,length(actorDelta-away*reach)))*.32*uDay;
          actorShade=max(actorShade,softShadow);
        }
        if(uStroller.w<2.5)contact+=actorShade*(1.-contact);
      }
      c*=1.-max(contact,furnitureShade);
      vec3 viewRay=normalize(vec3(vXZ.x,vRampHeight,vXZ.y)-uEye);
      float fog=uNatural>.5?aerialFogFactor(vDist,uFogNear,uFogFar):smoothstep(uFogNear,uFogFar,vDist);
      vec3 fogCol=aerialFogColor(viewRay,uDay,uBg);
      o=vec4(colorizeFog(c*uLight,fog,fogCol),1.);
    }
  `;

  var MESH_VS = `#version 300 es
    layout(location=0) in vec3 aPos;
    layout(location=1) in vec3 aNormal;
    layout(location=2) in vec3 aColor;
    layout(location=3) in float aMaterial;
    layout(location=4) in mat4 aInstance;
    uniform bool uInstanced;
    uniform mat4 uView,uProj,uModel;
    out vec3 vPos,vNormal,vColor,vLocal;
    flat out float vMaterial;
    out float vDistance;
    void main(){
      mat4 m=uInstanced?aInstance:uModel;
      vec4 world=m*vec4(aPos,1.),p=uView*world;gl_Position=uProj*p;
      vPos=world.xyz;vLocal=aPos;vNormal=mat3(m)*aNormal;vColor=aColor;vMaterial=aMaterial;vDistance=-p.z;}
  `;
  var MESH_FS = `#version 300 es
    precision highp float;
    in vec3 vPos,vNormal,vColor,vLocal;
    flat in float vMaterial;
    in float vDistance;
    uniform vec3 uEye;
    uniform sampler2D uTicketAtlas,uRideAtlas,uShoreAtlas,uVerandaAtlas,uPlanetariumAtlas,uCanopyShade;
    uniform vec4 uShadeFrame;
    uniform float uFogNear,uFogFar,uLight,uTime,uMeshCoverage;
  ` + COLOR + ParkAtmosphere.glsl + SHADOW_SAMPLE_GLSL + `
    out vec4 o;
    float cellHash(vec3 p){return fract(sin(dot(p,vec3(17.1,89.7,43.2)))*43758.5453);}
    float smoothNoise(vec3 p){
      vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      float n000=cellHash(i),n100=cellHash(i+vec3(1.,0.,0.));
      float n010=cellHash(i+vec3(0.,1.,0.)),n110=cellHash(i+vec3(1.,1.,0.));
      float n001=cellHash(i+vec3(0.,0.,1.)),n101=cellHash(i+vec3(1.,0.,1.));
      float n011=cellHash(i+vec3(0.,1.,1.)),n111=cellHash(i+vec3(1.,1.,1.));
      float nx00=mix(n000,n100,f.x),nx10=mix(n010,n110,f.x);
      float nx01=mix(n001,n101,f.x),nx11=mix(n011,n111,f.x);
      return mix(mix(nx00,nx10,f.y),mix(nx01,nx11,f.y),f.z);
    }
    void main(){
      vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;
      vec3 light=SUN;
      float ndl=max(0.,dot(n,light));
      float shade=.58+.42*ndl;
      float sunVis=1.;
      if(uNatural>.5&&uDay>.5&&ndl>.001&&uSunShadowStrength>.001){
        sunVis=sampleSunShadow(vPos+n*.045,mix(.0016,.00045,ndl)).x;
      }
      vec3 c=vColor;
      vec3 spec=vec3(0.);
      bool isSign=false;
      float detail=1.-smoothstep(35.,100.,vDistance);
      if(vMaterial==1.&&detail>0.){
        float fine=1.-smoothstep(.02,.12,length(fwidth(vPos)));
        float plaster=smoothNoise(vPos*7.)*.6+smoothNoise(vPos*22.)*.4;
        c*=mix(1.,.93+.14*plaster,detail*(.45+.55*fine));
      }
      if(vMaterial==4.)c*=mix(1.,.88+.12*step(.08,fract(vPos.x*2.+vPos.z*.25)),detail);
      if(vMaterial==2.){
        float sp=.14*pow(max(0.,dot(reflect(-light,n),normalize(uEye-vPos))),20.);
        shade+=sp; spec+=vec3(1.,.96,.88)*sp*sunVis*uDay;
      }
      if(vMaterial==5.&&detail>0.){
        float grain=smoothNoise(vec3(vPos.x*22.,vPos.y*2.4,vPos.z*22.))*.65+smoothNoise(vec3(vPos.x*48.,vPos.y*7.,vPos.z*48.))*.35;
        c*=mix(1.,.78+.36*grain,detail);
      }
      if(vMaterial==3.){
        float f=pow(1.-abs(dot(n,normalize(uEye-vPos))),3.);
        c=mix(c,vec3(.61,.72,.77),.22+f*.42);
        shade=.8+.2*max(0.,n.y);
      }
      if(vMaterial==6.){c=texture(uTicketAtlas,vColor.rg).rgb;shade=.94;isSign=true;}
      if(vMaterial==9.){c=texture(uRideAtlas,vColor.rg).rgb;shade=.88+.12*ndl;isSign=true;}
      if(vMaterial==13.){c=texture(uShoreAtlas,vColor.rg).rgb;shade=.94;isSign=true;}
      if(vMaterial==15.){c=texture(uVerandaAtlas,vColor.rg).rgb;shade=.94;isSign=true;}
      if(vMaterial==19.){c=texture(uPlanetariumAtlas,vColor.rg).rgb;shade=.96;isSign=true;}
      if(vMaterial==14.){
        vec3 across=normalize(vec3(n.z,0.,-n.x));
        float row=vPos.y*7.,u=dot(vPos,across)*3.2+floor(row)*.5;
        float edge=1.-smoothstep(.025,.075,abs(fract(row)-.5));
        float seam=1.-smoothstep(.015,.04,abs(fract(u)-.5));
        c*=mix(1.,.93+.11*cellHash(vec3(floor(u),floor(row),0.))-edge*.22-seam*.12,detail);
      }
      if(vMaterial==10.){
        c*=mix(1.,.97+.05*smoothNoise(vPos*32.),detail);
        shade=.68+.32*ndl;
        float sp=.18*pow(max(0.,dot(reflect(-light,n),normalize(uEye-vPos))),36.)*uDay;
        spec+=vec3(1.,.97,.90)*sp*sunVis;
      }
      if(vMaterial==11.){
        vec3 across=normalize(vec3(n.z,0.,-n.x));
        float u=dot(vPos,across),wave=sin(u*19.);
        float joint=1.-smoothstep(.015,.055,abs(fract(vPos.y*4.+wave*.055)-.5));
        c*=mix(1.,.96+.04*wave-joint*.22,detail);
        vec3 roofNormal=normalize(n+across*cos(u*19.)*.10*detail);
        ndl=max(0.,dot(roofNormal,light));
        shade=.64+.36*ndl;
      }
      if(vMaterial==12.){
        float board=fract(vPos.y*7.5),fade=1.-smoothstep(.08,.20,fwidth(vPos.y)*7.5);
        float groove=1.-smoothstep(.018,.070,abs(board-.5));
        c*=1.-groove*.28*detail*fade;
        c*=mix(1.,.93+.12*smoothNoise(vec3(vPos.x*6.,vPos.y*65.,vPos.z*6.)),detail*.65);
      }
      if(vMaterial==7.)shade=.78+.22*ndl;
      if(vMaterial==16.){
        float broad=smoothNoise(vPos*4.5),leaf=smoothNoise(vPos*14.),fine=smoothNoise(vPos*32.);
        c*=mix(1.,.72+.26*broad+.22*leaf+.14*fine,detail);
        shade=.68+.32*ndl;
      }
      if(vMaterial==17.){
        float weave=smoothNoise(vLocal*240.),fold=smoothNoise(vLocal*24.);
        c*=.93+.08*weave+.05*fold;
        shade=.69+.31*ndl;
      }
      if(vMaterial==18.){
        float groove=step(.82,fract(atan(vLocal.z,vLocal.y)*5.1));
        c*=.94+.06*smoothNoise(vLocal*180.)-.08*groove;
        shade=.72+.28*ndl;
      }
      if(vMaterial==20.){
        float visibleThread=1.-smoothstep(.002,.009,length(fwidth(vLocal)));
        float twill=sin((vLocal.y+vLocal.x*.45)*660.)*cos((vLocal.z-vLocal.x*.55)*550.);
        float textureTone=.98+.07*(smoothNoise(vLocal*90.)-.5)+twill*.055;
        c*=mix(1.,textureTone,visibleThread);
        shade=.73+.27*ndl;
      }
      if(vMaterial==21.||vMaterial==22.){
        vec3 tangent=vec3(n.z,0.,-n.x);
        tangent/=max(.0001,length(tangent));
        vec2 roof=vec2(dot(vPos,tangent),dot(vPos,cross(tangent,n)));
        vec2 grid=roof*(vMaterial==21.?vec2(3.7,3.15):vec2(1.85,.45));
        float roofDetail=1.-smoothstep(.23,.65,length(fwidth(grid)));
        vec3 roofNormal=n;
        if(vMaterial==21.){
          float row=floor(grid.y),strip=grid.x+.5*mod(row,2.);
          float lap=1.-smoothstep(.045,.19,fract(grid.y));
          float join=1.-smoothstep(.012,.073,abs(fract(strip)-.5));
          float tile=cellHash(vec3(floor(strip+.5),row,21.));
          c*=1.+roofDetail*(.18*(tile-.5)-.17*lap-.10*join);
          roofNormal=normalize(n+tangent*sin(strip*6.283)*.18*roofDetail);
        }else{
          float seam=1.-smoothstep(.018,.062,abs(fract(grid.x)-.5));
          float panel=cellHash(vec3(floor(grid.x+.5),floor(grid.y),22.));
          c*=1.+roofDetail*(.105*(panel-.5)-.18*seam);
          roofNormal=normalize(n+tangent*sin(grid.x*6.283)*.055*roofDetail);
        }
        ndl=max(0.,dot(roofNormal,light));
        float sp=.09*roofDetail*pow(max(0.,dot(reflect(-light,roofNormal),normalize(uEye-vPos))),24.)*uDay;
        shade=.64+.36*ndl+sp;
        spec+=vec3(1.,.96,.88)*sp*sunVis;
      }
      if(vMaterial==23.){
        float rain=skyNoise(vec2((vPos.x*.81+vPos.z*.64)*4.0,vPos.y*.48));
        float patina=skyNoise(vPos.xz*.62+vec2(vPos.y*.18,-vPos.y*.27));
        c*=1.-(.25*smoothstep(.36,.77,rain)+.14*patina)*detail;
        c=mix(c,c*vec3(1.06,1.015,.91),patina*.6*detail);
        float sp=.14*pow(max(0.,dot(reflect(-light,n),normalize(uEye-vPos))),15.)*uDay;
        shade+=sp; spec+=vec3(1.,.94,.82)*sp*sunVis;
      }
      if(vMaterial==8.){
        vec3 v=normalize(uEye-vPos);
        vec3 reflection=mix(vec3(.07,.09,.11),daylightSky(reflect(-v,n),uTime),uDay);
        float fresnel=pow(1.-max(0.,dot(n,v)),5.);
        c=mix(vColor,reflection,.22+.35*fresnel);
        shade=.76+.24*ndl;
        spec+=vec3(1.,.96,.88)*.34*pow(max(0.,dot(n,normalize(light+v))),65.)*uDay*sunVis;
      }
      float canopyWeight=0.;
      if(uNatural>.5&&uDay>.5&&vDistance<78.){
        vec2 shadowUV=(vPos.xz-uShadeFrame.xy)/uShadeFrame.zw;
        float canopy=texture(uCanopyShade,shadowUV).r*(1.-smoothstep(3.,18.,vPos.y));
        canopyWeight=canopy*(1.-smoothstep(46.,78.,vDistance));
      }
      float groundAo=.82+.18*smoothstep(0.,1.2,vPos.y);
      if(uNatural>.5){
        float hemi=n.y*.5+.5;
        vec3 dayAmb=mix(vec3(.44,.41,.35),vec3(.48,.56,.68),hemi);
        vec3 nightAmb=mix(vec3(.24,.28,.36),vec3(.38,.48,.66),hemi);
        vec3 amb=mix(nightAmb,dayAmb,uDay);
        float lit=sunVis*(1.-canopyWeight*.78);
        vec3 lighting=isSign
          ? mix(vec3(.68,.73,.82),vec3(1.05,1.02,.96),.32+.68*lit*(.30+.70*ndl))*mix(.62,1.,uDay)
          : amb+vec3(1.06,1.01,.90)*(ndl*lit*uDay*.56);
        c=(c*lighting+spec*(1.-canopyWeight*.75))*groundAo*uLight;
      }else{
        c=c*shade*(.78+.22*smoothstep(0.,1.2,vPos.y))*uLight;
      }
      vec3 viewRay=normalize(vPos-uEye);
      float fog=uNatural>.5?aerialFogFactor(vDistance,uFogNear,uFogFar):smoothstep(uFogNear,uFogFar,vDistance);
      vec3 fogCol=aerialFogColor(viewRay,uDay,uBg);
      o=vec4(colorizeFog(c,fog,fogCol),uMeshCoverage);
    }
  `;

  var SHADOW_VS = `#version 300 es
    layout(location=0) in vec3 aPos;
    layout(location=4) in mat4 aInstance;
    uniform bool uInstanced;
    uniform mat4 uLightVP,uModel;
    void main(){
      mat4 m=uInstanced?aInstance:uModel;
      gl_Position=uLightVP*m*vec4(aPos,1.);
    }
  `;
  var SHADOW_FS = `#version 300 es
    precision lowp float;
    void main(){}
  `;

  var MIRROR_MESH_FS = `#version 300 es
    precision highp float;
    in vec3 vPos,vNormal,vColor;
    uniform float uLight;
    out vec4 o;
    void main(){
      if(vPos.y<0.)discard;
      vec3 n=normalize(vNormal);
      if(!gl_FrontFacing)n=-n;
      float shade=.65+.35*max(0.,dot(n,normalize(vec3(-.45,.82,-.32))));
      o=vec4(vColor*shade*uLight,1.);
    }
  `;

  var MIRROR_POINT_VS = `#version 300 es
    layout(location=0) in vec3 aPos;
    layout(location=1) in vec4 aColor;
    layout(location=2) in float aSize;
    uniform mat4 uView,uProj;
    uniform float uFocal,uLight;
    out vec3 vColor;
    void main(){
      gl_Position=uProj*uView*vec4(aPos,1.);
      gl_PointSize=clamp(3.35*aSize*uFocal/max(gl_Position.w,.01),1.,15.);
      if(aPos.y<0.)gl_Position=vec4(0.,0.,2.,1.);
      vColor=aColor.rgb*uLight;
    }
  `;
  var MIRROR_POINT_FS = `#version 300 es
    precision highp float;
    in vec3 vColor;
    out vec4 o;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      if(dot(p,p)>1.)discard;
      o=vec4(vColor,1.);
    }
  `;

  function program(vs, fs, names) {
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = { prog: p };
    names.concat(['uMode', 'uPalN', 'uAccent', 'uBg', 'uPal', 'uDither', 'uSpread', 'uView', 'uProj', 'uFogNear', 'uFogFar', 'uLight', 'uTime', 'uNatural', 'uDay'])
      .forEach(function (k) { u[k] = gl.getUniformLocation(p, k); });
    return u;
  }
  var P = program(PTS_VS, PTS_FS, ['uModel', 'uEye', 'uFocal', 'uMaxPt', 'uAnim', 'uInstanced', 'uDensity', 'uPointSun', 'uRound', 'uFoliage']);
  var G = program(GROUND_VS, GROUND_FS, ['uGround', 'uAlbedo', 'uShadow', 'uAsphaltDetail', 'uEarthDetail', 'uPavementDistance', 'uPavementFrame', 'uForestContacts', 'uForestContactFrame', 'uEye', 'uStroller', 'uFrame', 'uTrainContact', 'uRampFrame', 'uRampShape', 'uRampPass', 'uWaterMirror', 'uScenePixel', 'uGroundSize', 'uMirrorStrength', 'uWakeRegion', 'uWakeSamples', 'uSunShadow', 'uSunMatrix', 'uSunShadowStrength', 'uSunTexel']);
  var M = program(MESH_VS, MESH_FS, ['uEye', 'uModel', 'uInstanced', 'uTicketAtlas', 'uRideAtlas', 'uShoreAtlas', 'uVerandaAtlas', 'uPlanetariumAtlas', 'uCanopyShade', 'uShadeFrame', 'uMeshCoverage', 'uSunShadow', 'uSunMatrix', 'uSunShadowStrength', 'uSunTexel']);
  gl.useProgram(M.prog);
  gl.uniform1f(M.uMeshCoverage, 1);
  gl.uniform1i(M.uInstanced, 0);
  var shadowProg = program(SHADOW_VS, SHADOW_FS, ['uLightVP', 'uModel', 'uInstanced']);
  gl.useProgram(shadowProg.prog);
  gl.uniform1i(shadowProg.uInstanced, 0);
  var mirrorMesh = program(MESH_VS, MIRROR_MESH_FS, ['uModel', 'uInstanced']);
  gl.useProgram(mirrorMesh.prog);
  gl.uniform1i(mirrorMesh.uInstanced, 0);
  var mirrorPoint = program(MIRROR_POINT_VS, MIRROR_POINT_FS, ['uFocal']);
  var F = null;
  if (new URLSearchParams(location.search).get('scan') !== 'points') {
    try {
      F = program(ParkGaussians.vertex, ParkGaussians.fragment(COLOR), [
        'uFocal', 'uBufferSize', 'uEye', 'uYaw', 'uSplatData', 'uSplatBands', 'uBandCount'
      ]);
    } catch (error) {
      console.warn('Резервная отрисовка сканов', error.message);
    }
  }

  var S = program(ParkAtmosphere.skyVS, ParkAtmosphere.skyFS + COLOR + `
    void main(){
      vec3 ray=normalize(uForward+vScreen.x*uAspect*uTanFov*uRight+vScreen.y*uTanFov*uUp);
      vec3 c=mix(vec3(.018,.026,.044),daylightSky(ray,uTime),uDay);
      o=vec4(colorize(c,0.),1.);
    }
  `, ['uForward','uRight','uUp','uAspect','uTanFov']);
  var skyVAO=gl.createVertexArray();
  var meshes=null, trainContacts=new Float32Array(16), avenueTrain=null, trainMeshes=null, trainMeshBytes=0;

  // Point cloud under construction: position, RGBA, world size.
  function Cloud() { this.pos = []; this.col = []; this.size = []; }
  // The static world, cut into 64 m squares so only those within sight are
  // drawn: 3+ million points in one call is too much for a phone.
  var CHUNK = 64;
  function ChunkedCloud() { this.chunks = new Map(); }
  ChunkedCloud.prototype.add = function (x, y, z, c, s, emissive, organic) {
    var k = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK), ch = this.chunks.get(k);
    if (!ch) { ch = new Cloud(); ch.cx = (Math.floor(x / CHUNK) + 0.5) * CHUNK; ch.cz = (Math.floor(z / CHUNK) + 0.5) * CHUNK; this.chunks.set(k, ch); }
    ch.add(x, y + ParkMeshes.terrainHeight(x,z), z, c, s, emissive, organic);
  };
  ChunkedCloud.prototype.upload = function () {
    var out = [], n = 0;
    this.chunks.forEach(function (ch) { var g = ch.upload(); g.cx = ch.cx; g.cz = ch.cz; out.push(g); n += g.n; });
    return { chunks: out, n: n };
  };
  Cloud.prototype.add = function (x, y, z, c, s, emissive, organic) {
    this.pos.push(x, y, z);
    this.col.push(clamp255(c[0]), clamp255(c[1]), clamp255(c[2]), emissive ? 128 : organic ? 240 : 255);
    this.size.push(s);
  };
  Cloud.prototype.upload = function () {
    return cloudVAO(new Float32Array(this.pos), new Uint8Array(this.col), new Float32Array(this.size));
  };
  function clamp255(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }
  var cloudId = 0, meshId = 0;
  var cloudInstScratch = new Float32Array(256 * 16);
  var meshInstBuf = gl.createBuffer(), meshInstCap = 0;
  var meshInstScratch = new Float32Array(256 * 16);
  function cloudVAO(pos, col, size) {
    var attrs = [[pos, 3, gl.FLOAT, false, 4], [col, 4, gl.UNSIGNED_BYTE, true, 1], [size, 1, gl.FLOAT, false, 4]];
    var buffers = attrs.map(function (a) {
      var buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, a[0], gl.STATIC_DRAW); return buffer;
    });
    var vaos = {};
    [1, 2, 4, 8].forEach(function (stride) {
      var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      attrs.forEach(function (a, i) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]); gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, a[1], a[2], a[3], a[1]*a[4]*stride, 0);
      });
      vaos[stride] = vao;
    });
    var lo = [Infinity,Infinity,Infinity], hi = [-Infinity,-Infinity,-Infinity];
    for (var i=0;i<pos.length;i++) { var axis=i%3; lo[axis]=Math.min(lo[axis],pos[i]); hi[axis]=Math.max(hi[axis],pos[i]); }
    var center=lo.map(function (v,i) {return size.length ? (v+hi[i])/2 : 0;});
    var radius=size.length ? Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/2+2 : 0;
    gl.bindVertexArray(null);
    return {id: ++cloudId, vao: vaos[1], vaos: vaos, n: size.length, center: center, radius: radius, buffers: buffers, instances: gl.createBuffer(), instanceCap: 0};
  }

  function bindMeshAttribs() {
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 24, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.UNSIGNED_SHORT, true, 24, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, false, 24, 15);
  }
  function ensureMeshInstVao(mesh) {
    if (mesh.instVao) return mesh.instVao;
    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    bindMeshAttribs();
    gl.bindBuffer(gl.ARRAY_BUFFER, meshInstBuf);
    for (var i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(4 + i);
      gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 64, i * 16);
      gl.vertexAttribDivisor(4 + i, 1);
    }
    gl.bindVertexArray(null);
    mesh.instVao = vao;
    return vao;
  }
  function uploadPackedMesh(packed) {
    var vao = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, packed.ab, gl.STATIC_DRAW);
    bindMeshAttribs();
    gl.bindVertexArray(null);
    return {id: ++meshId, vao: vao, instVao: null, buffer: buffer, n: packed.n, bytes: packed.n * 24,
      center: packed.center, radius: packed.radius, forestLod: packed.forestLod, trunksOnly: false};
  }
  function packMeshData(source) {
    var n = source.n, raw = source.data;
    var ab = new ArrayBuffer(n * 24);
    var f32 = new Float32Array(ab), i8 = new Int8Array(ab), u8 = new Uint8Array(ab), u16 = new Uint16Array(ab);
    for (var i = 0; i < n; i++) {
      var s = i * 10, f = i * 6, b = i * 24, u = i * 12;
      f32[f] = raw[s]; f32[f + 1] = raw[s + 1]; f32[f + 2] = raw[s + 2];
      var nx = raw[s + 3], ny = raw[s + 4], nz = raw[s + 5];
      i8[b + 12] = nx <= -1 ? -127 : nx >= 1 ? 127 : Math.round(nx * 127);
      i8[b + 13] = ny <= -1 ? -127 : ny >= 1 ? 127 : Math.round(ny * 127);
      i8[b + 14] = nz <= -1 ? -127 : nz >= 1 ? 127 : Math.round(nz * 127);
      u8[b + 15] = raw[s + 9] & 255;
      var cr = raw[s + 6], cg = raw[s + 7], cb = raw[s + 8];
      u16[u + 8] = cr <= 0 ? 0 : cr >= 1 ? 65535 : Math.round(cr * 65535);
      u16[u + 9] = cg <= 0 ? 0 : cg >= 1 ? 65535 : Math.round(cg * 65535);
      u16[u + 10] = cb <= 0 ? 0 : cb >= 1 ? 65535 : Math.round(cb * 65535);
    }
    return {ab: ab, n: n, center: source.center, radius: source.radius, forestLod: source.forestLod};
  }
  function uploadMeshData(source) {
    return uploadPackedMesh(packMeshData(source));
  }
  var meshWorkerPool = null, meshWorkerDisabled = false, meshJobSeq = 0;
  function getMeshWorkerPool() {
    if (meshWorkerDisabled || typeof Worker === 'undefined' || !window.__PARK_MESH_WORKER_URL) return null;
    if (meshWorkerPool) return meshWorkerPool;
    try {
      var count = (navigator.hardwareConcurrency || 2) > 2 ? 2 : 1;
      meshWorkerPool = [];
      for (var i = 0; i < count; i++) {
        (function () {
          var w = new Worker(window.__PARK_MESH_WORKER_URL);
          var slot = {worker: w, busy: 0, jobs: new Map()};
          w.onmessage = function (ev) {
            var msg = ev.data, job = slot.jobs.get(msg.jobId);
            if (!job) return;
            slot.jobs.delete(msg.jobId);
            slot.busy--;
            if (msg.error) job.reject(new Error(msg.error));
            else job.resolve(msg);
          };
          w.onerror = function () {
            meshWorkerDisabled = true;
            if (meshWorkerPool) {
              meshWorkerPool.forEach(function (s) {
                s.jobs.forEach(function (j) { j.fallback(); });
                s.jobs.clear();
                try { s.worker.terminate(); } catch (e) {}
              });
              meshWorkerPool = null;
            }
          };
          meshWorkerPool.push(slot);
        })();
      }
      return meshWorkerPool;
    } catch (e) {
      meshWorkerDisabled = true;
      return null;
    }
  }
  function uploadMesh(entry, signal) {
    if (signal && signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
    var pool = getMeshWorkerPool();
    if (!pool) return uploadMeshData(ParkMeshes.build(entry));
    var slot = pool[0];
    for (var i = 1; i < pool.length; i++) if (pool[i].busy < slot.busy) slot = pool[i];
    var jobId = ++meshJobSeq;
    return new Promise(function (resolve, reject) {
      slot.busy++;
      slot.jobs.set(jobId, {
        resolve: function (packed) {
          if (signal && signal.aborted) reject(new DOMException('Aborted', 'AbortError'));
          else resolve(uploadPackedMesh(packed));
        },
        reject: reject,
        fallback: function () {
          if (signal && signal.aborted) reject(new DOMException('Aborted', 'AbortError'));
          else resolve(uploadMeshData(ParkMeshes.build(entry)));
        },
      });
      slot.worker.postMessage({jobId: jobId, entry: entry});
    });
  }
  function releaseMesh(mesh){gl.deleteVertexArray(mesh.vao);if(mesh.instVao)gl.deleteVertexArray(mesh.instVao);gl.deleteBuffer(mesh.buffer);}

  function releaseCloud(c) {
    Object.keys(c.vaos).forEach(function (key) {gl.deleteVertexArray(c.vaos[key]);});
    c.buffers.forEach(function (buffer) {gl.deleteBuffer(buffer);});
    gl.deleteBuffer(c.instances);
  }
  async function loadPackedCloud(entry, signal) {
    var response=await fetch(entry.src,{signal:signal});
    if(!response.ok) throw new Error(entry.src+' '+response.status);
    var bytes=await SPZ.gunzip(await response.arrayBuffer());
    if(signal && signal.aborted) throw new DOMException('Aborted','AbortError');
    return ParkStreaming.decode(bytes);
  }

  // ------------------------------------------------------------ stroller ---

  // Cut the stroller out of the scan: find its body above the paving, take
  // the principal axis as its length, keep everything a few cm above the
  // fitted ground inside that box. Local frame: ground at y = 0, forward = -z.
  // Which end is the front was checked by eye: the handle is at the back.
  function extractStroller(c, includeSourceIndices) {
    var i, xs = [], zs = [], ys = [];
    var step = Math.max(1, Math.floor(c.n / 60000));
    for (i = 0; i < c.n; i += step) {
      if (c.col[i * 4 + 3] < MIN_ALPHA * 255) continue;
      xs.push(c.pos[i * 3]); ys.push(c.pos[i * 3 + 1]); zs.push(c.pos[i * 3 + 2]);
    }
    var cx = pct(xs, 0.5), cz = pct(zs, 0.5), near = [];
    for (i = 0; i < xs.length; i++) if (Math.hypot(xs[i] - cx, zs[i] - cz) < 3) near.push(ys[i]);
    var ground = pct(near, 0.03);

    var bx = [], bz = [];
    for (i = 0; i < c.n; i++) {
      var x = c.pos[i * 3], y = c.pos[i * 3 + 1], z = c.pos[i * 3 + 2];
      if (y > ground + 0.3 && y < ground + 1.5 && Math.hypot(x - cx, z - cz) < 1.2 && c.col[i * 4 + 3] >= MIN_ALPHA * 255) { bx.push(x); bz.push(z); }
    }
    var mx = pct(bx, 0.5), mz = pct(bz, 0.5), sxx = 0, szz = 0, sxz = 0;
    for (i = 0; i < bx.length; i++) { var dx = bx[i] - mx, dz = bz[i] - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
    var ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);         // major axis
    var ax = Math.cos(ang), az = Math.sin(ang);
    var along = [], across = [];
    for (i = 0; i < bx.length; i++) {
      along.push((bx[i] - mx) * ax + (bz[i] - mz) * az);
      across.push(-(bx[i] - mx) * az + (bz[i] - mz) * ax);
    }
    var a0 = pct(along, 0.01) - 0.1, a1 = pct(along, 0.99) + 0.1;
    var c0 = pct(across, 0.01) - 0.08, c1 = pct(across, 0.99) + 0.08;
    var midA = (a0 + a1) / 2, midC = (c0 + c1) / 2, sign = -1;
    var plane = groundPlane(c, mx, mz, ax, az, a0, a1, c0, c1, ground);
    function above(j) { return c.pos[j * 3 + 1] - (plane[0] * c.pos[j * 3] + plane[1] * c.pos[j * 3 + 2] + plane[2]); }

    var keep = [];
    for (i = 0; i < c.n; i++) {
      var y2 = above(i);
      if (y2 < 0.05 || y2 > 1.6 || c.col[i * 4 + 3] < MIN_ALPHA * 255) continue;
      var dx2 = c.pos[i * 3] - mx, dz2 = c.pos[i * 3 + 2] - mz;
      var al = dx2 * ax + dz2 * az, ac = -dx2 * az + dz2 * ax;
      if (al < a0 || al > a1 || ac < c0 || ac > c1) continue;
      keep.push(i);
    }
    var pos = new Float32Array(keep.length * 3), col = new Uint8Array(keep.length * 4), size = new Float32Array(keep.length);
    keep.forEach(function (j, k) {
      var dx3 = c.pos[j * 3] - mx, dz3 = c.pos[j * 3 + 2] - mz;
      var al3 = dx3 * ax + dz3 * az - midA, ac3 = -dx3 * az + dz3 * ax - midC;
      pos[k * 3] = ac3 * sign;
      pos[k * 3 + 1] = above(j) - 0.03;
      pos[k * 3 + 2] = -al3 * sign;
      col.set(c.col.subarray(j * 4, j * 4 + 3), k * 4);
      col[k * 4 + 3] = 255;
      size[k] = Math.min(c.size[j], 0.05);
    });
    return { pos: pos, col: col, size: size, length: a1 - a0, width: c1 - c0,
      sourceIndices: includeSourceIndices ? Uint32Array.from(keep) : null };
  }

  function bundledBabyFace(x, y, z) {
    return Math.pow((x + 0.02) / 0.12, 2) +
      Math.pow((y - 0.565) / 0.07, 2) + Math.pow((z + 0.17) / 0.16, 2) < 1;
  }

  // The scan preserves the hood and basket, but its four wheels are noisy and
  // fixed in place. Replace only their low outer clusters with rolling wheels.
  function prepareStroller(s, hideBabyFace) {
    var axle = s.width * 0.38;
    var wheels = [
      { z: -s.length * 0.36, radius: Math.min(0.075, s.length * 0.065), front: true },
      { z: s.length * 0.19, radius: Math.min(0.105, s.length * 0.08), front: false }
    ];
    var pos = [], col = [], size = [], removedFace = 0;
    for (var i = 0; i < s.size.length; i++) {
      var x = s.pos[i * 3], y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2];
      // Remove the small face under the handle in the bundled scan only.
      // The separate hanging toy is behind the basket and stays intact.
      var face = hideBabyFace && bundledBabyFace(x, y, z);
      if (face) { removedFace++; continue; }
      var scannedWheel = wheels.some(function (wheel) {
        return Math.abs(Math.abs(x) - axle) < 0.085 &&
          Math.hypot(y - wheel.radius, z - wheel.z) < s.length * (wheel.front ? 0.13 : 0.145);
      });
      if (scannedWheel) continue;
      pos.push(x, y, z);
      for (var channel = 0; channel < 4; channel++) col.push(s.col[i * 4 + channel]);
      size.push(s.size[i]);
    }
    wheels.forEach(function (wheel) { wheel.gpu = buildStrollerWheel(wheel.radius); });
    return { gpu: cloudVAO(new Float32Array(pos), new Uint8Array(col), new Float32Array(size)),
      wheels: wheels, axle: axle, length: s.length, width: s.width, removedFace: removedFace };
  }

  function buildStrollerWheel(radius) {
    var cloud = new Cloud();
    for (var side = -1; side <= 1; side += 2) {
      for (var step = 0; step < 64; step++) {
        var angle = step * Math.PI / 32;
        for (var band = -1; band <= 1; band++) {
          var r = radius + band * 0.012;
          cloud.add(side * 0.025, Math.cos(angle) * r, Math.sin(angle) * r,
            band === 0 ? [26, 28, 30] : [38, 40, 42], 0.01, false);
        }
        for (var inner = 0.012; inner < radius * 0.72; inner += 0.012)
          cloud.add(side * 0.029, Math.cos(angle) * inner,
            Math.sin(angle) * inner, [32, 35, 38], 0.012, false);
      }
      for (var spoke = 0; spoke < 5; spoke++) {
        var th = spoke * Math.PI * 2 / 5;
        for (var r2 = 0.018; r2 < radius * 0.72; r2 += 0.016)
          cloud.add(side * 0.034, Math.cos(th) * r2, Math.sin(th) * r2,
            [78, 82, 84], 0.006, false);
      }
      cloud.add(side * 0.037, 0, 0, [110, 114, 115], 0.014, false);
    }
    return cloud.upload();
  }

  // The scanned paving is not level: fit y = a x + b z + c to the lowest
  // splats in 0.2 m cells of a ring around the stroller, dropping cells on
  // the curb or grass after the first pass.
  function groundPlane(c, mx, mz, ax, az, a0, a1, c0, c1, ground) {
    var cells = new Map();
    for (var i = 0; i < c.n; i++) {
      var y = c.pos[i * 3 + 1];
      if (y > ground + 0.25 || c.col[i * 4 + 3] < MIN_ALPHA * 255) continue;
      var dx = c.pos[i * 3] - mx, dz = c.pos[i * 3 + 2] - mz;
      var al = dx * ax + dz * az, ac = -dx * az + dz * ax;
      if (al < a0 - 0.6 || al > a1 + 0.6 || ac < c0 - 0.6 || ac > c1 + 0.6) continue;
      if (al > a0 && al < a1 && ac > c0 && ac < c1) continue;
      var k = Math.floor(c.pos[i * 3] / 0.2) + ',' + Math.floor(c.pos[i * 3 + 2] / 0.2);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(i);
    }
    var pts = [];
    cells.forEach(function (list) {
      if (list.length < 4) return;
      var j0 = list[0];
      pts.push([c.pos[j0 * 3], c.pos[j0 * 3 + 2], pct(list.map(function (j) { return c.pos[j * 3 + 1]; }), 0.3)]);
    });
    var pl = [0, 0, ground];
    for (var pass = 0; pass < 3; pass++) {
      var use = pass === 0 ? pts : pts.filter(function (p) { return Math.abs(p[2] - (pl[0] * p[0] + pl[1] * p[1] + pl[2])) < 0.03; });
      if (use.length < 10) break;
      pl = fitPlane(use);
    }
    return pl;
  }
  function fitPlane(p) {   // least squares y = a x + b z + c
    var sx = 0, sz = 0, sy = 0, sxx = 0, szz = 0, sxz = 0, sxy = 0, szy = 0, n = p.length, i, j, k;
    p.forEach(function (q) { sx += q[0]; sz += q[1]; sy += q[2]; sxx += q[0] * q[0]; szz += q[1] * q[1]; sxz += q[0] * q[1]; sxy += q[0] * q[2]; szy += q[1] * q[2]; });
    var m = [[sxx, sxz, sx], [sxz, szz, sz], [sx, sz, n]], r = [sxy, szy, sy];
    for (i = 0; i < 3; i++) for (k = i + 1; k < 3; k++) { var f = m[k][i] / m[i][i]; for (j = i; j < 3; j++) m[k][j] -= f * m[i][j]; r[k] -= f * r[i]; }
    var x = [0, 0, 0];
    for (i = 2; i >= 0; i--) { var s = r[i]; for (j = i + 1; j < 3; j++) s -= m[i][j] * x[j]; x[i] = s / m[i][i]; }
    return x;
  }
  function pct(a, p) { var s = Float64Array.from(a).sort(); return s[Math.floor(p * (s.length - 1))]; }

  // --------------------------------------------------------------- world ---

  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hexRGB(h) { return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mul(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
  var BRIGHT = ['e4342a', 'f2c12e', '2f6bd8', '2f8f4e', 'd81b7a', 'f28c28', 'f4f1e8', '29adff'].map(hexRGB);

  // October in Krasnodar: mostly green, some yellowing, a few orange.
  var CROWNS = [[[58, 98, 40], 0.5], [[74, 112, 46], 0.22], [[140, 140, 56], 0.16], [[186, 116, 46], 0.12]];
  function tree(cl, r, x, z, h, cr, trunkR) {
    // Keep the mapped trunk and collision footprint; vary only the crown silhouette.
    var form = r(), slender = form < .22, spreading = form > .72;
    var tr = trunkR || .13, top = h * (spreading ? .32 : .43);
    var bark = form < .12 ? [155, 148, 127] : [89, 72, 53];
    for (var y = 0; y < top; y += .22) {
      var taper = tr * (1 - .45 * y / top);
      for (var k = 0; k < (tr > .3 ? 4 : 1); k++) {
        var angle = r() * Math.PI * 2;
        // Preserve seeded choices; solid tapered trunks are streamed as meshes.
        r();
      }
    }
    var pick=r(),acc=0,base=CROWNS[0][0];
    for(var i=0;i<CROWNS.length;i++){acc+=CROWNS[i][1];if(pick<acc){base=CROWNS[i][0];break;}}
    var lobes=[], count=slender?4:5, rotation=r()*Math.PI*2;
    for(var j=0;j<count;j++){
      var a=rotation+j*Math.PI*2/count;
      var reach=cr*(slender?.22:spreading?.58:.43);
      var cy=h*(slender?.48+j*.095:.58+r()*.16);
      var lx=Math.cos(a)*reach,lz=Math.sin(a)*reach;
      lobes.push([lx,cy,lz,cr*(slender?.48:.64),h*(slender?.23:.26)]);
      // A few visible forks give depth without bloating every streamed sector.
      // Branches share the same solid mesh sector as the trunk.
    }
    lobes.push([0,h*.77,0,cr*(slender?.48:.58),h*.24]);
    var n=Math.round(110+cr*38);
    for(var q=0;q<n;q++){
      var l=lobes[q%lobes.length],u=r()*2-1,th=r()*Math.PI*2;
      var rad=.60+.40*Math.cbrt(r()), ss=Math.sqrt(1-u*u);
      var dx=ss*Math.cos(th),dz=ss*Math.sin(th);
      var shade=(.68+.35*Math.max(0,-.45*dx+.82*u-.32*dz))*(.9+.2*r());
      var leafSize=Math.max(.20,Math.min(.54,cr*.10))*(.8+.4*r());
      cl.add(x+l[0]+dx*rad*l[3],l[1]+u*rad*l[4],z+l[2]+dz*rad*l[3],
        mul(base,shade),leafSize,false,true);
    }
  }

  function titanOak(cl, r, x, z) {
    // Commons photographs show one broad, forked trunk, not two overlapping trees.
    var bark = [84, 69, 52], y, a, i, t;
    for (y = 0.2; y < 8.2; y += 0.22) {
      var radius = 1.18 - y * 0.065;
      for (a = 0; a < 6.283; a += 0.32)
        cl.add(x + Math.cos(a) * radius, y, z + Math.sin(a) * radius,
               mul(bark, 0.75 + r() * 0.35), 0.26, false);
    }
    var limbs = [[-8, 15, -2], [8, 16, 1], [-4, 19, 5], [5, 20, -5], [0, 22, 0]];
    limbs.forEach(function (tip, index) {
      for (t = 0; t <= 1; t += 0.045) {
        var lx = x + tip[0] * t, ly = 6.5 + (tip[1] - 6.5) * t, lz = z + tip[2] * t;
        var thick = (index < 2 ? 0.72 : 0.43) * (1 - t * 0.75);
        for (a = 0; a < 6.283; a += 0.8)
          cl.add(lx + Math.cos(a) * thick, ly, lz + Math.sin(a) * thick,
                 mul(bark, 0.8 + r() * 0.25), Math.max(0.12, thick * 0.6), false);
      }
      for (i = 0; i < 175; i++) {
        var u = r() * 2 - 1, angle = r() * 6.283, ring = Math.sqrt(1 - u * u), fill = 0.55 + 0.45 * Math.cbrt(r());
        var dx = Math.cos(angle) * ring, dz = Math.sin(angle) * ring;
        cl.add(x + tip[0] + dx * 5.2 * fill, tip[1] + u * 3.2 * fill,
               z + tip[2] + dz * 5.2 * fill,
               mul([67, 107, 43], 0.72 + r() * 0.4), 0.52 + r() * 0.3, false, true);
      }
    });
    var fence = [[x-2.5,z-2.5],[x+2.5,z-2.5],[x+2.5,z+2.5],[x-2.5,z+2.5],[x-2.5,z-2.5]];
    polyline(fence, 0.25, function (fx, fz, s) {
      cl.add(fx, 0.85, fz, [63, 78, 64], 0.07, false);
      if (s % 1.6 < 0.25) for (var fy = 0.18; fy < 0.9; fy += 0.18)
        cl.add(fx, fy, fz, [63, 78, 64], 0.08, false);
    });
  }

  function buildWorld(park) {
    var r = rng(11), cl = new ChunkedCloud();
    var oakSites = park.landmarks.filter(function (lm) { return lm.kind === 'oak'; });
    var hiddenTree = { add: function () {} };
    park.trees.forEach(function (t) {
      var crowdedOak = ParkMeshes.centralClearsTree(t[0],t[1]) || ParkMeshes.verandaClearsTree(t[0],t[1]) || oakSites.some(function (oak) { return Math.hypot(t[0] - oak.at[0], t[1] - oak.at[1]) < 7.5; });
      // Consume the same seeded choices so nearby removal does not alter the rest of the park.
      tree(crowdedOak ? hiddenTree : cl, r, t[0], t[1], t[2], t[3]);
    });
    ParkMeshes.centralTrees.forEach(function(t,i){tree(cl,rng(6121+i),t[0],t[1],t[2],t[3]);});

    // Save the former wall and roof colours for the solid facade sectors.
    var WALLS = [[214, 200, 176], [190, 176, 160], [222, 216, 204], [176, 150, 120], [200, 190, 200]], ROOFS = [[120, 70, 60], [90, 90, 96], [140, 100, 80]];
    var buildingFinishes={};
    park.buildings.forEach(function (b, index) {
      if(ParkMeshes.buildingIds.indexOf(index)!==-1){
        // Preserve the removed point models' palette draws for neighbouring colours.
        if([2,4,26,47,48,67,68,76,77,94,113,115,122,123,125,126,128].indexOf(index)>=0){r();r();}
        if(b.dome) for (var draw = 0; draw < 5202; draw++) r();
        return;
      }
      var wall = WALLS[Math.floor(r() * WALLS.length)], roof = ROOFS[Math.floor(r() * ROOFS.length)];
      if (b.pts.length >= 3) buildingFinishes[index]=[wall,roof];
    });

    park.rides.forEach(function (ride,index) {
      // Keep the old palette draws so removing point models does not move neighbouring scenery.
      if(index===3||index===8||index===23||index===28||index===29||index===45||index===46){r();return;}
      if (ride.name !== 'Круговой обзор' && ParkMeshes.rideIds.indexOf(index)===-1) r();
    });
    park.fences.forEach(function (f) {
      polyline(f.pts, 0.3, function (x, z, s) {
        if(ParkMeshes.safariReplacesFence(x,z)||ParkMeshes.suspension.fenceGap(x,z)||ParkMeshes.zoo.replacesFence(x,z)||ParkIsland.replacesFence(x,z))return;
        var post = (s % 2.5) < 0.3;
        for (var y = 0.15; y < f.h; y += post ? 0.15 : 0.45) cl.add(x, y, z, post ? [70, 70, 64] : [96, 112, 92], post ? 0.12 : 0.08, false);
      });
    });
    var entranceRoad = park.bridges.find(function (b) { return b.osm_id === 27081408; });
    park.bridges.forEach(function (b) {
      // OSM maps the entrance road and its two sidewalks as three ways.
      // The roadside rails belong to the sidewalks, not to a second road deck.
      if (b.osm_id === 27081408 || b.osm_id === 46869602) return;
      if (b.osm_id === 176130545 || b.osm_id === 176130547) return; // Solid entrance rails.
      var p = b.pts;
      var entranceWalk = b.osm_id === 176130545 || b.osm_id === 176130547;
      var outerSide = 0;
      if (entranceWalk && entranceRoad) {
        var start = p[0], end = p[1], seg = Math.hypot(end[0] - start[0], end[1] - start[1]) || 1;
        var ox = -(end[1] - start[1]) / seg * b.w / 2, oz = (end[0] - start[0]) / seg * b.w / 2;
        var roadStart = entranceRoad.pts[0];
        outerSide = Math.hypot(start[0] + ox - roadStart[0], start[1] + oz - roadStart[1]) >
                    Math.hypot(start[0] - ox - roadStart[0], start[1] - oz - roadStart[1]) ? 1 : -1;
      }
      for (var side = -1; side <= 1; side += 2) {
        var off = [];
        for (var i = 0; i < p.length; i++) {
          var a = p[Math.max(0, i - 1)], c = p[Math.min(p.length - 1, i + 1)], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
          off.push([p[i][0] - (c[1] - a[1]) / L * b.w / 2 * side, p[i][1] + (c[0] - a[0]) / L * b.w / 2 * side]);
        }
        if (entranceWalk) {
          var outer = side === outerSide;
          polyline(off, 0.22, function (x, z, s) {
            cl.add(x, 0.12, z, outer ? [144, 141, 132] : [184, 183, 174], 0.17, false);
            cl.add(x, 0.35, z, outer ? [155, 151, 141] : [205, 207, 200], 0.12, false);
            if (outer) {
              cl.add(x, 1.03, z, [229, 232, 226], 0.075, false);
              if (s % 3.2 < 0.22) {
                for (var y = 0.38; y < 1.1; y += 0.16)
                  cl.add(x, y, z, [165, 161, 150], 0.25, false);
              }
            }
          });
          // The white ring pattern and stone parapet are visible in the 2026 entrance footage.
          for (var j = 0; outer && j + 1 < off.length; j++) {
            var from = off[j], to = off[j + 1], length = Math.hypot(to[0] - from[0], to[1] - from[1]);
            if (!length) continue;
            var ux = (to[0] - from[0]) / length, uz = (to[1] - from[1]) / length;
            for (var center = 0.8; center < length - 0.7; center += 1.55)
              for (var angle = 0; angle < 6.283; angle += 0.24) {
                var along = center + Math.cos(angle) * 0.63;
                cl.add(from[0] + ux * along, 0.66 + Math.sin(angle) * 0.32,
                       from[1] + uz * along, [226, 230, 225], 0.065, false);
              }
          }
          continue;
        }
        polyline(off, 0.15, function (x, z, s) {
          cl.add(x, 1.05, z, [200, 200, 205], 0.08, false); cl.add(x, 0.55, z, [160, 160, 165], 0.06, false);
          var phase = (s % 0.8) / 0.8 * Math.PI*2;
          var curve = 0.3*Math.sin(phase);
          cl.add(x,0.55+curve,z,[180,184,180],0.045,false);
          cl.add(x,0.55-curve,z,[180,184,180],0.045,false);
          cl.add(x,0.08,z,[165,161,148],0.13,false);
          if (s % 2 < 0.15) for (var y = 0; y < 1.05; y += 0.12) cl.add(x, y, z, [120, 120, 125], 0.07, false);
        });
      }
    });
    // Keep the photographed line of sight across the forecourt free of old mapped lamps.
    var plazaOpenSightline = [[11,-407],[43,-405],[47,-387],[13,-388]];
    var bridgeLandingSightline = [[5,-415],[20,-415],[23,-399],[7,-399]];
    park.props.forEach(function (p) {
      var kind = p[0], x = p[1], z = p[2], y;
      if (kind === 'lamp') {
        if (inside(plazaOpenSightline,x,z) || inside(bridgeLandingSightline,x,z) || ParkIsland.replacesLamp(x,z)) return;
        for (y = 0; y < 4; y += 0.12) cl.add(x, y, z, [52, 52, 56], 0.07, false);
        cl.add(x, 4.1, z, [255, 226, 160], 0.32, true);
        cl.add(x, 3.95, z, [255, 210, 130], 0.22, true);
      }
    });
    park.landmarks.forEach(function (lm) {
      if (!ParkMeshes.planetarium.isBust(lm)) buildLandmark(cl, r, lm);
    });
    buildEntranceDetails(cl, r, park.approach);
    return Object.assign(cl.upload(),{buildingFinishes:buildingFinishes});
  }

  // The western alley centerline is OSM way 176130555; its width and street furniture
  // follow the user's plaza/alley footage, with approximate offsets from that line.
  function buildEntranceDetails(cl, r, approach) {
    if (!approach || !approach.alley) return;
    var alley = approach.alley;
    var a = alley[1], b = alley[2], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    var nx = -(b[1] - a[1]) / length, nz = (b[0] - a[0]) / length;
    [-8, 8].forEach(function (offset) {
      var x = a[0] + nx * offset, z = a[1] + nz * offset;
      [-0.65,0.65].forEach(function (dx) {[-0.65,0.65].forEach(function (dz) {
        for(var y=0;y<10;y+=.16) cl.add(x+dx,y,z+dz,[174,181,180],.09,false);
      });});
      for(var y=1;y<=10;y+=1.5) for(var t=-.65;t<=.65;t+=.13) {
        cl.add(x+t,y,z-.65,[120,128,127],.065,false);cl.add(x+t,y,z+.65,[120,128,127],.065,false);
      }
      for(var dx=-1;dx<=1;dx+=.5) {cl.add(x+dx,9.5,z-.8,[54,58,58],.22,false);cl.add(x+dx,9.5,z+.8,[54,58,58],.22,false);}
      for(var y=1.2;y<5.3;y+=.22) for(var dx=-.5;dx<=.5;dx+=.22) cl.add(x+dx,y,z,[139,163,99],.15,false);
    });
    // A single raised planting edge is visible on the west side of this alley.
    polyline(ParkMeshes.alleyEdge(alley), .22, function (x, z, s) {
      // Keep the planting colours tied to the same seeded sequence.
      for (var y = .1; y < .55; y += .15) r();
      if (s > 5 && s < 53 && s % 9 < .22) {
        for (var cy = .6; cy < 5.5; cy += .18) for (var angle = 0; angle < 6.28; angle += .55) {
          var rad = (1 - cy / 5.8) * .95;
          cl.add(x + nx * 1.4 + Math.cos(angle) * rad, cy,
                 z + nz * 1.4 + Math.sin(angle) * rad,
                 mul([40, 69, 37], .85 + r() * .35), .24, false);
        }
      }
    });
  }

  function bbox(p) {
    var b = [1e9, 1e9, -1e9, -1e9];
    p.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); });
    return b;
  }
  function inside(p, x, z) {
    var c = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    }
    return c;
  }
  // Walk a polyline at a fixed spacing: fn(x, z, distance along).
  function polyline(p, step, fn) {
    var acc = 0;
    for (var i = 0; i + 1 < p.length; i++) {
      var a = p[i], c = p[i + 1], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      for (var s = 0; s < L; s += step) fn(a[0] + (c[0] - a[0]) * s / L, a[1] + (c[1] - a[1]) * s / L, acc + s);
      acc += L;
    }
  }

  // Unidentified rides retain their OSM footprints but use open, low structures.
  // The old solid striped roofs hid paths and neighbouring attractions.
  function buildLandmark(cl, r, lm) {
    var x = lm.at[0], z = lm.at[1], y, a, k;
    if (lm.kind === 'fountain') {
      for (a = 0; a < 6.283; a += 0.04) for (y = 0; y < 0.6; y += 0.15) cl.add(x + Math.cos(a) * 4, y, z + Math.sin(a) * 4, [170, 165, 155], 0.15, false);
      for (k = 0; k < 900; k++) { var rr = Math.sqrt(r()) * 3.9, t = r() * 6.283; cl.add(x + Math.cos(t) * rr, 0.45, z + Math.sin(t) * rr, [90, 150, 170], 0.25, false); }
    } else if (lm.kind === 'monument') {
      for (var gx = -1.5; gx <= 1.5; gx += 0.2) for (var gz = -1.5; gz <= 1.5; gz += 0.2) for (y = 0; y < 1.2; y += 0.3) cl.add(x + gx, y, z + gz, [120, 110, 105], 0.2, false);
      for (y = 1.2; y < 7; y += 0.15) for (a = 0; a < 6.283; a += 0.6) cl.add(x + Math.cos(a) * 0.45 * (1 - (y - 1.2) / 8), y, z + Math.sin(a) * 0.45 * (1 - (y - 1.2) / 8), [140, 128, 110], 0.15, false);
    } else if (lm.kind === 'oak') {
      titanOak(cl, r, x, z);
    } else if (lm.kind === 'pier' && ParkOuting.dockHeight(x, z) === null) {
      var best = 0, bestScore = -1;
      for (a = 0; a < 6.283; a += 0.2) {                 // face the open water
        var sc = 0; for (k = 2; k < 14; k += 2) if ((catRaw(x + Math.sin(a) * k, z - Math.cos(a) * k) & 31) === WATER) sc++;
        if (sc > bestScore) { bestScore = sc; best = a; }
      }
      var ux = Math.sin(best), uz = -Math.cos(best);
      for (var s = -1; s < 10; s += 0.3) for (var w = -1.5; w <= 1.5; w += 0.3) cl.add(x + ux * s - uz * w, 0.35, z + uz * s + ux * w, (Math.floor(s / 0.6) % 2) ? [150, 110, 70] : [130, 92, 58], 0.2, false);
    }
  }

  // The Ferris wheel turns; its wheel and cabins use separate mesh transforms.
  function buildWheel(lm, r) {
    var parts = ParkFerris.build(ParkMeshes.Geometry,lm.d / 2);
    // Preserve the generator state consumed by the original 24 cabins.
    for (var i = 0; i < 24 * 40 * 2; i++) r();
    var bytes=[parts.frame,parts.wheel,...parts.cabins].reduce(function (sum,part) {return sum+part.data.byteLength;},0);
    return { frame:uploadMeshData(parts.frame), wheel:uploadMeshData(parts.wheel),
      cabins:parts.cabins.map(uploadMeshData), bytes:bytes,
      x:lm.at[0], z:lm.at[1], hub:parts.hub, radius:parts.radius, yaw:ParkFerris.yaw };
  }
  function buildFountainJets(lm, r) {
    var cl = new Cloud();
    for (var k = 0; k < 1400; k++) {
      var reach = k < 300 ? r() * 0.4 : 1.2 + r() * 2.4, a = r() * 6.283;
      cl.add(Math.cos(a) * reach, r(), Math.sin(a) * reach, [200, 225, 240], 0.11, false);
    }
    return { cloud: cl.upload(), x: lm.at[0], z: lm.at[1] };
  }

  // A milk bottle, 0.5 m tall so it reads from a distance, with a light
  // beacon above it that shows through the trees.
  function buildBottle() {
    var cl = new Cloud(), y, a;
    for (y = 0; y < 0.5; y += 0.02) {
      var rad = y < 0.34 ? 0.11 : y < 0.4 ? 0.11 - (y - 0.34) * 1.1 : 0.045;
      var c = y < 0.4 ? [246, 244, 236] : y < 0.43 ? [230, 230, 235] : [64, 130, 220];
      if (y > 0.08 && y < 0.24) c = [80, 150, 230];              // label
      for (a = 0; a < 6.283; a += 0.02 / rad) cl.add(Math.cos(a) * rad, y, Math.sin(a) * rad, c, 0.025, false);
    }
    for (y = 0.8; y < 9; y += 0.22) cl.add(0, y, 0, [235, 245, 255], 0.09 + (9 - y) * 0.004, true);
    return cl.upload();
  }

  // Tree trunks for collisions, bucketed by 8 m cells.
  var trunkGrid = new Map();
  function indexTrunks(trees) {
    trees.forEach(function (t) {
      var k = Math.floor(t[0] / 8) + ',' + Math.floor(t[1] / 8);
      if (!trunkGrid.has(k)) trunkGrid.set(k, []);
      trunkGrid.get(k).push(t);
    });
  }
  function nearTrunk(x, z, rad) {
    var gx = Math.floor(x / 8), gz = Math.floor(z / 8);
    for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
      var list = trunkGrid.get((gx + a) + ',' + (gz + b));
      if (list) for (var i = 0; i < list.length; i++) if (Math.hypot(list[i][0] - x, list[i][1] - z) < rad) return true;
    }
    return false;
  }

  var park = null, cats = null, groundTex = null, albedoTex = null, shadowTex = null, foliageTex = null, ticketAtlasTex = null, rideAtlasTex = null, shoreAtlasTex = null, verandaAtlasTex = null, planetariumAtlasTex = null, groundVAO = null, rampVAO = null, rampVertexCount = 0, world = null, stroller = null;
  var asphaltDetailTex = null, earthDetailTex = null, pavementDistanceTex = null, forestContactTex = null;
  var ferris = null, jets = null, bottleGPU = null;
  var scanStream = null, scanRadius = 156;
  var gulls = { birds: [] }, gullGPU = null, gullWingGPU = null, nextGullCry = 0;
  var smallWildlife = { birds: [], squirrels: [] }, smallGPU = {};
  var nextBark = 3, nextPant = 0, nextJayRattle = 0, nextJayMeow = 20;
  var forestBirds = { birds: [], groups: [], woodpeckers: [] }, forestGPU = [], forestWingGPU = [], nextCaw = 4;
  var zoo={animals:[]},zooGPU={},zooMeshBytes=0;
  var dogs = { dogs: [] }, dogGPU = [], dogLegGPU = [];
  var pigeons = { groups: [], birds: [] }, pigeonGPU = null, wingGPU = null, nextCoo = 2;
  var mallards = { groups: [], ducks: [], coots: [], birds: [] }, duckGPU = [], duckTime = 0, nextQuack = 3, nextCoot = 8;

  function buildMallards() {
    mallards = Mallards.create(park, catAt, rng(83));
    duckGPU = [{male: false}, {male: true}, {kind: 'coot'}, {kind: 'shelduck', male: true}, {kind: 'shelduck', male: false}, {kind: 'grebe'}].map(function (bird) {
      var cl = new Cloud();
      Mallards.shape(bird.male, function (x, y, z, c, s, em) { cl.add(x, y, z, c, s, em); }, bird.kind);
      return cl.upload();
    });
    Mallards.update(mallards.birds, 0);
  }

  function buildPigeons() {
    pigeons = Pigeons.create(park, function (x, z) {
      return [PATH, PLAZA].indexOf(catAt(x, z)) >= 0 && !nearTrunk(x, z, 0.6) && !blockedAt(x, z, 0);
    }, rng(251));
    var body = new Cloud(), wing = new Cloud();
    Pigeons.shape(function (x, y, z, c, s, em) { body.add(x, y, z, c, s, em); }, false);
    Pigeons.shape(function (x, y, z, c, s, em) { wing.add(x, y, z, c, s, em); }, true);
    pigeonGPU = body.upload(); wingGPU = wing.upload();
  }

  function buildGulls() {
    gulls = Gulls.create(mallards.groups, rng(941));
    var body = new Cloud(), wing = new Cloud();
    Gulls.shape(function (x, y, z, c, size, em) { body.add(x, y, z, c, size, em); }, false);
    Gulls.shape(function (x, y, z, c, size, em) { wing.add(x, y, z, c, size, em); }, true);
    gullGPU = body.upload(); gullWingGPU = wing.upload();
  }
  function buildForestBirds() {
    forestBirds = ForestBirds.create(park.trees, function (x, z) {
      var raw = catRaw(x, z);
      return (raw & 31) === WOOD && !!(raw & IN_PARK) && !(raw & UNREACHABLE) && nearTrunk(x, z, 8) && !nearTrunk(x, z, 0.8) && !blockedAt(x, z, 0);
    }, rng(1201), park.start, function (x, z) {
      var wooded = 0;
      [8, 16, 24].forEach(function (r) { for (var a = 0; a < 12; a++) if (catAt(x + Math.cos(a * Math.PI / 6) * r, z + Math.sin(a * Math.PI / 6) * r) === WOOD) wooded++; });
      return wooded >= 20;
    }, function (x, z) {
      var raw = catRaw(x, z), surface = raw & 31;
      return !!(raw & IN_PARK) && !(raw & UNREACHABLE) && !SOLID[surface] && !nearTrunk(x, z, 0.5) && !blockedAt(x, z, 0);
    });
    ['rook', 'woodpecker', 'crow', 'spottedWoodpecker', 'jay'].forEach(function (kind) {
      var body = new Cloud(), wing = new Cloud();
      ForestBirds.shape(kind, function (x, y, z, c, size, em) { body.add(x, y, z, c, size, em); }, false);
      ForestBirds.shape(kind, function (x, y, z, c, size, em) { wing.add(x, y, z, c, size, em); }, true);
      forestGPU.push(body.upload()); forestWingGPU.push(wing.upload());
    });
  }
  function buildSmallWildlife() {
    var paved = { groups: pigeons.groups.filter(function (g) { return !!(catRaw(g.x, g.z) & IN_PARK); }),
      canLand: function (x, z) { var raw = catRaw(x, z); return !!(raw & IN_PARK) && !(raw & UNREACHABLE) && pigeons.canLand(x, z); } };
    smallWildlife = SmallWildlife.create(park, paved, forestBirds, rng(2017));
    ['sparrow', 'tit', 'wagtail', 'squirrel'].forEach(function (kind) {
      smallGPU[kind] = {};
      var parts = kind === 'squirrel' ? ['body', 'tail', 'nut'] : kind === 'wagtail' ? ['body', 'tail'] : ['body', 'wing', 'tail'];
      parts.forEach(function (part) {
        var cloud = new Cloud();
        SmallWildlife.shape(kind, part, function (x, y, z, color, size, em) { cloud.add(x, y, z, color, size, em); });
        smallGPU[kind][part] = cloud.upload();
      });
    });
  }
  function smallBirdCall(d) {
    wildlifeSound(d.species,d,34);
  }

  function nearestCaller(birds, range, grounded) {
    var nearest=null, best=range*range;
    for (var i=0;i<birds.length;i++) {
      var d=birds[i];
      if (d.dead || grounded && d.flight) continue;
      var dx=d.x-car.x,dz=d.z-car.z, distance=dx*dx+dz*dz;
      if (distance>=best) continue;
      best=distance;
      nearest=d;
    }
    return nearest;
  }

  function jaySoundTick(dt) {
    if (!parkAudio.ready()) return;
    nextJayRattle-=dt; nextJayMeow-=dt;
    if (nextJayRattle>0 && nextJayMeow>0) return;
    var d=nearestCaller(forestBirds.jays,32);
    if (!d) { nextJayMeow=20; nextJayRattle=1.5; return; }
    if (nextJayRattle<=0) {
      nextJayRattle=wildlifeSound('jay',d,32) ? 3.8+Math.random()*3.1 : 1.6;
    }
    if (nextJayMeow<=0) {
      wildlifeSound('mimic',d,26);
      nextJayMeow=20;
    }
  }

  function forestCall(d) {
    if (d.dead || d.species==='jay') return;
    var species=d.species==='spottedWoodpecker'?'spotted':d.species==='woodpecker'?'woodpecker':'crow';
    wildlifeSound(species,d,46);
  }

  function forestTick(dt) {
    ForestBirds.update(forestBirds,dt,forestCall,car,dogs.dogs);
    if (!parkAudio.ready()) return;
    nextCaw-=dt;
    if(nextCaw>0)return;
    var corvids=forestBirds.birds.filter(d=>d.species==='crow'||d.species==='rook');
    var caller=nearestCaller(corvids,43);
    if(caller) forestCall(caller);
    nextCaw=caller?8+Math.random()*10:2.5;
  }

  function dogSoundTick(dt) {
    if (!parkAudio.ready() || doomMode) return;
    nextBark -= dt; nextPant -= dt;
    dogs.dogs.forEach(function (d) { d.barkWait = Math.max(0, (d.barkWait || 0) - dt); });
    var nearby = dogs.dogs.filter(function (d) { return Math.hypot(d.x - car.x, d.z - car.z) < 28; });
    function bark(d) {
      d.barkSeries = { bursts: 1 + Math.floor(Math.random() * 2), notes: 1 + Math.floor(Math.random() * 2), wait: 0 };
      d.barkWait = nextBark = 13 + Math.random() * 12;
    }
    nearby.forEach(function (d) {
      if (d.barkWait > 0 || d.barkSeries) return;
      var nearFlock = pigeons.groups.some(function (g) {
        return Math.hypot(g.x - d.x, g.z - d.z) < 13 && g.birds.some(function (b) { return !b.dead && !b.flight && Math.hypot(b.x - d.x, b.z - d.z) < 8; });
      });
      if (nearFlock) bark(d);
    });
    if (nextBark <= 0) {
      var caller = nearby.find(function (d) { return d.barkWait <= 0 && !d.barkSeries; });
      if (caller) bark(caller); else nextBark = 1;
    }
    nearby.forEach(function (d) {
      var series = d.barkSeries;
      if (!series) return;
      series.wait -= dt;
      if (series.wait > 0) return;
      animalSound(d, 'bark');
      if (--series.notes > 0) series.wait = 0.55 + Math.random() * 0.22;
      else if (--series.bursts > 0) { series.notes = 1 + Math.floor(Math.random() * 2); series.wait = 1.1 + Math.random() * 1.1; }
      else { d.barkSeries = null; d.barkWait = Math.max(d.barkWait, 3); }
    });
    var runner = nearby.find(function (d) { return d.v > 1.2 && Math.hypot(d.x - car.x, d.z - car.z) < 9; });
    if (nextPant <= 0 && runner) { animalSound(runner, 'pant'); nextPant = .90 + Math.random() * .55; }
  }

  function buildZoo(){
    zoo=ParkZoo.create(catRaw);
    ParkZoo.pens.forEach(function(p){
      var parts={};['body','leg'].forEach(function(part){
        var g=new ParkMeshes.Geometry();ParkZoo.animal(g,p.id,part);
        var source={data:new Float32Array(g.data),n:g.data.length/10,center:[0,2,0],radius:7};
        parts[part]=uploadMeshData(source);zooMeshBytes+=source.data.byteLength;
      });zooGPU[p.id]=parts;
      park.labels.unshift([p.name,[p.x,p.z],22]);
    });
  }
  function buildDogs() {
    dogs = Dogs.create(park, pigeons.groups, function (x, z) {
      var raw = catRaw(x, z), surface = raw & 31;
      return !!(raw & IN_PARK) && !(raw & UNREACHABLE) && [LAWN, PATH, ROAD, WOOD, PITCH, PLAZA].indexOf(surface) >= 0 && !nearTrunk(x, z, 0.7) && !blockedAt(x, z, 0);
    }, rng(771));
    dogGPU = [0, 1, 2, 3].map(function (coat) {
      var body = new Cloud(), leg = new Cloud();
      Dogs.shape(coat, function (x, y, z, c, s, em) { body.add(x, y, z, c, s, em); }, false);
      Dogs.shape(coat, function (x, y, z, c, s, em) { leg.add(x, y, z, c, s, em); }, true);
      dogLegGPU.push(leg.upload()); return body.upload();
    });
  }

  function duckTick(dt) {
    duckTime += dt;
    if (!doomMode) Mallards.update(mallards.birds, dt);
    if (!inPark() || !parkAudio.ready() || doomMode || game.mode==='survival') return;
    function callNearby(birds) {
      var d=nearestCaller(birds,43);
      return d && wildlifeSound(d.species==='coot'?'coot':d.male?'drake':'mallard',d,43);
    }
    nextQuack -= dt; nextCoot -= dt;
    if (nextQuack <= 0) nextQuack = callNearby(mallards.ducks) ? 4 + Math.random() * 4 : 2;
    if (nextCoot <= 0) nextCoot = callNearby(mallards.coots) ? 15 + Math.random() * 13 : 3;
    nextCoo -= dt;
    if (nextCoo <= 0) {
      var caller=nearestCaller(pigeons.birds,31,true);
      nextCoo=wildlifeSound('pigeon',caller,31) ? 8+Math.random()*6 : 2;
    }
  }
  function doomGround(x, z) {
    var raw = catRaw(x, z), surface = raw & 31;
    return !!(raw & IN_PARK) && !(raw & UNREACHABLE) && !SOLID[surface] && surface !== OUTSIDE && !nearTrunk(x, z, 0.3) && !blockedAt(x, z, 0);
  }
  function buildDoomGuns() {
    var body = new Cloud(), barrels = new Cloud(), flame = new Cloud();
    for (var z = -0.35; z <= 0.12; z += 0.025) for (var a = 0; a < Math.PI * 2; a += 0.18) {
      body.add(Math.cos(a) * 0.075, Math.sin(a) * 0.075, z, [62, 65, 69], 0.028, false);
    }
    for (var i = 0; i < 6; i++) {
      var cx = Math.cos(i * Math.PI / 3) * 0.067, cy = Math.sin(i * Math.PI / 3) * 0.067;
      for (var bz = -0.95; bz <= 0.14; bz += 0.025) for (var ba = 0; ba < Math.PI * 2; ba += 0.55) {
        barrels.add(cx + Math.cos(ba) * 0.025, cy + Math.sin(ba) * 0.025, bz, [112, 117, 123], 0.023, false);
      }
    }
    for (var fz = 0; fz > -0.36; fz -= 0.018) for (var fa = 0; fa < Math.PI * 2; fa += 0.65) {
      var radius = 0.055 * (1 + fz / 0.36);
      flame.add(Math.cos(fa) * radius, Math.sin(fa) * radius, fz, fz > -0.10 ? [255, 247, 176] : [255, 125, 24], 0.04, true);
    }
    doomGunGPU = body.upload(); doomBarrelGPU = barrels.upload(); doomFlameGPU = flame.upload();
  }
  function catRaw(x, z) {
    var j = Math.floor((x - park.x0) / park.mpp), i = Math.floor((z - park.z0) / park.mpp);
    if (i < 0 || j < 0 || i >= park.h || j >= park.w) return WATER;    // edge of the map
    return cats[i * park.w + j];
  }
  function catAt(x, z) {
    var bridge = ParkMeshes.suspension.surface(x, z);
    if (bridge !== null) return bridge;
    return ParkOuting.dockHeight(x, z) === null ? catRaw(x, z) & 31 : PATH;
  }

  function loadImage(url) {
    return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error(url)); }; im.src = url; });
  }

  // ---------------------------------------------------------------- math ---

  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function ortho(left, right, bottom, top, near, far) {
    var lr = 1 / (left - right), bt = 1 / (bottom - top), nf = 1 / (near - far);
    return [-2 * lr, 0, 0, 0, 0, -2 * bt, 0, 0, 0, 0, 2 * nf, 0, (left + right) * lr, (top + bottom) * bt, (far + near) * nf, 1];
  }
  function lookAt(e, t) {
    var z = norm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]);
    var x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
  }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function hex(h) { h = h.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; }); }
  function mat4mul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function yawMat(th, x, y, z) { var c = Math.cos(th), s = Math.sin(th); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, x, y, z, 1]; }
  function rollMat(th) { var c = Math.cos(th), s = Math.sin(th); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
  var IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

  // ---------------------------------------------------------- simulation ---

  var car = { x: 0, z: 0, heading: 0, v: 0, odo: 0, wheelTravel: 0, steer: 0, stamina: STAMINA };
  var cam = { yaw: 0, orbit: 0, pitch: 0.28, dist: 4.4, top: false, shake: 0, fov: FOV0, footReach: 1 };
  var keys = {};
  var game = { mode: 'menu', milk: MILK_START, found: 0, time: 0, bottles: [], starveT: 0, lastTick: 0 };
  var outing = null, outingGPU = null, carouselGPU = null, horizonGPU = null, pausedMode = null;
  var venues = null, orbiter = null, visitors = [], visitorTime = 0, survival = null;
  var combat = {pitch:-.10,x:0,y:0,drag:null,inside:false,locked:false,canCapture:!!stage.requestPointerLock,
    lockRequest:null,lockDenied:false,fire:new Set(),queued:null,precision:false,rightAim:false,wheelAt:0,wheelDelta:0};
  var photoInput = Object.freeze({});
  var photoUI = ParkPhotoUI.create(canvas,{
    outing:function () { return outing; }, enabled:function () { return game.mode === 'walk' && !calibrationMode; },
    bearing:function () { return cam.yaw + cam.orbit; }, clearInput:clearKeys, sound:sfx
  });
  var worldUI = ParkWorldUI.create({
    outing:function () { return outing; }, startSurvival:function (event) {
      startGame('survival');
      if (isMouseActivation(event)) captureCombatMouse();
    },
    home:function () { game.mode='menu'; pausedMode=null; showMenu(); },
    trigger:function (pressed,cancelled,touch) {
      if (pressed && touch) { combat.x=combat.y=0;combat.inside=false; }
      combatTrigger('button',pressed);
      if (cancelled && combatActive()) { combat.queued=null;survival.cancelAttack(); }
    },
    select:selectCombatWeapon,
    reload:function () { if (combatActive()) survival.reload(); },
    precision:toggleCombatPrecision,
    captureMouse:function () { captureCombatMouse(true); },
    move:function (right,forward,sprint) {
      keys.moveRight=right;keys.moveForward=forward;keys.moveSprint=sprint;
    },
    look:function (dx,dy) { if (combatActive()) turnCombat(dx,dy,true); },
    nextWave:function () { if (combatActive()) survival.nextWave(); },
    rearm:function () { if (combatActive()) survival.rearm(); },
    canRearm:function () { return survival.canRearm(); },
    focus:function () { stage.focus({preventScroll:true}); }
  });
  var outingLabels = { walk: 'Пешком', drive: 'Электромобиль', bike:'Велосипед', train: 'Паровозик', carousel: 'Карусель', fish: 'Рыбалка',
    cafe:'Кафе',gallery:'Тир',attraction:'Аттракцион' };
  var outingYaw = { train: 1.14, carousel: Math.PI, fish: -.31 };

  function playerMode() { return game.mode==='walk' || game.mode==='survival'; }
  function outbreakScene() { return game.mode==='survival' || pausedMode==='survival'; }
  function inPark() { return game.mode === 'play' || game.mode === 'free' || playerMode(); }
  function steerable(mode) { return mode === 'drive' || mode === 'bike' || mode === 'sail'; }
  function combatActive() { return game.mode==='survival' && survival && !survival.state.over; }

  function combatPrecision() {
    return combatActive() && survival.state.weapon!=='axe' && (combat.precision || combat.rightAim);
  }

  function toggleCombatPrecision() {
    if (combatActive() && survival.state.weapon!=='axe') combat.precision=!combat.precision;
  }

  function selectCombatWeapon(id) {
    if (!combatActive() || !survival.select(id)) return;
    combat.precision=combat.rightAim=false;
    combat.queued=null;
  }

  function combatEye(ground) {
    var bob=car.v>.1 ? .017*Math.sin(outing.state.gaitPhase*2) : 0;
    return [car.x,ground+1.61+bob,car.z];
  }

  function combatAim() {
    return {origin:combatEye(ParkMeshes.terrainHeight(car.x,car.z)),
      direction:ParkSurvival.cameraRay(cam.yaw+cam.orbit,combat.pitch,combat.x,combat.y,cam.fov,canvas.width/canvas.height)};
  }

  function combatTrigger(source,pressed) {
    if (!pressed) { combat.fire.delete(source); return; }
    if (!combatActive() || combat.fire.has(source)) return;
    combat.fire.add(source);
    combat.queued=combatAim();
  }

  function clearKeys() {
    Object.keys(keys).forEach(function (k) { keys[k] = false; });
    combat.queued=combat.drag=null;
    combat.inside=combat.precision=combat.rightAim=false;
    combat.wheelDelta=combat.wheelAt=0;
    combat.fire.clear();
    worldUI?.resetInputs();
    if (survival) survival.cancelAttack();
    document.querySelectorAll('#pad button.on').forEach(function (b) { b.classList.remove('on'); });
    if (outing && (playerMode() || pausedMode === 'walk' || pausedMode==='survival')) outing.stopWalking();
  }

  function respawn() {
    car.x = park.start[0]; car.z = park.start[1]; car.heading = park.start[2]; car.v = 0; car.steer = 0; car.stamina = STAMINA; car.odo = 0; car.wheelTravel = 0;
    cam.yaw = car.heading; cam.orbit = 0;
  }

  function blockedCircle(x, z, radius, motorized) {
    return SOLID[catAt(x, z)] || SOLID[catAt(x + radius, z)] || SOLID[catAt(x - radius, z)] ||
      SOLID[catAt(x, z + radius)] || SOLID[catAt(x, z - radius)] ||
      motorized && (ParkOuting.dockHeight(x, z) !== null || ParkMeshes.suspension.height(x, z) !== null) ||
      ParkZoo.solid(x, z, radius) || ParkOutingMeshes.staticBlocked(x, z, radius) ||
      ParkIsland.solid(x, z, radius) ||
      avenueTrain && ParkAvenueTrain.blockedAt(avenueTrain, x, z, radius) || nearTrunk(x, z, radius + .25);
  }

  function walkCameraBlocked(x, y, z, radius) {
    var above = y - ParkMeshes.terrainHeight(x, z);
    if (above < radius) return true;
    if (above > 7 + radius) return false;
    // Use taller building footprints and a lower height for fences and kiosks.
    var minCol = Math.max(0, Math.floor((x - radius - park.x0) / park.mpp));
    var maxCol = Math.min(park.w - 1, Math.floor((x + radius - park.x0) / park.mpp));
    var minRow = Math.max(0, Math.floor((z - radius - park.z0) / park.mpp));
    var maxRow = Math.min(park.h - 1, Math.floor((z + radius - park.z0) / park.mpp));
    for (var row = minRow; row <= maxRow; row++) {
      for (var col = minCol; col <= maxCol; col++) {
        var surface = cats[row * park.w + col] & 31;
        if (surface === BUILDING || (surface === FENCE && above < 2.8 + radius)) return true;
      }
    }
    return nearTrunk(x, z, .24 + radius);
  }

  function combatOccluded(x,y,z) {
    if (walkCameraBlocked(x,y,z,.038)) return true;
    var above=y-ParkMeshes.terrainHeight(x,z);
    return above<2.35 && (ParkIsland.solid(x,z,.035) || ParkZoo.solid(x,z,.035) ||
      above<1.12 && ParkOutingMeshes.staticBlocked(x,z,.035) ||
      avenueTrain && ParkAvenueTrain.blockedAt(avenueTrain,x,z,.035));
  }

  function openWater(x,z,radius) {
    if (x - radius < park.x0 || z - radius < park.z0 ||
      x + radius >= park.x0 + park.w * park.mpp || z + radius >= park.z0 + park.h * park.mpp) return false;
    var diagonal = radius * Math.SQRT1_2;
    return catAt(x,z) === WATER &&
      catAt(x - radius,z) === WATER && catAt(x + radius,z) === WATER &&
      catAt(x,z - radius) === WATER && catAt(x,z + radius) === WATER &&
      catAt(x - diagonal,z - diagonal) === WATER && catAt(x + diagonal,z - diagonal) === WATER &&
      catAt(x - diagonal,z + diagonal) === WATER && catAt(x + diagonal,z + diagonal) === WATER;
  }

  // Strollers and electric cars use footprints that account for their length.
  var RAD = 0.3;
  function blockedAt(x, z, h) {
    var off = stroller.length / 2 - RAD, sx = Math.sin(h) * off, sz = -Math.cos(h) * off;
    return blockedCircle(x - sx, z - sz, RAD) || blockedCircle(x + sx, z + sz, RAD);
  }

  function outingChanged(mode,preserveCamera) {
    if (!preserveCamera) {
      if (mode === 'walk') cam.yaw += cam.orbit;
      else cam.yaw = car.heading + (outingYaw[mode] || 0);
      cam.orbit = 0;
      cam.top = false;
      cam.pitch = { train:.145, carousel:.33, fish:.27, sail:.22,attraction:.16,gallery:.1,cafe:.22 }[mode] || .25;
      cam.dist = { walk:4.35, drive:5.7, bike:4.65, sail:6.15, train:4.95, carousel:5.1, fish:4.55,
        attraction:3.6,gallery:2.7,cafe:4.35 }[mode];
      cam.footReach = 1;
    }
    $('outingTitle').textContent = mode === 'sail' ? outing.state.vehicle.name : outingLabels[mode];
    $('outingHelp').textContent = {
      drive:'W / S — газ и тормоз · A / D — руль',
      bike:'W / S — ход и тормоз · A / D — руль',
      sail:'W / S — ход · A / D — поворот · Shift — тормоз',
      walk:'WASD / стрелки · Shift — бег · E — действие'
    }[mode] || '';
    $('pad').querySelector('[data-k="turbo"]').textContent = mode === 'sail' ? 'стоп' : mode === 'walk' ? 'бег' : 'турбо';
    document.body.classList.toggle('outing-drive', steerable(mode));
    document.body.classList.toggle('outing-mounted', mode !== 'walk');
    document.body.classList.toggle('outing-sail', mode === 'sail');
    clearKeys();
  }

  function outingUI(active) {
    document.body.classList.toggle('outing', active);
    $('outingInfo').hidden = !active;
    if (!active) {
      document.body.classList.remove('outing-drive', 'outing-mounted', 'outing-sail');
      $('outingPrompt').hidden = true;
      $('pad').querySelector('[data-k="turbo"]').textContent = 'турбо';
    }
  }

  function physics(dt) {
    var starving = game.mode === 'play' && game.milk <= 0;
    var fwd = keys.up && !starving, back = keys.down && !starving;
    var steerIn = starving ? 0 : (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    car.steer += (steerIn - car.steer) * (1 - Math.exp(-dt * 10));        // a hand on the handle, not a switch

    var surf = SURF[catAt(car.x, car.z)] || [0.6, 2.4];
    var turbo = keys.turbo && fwd && car.stamina > 0;
    if (turbo) car.stamina = Math.max(0, car.stamina - dt);
    else car.stamina = Math.min(STAMINA, car.stamina + REGEN * dt);
    var top = (turbo ? TURBO : RUN) * state.speedMul * surf[0];

    if (fwd && back) {
      car.v = Math.sign(car.v) * Math.max(0, Math.abs(car.v) - BRAKE * dt);
    } else if (fwd && !back) {
      if (car.v < 0) car.v = Math.min(0, car.v + BRAKE * dt);
      else if (car.v < top) car.v = Math.min(top, car.v + PUSH * state.speedMul * (turbo ? 1.6 : 1) * dt * (1 - 0.6 * car.v / Math.max(top, 0.1)));
      else car.v = Math.max(top, car.v - surf[1] * 2 * dt);           // rolled onto grass
    } else if (back && !fwd) {
      if (car.v > 0) car.v = Math.max(0, car.v - BRAKE * dt);
      else car.v = Math.max(-REVERSE * state.speedMul, car.v - PUSH * dt);
    } else {
      var drag = surf[1] + 0.04 * car.v * car.v;
      car.v = car.v > 0 ? Math.max(0, car.v - drag * dt) : Math.min(0, car.v + drag * dt);
    }
    if (!(fwd && back) && (fwd || back || Math.abs(car.v) > 0.05)) {
      var hx = Math.sin(car.heading) * 0.5, hz = -Math.cos(car.heading) * 0.5;
      var grade = ParkMeshes.terrainHeight(car.x + hx, car.z + hz) - ParkMeshes.terrainHeight(car.x - hx, car.z - hz);
      car.v = Math.max(-REVERSE * state.speedMul, Math.min(top, car.v - 6 * grade * dt));
    }

    var sp = Math.abs(car.v);
    var rate = TURN_PIVOT + (TURN_MAX - TURN_PIVOT) * Math.min(1, sp / 1.5);
    rate /= 1 + Math.max(0, sp - 3) * 0.18;
    var dh = car.steer * rate * dt * (car.v < -0.05 ? -1 : 1);
    if (!blockedAt(car.x, car.z, car.heading + dh)) car.heading += dh;

    var sx = Math.sin(car.heading), sz = -Math.cos(car.heading);
    var mx = sx * car.v * dt, mz = sz * car.v * dt;
    if (!mx && !mz) return;
    if (!blockedAt(car.x + mx, car.z + mz, car.heading)) {
      car.x += mx; car.z += mz; car.odo += sp * dt; car.wheelTravel += car.v * dt; return;
    }
    // Slide along whatever we hit, losing the speed that went into it.
    var canX = !blockedAt(car.x + mx, car.z, car.heading), canZ = !blockedAt(car.x, car.z + mz, car.heading);
    var impact = sp;
    if (canX && (!canZ || Math.abs(mx) >= Math.abs(mz))) { car.x += mx; car.odo += Math.abs(mx); car.wheelTravel += Math.sign(car.v) * Math.abs(mx); car.v *= Math.abs(sx) * 0.9 + 0.05; impact = sp * Math.abs(sz); }
    else if (canZ) { car.z += mz; car.odo += Math.abs(mz); car.wheelTravel += Math.sign(car.v) * Math.abs(mz); car.v *= Math.abs(sz) * 0.9 + 0.05; impact = sp * Math.abs(sx); }
    else { car.v = 0; }
    if (impact > 1.5) { cam.shake = Math.min(0.25, impact * 0.04); sfx('bump'); }
  }

  // --------------------------------------------------------------- bottles ---

  function spawnBottle() {
    var dmin = 25, dmax = Math.min(240, 90 + game.found * 15);
    for (var tries = 0; tries < 900; tries++) {
      var a = Math.random() * 6.283, d = dmin + Math.random() * (dmax - dmin);
      var x = car.x + Math.sin(a) * d, z = car.z - Math.cos(a) * d;
      var raw = catRaw(x, z), c = raw & 31;
      if (raw & UNREACHABLE || !(raw & IN_PARK)) continue;
      var onWay = c === PATH || c === ROAD || c === PLAZA;
      if (tries < 600 ? !onWay : !(onWay || c === LAWN || c === WOOD || c === PITCH)) continue;
      if (nearTrunk(x, z, 1.2) || blockedAt(x, z, 0)) continue;
      if (game.bottles.some(function (b) { return Math.hypot(b.x - x, b.z - z) < 30; })) continue;
      game.bottles.push({ x: x, z: z, phase: Math.random() * 6.283 });
      return true;
    }
    return false;
  }

  function startGame(mode) {
    if (!stroller || !outing) return;
    photoUI.reset();
    worldUI.hide();
    clearKeys();
    pausedMode = null;
    respawn();
    game.mode = mode; game.milk = MILK_START; game.found = 0; game.time = 0; game.bottles = []; game.starveT = 0;
    if (mode === 'play') for (var i = 0; i < BOTTLES; i++) spawnBottle();
    outingUI(playerMode());
    if (playerMode()) {
      if (doomMode) {
        doomMode = false;
        document.body.classList.remove('doom');
        $('doomScore').hidden = true;
        syncDoomMusic();
      }
      $('outingPlaces').value = '';
      outing.begin();
      cam.yaw = car.heading;
    }
    if (mode === 'survival') {
      survival.begin();
      var arena=[[21,-374,3.12],[24,-368,3.02],[ParkOuting.start.x,ParkOuting.start.z,ParkOuting.start.heading]]
        .find(function (entry) { return !outing.walkBlocked(entry[0],entry[1]); });
      positionWalkTour(arena,'');
      combat.pitch=-.10;
      combat.x=combat.y=0;
      document.body.classList.add('survival');
    }
    document.body.classList.toggle('free', mode !== 'play');
    setMenuOpen(false);
    if (playerMode()) setPanelCollapsed(true);
    audio();
  }

  function resumeGame(event) {
    if (!pausedMode) return;
    game.mode = pausedMode;
    pausedMode = null;
    clearKeys();
    outingUI(playerMode());
    if (playerMode()) outingChanged(outing.state.mode,true);
    document.body.classList.toggle('survival', game.mode==='survival');
    document.body.classList.toggle('free',game.mode !== 'play');
    setMenuOpen(false);
    audio();
    syncDoomMusic();
    if (game.mode==='survival' && isMouseActivation(event)) captureCombatMouse();
  }

  function walkTour(id) {
    if (id === 'planetarium') return ParkMeshes.planetarium.tour;
    if (id === 'administration') return ParkAdministration.tour;
    if (id === 'rink') return ParkRinkSite.tour;
    if (id === 'courts') return ParkEastCourts.tour;
    if (venues) {
      var alias={rides:'ride-r16',gallery:'ride-r46',cafe:'cafe-b47'};
      var site=venues.rides.concat(venues.cafes).find(function (entry) {return entry.id===(alias[id] || id);});
      if (site) return [site.gate.x,site.gate.z,site.gate.heading];
    }
    if (Object.hasOwn(ParkOuting.tours,id)) return ParkOuting.tours[id];
    return Object.hasOwn(ParkIsland.tours,id) ? ParkIsland.tours[id] : null;
  }

  function positionWalkTour(stop, id) {
    if (!stop || outing.walkBlocked(stop[0],stop[1])) return;
    Object.assign(car,{x:stop[0],z:stop[1],heading:stop[2]});
    Object.assign(cam,{yaw:car.heading,orbit:0,pitch:.18,dist:5,top:false});
    if (id === 'safari') outing.trackDelivery();
  }

  function gameOver() {
    game.mode = 'over';
    pausedMode = null;
    audio();
    var best = readBest(), mins = Math.floor(game.time / 60), secs = Math.floor(game.time % 60);
    var record = game.found > best.found || (game.found === best.found && game.time > best.time);
    if (record) { best = { found: game.found, time: game.time }; try { localStorage.setItem('pixel-park-best', JSON.stringify(best)); } catch (e) { /* ok */ } }
    $('card').dataset.state = 'over';
    $('title').textContent = 'Малыш проголодался';
    $('body').hidden = false;
    $('body').textContent = 'Молоко кончилось, коляска остановилась.';
    $('stats').hidden = false;
    $('stats').textContent = 'Бутылочек: ' + game.found + ' · время: ' + mins + ':' + String(secs).padStart(2,'0') +
      ' · проехали ' + Math.round(car.odo) + ' м · ' + (record ? 'Новый рекорд!' : 'Рекорд: ' + best.found + ' бут.');
    $('walk').textContent = 'Гулять пешком';
    $('play').textContent = 'Ещё раз';
    clearKeys();
    setMenuOpen(true);
    sfx('over');
  }
  function readBest() { try { return JSON.parse(localStorage.getItem('pixel-park-best')) || { found: 0, time: 0 }; } catch (e) { return { found: 0, time: 0 }; } }

  var raceBestKey = 'pixel-park-cart-race-v1';
  function readRaceBest() { try { return Number(localStorage.getItem(raceBestKey)); } catch (e) { return null; } }
  function saveRaceBest(seconds) { try { localStorage.setItem(raceBestKey,String(seconds)); } catch (e) { /* ok */ } }
  function readSurvivalBest() { try { return Number(localStorage.getItem('pixel-park-survival-v1')); } catch (e) { return 0; } }
  function saveSurvivalBest(score) {
    try { localStorage.setItem('pixel-park-survival-v1',String(Math.max(readSurvivalBest()||0,score))); } catch (e) { /* ok */ }
  }

  function gameTick(dt) {
    if (game.mode !== 'play') return;
    game.time += dt;
    game.milk = Math.max(0, game.milk - dt);
    if (game.milk > 0 && game.milk < 10 && Math.floor(game.milk) !== game.lastTick) { game.lastTick = Math.floor(game.milk); sfx('tick'); }
    for (var i = game.bottles.length - 1; i >= 0; i--) {
      var b = game.bottles[i];
      if (Math.hypot(b.x - car.x, b.z - car.z) < 1.4) {
        game.bottles.splice(i, 1);
        game.found++;
        game.milk = Math.min(MILK_CAP, game.milk + MILK_PER_BOTTLE);
        pop('+' + MILK_PER_BOTTLE + ' с');
        sfx('pick');
        spawnBottle();
      }
    }
    while (game.bottles.length < BOTTLES && spawnBottle()) { /* top up */ }
    if (game.milk <= 0) {
      game.starveT += dt;
      if (game.starveT > 0.6 && Math.abs(car.v) < 0.05) gameOver();
    }
  }

  var popT = 0;
  function pop(text) { var el = $('pop'); el.textContent = text; el.style.opacity = '1'; el.style.top = '34%'; popT = performance.now(); }

  // ---------------------------------------------------------------- sound ---

  var parkAudio=ParkAudio.create(doomMusic), mixAt=0, warmedAudio=false;
  var audioRays=[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[-.707,-.707],[.707,-.707]];
  var shoreRanges=[4,11,23,39];
  var plazaAudio=[{x:26,z:-345},{x:-64,z:-275},{x:86,z:-365}];

  function soundPolicy() {
    parkAudio.configure({enabled:state.sound,visible:!document.hidden,
      active:inPark() || game.mode==='over',volume:state.masterVolume,ambience:state.environmentVolume});
  }

  function primeParkAudio() {
    if(warmedAudio || !parkAudio.ready())return;
    warmedAudio=true;
    parkAudio.prime([stepMaterial(car.x,car.z),'step-hard','pick','tick','pigeon','shutter','board','latch','over']);
  }

  function audio() {
    soundPolicy();
    primeParkAudio();
    if (game.mode==='survival') parkAudio.prime(['pistol','shotgun','swing','reload','contact']);
  }

  function unlockParkAudio(event) {
    if(!event.isTrusted || !state.sound ||
       (!inPark() && !event.target.closest?.('[data-game-start], #sound')))return;
    soundPolicy();
    parkAudio.unlock().then(audio);
  }

  ['pointerup','click','keydown'].forEach(type=>document.addEventListener(type,unlockParkAudio,true));
  document.addEventListener('visibilitychange',function () {
    if (document.hidden && combatActive()) clearKeys();
    audio();syncDoomMusic();
  });

  function wildlifeSound(key, d, range, volume) {
    if(!d || d.dead || doomMode || game.mode==='survival')return false;
    return parkAudio.shot(key,{at:d,range,volume});
  }

  function animalSound(d,kind) {
    wildlifeSound(kind,d,kind==='gull'?52:kind==='pant'?11:32);
  }

  function flapSound(group) {
    wildlifeSound('flap',group,25,group.size==='solo'?.65:1);
  }

  function sfx(kind, options) {
    parkAudio.shot(kind,options);
  }

  function stepMaterial(x,z) {
    if(ParkOuting.dockHeight(x,z)!==null || ParkMeshes.suspension.height(x,z)!==null)return 'step-wood';
    var cat=catAt(x,z);
    if(cat===WOOD || cat===LAWN || cat===PITCH)return 'step-grass';
    if(cat===SAND || cat===OUTSIDE)return 'step-gravel';
    return 'step-hard';
  }

  function footContact(x,z,side,fast) {
    if(!parkAudio.ready())return;
    parkAudio.shot(stepMaterial(x,z),{pan:side*.11,volume:fast?1.06:.79,rate:fast?1.06:1,variation:.14});
  }

  function waterAtEar(yaw) {
    if((catRaw(car.x,car.z)&31)===WATER)return {volume:1,pan:0};
    for(var i=0;i<shoreRanges.length;i++) {
      var r=shoreRanges[i], dx=0, dz=0, count=0;
      audioRays.forEach(ray=>{
        if((catRaw(car.x+ray[0]*r,car.z+ray[1]*r)&31)!==WATER)return;
        dx+=ray[0]; dz+=ray[1]; count++;
      });
      if(count)return {volume:1-r/47,pan:(dx*Math.cos(yaw)+dz*Math.sin(yaw))/count*.50};
    }
    return {volume:0,pan:0};
  }

  function mixParkAudio(dt,mode) {
    if(!parkAudio.ready())return;
    var yaw=cam.yaw+cam.orbit, earHeight=ParkMeshes.terrainHeight(car.x,car.z)+1.55;
    parkAudio.listener(car.x,earHeight,car.z,yaw);
    mixAt-=dt;
    if(mixAt>0)return;
    mixAt=.135;
    var ear={x:car.x,y:earHeight,z:car.z,yaw};
    var active=inPark(), natural=active&&!doomMode&&game.mode!=='survival';
    var wet=active?waterAtEar(yaw):{volume:0,pan:0};
    var cat=catAt(car.x,car.z);
    var fountain={volume:0,pan:0}, visitors={volume:0,pan:0};
    if(natural) {
      park.scans.slice(0,2).forEach(scan=>{
        var source=ParkAudio.spatial({x:scan.at[0],z:scan.at[1]},ear,38);
        if(source.volume>fountain.volume)fountain=source;
      });
      plazaAudio.forEach(point=>{
        var source=ParkAudio.spatial(point,ear,63);
        if(source.volume>visitors.volume)visitors=source;
      });
    }
    var speed=Math.abs(car.v);
    var engine=ParkAudio.spatial(avenueTrain.units[0],ear,55);
    var rolling=active&&(mode==='drive' || (!playerMode()&&game.mode!=='over'))?Math.min(1,speed/4):0;
    var pedaling=active&&mode==='bike'?Math.min(1,speed/4):0;
    var wake=active&&mode==='sail'?Math.min(1,speed/3.2):0;
    var ride=active&&(mode==='attraction'||mode==='carousel')?.13:0;

    parkAudio.layer('wind',active?(cat===WOOD?.38:.22)*(natural?1:.64):0);
    parkAudio.layer('shore',wet.volume*(mode==='sail'?.49:.38),wet.pan);
    parkAudio.layer('fountain',fountain.volume*.36,fountain.pan);
    parkAudio.layer('crowd',visitors.volume*.23,visitors.pan);
    parkAudio.layer('train',active&&!doomMode?engine.volume*Math.min(.36,.05+avenueTrain.speed*.073):0,
      engine.pan,Math.min(1.25,.72+avenueTrain.speed*.10));
    parkAudio.layer('wheel',rolling*.26,0,.74+rolling*.41);
    parkAudio.layer('bike',pedaling*.27,0,.75+pedaling*.45);
    parkAudio.layer('wake',wake*.28,0,.78+wake*.32);
    parkAudio.layer('ride',ride);
  }

  // ---------------------------------------------------------------- draw ---

  var resolution = ParkPerformance.adaptiveResolution();
  var previewMode = new URLSearchParams(location.search).has('preview');
  function useAdaptiveResolution() {
    return state.adaptive && state.natural && state.pix === 1 && !calibrationMode && !previewMode && !benchmark && !streamTest;
  }

  function place() {
    var w = stage.clientWidth, h = stage.clientHeight;
    var scale = state.natural && state.pix === 1 ? Math.min(devicePixelRatio || 1, 1.5) : 1;
    if (useAdaptiveResolution()) scale *= resolution.scale();
    var width = Math.max(1, Math.ceil(w * scale / state.pix));
    var height = Math.max(1, Math.ceil(h * scale / state.pix));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    canvas.style.imageRendering = state.pix > 1 ? 'pixelated' : 'auto';
    gl.viewport(0, 0, width, height);
  }
  function colorUniforms(u) {
    var mode = doomMode ? 0 : state.palette === 'accent' ? 0 : state.palette === 'source' ? 1 : 2;
    gl.uniform1i(u.uMode, mode);
    if (accentCacheKey !== state.accent) { accentCacheKey = state.accent; accentCacheVal = hex(state.accent); }
    gl.uniform3fv(u.uAccent, doomMode ? [1, 0.09, 0.025] : accentCacheVal);
    gl.uniform3fv(u.uBg, bgColor());
    if (mode === 2) {
      var pal = PALETTES[state.palette];
      gl.uniform3fv(u.uPal, PALETTE_FLAT[state.palette]);
      gl.uniform1i(u.uPalN, pal.length);
      gl.uniform1f(u.uSpread, state.dither ? SPREAD[state.palette] : 0);
    }
    gl.uniform1f(u.uDither, state.dither ? 1 : 0);
    gl.uniform1f(u.uNatural, state.natural ? 1 : 0);
    var outbreak=outbreakScene();
    gl.uniform1f(u.uDay, doomMode || state.night ? 0 : outbreak ? .18 : 1);
    gl.uniform1f(u.uLight, doomMode ? .65 : outbreak ? .77 : state.night ? .5 : 1);
  }
  function bgColor() {
    if (doomMode) return [.09,.004,.003];
    if (outbreakScene()) return [.17,.16,.25];
    return state.night || state.palette==='accent' ? [10/255,10/255,10/255] : state.natural ? [.76,.83,.87] : [.61,.74,.86];
  }
  function clearColor() {
    var c = bgColor();
    if (doomMode) return c;
    if (state.palette === 'source' || state.palette === 'accent') return c;
    var pal = PALETTES[state.palette], best = c, bd = 1e9;   // the sky snaps to the palette too
    pal.forEach(function (h) { var p = hex(h), d = Math.pow(p[0] - c[0], 2) + Math.pow(p[1] - c[1], 2) + Math.pow(p[2] - c[2], 2); if (d < bd) { bd = d; best = p; } });
    return best;
  }

  var optimized = new URLSearchParams(location.search).get('optimize') !== '0';
  var calibrationMode = new URLSearchParams(location.search).get('calibrate') === '1';
  var shoreReflections = new URLSearchParams(location.search).get('reflections') !== '0';
  var sunShadowsEnabled = new URLSearchParams(location.search).get('shadows') !== '0';
  var sunShadow = null;
  var SUN_DIR = norm([-0.45, 0.82, -0.32]);
  var SUN_AXIS_X = norm(cross([0, 1, 0], SUN_DIR));
  var SUN_AXIS_Y = cross(SUN_DIR, SUN_AXIS_X);
  var SHADOW_HALF = 56;
  var shoreMirror = null;
  var waterWake = ParkWake.create();
  var reflectedMeshKinds = new Set(['forest', 'outingShore', 'shoreRoof', 'shoreMooring', 'building', 'facadeSector', 'suspensionBridge', 'islandDetail']);
  var t0 = performance.now();

  function vesselBob(time,vessel) { return .035 + .024 * Math.sin(time * 2.05 + vessel.along); }
  function vesselModel(time, vessel) {
    var base = yawMat(vessel.heading, vessel.x, vesselBob(time, vessel), vessel.z);
    return vessel.roll ? mat4mul(base, rollMat(vessel.roll)) : base;
  }
  function vesselMesh(vessel) {
    return outingGPU[vessel.model || (vessel.kind === 'boat' ? 'rowboat' : 'catamaran')];
  }
  function seatedModel(seated) {
    var base = yawMat(seated.heading, seated.x, seated.y, seated.z);
    return seated.roll ? mat4mul(base, rollMat(seated.roll)) : base;
  }

  function shoreMirrorTarget() {
    var scale = Math.min(.5, 640 / canvas.width, 384 / canvas.height);
    var width = Math.max(1, Math.round(canvas.width * scale)), height = Math.max(1, Math.round(canvas.height * scale));
    if (shoreMirror && shoreMirror.width === width && shoreMirror.height === height) return shoreMirror;
    if (shoreMirror) {
      gl.deleteFramebuffer(shoreMirror.framebuffer);
      gl.deleteRenderbuffer(shoreMirror.depth);
      gl.deleteTexture(shoreMirror.color);
    }
    var color = texture(8, gl.RGBA8, gl.RGBA, width, height, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    var depth = gl.createRenderbuffer(), framebuffer = gl.createFramebuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    var complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    if (!complete) {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteRenderbuffer(depth);
      gl.deleteTexture(color);
      gl.bindTexture(gl.TEXTURE_2D, shadowTex);
      shoreReflections = false;
      shoreMirror = null;
      return null;
    }
    shoreMirror = { width: width, height: height, framebuffer: framebuffer, color: color, depth: depth };
    return shoreMirror;
  }

  function sunShadowTarget() {
    var size = canvas.width >= 900 ? 2048 : 1024;
    if (sunShadow && sunShadow.size === size) return sunShadow;
    if (sunShadow) {
      gl.deleteFramebuffer(sunShadow.framebuffer);
      gl.deleteTexture(sunShadow.depth);
    }
    var depth = gl.createTexture();
    gl.activeTexture(gl.TEXTURE15);
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    var framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    var complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!complete) {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteTexture(depth);
      sunShadowsEnabled = false;
      sunShadow = null;
      return null;
    }
    sunShadow = { size: size, framebuffer: framebuffer, depth: depth };
    return sunShadow;
  }

  function drawSunShadow(eye, cfx, cfz, time, groundY, seated, walkingMode, infectedWorld, model) {
    var target = sunShadowTarget();
    if (!target) return null;
    var cx = eye[0] + cfx * 18, cz = eye[2] + cfz * 18;
    var center = [cx, 0, cz];
    var texel = (2 * SHADOW_HALF) / target.size;
    var lx = Math.floor(dot(SUN_AXIS_X, center) / texel) * texel;
    var ly = Math.floor(dot(SUN_AXIS_Y, center) / texel) * texel;
    var lz = dot(SUN_DIR, center);
    var snapped = [
      SUN_AXIS_X[0] * lx + SUN_AXIS_Y[0] * ly + SUN_DIR[0] * lz,
      SUN_AXIS_X[1] * lx + SUN_AXIS_Y[1] * ly + SUN_DIR[1] * lz,
      SUN_AXIS_X[2] * lx + SUN_AXIS_Y[2] * ly + SUN_DIR[2] * lz,
    ];
    var lightEye = [snapped[0] + SUN_DIR[0] * 75, snapped[1] + SUN_DIR[1] * 75, snapped[2] + SUN_DIR[2] * 75];
    var lightVP = mat4mul(ortho(-SHADOW_HALF, SHADOW_HALF, -SHADOW_HALF, SHADOW_HALF, 1, 185), lookAt(lightEye, snapped));

    var sBatches = new Map();
    function qShadow(mesh, transform) {
      var batch = sBatches.get(mesh.id);
      if (!batch) { batch = { mesh: mesh, count: 0, matrices: [] }; sBatches.set(mesh.id, batch); }
      for (var i = 0; i < 16; i++) batch.matrices.push(transform[i]);
      batch.count++;
    }
    function flushShadow() {
      var batchCalls = 0;
      sBatches.forEach(function (batch) {
        var mesh = batch.mesh, count = batch.count;
        if (count === 1) {
          gl.uniform1i(shadowProg.uInstanced, 0);
          gl.uniformMatrix4fv(shadowProg.uModel, false, batch.matrices);
          gl.bindVertexArray(mesh.vao);
          gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
        } else {
          var floats = count * 16;
          if (floats > meshInstScratch.length) {
            var next = meshInstScratch.length;
            while (next < floats) next *= 2;
            meshInstScratch = new Float32Array(next);
          }
          meshInstScratch.set(batch.matrices);
          gl.bindBuffer(gl.ARRAY_BUFFER, meshInstBuf);
          if (count > meshInstCap) {
            meshInstCap = Math.max(count, meshInstCap ? meshInstCap * 2 : 128);
            gl.bufferData(gl.ARRAY_BUFFER, meshInstCap * 64, gl.DYNAMIC_DRAW);
          }
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, meshInstScratch.subarray(0, floats));
          gl.uniform1i(shadowProg.uInstanced, 1);
          gl.bindVertexArray(ensureMeshInstVao(mesh));
          gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.n, count);
        }
        batchCalls++;
      });
      sBatches.clear();
      gl.uniform1i(shadowProg.uInstanced, 0);
      return batchCalls;
    }

    var sx = snapped[0], sz = snapped[2], bound = SHADOW_HALF + 8;
    function inBox(x, z, r) { return Math.abs(x - sx) <= bound + r && Math.abs(z - sz) <= bound + r; }

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.size, target.size);
    gl.colorMask(false, false, false, false);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2.2, 4.0);
    gl.useProgram(shadowProg.prog);
    gl.uniformMatrix4fv(shadowProg.uLightVP, false, lightVP);
    gl.uniformMatrix4fv(shadowProg.uModel, false, IDENT);
    gl.uniform1i(shadowProg.uInstanced, 0);

    var sCalls = 0, culling = false;
    meshes.resident.forEach(function (item) {
      var m = item.value;
      if (!inBox(m.center[0], m.center[2], m.radius)) return;
      var wantsCull = item.entry.kind === 'forest';
      if (wantsCull !== culling) {
        if (wantsCull) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE);
        culling = wantsCull;
      }
      var count = m.forestLod && m.trunksOnly ? m.forestLod.trunkVertices : m.n;
      gl.bindVertexArray(m.vao);
      gl.drawArrays(gl.TRIANGLES, 0, count);
      sCalls++;
    });
    if (culling) gl.disable(gl.CULL_FACE);

    outing.state.vessels.forEach(function (vessel) {
      if (inBox(vessel.x, vessel.z, 2.5)) qShadow(vesselMesh(vessel), vesselModel(time, vessel));
    });
    if (orbiter && inBox(orbiter.ride.x, orbiter.ride.z, 7)) {
      var ride = orbiter.ride, visit = outing.state.visit;
      var frame = ParkVenues.orbitFrame(ride, visit.site === ride ? visit.time : 0);
      qShadow(orbiter.mesh, mat4mul(mat4mul(yawMat(0, ride.x, frame.y, ride.z), rollMat(frame.tilt)), yawMat(frame.angle, 0, 0, 0)));
    }
    if (inBox(outing.ride.x, outing.ride.z, 5)) {
      qShadow(carouselGPU, yawMat(walkingMode ? outing.state.angle : 0, outing.ride.x, 0, outing.ride.z));
    }
    if (ferris && inBox(ferris.x, ferris.z, ferris.radius + 4)) {
      var wheelBase = yawMat(ferris.yaw, ferris.x, 0, ferris.z), phase = time * .05;
      if (walkingMode && outing.state.visit.site?.type === 'wheel' && seated) phase = seated.phase;
      qShadow(ferris.frame, wheelBase);
      qShadow(ferris.wheel, mat4mul(yawMat(ferris.yaw, ferris.x, ferris.hub, ferris.z), rollMat(phase)));
      for (var ci = 0; ci < ParkFerris.cabinCount; ci++) {
        var off = ParkFerris.cabinOffset(ferris.radius, phase, ci);
        qShadow(ferris.cabins[ci % ferris.cabins.length],
          yawMat(ferris.yaw, ferris.x + wheelBase[0] * off[0], ferris.hub + off[1], ferris.z + wheelBase[2] * off[0]));
      }
    }
    avenueTrain.units.forEach(function (unit, i) {
      if (!inBox(unit.x, unit.z, 3)) return;
      var base = yawMat(unit.heading, unit.x, ParkMeshes.terrainHeight(unit.x, unit.z), unit.z);
      qShadow(trainMeshes[['engine', 'blue', 'yellow', 'red'][i]], base);
    });
    if (!infectedWorld) {
      zoo.animals.forEach(function (d) {
        if (!inBox(d.x, d.z, 5)) return;
        var parts = zooGPU[d.species];
        qShadow(parts.body, yawMat(d.heading, d.x, 0, d.z));
      });
    }
    if (!calibrationMode && walkingMode) {
      var activity = outing.state;
      activity.carts.forEach(function (cart) {
        if (!inBox(cart.x, cart.z, 2)) return;
        var h = ParkMeshes.terrainHeight(cart.x, cart.z);
        qShadow(outingGPU[activity.vehicle === cart ? cart.model : cart.model + 'Parked'], yawMat(cart.heading, cart.x, h, cart.z));
      });
      if (!infectedWorld) {
        visitors.forEach(function (visitor) {
          var guest = ParkVenues.visitorPose(visitor, visitorTime);
          if (!inBox(guest.x, guest.z, 1.5)) return;
          var y = ParkMeshes.terrainHeight(guest.x, guest.z) + .83;
          var step = Math.sin(guest.travel * 5.8) * .35;
          var tr = yawMat(guest.heading, guest.x, y + Math.abs(step) * .071, guest.z);
          var armMesh = outingGPU['visitorArm' + visitor.color];
          qShadow(outingGPU['visitor' + visitor.color], tr);
          qShadow(outingGPU.leg, mat4mul(tr, pitchAt(-step, -.105, .022, 0)));
          qShadow(outingGPU.leg, mat4mul(tr, pitchAt(step, .105, .022, 0)));
          if (armMesh) {
            qShadow(armMesh, mat4mul(tr, pitchAt(step * .75, -.228, .455, 0)));
            qShadow(armMesh, mat4mul(tr, pitchAt(-step * .75, .228, .455, 0)));
          }
        });
        var guard = activity.guard;
        if (inBox(guard.x, guard.z, 1.5)) {
          var gy = ParkMeshes.terrainHeight(guard.x, guard.z);
          var gs = Math.sin(guard.travel * 5.4) * Math.min(.62, guard.speed * .21);
          var gm = yawMat(guard.heading, guard.x, gy + .83 + Math.abs(gs) * .06, guard.z);
          qShadow(outingGPU.guardBody, gm);
          qShadow(outingGPU.leg, mat4mul(gm, pitchAt(-gs, -.105, .022, 0)));
          qShadow(outingGPU.leg, mat4mul(gm, pitchAt(gs, .105, .022, 0)));
        }
      }
      var bike = activity.bike;
      if (inBox(bike.x, bike.z, 1.5)) {
        qShadow(outingGPU.bicycle, yawMat(bike.heading, bike.x, ParkMeshes.terrainHeight(bike.x, bike.z), bike.z));
      }
      // Player shadow cast
      var stride = Math.min(.65, Math.abs(car.v) * .20), pPhase = activity.gaitPhase;
      var waist = .83 + Math.abs(Math.sin(pPhase)) * stride * .07;
      var body = seated ? seatedModel(seated) : yawMat(car.heading, car.x, groundY + waist, car.z);
      qShadow(outingGPU.body, body);
      if (seated && !seated.standing) qShadow(outingGPU.seatedLegs, body);
      else {
        var sw = Math.sin(pPhase) * stride;
        qShadow(outingGPU.leg, mat4mul(body, pitchAt(-sw, -.105, .022, 0)));
        qShadow(outingGPU.leg, mat4mul(body, pitchAt(sw, .105, .022, 0)));
      }
    } else if (!calibrationMode && !walkingMode && stroller && stroller.solid) {
      qShadow(stroller.body, model);
    }

    sCalls += flushShadow();
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    return { matrix: lightVP, texel: 1 / target.size, calls: sCalls, size: target.size };
  }

  function drawShoreReflection(view, fov, aspect, time, dock, far, vessels, rider) {
    var target = shoreMirrorTarget();
    if (!target) return null;
    // Multiplying the view by the y=0 mirror keeps its projection aligned with the water pixels.
    var mirrored = view.slice();
    for (var column = 4; column < 8; column++) mirrored[column] = -mirrored[column];
    var projection = perspective(fov, aspect, .30, far);
    var light = outbreakScene() ? .65 : state.night ? .5 : 1, calls = 0, triangles = 0, points = 0;
    function nearby(x, z) { return Math.hypot(x - dock.x, z - dock.z) < far; }
    function visible(x, y, z, radius) { return ParkPerformance.visible(mirrored, x, y, z, radius, fov, aspect, far); }
    function part(mesh, transform, count) {
      gl.uniformMatrix4fv(mirrorMesh.uModel, false, transform);
      gl.bindVertexArray(mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, count);
      calls++;
      triangles += count / 3;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.frontFace(gl.CW);  // The reflection reverses winding.
    gl.useProgram(mirrorMesh.prog);
    gl.uniformMatrix4fv(mirrorMesh.uView, false, mirrored);
    gl.uniformMatrix4fv(mirrorMesh.uProj, false, projection);
    gl.uniform1f(mirrorMesh.uLight, light);
    meshes.resident.forEach(function (item) {
      var mesh = item.value, center = mesh.center;
      if (reflectedMeshKinds.has(item.entry.kind) && nearby(center[0], center[2]) &&
        visible(center[0], center[1], center[2], mesh.radius)) {
        part(mesh, IDENT, mesh.forestLod ? mesh.forestLod.trunkVertices : mesh.n);
      }
    });
    vessels.forEach(function (vessel) {
      if (!nearby(vessel.x, vessel.z) || !visible(vessel.x, .5, vessel.z, 2.2)) return;
      var mesh = vesselMesh(vessel);
      part(mesh, vesselModel(time, vessel), mesh.n);
    });
    if (rider && visible(rider.x, rider.y, rider.z, 1.2)) {
      var body = seatedModel(rider);
      part(outingGPU.body, body, outingGPU.body.n);
      part(outingGPU.seatedLegs, body, outingGPU.seatedLegs.n);
    }
    gl.frontFace(gl.CCW);

    gl.useProgram(mirrorPoint.prog);
    gl.uniformMatrix4fv(mirrorPoint.uView, false, mirrored);
    gl.uniformMatrix4fv(mirrorPoint.uProj, false, projection);
    gl.uniform1f(mirrorPoint.uFocal, target.height / (2 * Math.tan(fov / 2)));
    gl.uniform1f(mirrorPoint.uLight, light);
    world.resident.forEach(function (item) {
      var cloud = item.value, center = cloud.center;
      if (!nearby(cloud.cx, cloud.cz) || !visible(center[0], center[1], center[2], cloud.radius)) return;
      var count = Math.ceil(cloud.n / 4);
      gl.bindVertexArray(cloud.vaos[4]);
      gl.drawArrays(gl.POINTS, 0, count);
      calls++;
      points += count;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    return { calls: calls, triangles: triangles, points: points, size: [target.width, target.height] };
  }

  function draw(now, dt) {
    var renderStart = performance.now(), submitted = 0, calls = 1, batches = new Map();
    var time = (now - t0) / 1000;
    var infectedWorld=outbreakScene();
    var sp = Math.abs(car.v), walkingMode = playerMode() || pausedMode==='walk' || infectedWorld;
    var gallery=walkingMode && outing.state.mode==='gallery';
    var lens = photoUI.camera, takingPhoto = lens.open && game.mode === 'walk';
    var topView = cam.top && !takingPhoto && !gallery && !infectedWorld;
    var footCamera = walkingMode && outing.state.mode === 'walk' && !topView && !takingPhoto && !calibrationMode;
    var photoBird = walkingMode && outing.photoTask()?.id === 'gull'
      ? ParkPhoto.gullPose(ParkOuting.photoCourse,outing.state.photo.time,time) : null;
    var bob = sp > 0.1 ? 0.012 * Math.sin(car.odo * 9) : 0;
    var seated = walkingMode ? outing.seat() : null;
    var sailing = seated && outing.state.mode === 'sail';
    if (sailing) seated.y += vesselBob(time, outing.state.vehicle);
    var groundY = ParkMeshes.terrainHeight(car.x, car.z);
    var fx = Math.sin(car.heading), fz = -Math.cos(car.heading);
    var rise = ParkMeshes.terrainHeight(car.x + fx * 0.6, car.z + fz * 0.6) -
      ParkMeshes.terrainHeight(car.x - fx * 0.6, car.z - fz * 0.6);
    var tilt = Math.atan2(rise, 1.2), ct = Math.cos(tilt), st = Math.sin(tilt);
    var model = mat4mul(yawMat(car.heading, car.x, groundY + bob, car.z),
      [1, 0, 0, 0, 0, ct, st, 0, 0, -st, ct, 0, 0, 0, 0, 1]);

    var yaw = takingPhoto ? lens.yaw : gallery ? outing.state.visit.site.gate.heading : cam.yaw + cam.orbit;
    var pitch = topView ? 1.2 : cam.pitch;
    var dist = topView ? Math.max(cam.dist * 8, 45) : cam.dist + Math.min(sp, 8) * 0.18;
    var look = footCamera || topView || seated && !steerable(outing.state.mode) ? 0 : Math.min(sp, 8) * (walkingMode ? .19 : .25);
    var targetY = walkingMode ? seated ? seated.y + .38 : groundY + 1.04 : groundY + .6;
    var tgt = [car.x + fx * look, targetY, car.z + fz * look];
    var cfx = Math.sin(yaw), cfz = -Math.cos(yaw), cp = Math.cos(pitch);
    var sh = cam.shake;
    var eye = [tgt[0] - cfx * dist * cp + (Math.random() - 0.5) * sh, Math.max(0.3, tgt[1] + dist * Math.sin(pitch)) + (Math.random() - 0.5) * sh, tgt[2] - cfz * dist * cp];
    var playerCoverage = 1;
    if (infectedWorld) {
      eye=combatEye(groundY);
      var forward=ParkSurvival.cameraRay(yaw,combat.pitch,0,0,cam.fov,1);
      tgt=eye.map(function (p,i) {return p+forward[i];});
      playerCoverage=0;
    } else if (gallery) {
      eye=[car.x-cfx*2.68,groundY+1.71,car.z-cfz*2.68];
      tgt=[car.x+cfx*4,groundY+1.55,car.z+cfz*4];
      playerCoverage=0;
    } else if (footCamera) {
      var allowed = ParkOuting.cameraClearance(tgt, eye, walkCameraBlocked);
      cam.footReach = Math.min(allowed, cam.footReach + (pausedMode ? 0 : dt * 2.6));
      eye = tgt.map(function (origin, axis) { return origin + (eye[axis] - origin) * cam.footReach; });
      var reach = Math.hypot(eye[0] - tgt[0], eye[1] - tgt[1], eye[2] - tgt[2]);
      playerCoverage = Math.max(0, Math.min(1, (reach - .75) / .65));
    } else if (takingPhoto) {
      eye = [car.x,seated ? seated.y + 1.02 : groundY + 1.63,car.z];
      tgt = [eye[0] + cfx*Math.cos(lens.pitch),eye[1] + Math.sin(lens.pitch),eye[2] + cfz*Math.cos(lens.pitch)];
      playerCoverage = 0;
    } else cam.footReach = 1;
    if (calibrationMode && window.__calibrationCamera) {
      var ref = window.__calibrationCamera;
      eye = [ref.x, ref.y === undefined ? 1.65 : ref.y, ref.z];
      tgt = [ref.x + Math.sin(ref.heading) * 30, eye[1] + Math.tan(ref.pitch || 0) * 30, ref.z - Math.cos(ref.heading) * 30];
    }
    var view = lookAt(eye, tgt);
    var localFog = infectedWorld ? 104 : state.night ? 70 : 170, fogNear = infectedWorld ? 29 : state.night ? 10 : 60;
    // A longer view over open water reveals the opposite bank while the park
    // continues to stream at its usual distance.
    var supView = Math.max(0, Math.min(1, (car.x - 199) / 16)) *
      Math.max(0, Math.min(1, (78 - Math.abs(car.z + 248)) / 24));
    var eastView = Math.max(0, Math.min(1, (car.x - 268) / 16)) *
      Math.max(0, Math.min(1, (95 - Math.abs(car.z)) / 30)) *
      Math.max(0, Math.min(1, (cfx - .42) / .42));
    var shoreView = state.night || infectedWorld ? 0 : Math.max(supView,eastView);
    var fogFar = localFog + 385 * shoreView;
    fogNear += 175 * shoreView;
    if (topView) { localFog *= 2; fogFar *= 2; fogNear *= 2; }
    var aspect = canvas.width / canvas.height, fov = takingPhoto || gallery ? ParkPhoto.lensFov(FOV0,aspect,takingPhoto ? lens.zoom : 1) : cam.fov;
    var proj = perspective(fov, aspect, 0.08, fogFar + 30);
    var focal = canvas.height / 2 / Math.tan(fov / 2);

    var mirrorStrength = 0, reflection = null;
    if (shoreReflections && state.natural && !topView && !calibrationMode && !doomMode && !infectedWorld) {
      var shoreDistance = Math.hypot(eye[0] - ParkOuting.dock.x, eye[2] - ParkOuting.dock.z);
      if (shoreDistance < 90 && ParkPerformance.visible(view, ParkOuting.dock.x + 12, 0, ParkOuting.dock.z, 55, fov, aspect, 110)) {
        mirrorStrength = .84 * Math.max(0, Math.min(1, (90 - shoreDistance) / 32));
      }
      var reflectionCenter = ParkOuting.dock, reflectionRange = 105;
      var entrance = ParkHouseSurroundings.pier;
      var entranceDistance = Math.hypot(eye[0] - entrance.x, eye[2] - entrance.z);
      if (entranceDistance < 66 && eye[0] < 16 &&
        ParkPerformance.visible(view, entrance.x - 10, 0, entrance.z - 12, 28, fov, aspect, 76)) {
        reflectionCenter = entrance;
        reflectionRange = 80;
        mirrorStrength = .74 * Math.min(1, (66 - entranceDistance) / 23);
      }
      if (mirrorStrength > 0) {
        reflection = drawShoreReflection(view, fov, aspect, time, reflectionCenter, reflectionRange,
          outing.state.vessels, sailing ? seated : null);
      }
    }
    window.__stats.reflection = reflection;
    if (reflection) {
      calls += reflection.calls;
      submitted += reflection.points;
    }

    var sunPass = null;
    if (sunShadowsEnabled && state.natural && !state.night && !doomMode && !infectedWorld && !topView) {
      sunPass = drawSunShadow(eye, cfx, cfz, time, groundY, seated, walkingMode, infectedWorld, model);
      if (sunPass) calls += sunPass.calls;
    } else if (!sunShadow && sunShadowsEnabled) {
      sunShadowTarget();
    }
    if (sunShadow) {
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_2D, sunShadow.depth);
    }

    var cc = clearColor();
    gl.clearColor(cc[0], cc[1], cc[2], 1);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(G.prog);
    colorUniforms(G);
    gl.uniformMatrix4fv(G.uSunMatrix, false, sunPass ? sunPass.matrix : IDENT);
    gl.uniform1f(G.uSunShadowStrength, sunPass ? 1 : 0);
    gl.uniform1f(G.uSunTexel, sunPass ? sunPass.texel : 1 / 1024);
    gl.uniformMatrix4fv(G.uView, false, view);
    gl.uniformMatrix4fv(G.uProj, false, proj);
    avenueTrain.units.forEach(function(p,i){var c=Math.abs(Math.cos(p.heading)),s=Math.abs(Math.sin(p.heading)),l=ParkAvenueTrain.spec.lengths[i]*.42;trainContacts.set([p.x,p.z,c*.62+s*l,s*.62+c*l],i*4);});
    gl.uniform4fv(G.uTrainContact,trainContacts);
    gl.uniform4f(G.uFrame, park.x0, park.z0, park.w * park.mpp, park.h * park.mpp);
    gl.uniform1f(G.uTime, time);
    gl.uniform1f(G.uFogNear, fogNear); gl.uniform1f(G.uFogFar, fogFar);
    gl.uniform3fv(G.uEye,eye);
    var shadowKind = !walkingMode ? 0 : outing.state.mode === 'drive' ? 2 : seated ? 3 : 1;
    gl.uniform4f(G.uStroller,car.x,car.z,car.heading,shadowKind);
    waterWake.update(time,sailing ? outing.state.vehicle : null,car.v);
    gl.uniform4fv(G.uWakeRegion,waterWake.region);
    if (waterWake.region[3]>0) gl.uniform4fv(G.uWakeSamples,waterWake.samples,0,waterWake.region[3]*4);
    gl.uniform1f(G.uMirrorStrength, reflection ? mirrorStrength : 0);
    if (reflection) {
      gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, shoreMirror.color);
      gl.uniform2f(G.uScenePixel, 1 / canvas.width, 1 / canvas.height);
    }
    var slope=ParkMeshes.terrainSpec;
    gl.uniform4f(G.uRampFrame,slope.anchor[0],slope.anchor[1],slope.direction[0],slope.direction[1]);
    gl.uniform4f(G.uRampShape,slope.cityS,slope.parkS,slope.deckHeight,0);
    gl.uniform1i(G.uRampPass,0);
    gl.bindVertexArray(groundVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.uniform1i(G.uRampPass,1);
    gl.bindVertexArray(rampVAO);
    gl.drawArrays(gl.TRIANGLES,0,rampVertexCount);

    meshes.update(eye[0],eye[2],localFog+96);
    gl.useProgram(M.prog);colorUniforms(M);
    gl.uniformMatrix4fv(M.uSunMatrix, false, sunPass ? sunPass.matrix : IDENT);
    gl.uniform1f(M.uSunShadowStrength, sunPass ? 1 : 0);
    gl.uniform1f(M.uSunTexel, sunPass ? sunPass.texel : 1 / 1024);
    gl.uniform1f(M.uTime,time);
    gl.uniform1i(M.uInstanced,0);
    gl.uniformMatrix4fv(M.uView,false,view);gl.uniformMatrix4fv(M.uProj,false,proj);
    gl.uniformMatrix4fv(M.uModel,false,IDENT);
    gl.uniform3fv(M.uEye,eye);gl.uniform1f(M.uFogNear,fogNear);gl.uniform1f(M.uFogFar,fogFar);
    var meshBatches = new Map();
    function queueMesh(mesh, transform) {
      var batch = meshBatches.get(mesh.id);
      if (!batch) { batch = { mesh: mesh, count: 0, matrices: [] }; meshBatches.set(mesh.id, batch); }
      for (var mi = 0; mi < 16; mi++) batch.matrices.push(transform[mi]);
      batch.count++;
    }
    function flushMeshes() {
      var batchCalls = 0, batchTriangles = 0;
      if (!meshBatches.size) return { calls: 0, triangles: 0 };
      meshBatches.forEach(function (batch) {
        var mesh = batch.mesh, count = batch.count;
        if (count === 1) {
          gl.uniform1i(M.uInstanced, 0);
          gl.uniformMatrix4fv(M.uModel, false, batch.matrices);
          gl.bindVertexArray(mesh.vao);
          gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
        } else {
          var floats = count * 16;
          if (floats > meshInstScratch.length) {
            var next = meshInstScratch.length;
            while (next < floats) next *= 2;
            meshInstScratch = new Float32Array(next);
          }
          meshInstScratch.set(batch.matrices);
          gl.bindBuffer(gl.ARRAY_BUFFER, meshInstBuf);
          if (count > meshInstCap) {
            meshInstCap = Math.max(count, meshInstCap ? meshInstCap * 2 : 128);
            gl.bufferData(gl.ARRAY_BUFFER, meshInstCap * 64, gl.DYNAMIC_DRAW);
          }
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, meshInstScratch.subarray(0, floats));
          gl.uniform1i(M.uInstanced, 1);
          gl.bindVertexArray(ensureMeshInstVao(mesh));
          gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.n, count);
        }
        batchCalls++;
        batchTriangles += (mesh.n / 3) * count;
      });
      meshBatches.clear();
      gl.uniform1i(M.uInstanced, 0);
      return { calls: batchCalls, triangles: batchTriangles };
    }
    var meshTriangles=0,meshBytes=0,farTreeSectors=0,savedTreeTriangles=0,facadeTriangles=0,wheelTriangles=0,cullingOn=false;
    meshes.resident.forEach(function(item){
      var m=item.value;meshBytes+=m.bytes;
      if(!ParkPerformance.visible(view,m.center[0],m.center[1],m.center[2],m.radius,fov,aspect,fogFar+30))return;
      var count=m.n;
      var wantsCull = item.entry.kind === 'forest';
      if (wantsCull !== cullingOn) {
        if (wantsCull) gl.enable(gl.CULL_FACE);
        else gl.disable(gl.CULL_FACE);
        cullingOn = wantsCull;
      }
      if (m.forestLod && optimized && !calibrationMode) {
        var depth=-(view[2]*m.center[0]+view[6]*m.center[1]+view[10]*m.center[2]+view[14]);
        m.trunksOnly=ParkPerformance.trunksOnly(depth,m.radius,m.forestLod.branchWidth*focal,m.trunksOnly);
        if (m.trunksOnly) {
          count=m.forestLod.trunkVertices;
          farTreeSectors++;
          savedTreeTriangles+=(m.n-count)/3;
        }
      }
      gl.bindVertexArray(m.vao);gl.drawArrays(gl.TRIANGLES,0,count);meshTriangles+=count/3;calls++;
      if (item.entry.kind==='facadeSector' || item.entry.kind==='approachWall') facadeTriangles+=count/3;
    });
    if (cullingOn) { gl.disable(gl.CULL_FACE); cullingOn = false; }
    outing.state.vessels.forEach(function(vessel){
      if(!ParkPerformance.visible(view,vessel.x,.7,vessel.z,2.3,fov,aspect,Math.min(130,fogFar+30)))return;
      var part=vesselMesh(vessel);
      queueMesh(part,vesselModel(time,vessel));
      meshTriangles+=part.n/3;
    });
    if(orbiter && ParkPerformance.visible(view,orbiter.ride.x,2.5,orbiter.ride.z,7,fov,aspect,fogFar+30)){
      var ride=orbiter.ride, visit=outing.state.visit;
      var frame=ParkVenues.orbitFrame(ride,visit.site===ride?visit.time:0);
      var hub=yawMat(0,ride.x,frame.y,ride.z);
      var rotor=mat4mul(mat4mul(hub,rollMat(frame.tilt)),yawMat(frame.angle,0,0,0));
      gl.uniformMatrix4fv(M.uModel,false,rotor);
      gl.bindVertexArray(orbiter.mesh.vao);gl.drawArrays(gl.TRIANGLES,0,orbiter.mesh.n);
      meshTriangles+=orbiter.mesh.n/3;calls++;
      if(frame.y>.82){
        var post=[1,0,0,0,0,frame.y-.62,0,0,0,0,1,0,ride.x,.62,ride.z,1];
        gl.uniformMatrix4fv(M.uModel,false,post);
        gl.bindVertexArray(orbiter.post.vao);gl.drawArrays(gl.TRIANGLES,0,orbiter.post.n);
        meshTriangles+=orbiter.post.n/3;calls++;
      }
    }
    gl.uniformMatrix4fv(M.uModel,false,IDENT);
    if (shoreView > 0 && ParkPerformance.visible(view, horizonGPU.center[0], horizonGPU.center[1], horizonGPU.center[2],
      horizonGPU.radius, fov, aspect, fogFar + 30)) {
      gl.bindVertexArray(horizonGPU.vao);
      gl.drawArrays(gl.TRIANGLES, 0, horizonGPU.n);
      meshTriangles += horizonGPU.n / 3;
      calls++;
    }
    if (ParkPerformance.visible(view, outing.ride.x, 2.7, outing.ride.z, 4.4, fov, aspect, fogFar + 30)) {
      gl.uniformMatrix4fv(M.uModel, false, yawMat(walkingMode ? outing.state.angle : 0, outing.ride.x, 0, outing.ride.z));
      gl.bindVertexArray(carouselGPU.vao);
      gl.drawArrays(gl.TRIANGLES, 0, carouselGPU.n);
      meshTriangles += carouselGPU.n / 3;
      calls++;
    }
    if (ferris && (!optimized || ParkPerformance.visible(view,ferris.x,ferris.hub,ferris.z,ferris.radius+4,fov,aspect,fogFar+30))) {
      var wheelBase=yawMat(ferris.yaw,ferris.x,0,ferris.z), phase=time*.05;
      if (walkingMode && outing.state.visit.site?.type==='wheel' && seated) phase=seated.phase;
      function drawWheelPart(part,transform) {
        gl.uniformMatrix4fv(M.uModel,false,transform);
        gl.bindVertexArray(part.vao);
        gl.drawArrays(gl.TRIANGLES,0,part.n);
        wheelTriangles+=part.n/3;
        calls++;
      }
      drawWheelPart(ferris.frame,wheelBase);
      drawWheelPart(ferris.wheel,mat4mul(yawMat(ferris.yaw,ferris.x,ferris.hub,ferris.z),rollMat(phase)));
      for (var i=0;i<ParkFerris.cabinCount;i++) {
        var offset=ParkFerris.cabinOffset(ferris.radius,phase,i);
        var cx=ferris.x+wheelBase[0]*offset[0],cy=ferris.hub+offset[1],cz=ferris.z+wheelBase[2]*offset[0];
        if (!optimized || ParkPerformance.visible(view,cx,cy-.62,cz,1.9,fov,aspect,fogFar+30)) {
          var cabin = ferris.cabins[i%ferris.cabins.length];
          queueMesh(cabin,yawMat(ferris.yaw,cx,cy,cz));
          wheelTriangles+=cabin.n/3;
        }
      }
      meshTriangles+=wheelTriangles;
    }
    // The train reuses a wheel mesh and transforms each carriage along its travelled path.
    var trainTriangles=0,trainVisible=0;
    function drawTrainPart(part,transform,batchable){
      if (batchable) { queueMesh(part,transform); trainTriangles+=part.n/3; return; }
      gl.uniformMatrix4fv(M.uModel,false,transform);gl.bindVertexArray(part.vao);gl.drawArrays(gl.TRIANGLES,0,part.n);trainTriangles+=part.n/3;calls++;
    }
    avenueTrain.units.forEach(function(unit,i){
      if(!ParkPerformance.visible(view,unit.x,1,unit.z,2.8,fov,aspect,fogFar+30))return;
      trainVisible++;
      var base=yawMat(unit.heading,unit.x,ParkMeshes.terrainHeight(unit.x,unit.z),unit.z);
      drawTrainPart(trainMeshes[['engine','blue','yellow','red'][i]],base,false);
      ParkAvenueTrain.spec.axles[i].forEach(function(z){[-1,1].forEach(function(side){drawTrainPart(trainMeshes.wheel,mat4mul(base,ParkAvenueTrain.wheelPose(side*.73,z,avenueTrain.travel)),true);});});
      if(i===0)return;
      var prev=avenueTrain.units[i-1],lengths=ParkAvenueTrain.spec.lengths;
      var ax=prev.x-Math.sin(prev.heading)*lengths[i-1]/2,az=prev.z+Math.cos(prev.heading)*lengths[i-1]/2;
      var bx=unit.x+Math.sin(unit.heading)*lengths[i]/2,bz=unit.z-Math.cos(unit.heading)*lengths[i]/2,dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      if(len>.001)drawTrainPart(trainMeshes.coupler,[dz/len,0,-dx/len,0,0,1,0,0,dx,0,dz,0,ax,.40,az,1],true);
    });
    var zooVisible=0,zooTriangles=0;
    zoo.animals.forEach(function(d){
      if(infectedWorld)return;
      if(!ParkPerformance.visible(view,d.x,2,d.z,6,fov,aspect,fogFar+30))return;
      zooVisible++;var parts=zooGPU[d.species],spec=ParkZoo.legSpec[d.species];
      var base=yawMat(d.heading,d.x,0,d.z);
      queueMesh(parts.body,base); zooTriangles+=parts.body.n/3;
      [-1,1].forEach(function(side){(d.species==='flamingo'?[0]:[-1,1]).forEach(function(end){
        var swing=d.v?Math.sin(d.phase+(side===end?Math.PI:0))*.28:0,c=Math.cos(swing),sn=Math.sin(swing);
        queueMesh(parts.leg,mat4mul(base,[1,0,0,0,0,c,sn,0,0,-sn,c,0,side*spec.x,spec.y,end*spec.z,1]));
        zooTriangles+=parts.leg.n/3;
      });});
    });
    calls += flushMeshes().calls;
    window.__stats.zoo={animals:zoo.animals.length,visible:zooVisible,bytes:zooMeshBytes,triangles:zooTriangles};
    gl.uniformMatrix4fv(M.uModel,false,IDENT);
    window.__stats.train={distance:avenueTrain.distance,speed:avenueTrain.speed,waiting:avenueTrain.waiting,phase:avenueTrain.units[0].phase,units:avenueTrain.units.map(function(p){return {x:p.x,z:p.z,heading:p.heading};}),visible:trainVisible,triangles:trainTriangles,bytes:trainMeshBytes};
    window.__stats.mesh={triangles:meshTriangles+trainTriangles+zooTriangles+(reflection ? reflection.triangles : 0),resident:meshes.resident.size,
      bytes:meshBytes+trainMeshBytes+zooMeshBytes+(ferris?.bytes||0),farTreeSectors:farTreeSectors,savedTreeTriangles:savedTreeTriangles,
      facadeTriangles:facadeTriangles,wheelTriangles:wheelTriangles};

    gl.useProgram(P.prog);
    colorUniforms(P);
    gl.uniform3fv(P.uEye, eye);
    if(state.natural)gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.uniform3f(P.uPointSun,
      view[0]*-.45+view[4]*.82+view[8]*-.32,
      view[1]*-.45+view[5]*.82+view[9]*-.32,
      view[2]*-.45+view[6]*.82+view[10]*-.32);
    gl.uniformMatrix4fv(P.uView, false, view);
    gl.uniformMatrix4fv(P.uProj, false, proj);
    gl.uniform1f(P.uFocal, focal);
    gl.uniform1f(P.uTime, time);
    gl.uniform1f(P.uAnim, 0);
    gl.uniform1i(P.uInstanced, 0); gl.uniform1f(P.uDensity, 1);
    gl.uniform1f(P.uFogNear, fogNear); gl.uniform1f(P.uFogFar, fogFar);
    function drawCloud(c, m, maxPt, animated) {
      var p=c.center, x=m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12], y=m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13], z=m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14];
      if (optimized && !animated && !ParkPerformance.visible(view,x,y,z,c.radius,fov,canvas.width/canvas.height,fogFar+30)) return;
      var distance=Math.hypot(x-eye[0],y-eye[1],z-eye[2]);
      var stride=optimized && !animated ? ParkPerformance.stride(distance) : 1;
      var count=Math.ceil(c.n/stride);
      submitted += count;
      if (!optimized || animated) {
        gl.uniform1f(P.uRound,maxPt<=14?1:0);
        gl.uniform1i(P.uInstanced,0); gl.uniform1f(P.uDensity,Math.sqrt(stride));
        gl.uniform1f(P.uMaxPt,maxPt); gl.uniformMatrix4fv(P.uModel,false,m);
        gl.bindVertexArray(c.vaos[stride]); gl.drawArrays(gl.POINTS,0,count); calls++; return;
      }
      var key=c.id+':'+maxPt+':'+stride, batch=batches.get(key);
      if (!batch) { batch={cloud:c, stride:stride, maxPt:maxPt, matrices:[]}; batches.set(key,batch); }
      batch.matrices.push.apply(batch.matrices,m);
    }
    function flushClouds() {
      gl.uniform1i(P.uInstanced,1);
      batches.forEach(function (batch) {
        var c=batch.cloud, floats=batch.matrices.length, instances=floats/16;
        if (floats > cloudInstScratch.length) {
          var next = cloudInstScratch.length;
          while (next < floats) next *= 2;
          cloudInstScratch = new Float32Array(next);
        }
        cloudInstScratch.set(batch.matrices);
        gl.bindVertexArray(c.vaos[batch.stride]);
        gl.bindBuffer(gl.ARRAY_BUFFER,c.instances);
        if (instances > c.instanceCap) {
          c.instanceCap = Math.max(instances, c.instanceCap ? c.instanceCap * 2 : 32);
          gl.bufferData(gl.ARRAY_BUFFER, c.instanceCap * 64, gl.DYNAMIC_DRAW);
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloudInstScratch.subarray(0, floats));
        for(var i=0;i<4;i++) { gl.enableVertexAttribArray(3+i); gl.vertexAttribPointer(3+i,4,gl.FLOAT,false,64,i*16); gl.vertexAttribDivisor(3+i,1); }
        gl.uniform1f(P.uDensity,Math.sqrt(batch.stride)); gl.uniform1f(P.uMaxPt,batch.maxPt);
        gl.uniform1f(P.uRound,batch.maxPt<=14?1:0);
        gl.drawArraysInstanced(gl.POINTS,0,Math.ceil(c.n/batch.stride),instances); calls++;
        for(var i=0;i<4;i++) {gl.disableVertexAttribArray(3+i);gl.vertexAttribDivisor(3+i,0);}
      });
      batches.clear(); gl.uniform1i(P.uInstanced,0);
    }
    var reach = localFog + CHUNK * 0.75;
    gl.uniform1f(P.uMaxPt, 48);
    gl.uniform1f(P.uRound,0);
    gl.uniformMatrix4fv(P.uModel, false, IDENT);
    world.update(eye[0],eye[2],localFog+CHUNK*1.5);
    window.__stats.streaming=world.stats();
    scanStream.update(eye[0],eye[2],scanRadius);
    var scanStats=scanStream.stats();
    window.__stats.scanStreaming=scanStats;
    var notice=document.getElementById('streamNotice');
    var delayed=world.failed.size || scanStats.failures;
    notice.hidden=!delayed;
    setText(notice,delayed ? 'Часть парка не загрузилась. Повторяем загрузку…' : '');
    world.resident.forEach(function (item) {
      var ch=item.value;
      var dx = ch.cx - eye[0], dz = ch.cz - eye[2];
      if (dx * dx + dz * dz > reach * reach) return;
      if ((dx * cfx + dz * cfz) < -CHUNK && !topView) return;          // behind the camera
      if (optimized && !ParkPerformance.visible(view,ch.center[0],ch.center[1],ch.center[2],ch.radius,fov,canvas.width/canvas.height,fogFar+30)) return;
      var stride=optimized ? ParkPerformance.stride(Math.max(0,Math.hypot(dx,dz)-CHUNK*0.75)) : 1;
      gl.uniform1f(P.uDensity,Math.sqrt(stride));
      gl.bindVertexArray(ch.vaos[stride]); gl.drawArrays(gl.POINTS,0,Math.ceil(ch.n/stride));
      submitted+=Math.ceil(ch.n/stride); calls++;
    });
    var detailedScans = [];
    scanStream.resident.forEach(function (item) {
      var scan = item.value;
      var dx = scan.at[0] - eye[0], dz = scan.at[1] - eye[2];
      scan.detailed = !!scan.splats && state.natural && !doomMode &&
        Math.hypot(dx, eye[1], dz) < (scan.detailed ? 34 : 29);
      if (scan.detailed) {
        var center = scan.gpu.center;
        if (ParkPerformance.visible(view, center[0], center[1], center[2], scan.gpu.radius,
          fov, canvas.width / canvas.height, fogFar + 30)) detailedScans.push(scan);
      } else if (dx * dx + dz * dz < reach * reach) {
        drawCloud(scan.gpu, IDENT, 8);
      }
    });

    mallards.birds.forEach(function (d) {
      if (infectedWorld || d.dead || doomMode || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      drawCloud(duckGPU[d.species === 'shelduck' ? (d.male ? 3 : 4) : d.species === 'coot' ? 2 : d.species === 'grebe' ? 5 : d.male ? 1 : 0], yawMat(d.heading, d.x, 0.012 * Math.sin(duckTime * 2 + d.phase), d.z), 12);
    });
    pigeons.birds.forEach(function (d) {
      if (infectedWorld || d.dead || doomMode || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      var base = yawMat(d.heading, d.x, d.y + (!d.flight && d.walk ? 0.008 * Math.sin(duckTime * 14 + d.phase) : 0), d.z);
      drawCloud(pigeonGPU, base, 10);
      if (d.flight && d.flight.t > 0) {
        var angle = Math.sin(duckTime * 34 + d.phase) * 0.95, c = Math.cos(angle), s = Math.sin(angle);
        [-1, 1].forEach(function (side) {
          var wing = [side * c, s, 0, 0, -side * s, c, 0, 0, 0, 0, 1, 0, side * 0.08, 0.22, 0, 1];
          drawCloud(wingGPU, mat4mul(base, wing), 10);
        });
      }
    });
    forestBirds.birds.forEach(function (d) {
      if (infectedWorld || d.dead || doomMode || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      var kind = d.species === 'woodpecker' ? 1 : d.species === 'crow' ? 2 : d.species === 'spottedWoodpecker' ? 3 : d.species === 'jay' ? 4 : 0;
      var pitch = d.flight ? d.pitch : !d.walk ? -0.85 * Math.pow(Math.max(0, Math.sin(d.phase)), 4) : 0;
      var c = Math.cos(pitch), s = Math.sin(pitch);
      var base = mat4mul(yawMat(d.heading, d.x, d.y + 0.025, d.z), [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
      drawCloud(forestGPU[kind], base, 12);
      if (d.flight) {
        var angle = Math.sin(d.phase * (kind === 1 || kind === 3 ? 1 : 1.3)) * 0.9, wc = Math.cos(angle), ws = Math.sin(angle);
        [-1, 1].forEach(function (side) {
          var wing = [side * wc, ws, 0, 0, -side * ws, wc, 0, 0, 0, 0, 1, 0, side * 0.06, 0.22, 0, 1];
          drawCloud(forestWingGPU[kind], mat4mul(base, wing), 12);
        });
      }
    });
    function drawGull(d) {
      if (infectedWorld || d.dead || doomMode || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      var c = Math.cos(d.pitch), s = Math.sin(d.pitch);
      var base = mat4mul(yawMat(d.heading, d.x, d.y, d.z), [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
      drawCloud(gullGPU, base, 12);
      if (d.perched) return;
      var fold = d.dive !== null && d.dive < 2 ? 0.6 : 0;
      var angle = fold + Math.sin(d.wing) * (fold ? 0.12 : 0.28), wc = Math.cos(angle), ws = Math.sin(angle);
      [-1, 1].forEach(function (side) {
        var wing = [side * wc, ws, 0, 0, -side * ws, wc, 0, 0, 0, 0, 1, 0, side * 0.045, 0.025, 0, 1];
        drawCloud(gullWingGPU, mat4mul(base, wing), 12);
      });
    }
    gulls.birds.forEach(drawGull);
    if (photoBird) drawGull(photoBird);
    dogs.dogs.forEach(function (d) {
      if (infectedWorld || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      var bob = d.v > 0 ? 0.0125 * (1 + Math.sin(d.phase * 2)) : 0;
      var base = yawMat(d.heading, d.x, bob, d.z);
      drawCloud(dogGPU[d.coat], base, 12);
      [-1, 1].forEach(function (side) { [-1, 1].forEach(function (end) {
        var swing = d.v > 0 ? Math.sin(d.phase + (side === end ? Math.PI : 0)) * 0.7 : 0;
        var c = Math.cos(swing), s = Math.sin(swing);
        var leg = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, side * 0.07, 0.21, end * 0.135, 1];
        drawCloud(dogLegGPU[d.coat], mat4mul(base, leg), 12);
      }); });
    });
    function drawSmallAnimal(d) {
      if (infectedWorld || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar || d.dead) return;
      var parts = smallGPU[d.species], squirrel = d.species === 'squirrel';
      var pitch = squirrel && d.action === 'dig' ? -0.35 + Math.sin(d.phase * 2) * 0.2 : 0;
      var c = Math.cos(pitch), sn = Math.sin(pitch);
      var base = mat4mul(yawMat(d.heading, d.x, d.y, d.z), [1, 0, 0, 0, 0, c, sn, 0, 0, -sn, c, 0, 0, 0, 0, 1]);
      drawCloud(parts.body, base, 10);
      if (squirrel) {
        drawCloud(parts.tail, base, 10);
        if (d.carrying) drawCloud(parts.nut, mat4mul(base, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0.14, -0.18, 1]), 10);
      } else {
        var tilt = d.species === 'wagtail' ? Math.sin(d.phase) * 0.4 : 0;
        var tc = Math.cos(tilt), ts = Math.sin(tilt);
        drawCloud(parts.tail, mat4mul(base, [1, 0, 0, 0, 0, tc, ts, 0, 0, -ts, tc, 0, 0, 0.085, 0.09, 1]), 10);
        if (d.flight) [-1, 1].forEach(function (side) {
          var angle = Math.sin(time * 55 + d.phase) * 0.9, wc = Math.cos(angle), ws = Math.sin(angle);
          drawCloud(parts.wing, mat4mul(base, [side * wc, ws, 0, 0, -side * ws, wc, 0, 0, 0, 0, 1, 0, side * 0.04, 0.13, 0, 1]), 10);
        });
      }
    }
    if (!doomMode) smallWildlife.birds.forEach(drawSmallAnimal);
    smallWildlife.squirrels.forEach(drawSmallAnimal);
    function drawDoomBird(d) {
      if (Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      var bird = d.source, gpu;
      if (d.kind === 'waterbird') gpu = duckGPU[bird.species === 'shelduck' ? (bird.male ? 3 : 4) : bird.species === 'coot' ? 2 : bird.species === 'grebe' ? 5 : bird.male ? 1 : 0];
      else if (d.kind === 'pigeon') gpu = pigeonGPU;
      else if (d.kind === 'gull') gpu = gullGPU;
      else if (d.kind === 'small') gpu = smallGPU[bird.species].body;
      else gpu = forestGPU[bird.species === 'woodpecker' ? 1 : bird.species === 'crow' ? 2 : bird.species === 'spottedWoodpecker' ? 3 : bird.species === 'jay' ? 4 : 0];
      var y = d.dead ? 0.025 : (d.kind === 'gull' ? 0.13 : 0.01) + Math.abs(Math.sin(d.phase)) * 0.035;
      var base = yawMat(d.heading, d.x, y, d.z);
      if (d.dead) base = mat4mul(base, [1.2, 0, 0, 0, 0, 0.16, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      drawCloud(gpu, base, 12);
      if (d.kind === 'small') drawCloud(smallGPU[bird.species].tail, mat4mul(base, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0.085, 0.09, 1]), 10);
    }
    if (doomMode && doomHorde) doomHorde.birds.forEach(function (d) { if (!d.dead) drawDoomBird(d); });
    doomCorpses.forEach(drawDoomBird);
    if (doomMode && (game.mode === 'play' || game.mode === 'free')) {
      [-1, 1].forEach(function (side) {
        var recoil = Math.max(0, Math.sin(time * 65 + side)) * 0.045;
        var base = mat4mul(yawMat(car.heading, car.x, 0, car.z), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, side * (stroller.width / 2 + 0.15), 0.65, recoil, 1]);
        drawCloud(doomGunGPU, base, 14);
        var rotor = mat4mul(base, rollMat(time * 22)); drawCloud(doomBarrelGPU, rotor, 14);
        if (Math.sin(time * 65 + side) > -0.25) {
          var barrel = Math.floor(time * 18) % 6 * Math.PI / 3;
          var muzzle = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, Math.cos(barrel) * 0.067, Math.sin(barrel) * 0.067, -0.96, 1];
          // Flush tinted instances before drawing a flame with its own colors.
          flushClouds();
          gl.uniform1i(P.uMode, 1); drawCloud(doomFlameGPU, mat4mul(rotor, muzzle), 18, true); colorUniforms(P);
        }
      });
    }
    flushClouds();
    if (jets) { gl.uniform1f(P.uAnim, 1); drawCloud(jets.cloud, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, jets.x, 0, jets.z, 1], 8, true); gl.uniform1f(P.uAnim, 0); }
    game.bottles.forEach(function (b) {
      drawCloud(bottleGPU, yawMat(time * 1.5 + b.phase, b.x, 0.08 + 0.06 * Math.sin(time * 3 + b.phase), b.z), 10);
    });
    if (!calibrationMode && !walkingMode && !stroller.solid) {
      drawCloud(stroller.gpu, model, 6);
      stroller.wheels.forEach(function (wheel) {
        [-1, 1].forEach(function (side) {
          var base = mat4mul(model, yawMat(wheel.front ? car.steer * 0.35 : 0,
            side * stroller.axle, wheel.radius, wheel.z));
          var spin = -car.wheelTravel / wheel.radius, c = Math.cos(spin), s = Math.sin(spin);
          drawCloud(wheel.gpu, mat4mul(base,
            [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]), 7);
        });
      });
    }
    flushClouds();
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (!calibrationMode && walkingMode) {
      gl.useProgram(M.prog);
      var drawn = drawOuting(time, groundY, seated, view, fov, fogFar, playerCoverage, infectedWorld, queueMesh, flushMeshes);
      calls += drawn.calls;
      window.__stats.mesh.triangles += drawn.triangles;
    }
    if (!calibrationMode && !walkingMode && stroller.solid) {
      gl.useProgram(M.prog);
      function drawPram(part,transform){gl.uniformMatrix4fv(M.uModel,false,transform);gl.bindVertexArray(part.vao);gl.drawArrays(gl.TRIANGLES,0,part.n);calls++;}
      drawPram(stroller.body,model);
      stroller.wheels.forEach(function(wheel){[-1,1].forEach(function(side){
        if(wheel.front)drawPram(stroller.frontFork,mat4mul(model,ParkStroller.wheelPose(wheel,side,car.steer,car.wheelTravel,false)));
        drawPram(wheel.gpu,mat4mul(model,ParkStroller.wheelPose(wheel,side,car.steer,car.wheelTravel)));
      });});
      window.__stats.mesh.triangles+=stroller.triangles;
    }
    // Depth rejects covered sky pixels before the procedural cloud shader runs.
    if (state.natural) {
      gl.depthMask(false);gl.depthFunc(gl.LEQUAL);
      gl.useProgram(S.prog);colorUniforms(S);
      gl.uniform3f(S.uRight,view[0],view[4],view[8]);
      gl.uniform3f(S.uUp,view[1],view[5],view[9]);
      gl.uniform3f(S.uForward,-view[2],-view[6],-view[10]);
      gl.uniform1f(S.uAspect,canvas.width/canvas.height);gl.uniform1f(S.uTanFov,Math.tan(fov/2));
      gl.uniform1f(S.uTime,time);gl.bindVertexArray(skyVAO);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.depthFunc(gl.LESS);gl.depthMask(true);calls++;
    }
    if (detailedScans.length) {
      drawScans(detailedScans, eye, view, proj, focal, fogNear, fogFar);
      detailedScans.forEach(function (scan) { submitted += scan.splats.n; });
      calls += detailedScans.length;
    }
    if (infectedWorld && !calibrationMode && !survival.state.over) {
      var gear=drawCombatGear(aspect);
      calls+=gear.calls;
      window.__stats.mesh.triangles+=gear.triangles;
    }
    window.__stats.gaussianScans = detailedScans.map(function (scan) {
      return { id: scan.id, splats: scan.splats.n, sorts: scan.splats.sorter.revisions() };
    });
    window.__stats.drawnPoints=submitted; window.__stats.drawCalls=calls;
    window.__stats.renderCpuMs=+(performance.now()-renderStart).toFixed(2);
    gl.bindVertexArray(null);
    if (takingPhoto) photoUI.finishFrame(view,proj,time,photoBird,car);
    if (gallery && game.mode==='walk') worldUI.projectGallery(view,proj);
    if (combatActive()) worldUI.placeAim(combat.x,combat.y,focal*stage.clientHeight/canvas.height);
  }

  // ---------------------------------------------------------------- loop ---

  var benchmark = new URLSearchParams(location.search).get('benchmark') === '1';
  var benchmarkFrame = 0, benchmarkRows = [], benchmarkSamples = [], benchmarkError = 0;
  var benchmarkPoses = [[8.25,-415.7,3.142],[-22.63,-311.04,-0.873],[-10,-500,3.142]];
  var benchmarkEl = null;
  if (benchmark) {
    benchmarkEl=document.createElement('pre');benchmarkEl.id='benchmark';
    benchmarkEl.style.cssText='position:fixed;top:20px;right:20px;z-index:100;background:#111e;color:white;padding:16px;font:14px monospace';
    document.body.appendChild(benchmarkEl);
  }
  function drawScans(scans, eye, view, proj, focal, fogNear, fogFar) {
    function depth(scan) {
      var center = scan.gpu.center;
      return center[0]*view[2] + center[1]*view[6] + center[2]*view[10];
    }
    scans.sort(function (a, b) {
      // A ray crossing both disjoint X ranges always meets the camera-side scan first.
      if (a.maxX < b.minX) return eye[0] < (a.maxX + b.minX) / 2 ? 1 : -1;
      if (b.maxX < a.minX) return eye[0] < (b.maxX + a.minX) / 2 ? -1 : 1;
      return depth(a) - depth(b);
    });
    gl.useProgram(F.prog);
    colorUniforms(F);
    gl.uniform3fv(F.uEye, eye);
    gl.uniformMatrix4fv(F.uView, false, view);
    gl.uniformMatrix4fv(F.uProj, false, proj);
    gl.uniform2f(F.uBufferSize, canvas.width, canvas.height);
    gl.uniform1f(F.uFocal, focal);
    gl.uniform1f(F.uFogNear, fogNear);
    gl.uniform1f(F.uFogFar, fogFar);
    gl.uniform1i(F.uSplatData, 14);
    gl.uniform1i(F.uSplatBands, 15);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    scans.forEach(function (scan) { ParkGaussians.draw(gl, F, scan.splats, view); });
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function pitchAt(angle, x, y, z) {
    var c = Math.cos(angle), s = Math.sin(angle);
    return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, x, y, z, 1];
  }

  function twist(angle) {
    var c=Math.cos(angle),s=Math.sin(angle);
    return [c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1];
  }

  function drawCombatGear(aspect) {
    var night=survival.state, gun=night.weapon, spec=ParkSurvival.weapons[gun], axe=gun==='axe';
    var shot=night.shot?.weapon===gun?night.shot:null;
    var kick=shot&&!axe?Math.exp(-shot.age*15)*(gun==='shotgun'?.26:.13):0;
    var swing=shot&&axe?Math.sin(Math.min(1,shot.age/.42)*Math.PI):0;
    var load=night.reloading?Math.sin(Math.PI*(1-night.reloading/spec.reload)):0;
    var dip=night.equip*1.55+.16*load, walk=outing.state.gaitPhase;
    var zoom=axe?0:Math.max(0,Math.min(1,(FOV0-cam.fov)/(FOV0-.70)));
    var bob=Math.min(1,car.v/3)*.022*(1-zoom*.6);
    var side=(Math.min(.30,.245*aspect)+(axe?.10:0))*(1-zoom*.68);
    var pose=yawMat(combat.x*.46+swing*.62,side+combat.x*.084-swing*.36+Math.cos(walk)*bob*.46,
      (axe?-.35:-.265)+zoom*.063+combat.y*.034-dip+Math.sin(walk*2)*bob-kick*.19,-.66+kick*.37-swing*.16);
    pose=mat4mul(pose,pitchAt(kick+combat.y*.27-load*.42-swing*.33,0,0,0));
    pose=mat4mul(pose,twist(axe?.28+swing*1.53:load*.38-combat.x*.08));
    var size=aspect<.86?.80:.91;
    pose=mat4mul(pose,[size,0,0,0,0,size,0,0,0,0,size,0,0,0,0,1]);

    // Weapon geometry in camera space never clips through a wall or enters the aim calculation.
    gl.useProgram(M.prog);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(M.uView,false,IDENT);gl.uniformMatrix4fv(M.uProj,false,perspective(FOV0,aspect,.08,12));
    gl.uniform3f(M.uEye,0,0,0);gl.uniform1f(M.uFogNear,8);gl.uniform1f(M.uFogFar,12);
    gl.uniform1f(M.uLight,shot&&!axe&&shot.age<.072?1.6:1.32);
    var calls=0,triangles=0;
    function part(mesh,transform) {
      gl.uniformMatrix4fv(M.uModel,false,transform);
      gl.bindVertexArray(mesh.vao);gl.drawArrays(gl.TRIANGLES,0,mesh.n);
      calls++;triangles+=mesh.n/3;
    }
    part(outingGPU[{axe:'combatAxe',pistol:'combatPistol',shotgun:'combatShotgun'}[gun]],pose);
    if (shot && !axe && shot.age<.071) {
      var flash=gun==='shotgun'?yawMat(shot.age*9,0,.079,-.963):yawMat(-shot.age*11,0,.116,-.473);
      part(outingGPU.combatFlash,mat4mul(pose,flash));
    }
    return {calls,triangles};
  }

  function drawOuting(time, groundY, seated, view, fov, fogFar, playerCoverage, infectedWorld, queueMesh, flushMeshes) {
    var activity = outing.state, n = 0, tris = 0;
    function part(mesh, transform) {
      gl.uniformMatrix4fv(M.uModel, false, transform);
      gl.bindVertexArray(mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
      n++;
      tris += mesh.n / 3;
    }
    function batchPart(mesh, transform) {
      queueMesh(mesh, transform);
      tris += mesh.n / 3;
    }

    var aspect = canvas.width / canvas.height;
    function drawCart(cart) {
      var height = ParkMeshes.terrainHeight(cart.x,cart.z);
      if (!ParkPerformance.visible(view,cart.x,height + .6,cart.z,1.55,fov,aspect,fogFar + 30)) return;
      var cartRoot = yawMat(cart.heading,cart.x,height,cart.z);
      if (activity.vehicle !== cart) {
        batchPart(outingGPU[cart.model + 'Parked'],cartRoot);
        return;
      }
      batchPart(outingGPU[cart.model],cartRoot);
      var wheel = ParkAvenueTrain.wheelPose(0, 0, cart.travel);
      [-ParkOuting.CART_AXLE, ParkOuting.CART_AXLE].forEach(function (z) {
        [-.56, .56].forEach(function (x) {
          var rotation = z < 0 ? cart.steer * .36 : 0;
          batchPart(trainMeshes.wheel, mat4mul(mat4mul(cartRoot, yawMat(rotation, x, 0, z)), wheel));
        });
      });
    }
    activity.carts.forEach(drawCart);
    if (activity.vehicle === activity.raceCart) drawCart(activity.raceCart);
    function drawProp(model, pose, radius, offset) {
      var y = ParkMeshes.terrainHeight(pose.x,pose.z);
      if (ParkPerformance.visible(view,pose.x,y + offset,pose.z,radius,fov,aspect,fogFar)) {
        batchPart(outingGPU[model],yawMat(pose.heading || 0,pose.x,y,pose.z));
      }
    }
    function drawWalker(pose, model, gait, armModel) {
      var y=ParkMeshes.terrainHeight(pose.x,pose.z)+.83;
      if (!ParkPerformance.visible(view,pose.x,y,pose.z,1.06,fov,aspect,Math.min(fogFar,58))) return;
      var step=Math.sin(pose.travel*5.8)*gait;
      var transform=yawMat(pose.heading,pose.x,y+Math.abs(step)*.071,pose.z);
      batchPart(outingGPU[model],transform);
      [-1,1].forEach(function (side) {
        batchPart(outingGPU.leg,mat4mul(transform,pitchAt(step*side,side*.105,.022,0)));
        if (armModel && outingGPU[armModel]) {
          batchPart(outingGPU[armModel],mat4mul(transform,pitchAt(-step*side*.75,side*.228,.455,0)));
        }
      });
    }
    if (infectedWorld) {
      var night=survival.state;
      function drawInfected(enemy,fallen) {
        var height=ParkMeshes.terrainHeight(enemy.x,enemy.z);
        if (!ParkPerformance.visible(view,enemy.x,height+.7,enemy.z,1.48,fov,aspect,Math.min(fogFar,56))) return;
        var lift=fallen?enemy.lift:enemy.kind==='bird'?ParkSurvival.birdLift(enemy,night.time):0;
        var shake=fallen?enemy.fall:Math.min(.38,enemy.stagger*1.3)-(enemy.kind==='visitor'?.061:0);
        var base=yawMat(enemy.heading,enemy.x,height+lift,enemy.z);
        if (fallen) base=mat4mul(base,twist(enemy.tumble*enemy.fall*.26));
        if (shake) base=mat4mul(base,pitchAt(shake,0,.035*shake,0));
        var flash = !fallen && enemy.stagger>.13;
        var emit = flash ? part : batchPart;
        if (flash) gl.uniform1f(M.uLight,1.08);
        if (enemy.kind==='visitor') {
          var step=fallen?.57:Math.sin(enemy.travel*6.5)*.59;
          var torso=mat4mul(base,yawMat(0,0,.83+(fallen?0:Math.abs(step)*.064),0));
          emit(outingGPU.infectedVisitor,torso);
          [-1,1].forEach(function (side) {
            emit(outingGPU.leg,mat4mul(torso,pitchAt(step*side,side*.105,.022,0)));
          });
        } else if (enemy.kind==='dog') {
          if (!fallen) base[13]+=Math.abs(Math.sin(enemy.travel*9))*.051;
          emit(outingGPU.infectedDog,base);
        } else {
          emit(outingGPU.infectedBird,base);
          var flap=fallen?.86:Math.sin(night.time*21+enemy.travel)*.87, c=Math.cos(flap),s=Math.sin(flap);
          [-1,1].forEach(function(side){
            emit(outingGPU.infectedWing,mat4mul(base,[side*c,s,0,0,-side*s,c,0,0,0,0,1,0,side*.07,.01,0,1]));
          });
        }
        if (flash) gl.uniform1f(M.uLight,state.night?.5:.77);
      }
      night.enemies.forEach(function (enemy) { drawInfected(enemy,false); });
      night.fallen.forEach(function (enemy) { drawInfected(enemy,true); });
      var shot=night.shot;
      if (shot?.age<.16) {
        shot.ends.forEach(function (end,index) {
          if (!end.impact) return;
          var [x,y,z]=end.point, age=shot.age;
          for (var bit=0;bit<3;bit++) {
            var angle=index*2.4+bit*2.1;
            batchPart(outingGPU.combatChip,yawMat(angle+age*9,x+Math.sin(angle)*age*1.3,y+.028+age*(.4+bit*.27),z+Math.cos(angle)*age*1.3));
          }
        });
      }
    } else {
      visitors.forEach(function (visitor) {
        var guest=ParkVenues.visitorPose(visitor,visitorTime);
        drawWalker(guest,'visitor'+visitor.color,.35,'visitorArm'+visitor.color);
      });
    }
    var attraction=activity.visit.site;
    if (activity.mode==='attraction' && attraction.model!=='orbiter' && attraction.type!=='wheel' && attraction.type!=='jump' && attraction.type!=='slide') {
      var cartModel=outingGPU[attraction.type==='water' ? 'rowboat' : 'ridePod'];
      batchPart(cartModel,yawMat(seated.heading,seated.x,seated.y-.50,seated.z));
    }
    drawProp('mushroomBasket',ParkChallenges.basket,.83,.46);
    drawProp('raceSign',ParkChallenges.raceSign,.75,.68);
    drawProp('photoStation',ParkOuting.photoCourse.station,.72,.64);
    if (activity.hunt.phase === 'search') {
      ParkChallenges.mushrooms.forEach(function (mushroom, index) {
        if (!activity.hunt.picked.includes(index)) drawProp('mushroomPatch',mushroom,.52,.22);
      });
    }
    if (activity.race.phase === 'countdown' || activity.race.phase === 'running') {
      var nextGate = activity.race.passed;
      var gateModel = nextGate === ParkChallenges.gates.length - 1 ? 'raceFinish' : 'raceGate';
      drawProp(gateModel,ParkChallenges.gates[nextGate],2.3,.75);
    }
    var bike = activity.bike, bikeHeight = ParkMeshes.terrainHeight(bike.x,bike.z);
    if (ParkPerformance.visible(view,bike.x,bikeHeight + .5,bike.z,1.23,fov,aspect,fogFar + 30)) {
      batchPart(outingGPU.bicycle,yawMat(bike.heading,bike.x,bikeHeight,bike.z));
    }
    var buoy = ParkOuting.fishingGround;
    if (ParkPerformance.visible(view,buoy.x,.5,buoy.z,1.12,fov,aspect,fogFar + 30)) {
      batchPart(outingGPU.fishingBuoy,yawMat(0,buoy.x,ParkPhoto.buoyLift(time),buoy.z));
    }
    var guard = activity.guard, guardHeight = ParkMeshes.terrainHeight(guard.x,guard.z);
    if (!infectedWorld && ParkPerformance.visible(view,guard.x,guardHeight + .85,guard.z,1.15,fov,aspect,fogFar + 30)) {
      var guardSwing = Math.sin(guard.travel * 5.4) * Math.min(.62,guard.speed * .21);
      var guardModel = yawMat(guard.heading,guard.x,guardHeight + .83 + Math.abs(guardSwing) * .06,guard.z);
      batchPart(outingGPU.guardBody,guardModel);
      [-1,1].forEach(function (side) {
        batchPart(outingGPU.leg,mat4mul(guardModel,pitchAt(side * guardSwing,side * .105,.022,0)));
        batchPart(outingGPU.guardArm,mat4mul(guardModel,pitchAt(-side * guardSwing,side * .235,.47,0)));
      });
    }
    n += flushMeshes().calls;

    // Keep the scene visible even if the camera retracts into the player's body.
    if (playerCoverage === 0) return { calls: n, triangles: tris };
    if (playerCoverage < 1) {
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.uniform1f(M.uMeshCoverage, playerCoverage);
    }
    var waterLine = activity.angling.bobber;
    var fishing = activity.mode === 'fish' || !!waterLine, biking = activity.mode === 'bike';
    var snack = (activity.mode === 'walk' || activity.mode==='cafe') && activity.snackTime > 0;
    var carrying = activity.mode === 'walk' && activity.delivery.phase === 'carrying';
    var stride = Math.min(.65, Math.abs(car.v) * .20), phase = activity.gaitPhase;
    var waist = .83 + Math.abs(Math.sin(phase)) * stride * .07;
    var body = seated ? seatedModel(seated)
      : yawMat(car.heading, car.x, groundY + waist, car.z);
    var lean = activity.mode === 'walk' ? -.13 * Math.min(1, Math.abs(car.v) / 4.9) : 0;
    var torso = lean ? mat4mul(body, pitchAt(lean, 0, 0, 0)) : body;
    part(outingGPU.body, torso);
    var sitting=seated && !seated.standing;
    if (sitting && !biking) part(outingGPU.seatedLegs, body);
    [-1, 1].forEach(function (side) {
      var swing = side * Math.sin(phase) * stride;
      if (!sitting) part(outingGPU.leg, mat4mul(body, pitchAt(swing, side * .105, .022, 0)));
      if (biking) {
        var pedal = side * Math.sin(bike.travel * 4.4) * .29;
        part(outingGPU.cyclingLeg,mat4mul(body,pitchAt(pedal,side * .103,.022,0)));
      }
      var holdingOrder = carrying && side < 0;
      var holdingSnack = snack && side > 0;
      var walkPitch = holdingOrder ? .9 : holdingSnack ? 1.18 : -.78 * swing;
      var armPitch = holdingSnack ? walkPitch : biking ? 1.37 : fishing ? side > 0 ? .99 : .52 : sitting ? .76 : walkPitch;
      var arm = mat4mul(torso, pitchAt(armPitch, side * .235, .47, 0));
      part(outingGPU.arm, arm);
      if (holdingSnack) {
        var dishMesh={tea:'cafeCup',bun:'cafeBun',meal:'cafeMeal'}[activity.snack?.id] || 'hotDog';
        part(outingGPU[dishMesh],mat4mul(arm,pitchAt(-.55,.013,-.433,-.083)));
      }
      if (holdingOrder) part(outingGPU.orderBox, mat4mul(arm, pitchAt(-.55, -.013, -.442, -.084)));
    });
    if (playerCoverage < 1) {
      gl.uniform1f(M.uMeshCoverage, 1);
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
    if (fishing) {
      var at = waterLine || outing.bobber;
      var bite = activity.angling.phase === 'reeling' || activity.fishTime >= activity.biteAt;
      var floatY = .014 + Math.sin(time * (bite ? 15 : 3)) * (bite ? .065 : .018);
      var fishingRoot = waterLine ? mat4mul(body, pitchAt(0, 0, -.72, 0)) : yawMat(car.heading, car.x, groundY, car.z);
      var tip = ParkOutingMeshes.rodTip;
      var tipPosition = [0, 1, 2].map(function (axis) {
        return fishingRoot[axis] * tip[0] + fishingRoot[4 + axis] * tip[1] +
          fishingRoot[8 + axis] * tip[2] + fishingRoot[12 + axis];
      });
      var pull = .8 * activity.angling.progress;
      var floatX = at.x + (tipPosition[0] - at.x) * pull, floatZ = at.z + (tipPosition[2] - at.z) * pull;
      var delta = [floatX - tipPosition[0], floatY + .102 - tipPosition[1], floatZ - tipPosition[2]];
      var fwd = norm(delta), right = norm(cross([0, 1, 0], fwd)), up = cross(fwd, right);
      part(outingGPU.rod, fishingRoot);
      part(outingGPU.line, [right[0], right[1], right[2], 0, up[0], up[1], up[2], 0,
        delta[0], delta[1], delta[2], 0, tipPosition[0], tipPosition[1], tipPosition[2], 1]);
      part(outingGPU.float, yawMat(0, floatX, floatY, floatZ));
      if (bite) part(outingGPU.ripple, yawMat(time * .32, floatX, .023, floatZ));
    }
    return { calls: n, triangles: tris };
  }

  function benchmarkSummary() {
    return 'scene / optimized / points / calls / CPU ms\n' + benchmarkRows.map(function (r) {
      return [r.scene, r.optimized ? 'on' : 'off', Math.round(r.points), r.calls, r.cpuMs].join(' / ');
    }).join('\n');
  }
  function benchmarkTick() {
    benchmarkError = gl.getError() || benchmarkError;
    var block=Math.floor(benchmarkFrame/120);
    if(block>=6) {benchmarkEl.textContent=benchmarkSummary()+'\nWebGL error: '+benchmarkError;window.__benchmark=benchmarkRows;return;}
    var pose=benchmarkPoses[Math.floor(block/2)];optimized=block%2===1;
    game.mode='free';car.x=pose[0];car.z=pose[1];car.heading=pose[2];car.v=0;
    cam.yaw=pose[2];cam.orbit=0;cam.pitch=.28;cam.dist=8;cam.top=false;
    if(world.pending.size) return;
    if(benchmarkFrame%120>=30)benchmarkSamples.push([window.__stats.drawnPoints||0,window.__stats.drawCalls||0,window.__stats.renderCpuMs||0]);
    benchmarkFrame++;
    if(benchmarkFrame%120===0) {
      var avg=benchmarkSamples.reduce(function(a,b){return a.map(function(v,i){return v+b[i];});},[0,0,0]).map(function(v){return +(v/benchmarkSamples.length).toFixed(2);});
      benchmarkRows.push({scene:Math.floor(block/2),optimized:optimized,points:avg[0],calls:avg[1],cpuMs:avg[2]});benchmarkSamples=[];
    }
    benchmarkEl.textContent='Сравнение отрисовки '+Math.min(6,block+1)+'/6\n'+benchmarkSummary();
  }
  var streamTest=new URLSearchParams(location.search).get('streamtest')==='1';
  var streamTestStage=0, streamTestFrames=0, streamTestRows=[], streamTestEl=null, streamTestError=0;
  var streamTestPoses=[[8.25,-415.7],[122,567],[248,-69],[8.25,-415.7]];
  function streamTestTick() {
    if(!streamTestEl) {
      streamTestEl=document.createElement('pre');
      streamTestEl.style.cssText='position:fixed;right:12px;top:12px;background:#111e;color:#fff;padding:12px;z-index:50;font:12px monospace';
      document.body.appendChild(streamTestEl);
    }
    streamTestError=gl.getError()||streamTestError;
    if(streamTestStage>=streamTestPoses.length) return;
    var pose=streamTestPoses[streamTestStage];car.x=pose[0];car.z=pose[1];car.heading=Math.PI;cam.yaw=Math.PI;
    if(!world.pending.size && !meshes.pending.size) streamTestFrames++;
    if(streamTestFrames>60) {
      streamTestRows.push(Object.assign({stage:streamTestStage,meshCount:meshes.resident.size,meshEvicted:meshes.evicted},world.stats()));streamTestStage++;streamTestFrames=0;
    }
    streamTestEl.textContent='Streaming route '+streamTestStage+'/4; GL error '+streamTestError+'\n'+streamTestRows.map(function(row) {
      return row.stage+': '+row.chunks+' chunks; '+(row.bytes/1048576).toFixed(1)+' MiB; loaded '+row.loaded+'; evicted '+row.evicted+'; failures '+row.failures+'; meshes '+row.meshCount+' / evicted '+row.meshEvicted;
    }).join('\n');
  }
  var last = 0, acc = 0, fpsFrames = 0, fpsSince = 0;
  window.__stats = { fps: 0 };
  var debugEl = null, debugAt = 0;
  if (new URLSearchParams(location.search).get('debug') === '1') {
    debugEl = document.createElement('pre'); debugEl.style.cssText = 'position:fixed;top:70px;left:16px;background:#000c;color:white;padding:10px;font:12px monospace;pointer-events:none;z-index:20';
    document.body.appendChild(debugEl);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = 0; return; }
    var elapsed = last ? now - last : 0;
    var dt = Math.min(elapsed / 1000, 0.1);
    last = now;
    if (elapsed && inPark() && useAdaptiveResolution() && resolution.sample(elapsed)) place();
    if (benchmark) {dt=0;benchmarkTick();}
    if (streamTest) {dt=0;streamTestTick();}
    var walking=playerMode(), surviving=game.mode==='survival';
    if (inPark()) {
      acc += dt;
      while (acc >= STEP) {
        if (walking) {
          if (surviving && !survival.state.over && (keys.lookLeft || keys.lookRight)) {
            turnCombat(((keys.lookRight?1:0)-(keys.lookLeft?1:0))*STEP*340,0);
          } else if (combatActive()) turnAtEdge(STEP);
          if (!surviving || !survival.state.over) outing.motion(STEP,photoUI.camera.open || photoUI.album.open ? photoInput : keys,cam.yaw + cam.orbit,state.speedMul,STAMINA);
          if (surviving && !survival.state.over) {
            var attack=combat.queued || (combat.fire.size ? combatAim() : null);
            combat.queued=null;
            survival.tick(STEP,car,attack || (survival.state.windup>0 ? combatAim() : null),!!attack);
            if (survival.state.over) {
              clearKeys();
              combat.lockRequest=null;
              if (document.pointerLockElement===stage) document.exitPointerLock();
            }
          }
        }
        else physics(STEP);
        acc -= STEP;
      }
      gameTick(dt);
    } else if (game.mode === 'menu' && !pausedMode) {
      cam.orbit += dt * 0.15;                     // menu: slow turn around the stroller
    }
    if (!avenueTrain.paused && !pausedMode) {
      ParkAvenueTrain.update(avenueTrain, dt, walking ? outing.trainObstacles() : car, walking ? ParkOuting.stops : undefined);
    }
    if (game.mode==='walk') outing.tick(dt, STAMINA);
    if (photoUI.camera.open) photoUI.step(dt,keys);
    // The walking camera keeps its own bearing. Vehicles get a chase camera.
    var mode = walking ? outing.state.mode : '';
    var chase = !pausedMode && (!walking || steerable(mode) || mode === 'train' || mode === 'carousel' || mode==='attraction' || mode==='cafe');
    if (chase) {
      var dy = car.heading + (outingYaw[mode] || 0) - cam.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      cam.yaw += dy * Math.min(1, dt * 4);
      if (!drag && Math.abs(car.v) > 0.3 && game.mode !== 'menu') cam.orbit *= Math.exp(-dt * 1.5);
    }
    cam.shake *= Math.exp(-dt * 10);
    var turboFov = mode === 'walk' ? outing.state.sprinting : !!(mode !== 'sail' && keys.turbo && car.stamina > 0 && keys.up);
    var fovTarget=combatPrecision() ? .70 : FOV0 + (8 * Math.min(1, Math.abs(car.v) / 7) + 4 * turboFov) * Math.PI / 180;
    cam.fov += (fovTarget-cam.fov)*Math.min(1,dt*(surviving?12:4));
    mixParkAudio(dt,mode);
    duckTick(dt);
    syncDoomMusic();
    if (inPark() && !surviving) {
      visitorTime+=dt;
      Dogs.update(dogs, dt, car);
      ParkZoo.update(zoo,dt);
      dogSoundTick(dt);
      SmallWildlife.update(smallWildlife, dt, car, dogs.dogs, smallBirdCall, !doomMode);
      if (!doomMode) { forestTick(dt); jaySoundTick(dt); }
      nextGullCry -= dt;
      if (!doomMode) Gulls.update(gulls, dt, function (d) {
        if (nextGullCry <= 0 && Math.hypot(d.x - car.x, d.z - car.z) < 48) {
          animalSound(d, 'gull'); nextGullCry = 8;
        }
      });
      if (doomMode) {
        DoomBirds.update(doomHorde, dt, car, function (d) { doomCorpses.push(d); doomKills++; });
        $('doomKills').textContent = doomKills;
      } else Pigeons.update(pigeons, dt, car, flapSound, dogs.dogs);
    }
    draw(now, dt);
    hud(now);
    fpsFrames++;
    if (!fpsSince) fpsSince = now;
    if (now - fpsSince >= 1000) { window.__stats.fps = Math.round(fpsFrames * 1000 / (now - fpsSince)); fpsFrames = 0; fpsSince = now; }
    window.__stats.car = { x: +car.x.toFixed(2), y: +ParkMeshes.terrainHeight(car.x,car.z).toFixed(2), z: +car.z.toFixed(2), heading: +car.heading.toFixed(3), v: +car.v.toFixed(2), cat: catAt(car.x, car.z) };
    window.__stats.game = { mode: game.mode, milk: +game.milk.toFixed(1), found: game.found, bottles: game.bottles.length };
    if (debugEl && now - debugAt > 1000) {
      debugAt = now;
      var scans=window.__stats.scanStreaming;
      debugEl.textContent = 'FPS: ' + window.__stats.fps + '\nScans: ' + scans.chunks + '\nPoints: ' + scans.points +
        '\nBuffer: ' + canvas.width + ' × ' + canvas.height +
        '\nDrawn: ' + window.__stats.drawnPoints + ' / calls: ' + window.__stats.drawCalls + ' / CPU ms: ' + window.__stats.renderCpuMs + '\nCar: ' + JSON.stringify(window.__stats.car) + '\nMode: ' + game.mode + '\nResident: ' + JSON.stringify(window.__stats.streaming) + '\nMeshes: '+JSON.stringify(window.__stats.mesh);
    }
  }

  // ----------------------------------------------------------------- HUD ---

  function $(id) { return document.getElementById(id); }
  var shownPlace = '';
  function hud(now) {
    $('speed').textContent = Math.round(Math.abs(car.v) * 3.6);
    var staminaBar = $('stamBar'), fatigue = $('walkingFatigue');
    var exhausted = game.mode === 'walk' && outing.state.mode === 'walk' && outing.state.exhausted;
    staminaBar.firstElementChild.style.width = (car.stamina / STAMINA * 100) + '%';
    if (fatigue.hidden === exhausted) {
      fatigue.hidden = !exhausted;
      staminaBar.classList.toggle('exhausted', exhausted);
    }
    if (game.mode === 'play' || game.mode === 'over') {
      $('milkS').textContent = Math.ceil(game.milk);
      $('found').textContent = game.found;
      $('milkBar').firstElementChild.style.width = (game.milk / MILK_CAP * 100) + '%';
      $('milkBar').classList.toggle('low', game.milk < 10);
      var best = null, bd = 1e9;
      game.bottles.forEach(function (b) { var d = Math.hypot(b.x - car.x, b.z - car.z); if (d < bd) { bd = d; best = b; } });
      if (best) {
        var ang = Math.atan2(best.x - car.x, -(best.z - car.z)) - (cam.yaw + cam.orbit);
        $('arrow').style.transform = 'rotate(' + ang + 'rad)';
        $('bdist').textContent = Math.round(bd);
      }
    }
    var name = '';
    for (var i = 0; i < park.labels.length; i++) {
      var l = park.labels[i];
      if (Math.hypot(l[1][0] - car.x, l[1][1] - car.z) < l[2]) { name = l[0]; break; }
    }
    if (name !== shownPlace) { shownPlace = name; $('place').textContent = name; $('place').style.opacity = name ? '1' : '0'; }
    if (popT && now - popT > 900) { $('pop').style.opacity = '0'; $('pop').style.top = '38%'; popT = 0; }
    if (game.mode==='walk') {outingHud();worldUI.venue();}
    if (game.mode==='survival') worldUI.survival(survival.state,car.stamina,STAMINA,combat,combatPrecision());
    if (state.mini && now - miniAt >= 65) { drawMini(); miniAt = now; }
  }

  function setText(el, value) {
    if (el.textContent !== value) el.textContent = value;
  }

  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(function ([entry]) {
      $('panelHome').style.setProperty('--park-hud-height',entry.target.offsetHeight + 'px');
    }).observe($('hud'));
  }

  function outingHud() {
    var activity = outing.state, prompt = outing.prompt(), activeMessage = activity.messageTime > 0;
    var button = $('outingAction'), notice = $('outingMessage');
    $('outingPrompt').hidden = !prompt && !activeMessage;
    button.hidden = !prompt;
    $('outingDockReturn').hidden = prompt?.id !== 'water-cast';
    notice.hidden = !activeMessage;
    if (prompt) {
      button.disabled = !!prompt.disabled;
      button.classList.toggle('bite', !!prompt.bite);
      button.firstElementChild.hidden = !!prompt.disabled;
      setText(button.lastElementChild, prompt.label);
    }
    if (activeMessage) setText(notice, activity.message);
    else setText(notice, '');

    setText($('outingMoney'), activity.money + ' ₽');
    setText($('outingCatch'), 'Улов ' + activity.caught);
    var route = outing.route, step = outing.routeStep();
    var tag = activity.chase, delivery = outing.deliveryStep(), challenge = outing.challengeStep();
    var photoTask = outing.photoTask();
    photoUI.refresh();
    var atSea = activity.mode === 'sail', angling = activity.angling, reeling = angling.phase === 'reeling';
    var routeButton = $('outingRoute');
    routeButton.hidden = tag.active || !!challenge || (route.started && !delivery);
    setText(routeButton,delivery ? 'Отменить доставку' : 'Начать маршрут');
    var control = outing.challengeControl(), challengeButton = $('outingChallengeControl');
    challengeButton.hidden = !control;
    if (control) {
      setText(challengeButton,control.label);
      challengeButton.disabled = !!control.disabled;
    }
    var clock = $('outingRaceClock'), race = activity.race;
    clock.hidden = activity.vehicle !== activity.raceCart;
    if (!clock.hidden) {
      var current = ParkChallenges.timeLabel(race.elapsed,race.phase === 'running' ? 1 : 2);
      setText(clock,current + (race.best === null ? '' : ' · Рекорд ' + ParkChallenges.timeLabel(race.best)));
    }
    $('outingPlaces').hidden = !!delivery || !!challenge || atSea;
    $('outingHelp').hidden = angling.phase !== 'idle';
    $('outingReel').hidden = !reeling;
    if (reeling) {
      $('outingLineProgress').value = angling.progress;
      $('outingTension').value = angling.tension;
      $('outingTension').classList.toggle('high',angling.tension >= .76);
    }
    var task = $('outingTask');
    task.hidden = !route.started && !tag.active && !delivery && !challenge && !atSea;
    if (tag.active) setText(task,tag.lead > 0
      ? 'Охранник стартует через ' + Math.ceil(tag.lead) + ' с'
      : 'Убегай от охранника · ' + Math.ceil(tag.remaining) + ' с');
    else if (reeling) setText(task,angling.tension >= .76
      ? 'Отпусти W или ↑, чтобы ослабить леску'
      : 'Удерживай W или ↑, чтобы тянуть рыбу');
    else if (atSea && (!photoTask || angling.phase !== 'idle')) {
      var waterTask = activity.vehicle.entrancePier && angling.phase === 'idle' ? 'Метка показывает место стоянки'
        : angling.phase === 'waiting' ? (prompt?.bite ? 'Подсекай сейчас' : 'Жди поклёвки')
        : angling.landed ? 'Возвращайся к причалу' : 'Подплыви к рыболовному бую';
      setText(task,waterTask);
    }
    else if (delivery) setText(task,delivery.label);
    else if (challenge) setText(task,challenge.label);
    else if (route.started) setText(task, step
      ? (route.completed + 1) + '/' + outing.routeLength + ' · ' + step.label
      : 'Маршрут пройден');
    var target = outingTarget();
    $('outingGoal').hidden = !target;
    if (target) {
      var angle = Math.atan2(target.x - car.x, car.z - target.z) - cam.yaw - cam.orbit;
      $('outingArrow').style.transform = 'rotate(' + angle + 'rad)';
      setText($('outingDistance'), Math.round(Math.hypot(target.x - car.x, target.z - car.z)) + ' м');
    }
  }

  function outingTarget() {
    if (outing.state.chase.active) return null;
    if (outing.state.mode === 'sail' && !outing.photoTask()) return outing.sailingGoal();
    var delivery = outing.deliveryStep();
    if (delivery) return delivery.point;
    var challenge = outing.challengeStep();
    if (challenge) return challenge.point;
    var id = $('outingPlaces').value;
    if (id) return outing.destinations().find(function (d) { return d.id === id; });
    return outing.routeStep()?.point;
  }

  var mini = $('mini'), miniCtx = mini.getContext('2d'), mapCanvas = null, miniAt = 0;
  var MAPCOL = [];
  MAPCOL[LAWN] = [96, 140, 70]; MAPCOL[PATH] = [225, 215, 195]; MAPCOL[ROAD] = [170, 170, 172]; MAPCOL[WATER] = [45, 90, 110];
  MAPCOL[BUILDING] = [160, 120, 100]; MAPCOL[SAND] = [220, 200, 140]; MAPCOL[PITCH] = [70, 165, 80]; MAPCOL[WOOD] = [36, 70, 34];
  MAPCOL[PARKING] = [130, 130, 130]; MAPCOL[OUTSIDE] = [70, 72, 60]; MAPCOL[PLAZA] = [150, 145, 135]; MAPCOL[RIDE] = [214, 70, 140]; MAPCOL[FENCE] = [230, 210, 80];
  function buildMap() {
    mapCanvas = document.createElement('canvas');
    mapCanvas.width = park.w; mapCanvas.height = park.h;
    var ctx = mapCanvas.getContext('2d'), out = ctx.createImageData(park.w, park.h);
    for (var i = 0; i < cats.length; i++) {
      var c = MAPCOL[cats[i] & 31] || [60, 60, 60];
      out.data[i * 4] = c[0]; out.data[i * 4 + 1] = c[1]; out.data[i * 4 + 2] = c[2]; out.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    mini.width = 84; mini.height = 84;     // 2 CSS px per map pixel: pixel art
  }
  function drawMini() {
    var span = 300 / park.mpp, k = mini.width / span;
    var cx = (car.x - park.x0) / park.mpp, cz = (car.z - park.z0) / park.mpp;
    miniCtx.imageSmoothingEnabled = false;
    miniCtx.fillStyle = '#0a0a0a'; miniCtx.fillRect(0, 0, mini.width, mini.height);
    miniCtx.drawImage(mapCanvas, cx - span / 2, cz - span / 2, span, span, 0, 0, mini.width, mini.height);
    miniCtx.fillStyle = '#6edce4';
    park.scans.forEach(function (scan) {
      var px = mini.width / 2 + (scan.at[0] - car.x) / park.mpp * k;
      var pz = mini.height / 2 + (scan.at[1] - car.z) / park.mpp * k;
      if (px > 1 && pz > 1 && px < mini.width - 2 && pz < mini.height - 2) miniCtx.fillRect(Math.round(px)-1, Math.round(pz)-1, 3, 3);
    });
    miniCtx.fillStyle = '#f4f1e8';
    game.bottles.forEach(function (b) {
      var bx = mini.width / 2 + (b.x - car.x) / park.mpp * k, bz = mini.height / 2 + (b.z - car.z) / park.mpp * k;
      bx = Math.max(1, Math.min(mini.width - 2, bx)); bz = Math.max(1, Math.min(mini.height - 2, bz));
      miniCtx.fillRect(Math.round(bx) - 1, Math.round(bz) - 1, 2, 2);
    });
    if (game.mode === 'walk') {
      var dock = ParkOuting.dock, tip = ParkOuting.local(dock, 0, -dock.length);
      miniCtx.strokeStyle = '#cfb185';
      miniCtx.beginPath();
      miniCtx.moveTo(mini.width / 2 + (dock.x - car.x) / park.mpp * k, mini.height / 2 + (dock.z - car.z) / park.mpp * k);
      miniCtx.lineTo(mini.width / 2 + (tip.x - car.x) / park.mpp * k, mini.height / 2 + (tip.z - car.z) / park.mpp * k);
      miniCtx.stroke();
      outing.destinations().forEach(function (target) {
        var x = Math.round(mini.width / 2 + (target.x - car.x) / park.mpp * k);
        var z = Math.round(mini.height / 2 + (target.z - car.z) / park.mpp * k);
        if (target.venue) {
          if (x<2 || z<2 || x>=mini.width-2 || z>=mini.height-2) return;
          miniCtx.fillStyle=target.color;
          miniCtx.fillRect(x,z,2,2);
          return;
        }
        miniCtx.fillStyle = '#162518';
        miniCtx.fillRect(x - 2, z - 2, 5, 5);
        miniCtx.fillStyle = target.color;
        miniCtx.fillRect(x - 1, z - 1, 3, 3);
      });
      if (outing.state.vehicle === outing.state.raceCart) {
        miniCtx.beginPath();
        ParkChallenges.lane.forEach(function ([x,z], i) {
          var mx = mini.width / 2 + (x-car.x) / park.mpp * k;
          var mz = mini.height / 2 + (z-car.z) / park.mpp * k;
          if (i) miniCtx.lineTo(mx,mz);
          else miniCtx.moveTo(mx,mz);
        });
        miniCtx.strokeStyle = '#66efa9';
        miniCtx.lineWidth = 2;
        miniCtx.stroke();
        miniCtx.lineWidth = 1;
      }
    }
    var mx = mini.width / 2, my = mini.height / 2, sx = Math.sin(car.heading), sz = -Math.cos(car.heading);
    if (game.mode === 'walk') {
      var goal = outingTarget();
      if (goal) {
        var dx = (goal.x-car.x)*k/park.mpp, dz = (goal.z-car.z)*k/park.mpp;
        var scale = Math.min(1, (mx-5)/Math.max(1,Math.abs(dx),Math.abs(dz)));
        var tx = Math.round(mx+dx*scale), tz = Math.round(my+dz*scale);
        miniCtx.fillStyle='#2c2114';miniCtx.fillRect(tx-3,tz-3,7,7);
        miniCtx.strokeStyle='#ffdc86';miniCtx.strokeRect(tx-2.5,tz-2.5,5,5);
      }
    }
    miniCtx.fillStyle = '#e4342a';
    miniCtx.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 3, 3);
    miniCtx.fillRect(Math.round(mx + sx * 4), Math.round(my + sz * 4), 1, 1);
    miniCtx.fillRect(Math.round(mx + sx * 3), Math.round(my + sz * 3), 1, 1);
  }

  // ------------------------------------------------------------- control ---

  var KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'turbo', ShiftRight: 'turbo' };
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (photoUI.album.open) return;
    var field = e.target.matches?.('input, select, textarea') || e.target.isContentEditable;
    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      if (photoUI.camera.open) photoUI.close();
      else if (inPark()) showMenu();
      else if (menuView !== 'home') setMenuView('home',true);
      else if (pausedMode) resumeGame();
      else if (game.mode === 'over') showMenu();
      return;
    }
    if (field) {
      if (!inPark() && e.code === 'Tab') keepMenuFocus(e);
      return;
    }
    if (!e.repeat && /^Key[A-Z]$/.test(e.code)) {
      if (performance.now() - cheatAt > 3000) cheatBuffer = '';
      cheatAt = performance.now(); cheatBuffer = (cheatBuffer + e.code.slice(3)).slice(-5);
      if (cheatBuffer === 'IDDQD') { cheatBuffer = ''; toggleDoom(); e.preventDefault(); return; }
    }
    if (!inPark()) {
      if (e.code === 'Tab') keepMenuFocus(e);
      if (e.code === 'KeyH' && !e.repeat) {
        e.preventDefault();
        setMenuView(menuView === 'settings' ? 'home' : 'settings',true);
      }
      if ((e.code === 'Enter' || e.code === 'Space') && menuView === 'home' &&
        !e.repeat && !e.target.closest?.('button, a')) {
        e.preventDefault();
        if (pausedMode) resumeGame();
        else startGame(game.mode === 'over' ? 'play' : 'walk');
      }
      return;
    }
    if (game.mode === 'walk' && e.code === 'KeyF') {
      e.preventDefault();
      if (!e.repeat) photoUI.toggle();
      return;
    }
    var k = KEYMAP[e.code];
    if (k) { keys[k] = true; e.preventDefault(); }
    if (game.mode==='survival') {
      if (e.code==='Space' && !e.target.closest('button')) {
        e.preventDefault();
        if (!e.repeat) combatTrigger('space',true);
      }
      if (combatActive() && !e.repeat) {
        if (/^(Digit|Numpad)[1-3]$/.test(e.code)) selectCombatWeapon(ParkSurvival.slots[Number(e.code.slice(-1))-1]);
        if (e.code==='KeyR') survival.reload();
        if (e.code==='KeyF') toggleCombatPrecision();
        if (e.code==='Enter' && !e.target.closest('button')) {
          if (survival.nextWave()) e.preventDefault();
        }
      }
      if (e.code==='KeyQ') keys.lookLeft=true;
      if (e.code==='KeyE') keys.lookRight=true;
      return;
    }
    if (photoUI.camera.open) {
      if (e.code === 'KeyE') {
        e.preventDefault();
        if (!e.repeat) photoUI.shutter();
      }
      return;
    }
    if (e.code === 'KeyV') cam.top = !cam.top;
    if (e.code === 'KeyH') togglePanel();
    if (e.code === 'KeyE' && game.mode === 'walk') {
      e.preventDefault();
      if (!e.repeat) outing.act();
    }
  });
  document.addEventListener('keyup', function (e) {
    var k = KEYMAP[e.code];
    if (k) keys[k] = false;
    if (e.code==='Space') combatTrigger('space',false);
    if (e.code==='KeyQ') keys.lookLeft=false;
    if (e.code==='KeyE') keys.lookRight=false;
  });
  window.addEventListener('blur', clearKeys);

  document.querySelectorAll('#pad button').forEach(function (b) {
    var k = b.dataset.k;
    function on(e) { e.preventDefault(); if (k === 'view') { cam.top = !cam.top; return; } keys[k] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (err) { /* ok */ } }
    function off() { if (k !== 'view') { keys[k] = false; b.classList.remove('on'); } }
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });

  function combatLookGain() {
    return state.aimSensitivity/100*(combatPrecision() ? .57 : 1);
  }

  function turnCombat(dx,dy,touch) {
    var gain=combatLookGain();
    cam.yaw+=dx*(touch?.0064:.0043)*gain;
    combat.pitch=Math.max(-.91,Math.min(.84,combat.pitch-dy*(touch?.0055:.0039)*gain));
    combat.x=combat.y=0;
    combat.inside=false;
  }

  function turnAtEdge(dt) {
    if (!combat.inside || combat.locked || combat.drag) return;
    var edge=Math.max(0,(Math.abs(combat.x)-.80)/.18);
    cam.yaw+=Math.sign(combat.x)*edge*edge*2.7*combatLookGain()*dt;
  }

  function pointCombat(e) {
    var rect=stage.getBoundingClientRect();
    combat.x=Math.max(-.98,Math.min(.98,2*(e.clientX-rect.left)/rect.width-1));
    combat.y=Math.max(-.96,Math.min(.96,1-2*(e.clientY-rect.top)/rect.height));
    combat.inside=true;
  }

  function isMouseActivation(event) {
    return event?.isTrusted && (event.pointerType==='mouse' ||
      (!event.pointerType && matchMedia('(pointer:fine)').matches));
  }

  function captureCombatMouse(explicit) {
    if (!combatActive() || !combat.canCapture || combat.lockRequest || document.pointerLockElement===stage) return;
    if (combat.lockDenied && !explicit) return;
    var request=combat.lockRequest={};
    stage.focus({preventScroll:true});
    function failed() { if (combat.lockRequest===request) combatCaptureUnavailable(); }
    try { stage.requestPointerLock()?.catch(failed); } catch (error) { failed(); }
  }

  function combatCaptureUnavailable() {
    if (!combat.lockRequest) return;
    combat.lockRequest=null;
    combat.lockDenied=true;
  }
  document.addEventListener('pointerlockerror',combatCaptureUnavailable);

  document.addEventListener('pointerlockchange',function () {
    var wasLocked=combat.locked;
    var requested=combat.lockRequest;
    combat.lockRequest=null;
    combat.locked=document.pointerLockElement===stage;
    if (!wasLocked && !combat.locked) return;
    clearKeys();
    combat.x=combat.y=0;
    if (combat.locked) {
      if (!combatActive() || !requested) { combat.locked=false;document.exitPointerLock(); }
      else combat.lockDenied=false;
    } else if (wasLocked && combatActive()) showMenu();
  });
  document.addEventListener('mousemove',function (e) {
    if (combatActive() && combat.locked) turnCombat(e.movementX,e.movementY);
  });
  stage.addEventListener('mousedown',function (e) {
    if (!combatActive() || !combat.locked) return;
    if (e.button===0) combatTrigger('mouse',true);
    if (e.button===2) combat.rightAim=true;
    e.preventDefault();
  });
  window.addEventListener('mouseup',function (e) {
    if (e.button===0) combatTrigger('mouse',false);
    if (e.button===2) combat.rightAim=false;
  });

  function combatPointerDown(e) {
    if (!combatActive()) return;
    if (combat.locked && e.pointerType==='mouse') return;
    if (e.pointerType==='mouse' && e.button===0) {
      e.preventDefault();
      stage.focus({preventScroll:true});
      if (!combat.locked) pointCombat(e);
      combatTrigger('mouse',true);
    } else if (!combat.locked && !combat.drag && (e.pointerType!=='mouse' || e.button===2)) {
      e.preventDefault();
      combat.drag={id:e.pointerId,x:e.clientX,y:e.clientY};
      combat.x=combat.y=0;
      combat.inside=false;
      try { stage.setPointerCapture(e.pointerId); } catch (error) { /* The pointer may have ended. */ }
    }
  }

  function combatPointerMove(e) {
    if (!combatActive() || combat.locked) return;
    var look=combat.drag;
    if (look?.id===e.pointerId) {
      turnCombat(e.clientX-look.x,e.clientY-look.y,e.pointerType!=='mouse');
      look.x=e.clientX;look.y=e.clientY;
    } else if (!look && e.pointerType==='mouse') pointCombat(e);
  }

  function releaseCombatPointer(e) {
    if (combat.drag?.id===e.pointerId) combat.drag=null;
    if (e.pointerType==='mouse' && (e.button===0 || e.type==='pointercancel')) {
      combatTrigger('mouse',false);
      if (e.type==='pointercancel') { combat.queued=null;survival.cancelAttack(); }
    }
  }

  window.addEventListener('pointerup',function (e) {
    if (game.mode==='survival') releaseCombatPointer(e);
  });
  stage.addEventListener('lostpointercapture',function (e) {
    if (combat.drag?.id===e.pointerId) combat.drag=null;
  });
  stage.addEventListener('pointerleave',function (e) {
    if (!combatActive() || combat.locked || e.pointerType!=='mouse' || combat.drag) return;
    combat.inside=false;
    combat.x=combat.y=0;
  });
  stage.addEventListener('contextmenu',function (e) {
    if (game.mode==='survival') e.preventDefault();
  });

  // Drag to look around the stroller, wheel or pinch to zoom.
  var drag = null, pointers = new Map(), pinch0 = 0, dist0 = 0;
  stage.addEventListener('pointerdown', function (e) {
    if (game.mode==='survival') { combatPointerDown(e);return; }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
    if (pointers.size === 2) {
      var p = Array.from(pointers.values());
      pinch0 = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      dist0 = photoUI.camera.open ? photoUI.camera.zoom : cam.dist;
      drag = null;
      return;
    }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    stage.classList.add('drag');
  });
  stage.addEventListener('pointermove', function (e) {
    if (game.mode==='survival') { combatPointerMove(e);return; }
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch0) {
      var p = Array.from(pointers.values());
      var pinch = Math.max(1,Math.hypot(p[0].x - p[1].x,p[0].y - p[1].y));
      if (photoUI.camera.open) photoUI.zoom(dist0 * pinch / pinch0);
      else cam.dist = clampDist(dist0 * pinch0 / pinch);
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (photoUI.camera.open) photoUI.drag(dx,dy);
    else {
      cam.orbit -= dx * .008;
      cam.pitch = Math.max(.03,Math.min(1.4,cam.pitch + dy*.006));
    }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  function release(e) {
    if (game.mode==='survival') { releaseCombatPointer(e);return; }
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch0 = 0;
    if (drag && drag.id === e.pointerId) { drag = null; stage.classList.remove('drag'); }
  }
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('wheel',function (e) {
    e.preventDefault();
    if (game.mode==='survival') {
      if (!combatActive() || !e.deltaY) return;
      var now=performance.now();
      if (now-combat.wheelAt<115) return;
      var delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1);
      if (Math.sign(delta)!==Math.sign(combat.wheelDelta)) combat.wheelDelta=0;
      combat.wheelDelta+=delta;
      if (Math.abs(combat.wheelDelta)<32) return;
      var slots=ParkSurvival.slots,index=slots.indexOf(survival.state.weapon);
      selectCombatWeapon(slots[(index+Math.sign(combat.wheelDelta)+slots.length)%slots.length]);
      combat.wheelAt=now;combat.wheelDelta=0;
      return;
    }
    var scale = Math.exp(e.deltaY * .0015);
    if (photoUI.camera.open) photoUI.zoom(photoUI.camera.zoom / scale);
    else cam.dist = clampDist(cam.dist * scale);
  },{passive:false});
  function clampDist(d) { return Math.max(1.8, Math.min(60, d)); }
  new ResizeObserver(place).observe(stage);

  // ------------------------------------------------------------------ UI ---

  function syncUI() {
    $('pix').value = state.pix; $('pixV').textContent = state.pix;
    $('speedMul').value = state.speedMul; $('speedMulV').textContent = '×' + Number(state.speedMul).toFixed(1);
    $('aimSensitivity').value=state.aimSensitivity; $('aimSensitivityV').textContent=state.aimSensitivity+'%';
    $('palette').value = state.palette;
    $('dither').checked = state.dither;
    $('natural').checked = state.natural;
    $('adaptive').checked = state.adaptive;
    $('night').checked = state.night;
    $('grainOn').checked = state.grain;
    $('miniOn').checked = state.mini;
    $('sound').checked = state.sound;
    $('masterVolume').value=state.masterVolume;
    $('masterVolumeV').textContent=state.masterVolume+'%';
    $('environmentVolume').value=state.environmentVolume;
    $('environmentVolumeV').textContent=state.environmentVolume+'%';
    $('grain').classList.toggle('off', !state.grain);
    $('mini').classList.toggle('off', !state.mini);
  }
  function bind(id, key, read) {
    $(id).addEventListener('input', function (e) {
      state[key] = read(e.target);
      if (key === 'pix' || key === 'natural' || key === 'adaptive') { resolution.reset(); place(); }
      if (key === 'sound' || key === 'masterVolume' || key === 'environmentVolume') audio();
      if (key === 'sound' && state.sound && e.isTrusted) parkAudio.unlock().then(audio);
      syncDoomMusic();
      syncUI(); save();
      if (inPark() && key!=='masterVolume' && key!=='environmentVolume') e.target.blur();
    });
  }
  bind('pix', 'pix', function (t) { return Number(t.value); });
  bind('speedMul', 'speedMul', function (t) { return Number(t.value); });
  bind('aimSensitivity','aimSensitivity',function(t){return Number(t.value);});
  bind('palette', 'palette', function (t) { return t.value; });
  bind('dither', 'dither', function (t) { return t.checked; });
  bind('natural', 'natural', function (t) { return t.checked; });
  bind('adaptive', 'adaptive', function (t) { return t.checked; });
  bind('night', 'night', function (t) { return t.checked; });
  bind('grainOn', 'grain', function (t) { return t.checked; });
  bind('miniOn', 'mini', function (t) { return t.checked; });
  bind('sound', 'sound', function (t) { return t.checked; });
  bind('masterVolume','masterVolume',function(t){return Number(t.value);});
  bind('environmentVolume','environmentVolume',function(t){return Number(t.value);});
  $('toggle').addEventListener('click', togglePanel);
  $('menu').addEventListener('click',showMenu);
  $('walk').addEventListener('click',function (event) {
    if (pausedMode) resumeGame(event);
    else startGame('walk');
  });
  $('newGame').addEventListener('click',function () { setStartOptions($('menuStarts').hidden); });
  $('newWalk').addEventListener('click',function () { startGame('walk'); });
  $('outingAction').addEventListener('click', function () { if (game.mode === 'walk') outing.act(); });
  $('outingDockReturn').addEventListener('click',function () {
    if (game.mode === 'walk' && outing.state.mode === 'sail' && outing.state.angling.phase === 'idle') outing.leaveActivity();
  });
  $('outingRoute').addEventListener('click', function (e) {
    e.currentTarget.blur();
    if (game.mode !== 'walk') return;
    if (outing.deliveryStep()) outing.cancelDelivery();
    else if (outing.startRoute()) $('outingPlaces').value = '';
  });
  $('outingChallengeControl').addEventListener('click',function (e) {
    e.currentTarget.blur();
    if (game.mode === 'walk') outing.challengeAction();
  });
  $('outingPlaces').addEventListener('change', function (e) { e.target.blur(); });
  $('play').addEventListener('click', function (e) { e.target.blur(); startGame('play'); });
  $('free').addEventListener('click', function (e) { e.target.blur(); startGame('free'); });
  function setPanelCollapsed(collapsed) {
    $('panel').classList.toggle('hidden',collapsed);
    $('toggle').textContent = collapsed ? '+' : '−';
    $('toggle').setAttribute('aria-expanded',String(!collapsed));
  }

  function togglePanel() { setPanelCollapsed(!$('panel').classList.contains('hidden')); }

  var menuView = 'home', panelWasCollapsed = false;
  var menuPages = {home:'menuHome',settings:'menuSettings',controls:'menuControls'};
  var menuTabs = Array.from(document.querySelectorAll('#card [data-menu-view]'));
  menuTabs.forEach(function (button) {
    button.addEventListener('click',function () { setMenuView(button.dataset.menuView); });
  });
  document.querySelectorAll('#card [data-start-tour]').forEach(function (button) {
    button.addEventListener('click',function () {
      var id = button.dataset.startTour, stop = walkTour(id);
      if (!stop || !outing) return;
      startGame('walk');
      positionWalkTour(stop,id);
    });
  });

  function setMenuView(view,focusTab) {
    var panel = $('panel'), slot = $('settingsSlot');
    if (view === 'settings' && panel.parentElement !== slot) {
      panelWasCollapsed = panel.classList.contains('hidden');
      slot.append(panel);
      setPanelCollapsed(false);
    } else if (view !== 'settings' && panel.parentElement === slot) {
      $('panelHome').append(panel);
      setPanelCollapsed(panelWasCollapsed);
    }
    menuView = view;
    Object.keys(menuPages).forEach(function (key) { $(menuPages[key]).hidden = key !== view; });
    menuTabs.forEach(function (tab) {
      var current = tab.dataset.menuView === view;
      tab.setAttribute('aria-pressed',String(current));
      if (current && focusTab) tab.focus({preventScroll:true});
    });
    $('overlay').scrollTop = 0;
  }

  function setStartOptions(expanded) {
    $('newGame').setAttribute('aria-expanded',String(expanded));
    $('menuStarts').hidden = !expanded;
  }

  function setMenuOpen(open) {
    setMenuView('home');
    if (open) {
      $('newGame').hidden = !pausedMode;
      $('newWalk').hidden = !pausedMode;
      $('menuQuickStart').hidden = game.mode === 'over';
      setStartOptions(!pausedMode);
    }
    $('overlay').classList.toggle('off',!open);
    document.body.classList.toggle('menu-open',open);
    $('gameUI').inert = open;
    stage.inert = open;
    if (open) {
      combat.lockRequest=null;
      if (document.pointerLockElement===stage) document.exitPointerLock();
    }
    drag = null;
    pointers.clear();
    pinch0 = 0;
    stage.classList.remove('drag');
    var target = open ? $(game.mode === 'over' ? 'play' : 'walk') : stage;
    (target.disabled ? menuTabs[0] : target).focus({preventScroll:true});
  }

  function keepMenuFocus(event) {
    var controls = Array.from($('card').querySelectorAll('button:not([disabled]), input, select, a[href]'))
      .filter(function (element) { return element.getClientRects().length; });
    var first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first || !event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  function showMenu() {
    photoUI.close();
    worldUI.hide();
    if (inPark()) pausedMode = game.mode;
    game.mode = 'menu';
    audio();
    syncDoomMusic();
    clearKeys();
    outingUI(false);
    $('card').dataset.state = pausedMode ? 'paused' : 'home';
    $('title').textContent = pausedMode ? 'Пауза' : 'Солнечный остров';
    var activity = outing && outing.state;
    var description = pausedMode === 'walk' ? (activity.chase.active ? 'Догонялки с охранником' :
      activity.mode === 'sail' ? activity.vehicle.name : outingLabels[activity.mode]) :
      pausedMode === 'play' ? 'Молоко для малыша' : pausedMode === 'free' ? 'Свободный заезд' : pausedMode==='survival' ? 'Ночь заражённых' : '';
    $('body').hidden = !description;
    $('body').textContent = description;
    var best = readBest();
    var stats = pausedMode === 'walk' ? activity.money + ' ₽ · улов ' + activity.caught :
      pausedMode === 'play' ? Math.ceil(game.milk) + ' с молока · бутылочек ' + game.found :
      pausedMode==='survival' ? survival.state.score+' очк. · волна '+survival.state.wave :
      !pausedMode && best.found ? 'Рекорд заезда · ' + best.found + ' бут.' : '';
    $('stats').hidden = !stats;
    $('stats').textContent = stats;
    $('walk').textContent = pausedMode === 'walk' ? 'Продолжить прогулку' : pausedMode==='survival' ? 'Продолжить выживание' :
      pausedMode ? 'Продолжить заезд' : 'Гулять пешком';
    $('play').textContent = 'Молоко для малыша';
    setMenuOpen(true);
  }
  syncUI();
  if (matchMedia('(max-width: 640px)').matches) setPanelCollapsed(true);

  // ---------------------------------------------------------------- load ---

  function texture(unit, internal, format, w, h, data, img) {
    var t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (img) gl.texImage2D(gl.TEXTURE_2D, 0, internal, format, gl.UNSIGNED_BYTE, img);
    else gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  async function loadCapturedScan(scan, signal) {
    var response = await fetch(scan.src, {signal:signal});
    if (!response.ok) throw new Error(scan.src + ' ' + response.status);
    var bytes = await SPZ.gunzip(await response.arrayBuffer());
    if (signal.aborted) throw new DOMException('Aborted','AbortError');
    var points = SPZ.parse(bytes, !!F);
    var c = Math.cos(scan.yaw), s = Math.sin(scan.yaw);
    var minX = Infinity, maxX = -Infinity;
    for (var j = 0; j < points.n; j++) {
      var x = points.pos[3*j] - scan.center[0], z = points.pos[3*j+2] - scan.center[1];
      points.pos[3*j] = scan.at[0] + c*x - s*z;
      points.pos[3*j+1] -= scan.ground;
      points.pos[3*j+2] = scan.at[1] + s*x + c*z;
      var extent = 3 * points.size[j];
      minX = Math.min(minX, points.pos[3*j] - extent);
      maxX = Math.max(maxX, points.pos[3*j] + extent);
    }
    var splats = F ? ParkGaussians.upload(gl, points, c, s) : null;
    // In point mode, alpha bytes are reserved for the park's emissive lights.
    for (var i = 3; i < points.col.length; i += 4) points.col[i] = 255;
    var gpu = cloudVAO(points.pos, points.col, points.size);
    window.__stats.scans.find(function (s) { return s.id === scan.id; }).points = gpu.n;
    return { id:scan.id, at:scan.at, n:gpu.n, gpu:gpu, splats:splats, minX:minX, maxX:maxX };
  }

  function releaseCapturedScan(scan) {
    releaseCloud(scan.gpu);
    if (scan.splats) ParkGaussians.release(gl,scan.splats);
  }

  async function boot() {
    statusEl.textContent = 'Загрузка парка…';
    var res = await Promise.all([
      fetch('park/park.json?v=20261020-approach2').then(function (r) { if (!r.ok) throw new Error('park.json ' + r.status); return r.json(); }),
      loadImage('park/ground.png?v=20261020-approach2'),
      loadImage('park/albedo.webp').catch(function () { return loadImage('park/albedo.jpg'); }),
      fetch('park/scans.json').then(function (r) { if (!r.ok) throw new Error('scans.json ' + r.status); return r.json(); }),
      fetch('park/stream-manifest.json?v=20261130-controls').then(function(r) {if(!r.ok) throw new Error('stream manifest '+r.status);return r.json();}),
      loadImage('park/recorded-asphalt.webp').catch(function () { return null; }),
    ]);
    park = res[0];
    var meshEntries=ParkMeshes.entries(park);
    var meshContacts=meshEntries.filter(function(e){
      return ['khutorokAnnex','khutorokTealHut','khutorokVineShed','gardenKiosk','gardenPavilion','khutorok','building','bikeCafe','tutCoffee','ticketOffice','upsideDownHouse','policePost','shoreTicket','veranda','verandaGazebo','transylvania','bumper','carousel','coaster','carCarousel','toyCarousel','weddingCarousel','kiddieCarousel','serviceKiosk','alleyCafe','arcade','rideBooth','administration','planetarium','shoreRoof'].includes(e.kind);
    }).map(function(e){
      var b=bbox(ParkMeshes.modelFootprint(e));
      return [(b[0]+b[2])/2,(b[1]+b[3])/2,Math.max(1,(b[2]-b[0])/2),Math.max(1,(b[3]-b[1])/2)];
    });
    park.scans = res[3].scans;
    // Replace the former guessed fountain and clear generated vegetation at
    // the supplied real scan locations before creating geometry or collisions.
    park.landmarks = park.landmarks.filter(function (lm) { return lm.kind !== 'fountain'; });
    park.labels = park.labels.filter(function (label) { return label[0] !== 'Фонтан'; });
    park.scans.forEach(function (scan) { park.labels.unshift([scan.name, scan.at, 16]); });
    var tutCoffeeEntry=meshEntries.find(function(e){return e.kind==='tutCoffee';});
    park.labels.unshift(['Тут кофе',[tutCoffeeEntry.cx,tutCoffeeEntry.cz],22]);
    var verandaEntry=meshEntries.find(function(e){return e.kind==='veranda';});
    park.labels.unshift(['Веранда',[verandaEntry.cx,verandaEntry.cz],22]);
    var ticketOfficeEntry=meshEntries.find(function(e){return e.kind==='ticketOffice';});
    park.labels.unshift(['Касса',[ticketOfficeEntry.cx,ticketOfficeEntry.cz],18]);
    var transylvaniaEntry=meshEntries.find(function(e){return e.kind==='transylvania';});
    park.labels.unshift(['Hotel Transylvania',[transylvaniaEntry.cx,transylvaniaEntry.cz],18]);
    var upsideDownEntry=meshEntries.find(function(e){return e.kind==='upsideDownHouse';});
    park.labels.unshift(['Дом вверх дном',[upsideDownEntry.cx,upsideDownEntry.cz],18]);
    ['policePost','shoreTicket'].forEach(function(kind){var e=meshEntries.find(function(e){return e.kind===kind;});park.labels.unshift([kind==='policePost'?'Полиция':'Касса',[e.cx,e.cz],16]);});
    var khutorokEntry=meshEntries.find(function(e){return e.kind==='khutorok';});
    if(khutorokEntry)park.labels.unshift(['Хуторок',[khutorokEntry.cx,khutorokEntry.cz],22]);
    var yeseninEntry=meshEntries.find(function(e){return e.kind==='yesenin';});
    if(yeseninEntry)park.labels.unshift(['Сергей Есенин',[yeseninEntry.cx,yeseninEntry.cz],20]);
    var oakSites = park.landmarks.filter(function (lm) { return lm.kind === 'oak'; });
    park.trees = park.trees.filter(function (tree) {
      return !park.scans.some(function (scan) { return Math.hypot(tree[0] - scan.at[0], tree[1] - scan.at[1]) < 9; }) &&
             !oakSites.some(function (oak) { return Math.hypot(tree[0] - oak.at[0], tree[1] - oak.at[1]) < 7.5; }) &&
             !ParkMeshes.verandaClearsTree(tree[0],tree[1])&&!ParkMeshes.centralClearsTree(tree[0],tree[1]);
    }).concat(ParkMeshes.centralTrees);
    var carousel = meshEntries.find(function (entry) { return entry.kind === 'weddingCarousel'; });
    carousel.part = 'base';
    var stageFootprint=meshEntries.find(function(e){return e.kind==='plazaStage';}).pts;
    park.props = park.props.filter(function (prop) {
      return !inside(stageFootprint,prop[1],prop[2]) &&
             !park.scans.some(function (scan) { return inside(scan.footprint, prop[1], prop[2]); });
    });
    var cv = document.createElement('canvas'); cv.width = park.w; cv.height = park.h;
    var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(res[1], 0, 0);
    var rgba = cx.getImageData(0, 0, park.w, park.h).data;
    cats = new Uint8Array(park.w * park.h);
    for (var i = 0; i < cats.length; i++) cats[i] = rgba[i * 4];
    ParkUpsideDownHouse.applyGround(cats,park,upsideDownEntry);
    ParkHouseSurroundings.applyGround(cats,park,meshEntries);
    ParkVeranda.applyGround(cats,park,meshEntries);
    ParkCentralAlley.applyGround(cats,park,meshEntries);
    ParkAvenueJunction.applyGround(cats,park);
    ParkSafariAvenue.applyGround(cats,park);
    ParkAvenuePicnic.applyGround(cats,park);
    ParkKhutorok.applyGround(cats,park);
    ParkYeseninGarden.applyGround(cats,park);
    ParkGardenJunction.applyGround(cats,park);
    ParkKhutorokLane.applyGround(cats,park);
    ParkAvenueTrain.applyGround(cats,park);
    ParkMeshes.applyBridgeGround(cats,park);
    ParkMeshes.suspension.applyGround(cats,park);
    ParkZoo.applyGround(cats,park);
    for(var z=-440;z<=-400;z+=park.mpp)for(var x=-22;x<=43;x+=park.mpp){
      var zone=ParkMeshes.landingZone(x,z);
      if(!zone)continue;
      var ix=Math.floor((x-park.x0)/park.mpp),iz=Math.floor((z-park.z0)/park.mpp);
      if(ix<0||iz<0||ix>=park.w||iz>=park.h)continue;
      var index=iz*park.w+ix;
      if(!SOLID[cats[index]&31])cats[index]=(zone==='bed'?FENCE:ROAD)|IN_PARK;
    }
    [plazaAsphaltFootprint,plazaApproachAsphaltFootprint].forEach(function(footprint){
      var plazaBox=bbox(footprint);
      for (var z=plazaBox[1]; z<=plazaBox[3]; z+=park.mpp) for (var x=plazaBox[0]; x<=plazaBox[2]; x+=park.mpp) {
        if (!inside(footprint,x,z)) continue;
        var ix=Math.floor((x-park.x0)/park.mpp), iz=Math.floor((z-park.z0)/park.mpp);
        if (ix<0 || iz<0 || ix>=park.w || iz>=park.h) continue;
        var index=iz*park.w+ix;
        if (!SOLID[cats[index]&31]) cats[index]=ROAD|IN_PARK;
      }
    });
    var stageBox=bbox(stageFootprint);
    for (var z=stageBox[1]; z<=stageBox[3]; z+=park.mpp) for (var x=stageBox[0]; x<=stageBox[2]; x+=park.mpp) {
      if (!inside(stageFootprint,x,z)) continue;
      var ix=Math.floor((x-park.x0)/park.mpp), iz=Math.floor((z-park.z0)/park.mpp);
      if (ix>=0 && iz>=0 && ix<park.w && iz<park.h) cats[iz*park.w+ix]=BUILDING|IN_PARK;
    }
    ParkScannedLandmarks.applySiteGround(cats,park);
    ParkRinkSite.applyGround(cats,park,park.buildings[2].pts);
    ParkVenues.clearRetiredGround(cats,park,inside);
    ParkAdministration.applyGround(cats,park);
    ParkShoreRoof.applyGround(cats,park);
    ParkEastCourts.applyGround(cats,park);
    ParkPlanetarium.applyGround(cats,park,meshEntries.find(function (e) { return e.kind==='planetarium'; }));
    var pavement = ParkIsland.pavementMap(cats,park);
    groundTex = texture(0, gl.R8, gl.RED, park.w, park.h, pavement.pixels);
    pavementDistanceTex = texture(5, gl.R8, gl.RED, pavement.w, pavement.h, pavement.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.useProgram(G.prog);
    gl.uniform1i(G.uWaterMirror, 8);
    gl.uniform1i(G.uPavementDistance,5);
    gl.uniform4f(G.uPavementFrame,pavement.x0,pavement.z0,pavement.w*park.mpp,pavement.h*park.mpp);
    var contacts = ParkAtmosphere.contactMap(ParkIsland.forestContactFootprints());
    forestContactTex = texture(6, gl.R8, gl.RED, contacts.width, contacts.height, contacts.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.uniform1i(G.uForestContacts,6);
    gl.uniform4f(G.uForestContactFrame,contacts.x0,contacts.z0,contacts.width*contacts.mpp,contacts.height*contacts.mpp);
    meshes=new ParkStreaming.Stream(meshEntries.concat(ParkMeshes.facadeEntries(park,res[4].buildingFinishes),ParkMeshes.forestEntries(park.trees),ParkMeshes.bridgeEntries(park),
      ParkZoo.entries(),ParkIsland.entries(park,cats)),uploadMesh,releaseMesh,6);
    // Fountain collision cells must not obscure the pavement around the scan.
    park.scans.forEach(function (scan) {
      var box = bbox(scan.footprint);
      for (var z = box[1]; z <= box[3]; z += park.mpp) for (var x = box[0]; x <= box[2]; x += park.mpp) {
        if (!inside(scan.footprint, x, z)) continue;
        var ix = Math.floor((x - park.x0) / park.mpp), iz = Math.floor((z - park.z0) / park.mpp);
        if (ix >= 0 && iz >= 0 && ix < park.w && iz < park.h) cats[iz * park.w + ix] = FENCE | IN_PARK;
      }
    });
    ParkAvenuePicnic.applyObstacles(cats,park);
    ParkKhutorok.applyObstacles(cats,park);
    ParkYeseninGarden.applyObstacles(cats,park);
    ParkGardenJunction.applyObstacles(cats,park);
    ParkKhutorokLane.applyObstacles(cats,park);
    // These narrow obstacles block movement without replacing the surface below them.
    ParkScannedLandmarks.applyGround(cats,park);
    albedoTex = texture(1, gl.RGB8, gl.RGB, 0, 0, null, res[2]);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    asphaltDetailTex = texture(3, gl.RGB8, gl.RGB, 1, 1, new Uint8Array([128,128,128]), res[5]);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    var soil=ParkAtmosphere.earthDetail();
    earthDetailTex=texture(4,gl.RG8,gl.RG,soil.width,soil.height,soil.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    var shade=ParkAtmosphere.sceneShadeMap(park,park.trees.concat(oakSites.map(function(o){return [o.at[0],o.at[1],22,9];})),
      ParkMeshes.shadowCasters(park,meshEntries),meshContacts);
    shadowTex=texture(2,gl.RGB8,gl.RGB,shade.width,shade.height,shade.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    var leaves=ParkAtmosphere.foliageMask();
    foliageTex=texture(7,gl.RG8,gl.RG,leaves.width,leaves.height,leaves.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    ticketAtlasTex=texture(9,gl.RGBA8,gl.RGBA,0,0,null,ParkTicketOffice.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    rideAtlasTex=texture(10,gl.RGBA8,gl.RGBA,0,0,null,ParkTransylvania.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    shoreAtlasTex=texture(11,gl.RGBA8,gl.RGBA,0,0,null,ParkHouseSurroundings.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    verandaAtlasTex=texture(12,gl.RGBA8,gl.RGBA,0,0,null,ParkVeranda.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    planetariumAtlasTex=texture(13,gl.RGBA8,gl.RGBA,0,0,null,ParkPlanetarium.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(G.prog);
    gl.uniform1i(G.uGround,0);gl.uniform1i(G.uAlbedo,1);gl.uniform1i(G.uShadow,2);
    gl.uniform1i(G.uAsphaltDetail,3);gl.uniform1i(G.uEarthDetail,4);
    gl.uniform1i(G.uPavementDistance,5);gl.uniform1i(G.uForestContacts,6);gl.uniform1i(G.uWaterMirror,8);
    gl.uniform1i(G.uSunShadow,15);
    gl.uniform2f(G.uGroundSize,park.w,park.h);
    gl.useProgram(P.prog);
    gl.uniform1i(P.uFoliage,7);
    gl.useProgram(M.prog);
    gl.uniform1i(M.uTicketAtlas,9);gl.uniform1i(M.uRideAtlas,10);
    gl.uniform1i(M.uShoreAtlas,11);gl.uniform1i(M.uVerandaAtlas,12);
    gl.uniform1i(M.uPlanetariumAtlas,13);
    gl.uniform1i(M.uCanopyShade,2);
    gl.uniform1i(M.uSunShadow,15);
    gl.uniform4f(M.uShadeFrame,park.x0,park.z0,park.w*park.mpp,park.h*park.mpp);
    sunShadowTarget();
    rgba=null; cv.width=cv.height=1; res[1]=res[2]=null;

    var X0 = park.x0, Z0 = park.z0, X1 = park.x0 + park.w * park.mpp, Z1 = park.z0 + park.h * park.mpp;
    groundVAO = gl.createVertexArray();
    gl.bindVertexArray(groundVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    var eastWater = X1 + 157;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([X0, Z0, eastWater, Z0, eastWater, Z1, X0, Z0, eastWater, Z1, X0, Z1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    var slope=ParkMeshes.terrainSpec,strip=[],segments=64,lanes=24;
    function rampPoint(s,l){return [slope.anchor[0]+slope.direction[0]*s+slope.direction[1]*l,
      slope.anchor[1]+slope.direction[1]*s-slope.direction[0]*l];}
    for(var si=0;si<segments;si++)for(var li=0;li<lanes;li++){
      var s0=slope.cityS+(slope.parkS-slope.cityS)*si/segments;
      var s1=slope.cityS+(slope.parkS-slope.cityS)*(si+1)/segments;
      var l0=-23+46*li/lanes,l1=-23+46*(li+1)/lanes;
      var a=rampPoint(s0,l0),b=rampPoint(s1,l0),c=rampPoint(s1,l1),d=rampPoint(s0,l1);
      strip.push(...a,...b,...c,...a,...c,...d);
    }
    rampVertexCount=strip.length/2;
    rampVAO=gl.createVertexArray();
    gl.bindVertexArray(rampVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(strip),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.bindVertexArray(null);

    statusEl.textContent = 'Загрузка ближайших участков…';
    await new Promise(function (r) { setTimeout(r, 0); });
    var r = rng(5);
    world = new ParkStreaming.Stream(res[4].chunks, async function(entry,signal) {
      var c=await loadPackedCloud(entry,signal);
      var gpu=cloudVAO(c.pos,c.col,c.size);gpu.cx=entry.cx;gpu.cz=entry.cz;return gpu;
    }, releaseCloud, 6);
    var tour=new URLSearchParams(location.search).get('tour');
    var islandStop=walkTour(tour);
    var walkerStart=[ParkOuting.start.x,ParkOuting.start.z];
    var initial=tour==='fountains' ? park.scans[1].at
      : tour==='walk' || tour==='route' ? walkerStart : islandStop || park.start;
    window.__stats.scans=park.scans.map(function (scan) { return {id:scan.id,at:scan.at,points:0}; });
    scanStream=new ParkStreaming.Stream(park.scans.map(function (scan) {
      return Object.assign({cx:scan.at[0],cz:scan.at[1]},scan);
    }),loadCapturedScan,releaseCapturedScan,4);
    var warmRadius = tour === 'fountains' ? 140 : 96;
    var waitScans = tour === 'fountains';
    if (waitScans) scanStream.update(initial[0],initial[1],scanRadius);
    var warmStart=performance.now();
    while(true) {
      world.update(initial[0],initial[1],warmRadius);
      if(world.failed.size) throw new Error('Не загрузился участок парка. Обновите страницу.');
      var waited=performance.now()-warmStart;
      if(!world.pending.size && (!waitScans || !scanStream.pending.size || waited>10000)) break;
      if(waited>45000) throw new Error('Медленная загрузка парка. Обновите страницу.');
      await new Promise(function(resolve) {setTimeout(resolve,16);});
    }
    world.update(initial[0],initial[1],220);
    park.landmarks.forEach(function (lm) {
      if (lm.kind === 'wheel') ferris = buildWheel(lm, r);
      if (lm.kind === 'fountain') jets = buildFountainJets(lm, r);
    });
    bottleGPU = buildBottle();
    buildMallards();
    indexTrunks(park.trees.concat(oakSites.map(function (oak) { return [oak.at[0], oak.at[1], 22, 9]; })));
    buildMap();
    window.__stats.worldPoints = res[4].worldPoints;

    statusEl.textContent = 'Подготовка коляски…';
    var strollerQuery=new URLSearchParams(location.search),customSource=strollerQuery.get('src'),s;
    if(customSource || strollerQuery.get('stroller')==='scan') {
      if(customSource){
      var spz=await fetch(customSource);
      if(!spz.ok) throw new Error('Stroller '+spz.status);
      s=extractStroller(SPZ.parse(await SPZ.gunzip(await spz.arrayBuffer())));
      }else s=await loadPackedCloud(res[4].stroller);
      stroller = prepareStroller(s, !customSource);
      window.__stats.stroller = { representation:'scan',scanPoints: s.size.length, bodyPoints: stroller.gpu.n,
      wheelPoints: stroller.wheels.reduce(function (n, wheel) { return n + wheel.gpu.n * 2; }, 0),
      facePointsRemoved: stroller.removedFace,
      length: +s.length.toFixed(2), width: +s.width.toFixed(2) };
    }else{
      var pram=ParkStroller.build(ParkMeshes.Geometry),spec=ParkStroller.spec;
      stroller={solid:true,body:uploadMeshData(pram.body),frontFork:uploadMeshData(pram.frontFork),wheels:spec.wheels.map(function(w,i){return Object.assign({},w,{gpu:uploadMeshData(i?pram.rearWheel:pram.frontWheel)});}),length:spec.length,width:spec.width};
      stroller.triangles=(pram.body.n+pram.frontFork.n*2+pram.frontWheel.n*2+pram.rearWheel.n*2)/3;
      window.__stats.stroller={representation:'mesh',scanPoints:0,bodyPoints:0,wheelPoints:0,triangles:stroller.triangles,bodyTriangles:pram.body.n/3,bytes:Object.values(pram).reduce(function(n,p){return n+p.data.byteLength;},0),length:spec.length,width:spec.width};
    }
    window.__stroller=stroller;
    var trainParts=ParkAvenueTrain.build(ParkMeshes.Geometry);
    trainMeshes={};Object.keys(trainParts).forEach(function(k){trainMeshes[k]=uploadMeshData(trainParts[k]);trainMeshBytes+=trainParts[k].data.byteLength;});
    avenueTrain=ParkAvenueTrain.make();window.__train=avenueTrain;
    var terrace=ParkAvenueGardens.world(1.4,2.62);
    var terraceSeat={x:terrace[0],z:terrace[1],y:.62,heading:ParkAvenueGardens.cafe.angle};
    venues=ParkVenues.catalog(park,meshEntries,ferris,{blocked:blockedCircle,surface:catAt,terraceSeat:terraceSeat});
    islandStop=walkTour(tour);
    var waterfront=[3,10,17,25].map(function (along) {
      var at=ParkOuting.local(ParkOuting.dock,0,-along);
      return [at.x,at.z];
    });
    visitors=ParkVenues.makeVisitors([
      [[14,-397],[16.5,-380],[19.5,-366]],ParkCentralAlley.axis,ParkCentralAlley.westPath,
      ParkAvenueJunction.avenue,[[40,-198],[50,-194],[60,-189],[65,-159],[70,-139]],
      [[30,-83],[60,-81],[81,-82],[110,-84],[139,-88]],[[105,144],[113,171],[116,188],[118,224]],waterfront
    ],blockedCircle);
    function visitorNearby(x,z) {
      for (var visitor of visitors) {
        if (Math.abs(visitor.x-x)>visitor.length+1.35 || Math.abs(visitor.z-z)>visitor.length+1.35) continue;
        var pose=ParkVenues.visitorPose(visitor,visitorTime);
        if (Math.hypot(x-pose.x,z-pose.z)>1.35) continue;
        return pose.x>180 ? 'Рыбаки обычно собираются у дальнего буйка.' : pose.z<-300
          ? 'За каруселями по аллее будет «Тропиканка», чуть дальше тир.'
          : 'На мини-карте розовыми отмечены аттракционы, золотыми кафе.';
      }
      return null;
    }
    survival=ParkSurvival.create({blocked:blockedCircle,occludes:combatOccluded,height:ParkMeshes.terrainHeight,
      surface:catAt,best:readSurvivalBest(),saveBest:saveSurvivalBest,signal:sfx});
    var islandNames = {
      'east-bank': 'Восточный берег', erik: 'Казачий ерик', forest: 'Лесная развилка',
      south: 'Южная петля', kuren: 'Ворота у Куреня'
    };
    var islandPlaces = Object.entries(ParkIsland.tours).map(function ([id,at]) {
      return { id:id, name:islandNames[id], color:'#a8dca1', x:at[0], z:at[1] };
    });
    [['planetarium', 'Планетарий', ParkPlanetarium.tour], ['administration', 'Администрация', ParkAdministration.tour],
      ['rink', 'Бывший каток', ParkRinkSite.tour], ['courts', 'Спортплощадки', ParkEastCourts.tour]].forEach(function ([id,name,at]) {
        islandPlaces.push({id:id, name:name, color:'#a8dca1', x:at[0], z:at[1]});
    });
    outing = ParkOuting.create(car, avenueTrain, carousel, {
      blocked: blockedCircle, height: ParkMeshes.terrainHeight, surface: catAt, water:openWater, changed: outingChanged,
      places: islandPlaces, fountain: park.scans[1].at, raceBest: readRaceBest(), saveRaceBest: saveRaceBest,
      playSound:sfx, step:footContact,
      venues:venues,nearVisitor:visitorNearby
    });
    var newModels = ParkOutingMeshes.models(ParkMeshes.Geometry,trainParts.wheel);
    outingGPU = Object.fromEntries(Object.entries(newModels).map(function (entry) { return [entry[0], uploadMeshData(entry[1])]; }));
    var orbitRide=venues.rides.find(function(ride){return ride.model==='orbiter';});
    if(orbitRide){
      var rotorMesh=new ParkMeshes.Geometry(),postMesh=new ParkMeshes.Geometry();
      ParkVenues.orbitRotor(rotorMesh,orbitRide);
      postMesh.box(0,0,0,.40,1,.53,[.53,.58,.55],2);
      orbiter={ride:orbitRide,mesh:uploadMeshData({data:new Float32Array(rotorMesh.data),n:rotorMesh.data.length/10}),
        post:uploadMeshData({data:new Float32Array(postMesh.data),n:postMesh.data.length/10})};
    }
    carouselGPU = uploadMeshData(ParkMeshes.build({ cx: 0, cz: 0, kind: 'weddingCarousel', part: 'rotor' }));
    horizonGPU = uploadMeshData(ParkMeshes.build({ cx: 624, cz: -126, kind: 'outingHorizon' }));
    var venueOptions=document.createElement('optgroup');
    venueOptions.label='Аттракционы и кафе';
    outing.destinations().forEach(function (target) {
      var option=new Option(target.name,target.id);
      if (target.venue) venueOptions.append(option);
      else $('outingPlaces').add(option);
    });
    $('outingPlaces').append(venueOptions);
    if (new URLSearchParams(location.search).get('outingtest') === '1') {
      window.__outing = outing;
      window.__photoUI = photoUI;
      window.__venues = venues;
      window.__visitors = visitors;
      window.__survival = survival;
      window.__combatAim = combatAim;
      window.__parkAudio = parkAudio;
    }

    buildPigeons();
    buildDogs();
    buildZoo();
    buildGulls();
    buildForestBirds();
    buildSmallWildlife();
    buildDoomGuns();
    respawn();
    place();
    statusEl.style.display = 'none';
    canvas.style.opacity = '1';
    document.querySelectorAll('#card [data-game-start]').forEach(function (button) { button.disabled = false; });
    showMenu();
    if (tour === 'fountains') visitScans(true);
    if (tour === 'walk' || tour === 'route' || islandStop) startGame('walk');
    if (tour === 'route') outing.startRoute();
    positionWalkTour(islandStop,tour);
    if (benchmark || streamTest) startGame('free');
    if(tour==='details') visitDetails();
    var preview=new URLSearchParams(location.search).get('preview');
    if(preview==='khutorok-toilet'){
      startGame('free');car.x=ParkKhutorokToilet.station[0];car.z=ParkKhutorokToilet.station[1];car.v=0;
      var toiletView=new URLSearchParams(location.search).get('view');car.heading=Object.hasOwn(ParkKhutorokToilet.views,toiletView)?ParkKhutorokToilet.views[toiletView]:ParkKhutorokToilet.views.east;
      if(toiletView==='entrance'){car.x=ParkKhutorokToilet.entranceStation[0];car.z=ParkKhutorokToilet.entranceStation[1];car.heading=ParkKhutorokToilet.entranceHeading;}
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.8;cam.top=false;
      if(toiletView==='west'||toiletView==='southwest'){
        // Keep the rear-facing preview camera in front of the toilet wall.
        car.x+=Math.sin(car.heading)*cam.dist*Math.cos(cam.pitch);car.z-=Math.cos(car.heading)*cam.dist*Math.cos(cam.pitch);
      }
    }else if(preview==='khutorok-lane'){
      startGame('free');car.x=ParkKhutorokLane.station[0];car.z=ParkKhutorokLane.station[1];car.v=0;
      var laneView=new URLSearchParams(location.search).get('view');car.heading=Object.hasOwn(ParkKhutorokLane.views,laneView)?ParkKhutorokLane.views[laneView]:ParkKhutorokLane.views.north;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.8;cam.top=false;
    }else if(preview==='garden-junction'){
      startGame('free');car.x=ParkGardenJunction.station[0];car.z=ParkGardenJunction.station[1];car.v=0;
      var gardenView=new URLSearchParams(location.search).get('view');car.heading=Object.hasOwn(ParkGardenJunction.views,gardenView)?ParkGardenJunction.views[gardenView]:Math.PI;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.8;cam.top=false;
    }else if(preview==='yesenin-garden'){
      startGame('free');car.x=115.7;car.z=-222.4;car.heading=.37;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.8;cam.top=false;
    }else if(preview==='khutorok-crossroads'){
      startGame('free');car.x=126.5;car.z=-255.2;car.heading=-2.80;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.8;cam.top=false;
    }else if(preview==='khutorok'){
      startGame('free');var portrait=canvas.width<canvas.height;car.x=portrait?125.7:112.2;car.z=portrait?-250.4:-246.52;car.heading=portrait?1.99:1.30;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.7;cam.top=false;
    }else if(preview==='yesenin-alley'){
      startGame('free');car.x=94;car.z=-244.4;car.heading=-.95;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.5;cam.top=false;
    }else if(preview==='picnic-avenue'){
      startGame('free');car.x=63.5;car.z=-173.2;car.heading=1.60;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.5;cam.top=false;
    }else if(preview==='yesenin'&&yeseninEntry){
      startGame('free');car.x=yeseninEntry.cx-Math.sin(yeseninEntry.yaw)*4.5;car.z=yeseninEntry.cz+Math.cos(yeseninEntry.yaw)*4.5;car.heading=yeseninEntry.yaw;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?6:4;cam.top=false;
    }else if(preview==='plaza-barriers'){
      startGame('free');car.x=32.2;car.z=-397.4;car.heading=Math.PI;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.15;cam.dist=canvas.width<canvas.height?4:3;cam.top=false;
    }else if(preview==='stroller'){
      startGame('free');car.x=10;car.z=-390;car.heading=0;car.v=0;
      cam.yaw=car.heading;cam.orbit=-.65;cam.pitch=.18;cam.dist=canvas.width<canvas.height?3:2.1;cam.top=false;
    }else if(preview==='food-court'){
      startGame('free');car.x=60;car.z=-189;car.heading=1.45;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?4.5:3.5;cam.top=false;
    }else if(preview==='safari-avenue'){
      startGame('free');car.x=57.5;car.z=-199;car.heading=1.45;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?4.5:3.5;cam.top=false;
    }else if(preview==='avenue-junction'){
      startGame('free');car.x=47.2;car.z=-247.5;car.heading=2.94;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.12;cam.dist=canvas.width<canvas.height?5:4.5;cam.top=false;
    }else if(preview==='avenue-train'){
      startGame('free');car.x=40.7;car.z=-280;car.heading=2.75;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.12;cam.dist=canvas.width<canvas.height?5:4.5;cam.top=false;
    }else if(preview==='tropikanka'){
      startGame('free');car.x=39.2;car.z=-281.2;car.heading=1.35;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?3.8:3.3;cam.top=false;
    }else if(preview==='main-avenue'){
      startGame('free');car.x=34;car.z=-305;car.heading=2.94;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.12;cam.dist=canvas.width<canvas.height?5:4.5;cam.top=false;
    }else if(preview==='central-west'){
      startGame('free');car.x=26;car.z=-334;car.heading=4.25;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.13;cam.dist=canvas.width<canvas.height?4.5:5;cam.top=false;
    }else if(preview==='central-alley'){
      startGame('free');car.x=26;car.z=-334;car.heading=-.20;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.13;cam.dist=canvas.width<canvas.height?10:5;cam.top=false;
    }else if(preview==='zoo'){
      visitZoo();
    }else if(preview==='suspension-bridge'){
      visitSuspensionBridge();
    }else if(preview==='bridge'){
      startGame('free');car.x=8.5;car.z=-430;car.heading=-.205;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.18;cam.dist=canvas.width<canvas.height?10:6;cam.top=false;
    }else if(preview==='veranda'){
      var portrait=canvas.width<canvas.height;
      startGame('free');car.x=portrait?43:49;car.z=portrait?-396:-393;car.heading=portrait?.78:.30;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=portrait?.045:.025;cam.dist=portrait?24:8;cam.top=false;
    }else if(preview==='upside-down-house'){
      startGame('free');car.x=-47;car.z=-375;car.heading=-.02;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.03;cam.dist=canvas.width<canvas.height?14:6;cam.top=false;
    }else if(preview==='transylvania'){
      startGame('free');car.x=-19.5;car.z=-315.0;car.heading=.94;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.03;cam.dist=canvas.width<canvas.height?11:6;cam.top=false;
    }else if(preview==='ticket-office'){
      startGame('free');car.x=-27.95;car.z=-306.5;car.heading=-.164;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.10;cam.dist=5;cam.top=false;
    }else if(preview==='cafe'){
      // Stable view from the plaza for checking the bridge-facing cafe frontage.
      startGame('free');car.x=42;car.z=-389;car.heading=1.6;car.v=0;
      cam.yaw=1.6;cam.orbit=0;cam.pitch=.19;cam.dist=3.6;cam.top=false;
    }else if(preview==='entrance'||preview==='tut-coffee'){
      // Views along the bridge descent and toward the cafe's west-facing entrance.
      startGame('free');car.x=preview==='entrance'?7:14;car.z=preview==='entrance'?-434:-406;
      car.heading=preview==='entrance'?2.94:1.55;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.18;cam.dist=preview==='entrance'?4:3.7;cam.top=false;
    }
    if (calibrationMode) {
      var query=new URLSearchParams(location.search);
      var referenceX=Number(query.get('x')),referenceZ=Number(query.get('z'));
      var referenceHeading=Number(query.get('heading'));
      if (query.has('x')&&query.has('z')&&query.has('heading')&&
          Number.isFinite(referenceX)&&Number.isFinite(referenceZ)&&Number.isFinite(referenceHeading)) {
        startGame('free');car.x=referenceX;car.z=referenceZ;car.heading=referenceHeading;car.v=0;
        window.__calibrationCamera={x:referenceX,z:referenceZ,heading:referenceHeading,y:1.65,pitch:0};
      }
      document.body.classList.add('calibration');
    }
    requestAnimationFrame(frame);
  }
  boot().catch(function (err) { statusEl.textContent = 'Ошибка: ' + err.message; console.error(err); });

  function visitScans(onFoot) {
    if (!stroller || !park.scans.length) return;
    var target = park.scans[1] || park.scans[0], found = false;
    var walk = onFoot === true || game.mode === 'walk';
    for (var radius = 7; radius <= 22 && !found; radius += 2) for (var a = 0; a < Math.PI * 2; a += Math.PI / 18) {
      var x = target.at[0] + Math.cos(a) * radius, z = target.at[1] + Math.sin(a) * radius;
      var heading = Math.atan2(target.at[0] - x, -(target.at[1] - z));
      if ([PATH, PLAZA, ROAD].indexOf(catAt(x, z)) < 0) continue;
      if (walk ? outing.walkBlocked(x, z) : blockedAt(x, z, heading)) continue;
      if (game.mode === 'walk') {
        if (!outing.leaveActivity()) return;
      } else startGame(walk ? 'walk' : 'free');
      car.x = x; car.z = z; car.heading = heading; car.v = 0;
      cam.yaw = heading; cam.orbit = 0; cam.dist = walk ? 6.5 : 8; cam.pitch = 0.28; cam.top = false; found = true; break;
    }
    if (!found) throw new Error('Нет свободного подхода к фонтанам');
  }
  var detailStop=0;
  function visitSuspensionBridge(){
    if(!park||!stroller)return;
    Object.keys(keys).forEach(function(k){keys[k]=false;});
    startGame('free');var f=ParkMeshes.suspension,p=f.at(-6,0,0);
    car.x=p[0];car.z=p[2];car.heading=Math.atan2(f.dx,-f.dz);car.v=0;car.steer=0;
    cam.yaw=car.heading;cam.orbit=0;cam.pitch=.14;cam.dist=4;cam.top=false;
  }
  function visitZoo(){
    if(!park||!stroller)return;
    Object.keys(keys).forEach(function(k){keys[k]=false;});
    startGame('free');car.x=ParkZoo.start.x;car.z=ParkZoo.start.z;car.heading=ParkZoo.start.heading;car.v=0;car.steer=0;
    cam.yaw=car.heading;cam.orbit=0;cam.pitch=.10;cam.dist=5;cam.top=false;
  }
  $('visitZoo').addEventListener('click',visitZoo);
  $('visitBridge').addEventListener('click',visitSuspensionBridge);
  function visitDetails(){
    var stops=[[53,-414,22,-Math.PI/2],[-44,-285,24,0],[-155,-258,32,0],[45,-327,15,Math.PI/2]],target=stops[detailStop++%stops.length];
    for(var ring=0;ring<12;ring+=2)for(var a=target[3];a<target[3]+Math.PI*2;a+=Math.PI/24){
      var x=target[0]+Math.sin(a)*(target[2]+ring),z=target[1]-Math.cos(a)*(target[2]+ring),heading=Math.atan2(target[0]-x,-(target[1]-z));
      if([PATH,PLAZA,ROAD].indexOf(catAt(x,z))===-1||blockedAt(x,z,heading))continue;
      startGame('free');car.x=x;car.z=z;car.heading=heading;car.v=0;
      cam.yaw=heading;cam.orbit=0;cam.dist=7;cam.pitch=.15;cam.top=false;return;
    }
  }
  $('visitDetails').addEventListener('click',visitDetails);
  $('visitScans').addEventListener('click', visitScans);

  // test hooks: drive and play without a keyboard
  window.__setKeys = function (k) { Object.keys(keys).forEach(function (x) { keys[x] = false; }); Object.assign(keys, k); };
  window.__cam = cam; window.__car = car; window.__game = game; window.__start = startGame;
  window.__visitScans = visitScans;
  window.__mallards = function () { return mallards; };
  window.__pigeons = function () { return pigeons; };
  window.__forestBirds = function () { return forestBirds; };
  window.__smallWildlife = function () { return smallWildlife; };
  window.__doom = function () { return { active: doomMode, music: doomMusic, horde: doomHorde, corpses: doomCorpses, kills: doomKills }; };
  window.__gulls = function () { return gulls; };
  window.__zoo=function(){return zoo;};
  window.__dogs = function () { return dogs; };
})();
