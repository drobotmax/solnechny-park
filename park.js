// "Молоко для малыша": a solid pram inspired by Карасунский.spz rolling
// through Солнечный остров (Krasnodar), collecting milk bottles.
//
// Same pipeline as the viewer: plain WebGL2 into a low-res buffer scaled up
// with image-rendering: pixelated, one colour stage (palettes, dithering)
// shared by everything. The ground samples two maps built by
// tools/gen_park.py at 0.4 m per cell: surface categories from OpenStreetMap
// plus tree cover classified from satellite imagery (ground.png) and the
// satellite colour itself (albedo.jpg). A separate lowered water plane has
// sloped banks. Static point clouds and packed triangle sectors are baked
// from park/park.json; repeated moving parts use GPU instancing.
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
  var SPREAD = { pico8: 0.18, gameboy: 0.3, cga: 0.45, mono: 0.6 };
  var DEFAULTS = { pix: 1, adaptive: true, speedMul: 1, palette: 'source', accent: '#e4342a', dither: false, natural: true, night: false, weather: 'clear', grain: false, mini: true, sound: true, masterVolume:82, environmentVolume:72, aimSensitivity:100 };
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
    'uniform vec3 uEye, uBg, uSunDirection;\n' +
    'uniform vec4 uEvening;\n' +
    'uniform vec2 uWeather;\n' +
    'uniform float uFocal, uFogNear, uFogFar, uMaxPt, uLight, uTime, uAnim, uNatural, uRound, uDay;\n' +
    'flat out vec3 vCol, vFogCol;\n' +
    'flat out vec2 vRot;\n' +
    'flat out float vFog, vOrganic, vPointSize, vPhase;\n' + ParkCity.parkCutGLSL +
    'void main() {\n' +
    '  vec3 p = aPos;\n' +
    '  vOrganic = aCol.a > 0.9 && aCol.a < 0.98 ? 1.0 : 0.0;\n' +
    '  float seed = fract(sin(dot(aPos.xz,vec2(12.9898,78.233)))*43758.5453);\n' +
    '  float a = seed * 6.2831853;\n' +
    '  vRot = vec2(cos(a), sin(a));\n' +
    '  vPhase = seed * 30.0;\n' +
    '  if (vOrganic > 0.5 && uNatural > 0.5) {\n' +
    '    float gust = 1.0 + uWeather.x * 1.45;\n' +
    '    float wind = (sin(uTime * 1.25 + aPos.y * .65 + aPos.x * .24) + .35 * sin(uTime * 2.6 + aPos.z * .42)) * .045 * gust;\n' +
    '    p.xz += vec2(wind, wind * .65) * smoothstep(2.4, 14., aPos.y);\n' +
    '  }\n' +
    '  if (uAnim > 0.5) {\n' +
    '    float ph = fract(aPos.y + uTime * 0.55), reach = length(aPos.xz);\n' +
    '    p = vec3(aPos.x * ph, 0.6 + (5.5 - reach) * 4.0 * ph * (1.0 - ph), aPos.z * ph);\n' +
    '  }\n' +
    '  vec4 world = (uInstanced ? aInstance : uModel) * vec4(p, 1.0);\n' +
    '  vec4 v = uView * world;\n' +
    '  gl_Position = insideRect(aPos.xz,uParkCut) ? vec4(2.,2.,2.,1.) : uProj * v;\n' +
    '  gl_PointSize = clamp(2.0 * aSize * uDensity * uFocal / max(-v.z, 1e-3) * mix(1., 1.18, uNatural * max(vOrganic,uRound)), 1.0, uMaxPt);\n' +
    '  vPointSize = gl_PointSize;\n' +
    '  float em = aCol.a < 0.75 ? 1.0 : 0.0;\n' +
    '  vCol = aCol.rgb * mix(uLight, 1.15, em);\n' +
    '  float dist = -v.z;\n' +
    '  float fogT = uNatural > 0.5 ? clamp((dist - uFogNear * 0.45) / max(uFogFar - uFogNear * 0.45, 1.0), 0.0, 1.0) : smoothstep(uFogNear, uFogFar, dist);\n' +
    '  float fogCurve = uNatural > 0.5 ? clamp((fogT * fogT * (3.0 - 2.0 * fogT)) * 0.84 + fogT * fogT * 0.16, 0.0, 1.0) : fogT;\n' +
    '  vFog = fogCurve * (1.0 - 0.6 * em);\n' +
    '  vec3 ray = normalize(world.xyz - uEye);\n' +
    '  float el = max(ray.y, 0.);\n' +
    '  vec3 dayHor = mix(vec3(.76,.83,.89), vec3(.48,.66,.84), smoothstep(0., .28, el));\n' +
    '  vec3 eveHor = mix(vec3(.82,.56,.44), vec3(.24,.30,.48), smoothstep(0., .28, el));\n' +
    '  vec3 duskHor = mix(vec3(.07,.10,.18), vec3(.04,.07,.14), smoothstep(0., .28, el));\n' +
    '  vec3 horizon = mix(mix(dayHor, eveHor, uEvening.x), duskHor, uEvening.y);\n' +
    '  float sun = max(dot(ray, uSunDirection), 0.);\n' +
    '  horizon += mix(vec3(1.,.87,.62), vec3(1.,.52,.22), uEvening.x) * (.12 * pow(sun, 5.) + .14 * pow(sun, 24.)) * (1. - uEvening.y * .65);\n' +
    '  vFogCol = mix(uBg, horizon, uDay);\n' +
    '}\n';
  var PTS_FS = '#version 300 es\n' +
    'precision highp float;\n' +
    'flat in vec3 vCol, vFogCol;\n' +
    'flat in vec2 vRot;\n' +
    'flat in float vFog, vOrganic, vPointSize, vPhase;\n' +
    'uniform float uRound;\n' +
    'uniform vec2 uWeather;\n' +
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
    '      float direct=max(0.,dot(n,uPointSun));\n' +
    '      float through=smoothstep(.10,.85,-uPointSun.z)*pow(1.-n.z,2.)*uDay;\n' +
    '      if (vPointSize > 3.0) {\n' +
    '        float angle = atan(q.y,q.x);\n' +
    '        float outline = r * (1. + .13 * sin(angle * 7. + vPhase));\n' +
    '        coverage *= 1. - smoothstep(.78,1.,outline);\n' +
    '        vec2 uv = vec2(vRot.x * q.x - vRot.y * q.y, vRot.y * q.x + vRot.x * q.y) * .5 + .5;\n' +
    '        vec2 leaf = texture(uFoliage, uv).rg;\n' +
    '        float leafMix = smoothstep(3.,14.,vPointSize);\n' +
    '        coverage *= mix(1.,leaf.r,leafMix);\n' +
    '        c *= (.94 + .16*direct) * mix(1.,.74 + leaf.g*.4,leafMix);\n' +
    '      } else {\n' +
    '        c *= (.94 + .16*direct);\n' +
    '      }\n' +
    '      c *= mix(vec3(1.),vec3(1.15,1.08,.95),direct*uDay);\n' +
    '      c += vec3(.12,.09,.028)*through;\n' +
    '      c *= mix(1., .84, uWeather.x * .45);\n' +
    '    }\n' +
    '    if (coverage < .05) discard;\n' +
    '  }\n' +
    '  o = vec4(colorizeFog(c, vFog, vFogCol), coverage);\n' +
    '}\n';

  var GROUND_VS = '#version 300 es\n' +
    'layout(location = 0) in vec2 aXZ;\n' +
    'layout(location = 1) in float aY;\n' +
    'layout(location = 2) in float aBank;\n' +
    'uniform mat4 uView, uProj;\n' +
    'uniform vec4 uRampFrame, uRampShape;\n' +
    'uniform int uRampPass;\n' +
    'out vec2 vXZ;\n' +
    'out float vDist;\n' +
    'out float vRampHeight;\n' +
    'out float vHeight;\n' +
    'out float vBank;\n' +
    'float ease(float t){t=clamp(t,0.,1.);return t*t*(3.-2.*t);}\n' +
    'void main() {\n' +
    '  float height=aY;\n' +
    '  if(uRampPass!=0){\n' +
    '    vec2 delta=aXZ-uRampFrame.xy;\n' +
    '    float s=dot(delta,uRampFrame.zw),l=abs(delta.x*uRampFrame.w-delta.y*uRampFrame.z);\n' +
    '    float widening=ease((s+8.)/10.),core=7.5+8.5*widening,outer=9.5+12.5*widening;\n' +
    '    height+=uRampShape.z*min(ease((s-uRampShape.x)/14.),1.-ease(s/uRampShape.y))*(1.-ease((l-core)/(outer-core)));\n' +
    '  }\n' +
    '  if(uRampPass==2)height=aY>0.?height-aY+.025:-.52;\n' +
    '  vec4 v = uView * vec4(aXZ.x, height+(uRampPass==1?.012:0.), aXZ.y, 1.0);\n' +
    '  gl_Position = uProj * v;\n' +
    '  vXZ = aXZ; vDist = -v.z; vRampHeight=height; vHeight=height; vBank=aBank;\n' +
    '}\n';
  var surfaceFixtures = [], curbFixtures = [];
  var GROUND_FS = `#version 300 es
    precision highp float;
    precision highp int;
    in vec2 vXZ;
    in float vDist;
    in float vRampHeight,vHeight,vBank;
    uniform int uRampPass,uWaterPass;
    uniform sampler2D uGround,uAlbedo,uShadow,uAsphaltDetail,uEarthDetail,uPavementDistance,uForestContacts;
    uniform sampler2D uWaterMirror,uWoodlandFloor,uShoreMask,uEveningShade,uCurbField,uBeachField;
    uniform vec2 uScenePixel;
    uniform float uMirrorStrength;
    uniform vec4 uWakeRegion,uWakeSamples[${ParkWake.capacity}];
    uniform vec3 uEye;
    uniform vec4 uStroller;
    uniform vec2 uVisitorContacts[6];
    uniform int uVisitorContactCount;
    uniform vec4 uTrainContact[4],uFrame,uPavementFrame,uForestContactFrame;
    uniform vec4 uRampFrame,uRampShape,uForestJoin,uForestLegs;
    uniform vec3 uShoreLamps[${ParkAtmosphere.shoreLamps.length}];
    uniform vec2 uWestLeg;
    uniform float uTime,uFogNear,uFogFar,uLight;
  ` + COLOR + ParkAtmosphere.glsl + SHADOW_SAMPLE_GLSL + ParkAtmosphere.pointLightGLSL + `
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
    vec3 trailAsphalt(int trail,float pixel,float grain){
      float detail=1.-smoothstep(.07,.30,pixel);
      float aggregate=texture(uAsphaltDetail,vXZ/1.22).r-.5;
      return vec3(.435,.435,.425)+aggregate*.08*detail+grain*.025;
    }
    float distanceToLeg(vec2 delta,vec2 direction){
      return length(delta-direction*max(0.,dot(delta,direction)));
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
      vec3 ground=mix(undergrowth*(.82+.34*t.x),sat,.15);
      vec2 worldUV=(vXZ-uFrame.xy)/uFrame.zw;
      float nearbyForest=0.;
      for(int i=0;i<8;i++){
        float angle=float(i)*.785398;
        vec2 direction=vec2(cos(angle),sin(angle));
        nearbyForest+=category(worldUV+direction*2.7/uFrame.zw)==8?1.:0.;
      }
      float woodland=max(cat==8?1.:0.,smoothstep(.10,.40,nearbyForest/8.));
      float grove=mix(.07,.74,woodland)+cover*.22;
      if(grove>.09){
        float bed=skyNoise(vXZ*.115);
        vec3 litter=texture(uWoodlandFloor,vXZ/1.85).rgb;
        // Alternate the orientation across broad patches so the photographed
        // twigs do not line up in a repeating grid under neighbouring trees.
        vec3 crossed=texture(uWoodlandFloor,mat2(.60,.80,-.80,.60)*vXZ/2.32+vec2(.23,.61)).rgb;
        litter=mix(litter,crossed,smoothstep(.34,.67,bed));
        ground=mix(ground,litter*vec3(1.07,1.14,1.09),grove*smoothstep(.14,.71,bed+.13*cover));
      }
      return ground;
    }
    ` + ParkSurfaceDetails.glsl + ParkCity.parkCutGLSL + `
    void main(){
      if (insideRect(vXZ,uParkCut)) discard;
      vec2 uv=(vXZ-uFrame.xy)/uFrame.zw;
      bool outside=any(lessThan(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.)));
      int cell=outside?4:groundCell(uv),cat=cell&31,trail=cell>>5;

      if(uWaterPass==0&&uRampPass==0&&(cat==4||texture(uShoreMask,uv).r>.5))discard;
      if(uWaterPass==1&&vBank<=.001)cat=4;
      vec3 shading=texture(uShadow,uv).rgb;
      if(uEvening.w>0.&&cat!=4){
        vec2 longShade=texture(uEveningShade,uv).rg;
        shading.rg=mix(shading.rg,longShade,uEvening.w);
      }
      // Collision cells are wider than the rail meshes; keep their exposed edges asphalt.
      vec2 bridgeDelta=vXZ-uRampFrame.xy;
      float bridgeS=dot(bridgeDelta,uRampFrame.zw);
      float bridgeL=abs(bridgeDelta.x*uRampFrame.w-bridgeDelta.y*uRampFrame.z);
      if(uRampPass==1){
        float deckHalfWidth=uRampShape.w;
        bool deck=bridgeS>=uRampShape.x&&bridgeS<=0.&&bridgeL<=deckHalfWidth;
        if(vRampHeight<.002||((cat==4||texture(uShoreMask,uv).r>.5)&&!deck))discard;
        if(deck)cat=bridgeL<3. ? 3 : 2;
      }
      vec3 sat=pow(texture(uAlbedo,uv).rgb,vec3(.8))*1.2;
      float near=1.-smoothstep(12.,45.,vDist);
      // Fade subpixel grain and joints before they shimmer while moving.
      float pixel=max(length(dFdx(vXZ)),length(dFdy(vXZ)));
      float grain=(hash(floor(vXZ/.06))-.5)*(1.-smoothstep(.025,.12,pixel));
      float h=hash(floor(vXZ/.15));
      vec3 c=sat*(.94+grain*.15);
      if(uRampPass==2){
        vec2 face=vXZ+vec2(.73,1.31)*vHeight;
        float soil=skyNoise(face*2.7),speckle=hash(floor(face/.07));
        vec3 earth=mix(vec3(.24,.19,.12),vec3(.39,.31,.20),soil);
        c=earth*mix(.68,1.,smoothstep(-.5,1.3,vHeight))*(.91+.14*speckle*near);
        o=vec4(colorize(c*eveningTint()*uLight,smoothstep(uFogNear,uFogFar,vDist)),1.);return;
      }
      bool bankPass=uWaterPass==1&&vBank>.001;
      bool beach=vXZ.x>219.&&vXZ.x<270.&&vXZ.y> -284.&&vXZ.y< -187.;
      int landCat=cat;
      if(uWaterPass==1&&vBank<.3)cat=4;
      vec2 pavementUV=(vXZ-uPavementFrame.xy)/uPavementFrame.zw;
      vec4 curb=texture(uCurbField,pavementUV);
      bool withinField=(uWaterPass==0||bankPass)&&uRampPass!=2&&cat!=4&&
        all(greaterThanEqual(pavementUV,vec2(0.)))&&all(lessThanEqual(pavementUV,vec2(1.)))&&curb.b>.48;
      int routeStyle=int(floor(curb.a*7.+.5));
      bool precise=withinField&&routeStyle>0;
      bool ordinary=withinField&&!precise&&(trail==0||trail==4||trail>=6);
      int paintCat=trail>=6&&!paved(cat)?(trail==6?3:2):cat;
      if(precise)paintCat=routeStyle==5?2:3;
      else if(ordinary)paintCat=curb.g>.48?3:11;
      if(paintCat==2||paintCat==11){
        vec2 size=paintCat==11?vec2(.48,.48):vec2(.6,.3);
        vec2 p=vXZ;
        p.x+=mod(floor(p.y/size.y),2.)*size.x*.5;
        vec2 cell=floor(p/size),edge=min(fract(p/size),1.-fract(p/size))*size;
        float joint=1.-smoothstep(.009,.009+max(pixel,.004),min(edge.x,edge.y));
        float jointFade=1.-smoothstep(.06,.25,pixel);
        float tile=hash(cell);
        vec3 stone=paintCat==11?mix(vec3(.58,.54,.48),vec3(.72,.68,.59),tile):mix(vec3(.62,.61,.55),vec3(.77,.73,.65),tile);
        // A sparse warm tile colour variation, without a repeated chessboard.
        stone=mix(stone,vec3(.57,.43,.34),step(.91,tile)*.35);
        c=mix(vec3(.67,.64,.57),stone,jointFade);
        c*=1.-joint*.25*jointFade;
        c+=grain*.10;
      }else if(paintCat==3||paintCat==9){
        c=trailAsphalt(3,pixel,grain);
      }else if(cat==4){
        float w=sin(vXZ.x*.45+uTime*.9)*sin(vXZ.y*.6-uTime*1.2);
        c=mix(vec3(.17,.32,.30),sat,.35)+(w>.82?vec3(.18):vec3(0.));
        if(uNatural>.5){
          vec3 v=normalize(uEye-vec3(vXZ.x,vHeight,vXZ.y));
          float distortion=skyNoise(vXZ*.13)*3.;
          float a=dot(vXZ,vec2(.74,.32))*2.1+uTime*.75+distortion;
          float b=dot(vXZ,vec2(-.38,.93))*3.7-uTime*1.1+distortion*.7;
          float ripple=dot(vXZ,vec2(.31,-.84))*6.2+uTime*1.3+distortion*1.6;
          float detail=(1.-smoothstep(45.,125.,vDist))*(1.-smoothstep(.13,.56,pixel));
          vec3 n=normalize(vec3((cos(a)*.013+cos(b)*.009+sin(ripple)*.006)*detail,1.,
            (sin(a)*.016+cos(b)*.007+cos(ripple)*.006)*detail));
          float fresnel=.025+.975*pow(1.-max(0.,dot(n,v)),5.);
          vec3 reflection=daylightSky(reflect(-v,n),uTime);
          reflection=mix(vec3(.035,.055,.075),reflection,uDay);
          if(uMirrorStrength>0. && vDist<100.){
            vec2 mirrorUV=gl_FragCoord.xy*uScenePixel;
            vec2 border=min(mirrorUV,1.-mirrorUV);
            float rippleScale=smoothstep(0.,.035,min(border.x,border.y));
            vec4 mirror=texture(uWaterMirror,mirrorUV+n.xz*.37*rippleScale);
            // Transparent target edges are premultiplied by bilinear filtering.
            reflection+=(mirror.rgb-reflection*mirror.a)*uMirrorStrength*(1.-smoothstep(45.,100.,vDist));
          }
          if(uMirrorStrength>0.&&uEvening.z>.42&&vXZ.x>212.&&abs(vXZ.y+243.)<24.&&vDist<72.){
            // A reflected point light spans several ripples even when its source
            // is smaller than a texel in the reduced-resolution scene mirror.
            float glimmer=0.;
            for(int i=0;i<${ParkAtmosphere.shoreLamps.length};i++){
              vec3 lamp=uShoreLamps[i];
              vec2 viewToLamp=lamp.xy-uEye.xz;
              float distanceToLamp=length(viewToLamp);
              if(distanceToLamp>83.||distanceToLamp<.1)continue;
              vec2 axis=viewToLamp/distanceToLamp, across=vec2(-axis.y,axis.x);
              float eyeHeight=max(.1,uEye.y-vHeight);
              vec2 center=uEye.xz+viewToLamp*eyeHeight/(eyeHeight+lamp.z-vHeight);
              vec2 delta=vXZ-center;
              float streak=dot(delta,axis), width=dot(delta,across);
              bool dockLamp=i>=${ParkAtmosphere.shoreLamps.length-2};
              // Grazing views of the low pier lanterns stretch toward the
              // observer. Two wave directions break each reflection into bands.
              float grazing=1.-clamp(eyeHeight/distanceToLamp,0.,1.);
              float reach=(dockLamp?2.65:1.20)+distanceToLamp*(dockLamp?.065:.032)*grazing;
              float spread=(dockLamp?.40:.21)+distanceToLamp*.0035;
              float towardEye=streak<0.?1.25:1.;
              float ripple=sin(streak*6.4+width*3.7+uTime*2.0)+.36*sin(streak*12.2-width*4.7-uTime*1.4);
              width+=.13*sin(streak*4.5+uTime*1.7)*detail;
              float shape=1.-smoothstep(.14,1.,length(vec2(streak/(reach*towardEye),width/spread)));
              float bands=.13+.87*smoothstep(-.30,.63,ripple);
              float strength=dockLamp?1.30:.78;
              glimmer+=shape*bands*strength*shoreLampStrength(float(i))*(1.-smoothstep(34.,83.,distanceToLamp));
            }
            reflection+=vec3(1.56,.73,.21)*glimmer*uMirrorStrength*(1.+uEvening.y*.66);
          }
          vec3 deep=mix(vec3(.08,.23,.21),sat,.15);
          // Shallow water clarity, sandy bed and animated sunlight caustics near banks.
          float shallow=0.;
          if(vDist<78.){
            vec2 o1=vec2(1.4)/uFrame.zw, o2=vec2(3.4)/uFrame.zw;
            float n1=.25*((category(uv+vec2(o1.x,0.))!=4?1.:0.)+(category(uv-vec2(o1.x,0.))!=4?1.:0.)+
              (category(uv+vec2(0.,o1.y))!=4?1.:0.)+(category(uv-vec2(0.,o1.y))!=4?1.:0.));
            float n2=.25*((category(uv+vec2(o2.x,o2.y))!=4?1.:0.)+(category(uv+vec2(-o2.x,o2.y))!=4?1.:0.)+
              (category(uv+vec2(o2.x,-o2.y))!=4?1.:0.)+(category(uv+vec2(-o2.x,-o2.y))!=4?1.:0.));
            shallow=clamp(n1*.72+n2*.42,0.,1.);
          }
          vec3 bedCol=mix(vec3(.34,.36,.24),vec3(.48,.43,.29),skyNoise(vXZ*1.4));
          if(shallow>.04&&uDay>.15&&vDist<65.){
            float c1=sin(vXZ.x*3.6+uTime*1.4+skyNoise(vXZ*.9)*3.1);
            float c2=sin(vXZ.y*4.1-uTime*1.1+skyNoise(vXZ*1.2+4.)*2.9);
            float caust=pow(max(0.,c1*c2),3.)*shallow*uDay*(1.-uWeather.x*.8)*(1.-smoothstep(28.,65.,vDist));
            bedCol+=vec3(.34,.38,.26)*caust*.85;
          }
          vec3 waterBody=mix(deep,bedCol,smoothstep(.05,.92,shallow)*.58);
          if(uWeather.x>.02&&vDist<55.){
            vec2 rc=floor(vXZ*1.45), rf=fract(vXZ*1.45)-.5;
            float rh=hash(rc);
            float rt=fract(uTime*1.35+rh*5.7);
            float ring=1.-smoothstep(.02,.07,abs(length(rf)-rt*.44));
            float dropFade=(1.-rt)*(1.-smoothstep(24.,55.,vDist))*uWeather.x;
            n=normalize(n+vec3(rf.x,0.,rf.y)*ring*dropFade*.42);
            waterBody+=vec3(.12,.16,.18)*ring*dropFade*.55;
          }
          c=mix(waterBody,reflection,mix(.22,.13,shallow)+.75*fresnel);
          float glint=pow(max(0.,dot(n,normalize(v+uSunDirection))),190.);
          c+=vec3(1.,.88,.64)*glint*.8*uDay*(1.-uWeather.x*.82)*detail;
          if(shallow>.10&&vDist<60.){
            float lap=sin(uTime*1.6-shallow*12.+skyNoise(vXZ*.9)*3.0);
            float foam=smoothstep(.68,.98,lap)*smoothstep(.18,.82,shallow)*(1.-smoothstep(32.,60.,vDist));
            c=mix(c,vec3(.68,.75,.72),foam*.22*uDay);
          }

        }
        c=mix(c,vec3(.57,.73,.72),boatWake(vXZ,pixel)*.40);
      }else if(cat==7)c=mix(sat,vec3(.25,.58,.28),.3)*(mod(floor(vXZ.x/4.),2.)>.5?1.:.9);
      if(precise){
        float aa=clamp(pixel*.65,.024,.20),edge=smoothstep(.5-aa,.5+aa,curb.r);
        vec3 surface=routeStyle<4?trailAsphalt(routeStyle,pixel,grain):c;
        c=mix(vergeColor(cat==8?8:1,sat,near,h,shading.r),surface,edge);
      }else if(ordinary){
        float aa=clamp(pixel*.6,.024,.20);
        c=mix(vergeColor(cat==8?8:1,sat,near,h,shading.r),c,smoothstep(.5-aa,.5+aa,curb.r));
      }else if(trail==0||trail==4){
        if(cat==1||cat==8||trail==4)c=vergeColor(cat,sat,near,h,shading.r);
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
      // Give the continuous forest lane right of way over the side road.
      // Both meet on the map grid; their visible seam follows the mapped centerlines.
      vec2 joinDelta=vXZ-uForestJoin.xy;
      if(max(abs(joinDelta.x),abs(joinDelta.y))<7. && (paved(cat)||cat==1||cat==8)){
        float side=uForestJoin.w-distanceToLeg(joinDelta,uWestLeg);
        float mainLane=uForestJoin.z-min(distanceToLeg(joinDelta,uForestLegs.xy),distanceToLeg(joinDelta,uForestLegs.zw));
        float aa=clamp(pixel*.75,.035,.23);
        if(side> -aa)c=mix(c,trailAsphalt(3,pixel,grain),smoothstep(-aa,aa,side));
        if(mainLane> -aa)c=mix(c,trailAsphalt(2,pixel,grain),smoothstep(-aa,aa,mainLane));
      }
      if(cat==6&&uRampPass==0&&!beach)c=parkSurfaceDetail(c,pixel,shading.r);
      if(beach&&uRampPass==0&&(cat==1||cat==6||cat==8||cat==10)){
        vec2 beachUV=(vXZ-vec2(219.,-284.))/vec2(51.,97.);
        float sandCoverage=texture(uBeachField,beachUV).r;
        float aa=clamp(pixel*.5,.025,.10);
        vec3 sand=vec3(.76,.65,.46)*(.92+.16*skyNoise(vXZ*1.8))+.045*grain;
        vec3 turf=cat==6?vergeColor(1,sat,near,h,shading.r):c;
        c=mix(turf,sand,smoothstep(.5-aa,.5+aa,sandCoverage));
      }
      if(bankPass){
        bool sandyBank=beach&&landCat==6;
        if(beach&&!sandyBank)for(int i=0;i<4;i++){
          float angle=float(i)*1.570796;
          sandyBank=category(uv+vec2(cos(angle),sin(angle))*.45/uFrame.zw)==6;
          if(sandyBank)break;
        }
        float tone=.92+.16*skyNoise(vXZ*1.8);
        vec3 bank=(sandyBank?mix(vec3(.44,.35,.23),vec3(.76,.65,.46),vBank):
          mix(vec3(.24,.23,.15),sat,.28))*tone;
        if(vBank<.3)c=mix(c,bank,smoothstep(.02,.29,vBank));
        else c=mix(bank,landCat==4?bank:c,smoothstep(.52,.98,vBank));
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
        vec2 sway=.09*vec2(sin(uTime*.52+vXZ.x*.13),cos(uTime*.46+vXZ.y*.16));
        float gaps=skyNoise(vXZ*1.18+sway)*.75+.25*skyNoise(vXZ*3.4+sway*1.7);
        float dapple=mix(.82,1.-.71*smoothstep(.53,.72,gaps),1.-smoothstep(27.,72.,vDist));
        vec2 dyn=sampleSunShadow(vec3(vXZ.x,vHeight+.03,vXZ.y),.00075);
        float solidShade=mix(shading.g,(1.-dyn.x)*.82,dyn.y);
        float occlusion=max(shading.r*dapple,solidShade);
        c*=mix(vec3(1.085,1.045,.96),vec3(.46,.57,.72),occlusion*uDay);
        if(uDay>.2)c*=mix(1.,cloudShadow(vXZ,uTime),uDay*(1.-uEvening.y*.65));
        vec2 actorDelta=vXZ-uStroller.xy;
        vec2 d=mat2(cos(uStroller.z),-sin(uStroller.z),sin(uStroller.z),cos(uStroller.z))*actorDelta;
        vec2 footprint=uStroller.w<.5?vec2(.42,.78):uStroller.w<1.5?vec2(.38,.35):vec2(.73,1.18);
        float actorShade=(1.-smoothstep(.35,1.,length(d/footprint)))*(dyn.y>.5?.16:.27);
        float shadowReach=mix(1.14,5.2,uEvening.w);
        if(dyn.y<.5&&uStroller.w>.5&&uStroller.w<1.5&&dot(actorDelta,actorDelta)<pow(shadowReach+.5,2.)){
          vec2 away=normalize(-uSunDirection.xz);
          float reach=clamp(dot(actorDelta,away),0.,shadowReach);
          float width=mix(.20,mix(.31,.38,uEvening.w),reach/shadowReach);
          float softShadow=(1.-smoothstep(.08,width,length(actorDelta-away*reach)))*.32*uDay;
          actorShade=max(actorShade,softShadow);
        }
        if(uStroller.w<2.5)contact+=actorShade*(1.-contact);
        if(vDist<19. && uVisitorContactCount>0){
          float shade=0.;
          vec2 away=normalize(-uSunDirection.xz);
          for(int i=0;i<uVisitorContactCount;i++){
            vec2 delta=vXZ-uVisitorContacts[i];
            if(dot(delta,delta)>pow(shadowReach+.5,2.))continue;
            float heel=1.-smoothstep(.09,.37,length(delta));
            float reach=clamp(dot(delta,away),0.,shadowReach*.9);
            float sunShade=dyn.y<.5?(1.-smoothstep(.07,.19+.16*reach/shadowReach,length(delta-away*reach)))*uDay:0.;
            float fade=1.-smoothstep(12.,17.,distance(uVisitorContacts[i],uEye.xz));
            shade=max(shade,max(.22*heel,.26*sunShade)*fade);
          }
          contact+=shade*(1.-contact);
        }
      }
      c*=1.-max(contact,furnitureShade);
      // Wet surfaces & reflective rain puddles on paved paths and plazas.
      if(uNatural>.5&&uWeather.x>.02&&cat!=4){
        bool isPavedSurface=paved(cat)||trail>0||precise||ordinary;
        float wet=uWeather.x;
        c*=mix(1.,isPavedSurface?.72:.86,wet);
        if(isPavedSurface&&vDist<85.){
          float puddle=smoothstep(.54,.72,skyNoise(vXZ*.22+vec2(3.1,1.7)))*wet*(1.-smoothstep(45.,85.,vDist));
          if(puddle>.02){
            vec3 pv=normalize(uEye-vec3(vXZ.x,vHeight,vXZ.y));
            vec2 rc=floor(vXZ*1.6), rf=fract(vXZ*1.6)-.5;
            float rt=fract(uTime*1.5+hash(rc)*6.1);
            float ring=(1.-smoothstep(.02,.06,abs(length(rf)-rt*.42)))*(1.-rt);
            vec3 pn=normalize(vec3(rf.x*ring*.18,1.,rf.y*ring*.18));
            vec3 skyRefl=mix(nightSky(reflect(-pv,pn),uTime),daylightSky(reflect(-pv,pn),uTime),uDay);
            float pf=.08+.86*pow(1.-max(0.,dot(pn,pv)),4.);
            c=mix(c,skyRefl,puddle*(.26+.52*pf));
          }
        }
      }
      if(uEvening.z>.42&&cat!=4&&vXZ.x>150.&&vXZ.x<229.&&abs(vXZ.y+235.)<14.){
        float light=0.;
        for(int i=0;i<${ParkAtmosphere.shoreLamps.length};i++){
          vec2 delta=vXZ-uShoreLamps[i].xy;
          light=max(light,(1.-smoothstep(.55,5.4,length(delta)))*shoreLampStrength(float(i)));
        }
        c+=vec3(.19,.102,.025)*light;
      }
      vec3 litC=c*eveningTint()*uLight;
      if(uNatural>.5&&(uPointLightCount>0||uFlashDir.w>.001)){
        litC+=c*evalDynamicLights(vec3(vXZ.x,vHeight+.04,vXZ.y),vec3(0.,1.,0.));
      }
      vec3 viewRay=normalize(vec3(vXZ.x,vHeight,vXZ.y)-uEye);
      float fog=uNatural>.5?aerialFogFactor(vDist,uFogNear,uFogFar):smoothstep(uFogNear,uFogFar,vDist);
      if(uNatural>.5&&uWeather.y>.02){
        float lowMist=smoothstep(4.5,-.4,vHeight)*(1.-exp(-vDist*.022))*uWeather.y*.58;
        fog=clamp(fog+lowMist*(1.-fog),0.,1.);
      }
      vec3 fogCol=aerialFogColor(viewRay,uDay,uBg);
      o=vec4(colorizeFog(litC,fog,fogCol),1.);
    }
  `;

  var MESH_VS = `#version 300 es
    layout(location=0) in vec3 aPos;
    layout(location=1) in vec3 aNormal;
    layout(location=2) in vec3 aColor;
    layout(location=3) in float aMaterial;
    layout(location=4) in float aAO;
    layout(location=9) in vec2 aBarkUV;
    uniform mat4 uView,uProj,uModel;
    uniform bool uVisitorRig;
    uniform float uTime;
    uniform mat4 uVisitorBones[` + ParkVisitorModel.boneCount + `];
    out vec3 vPos,vNormal,vColor,vLocal;
    flat out float vMaterial;
    out float vDistance,vAO;
    void main(){
      vec4 local=vec4(aPos,1.);vec3 normal=aNormal;
      vMaterial=aMaterial;
      if(uVisitorRig){
        int tag=int(aMaterial)-32;
        mat4 joint=uVisitorBones[tag & 15];
        local=joint*local;normal=mat3(joint)*normal;vMaterial=tag>=16?20.:7.;
      }
      if(aMaterial==float(${ParkIsland.reedMaterial})){
        float gust=sin(uTime*1.72+aPos.x*.19+aPos.z*.31)+.33*sin(uTime*3.1+aPos.x*.86-aPos.z*.45);
        float flex=pow(clamp((aPos.y+.08)/1.8,0.,1.3),1.85);
        local.xz+=flex*vec2(.115*gust,.067*gust+.034*sin(uTime*2.7+aPos.z));
      }
      vec4 world=uModel*local,p=uView*world;gl_Position=uProj*p;
      vPos=world.xyz;vLocal=aPos;vNormal=mat3(uModel)*normal;vColor=aColor;vDistance=-p.z;vAO=aAO;
      if((aMaterial>=64.&&aMaterial<=68.)||(aMaterial>=72.&&aMaterial<=75.)||
          aMaterial==78.||aMaterial==80.||aMaterial==88.)vLocal=vec3(aBarkUV,aPos.y);
      if(aMaterial==24.){
        vLocal=vec3(aBarkUV,aPos.y);
        vColor=mix(vec3(.49,.405,.30),vec3(.64,.615,.525),smoothstep(.61,.96,aColor.b));
        if(aBarkUV.x<0.){
          vLocal.x=-1.-aBarkUV.x;
          vec3 hollow=vec3(.105,.078,.051), wood=vec3(.38,.34,.275), moss=vec3(.29,.34,.19);
          vColor=mix(hollow,wood,smoothstep(.03,.72,aColor.b));
          vColor=mix(vColor,moss,smoothstep(.76,1.,aColor.b));
        }
      }
    }
  `;
  var INSTANCE_VS = `#version 300 es
    layout(location=0) in vec3 aPos;
    layout(location=1) in vec3 aNormal;
    layout(location=2) in vec3 aColor;
    layout(location=3) in float aMaterial;
    layout(location=4) in mat4 aInstance;
    layout(location=8) in float aAO;
    uniform mat4 uView,uProj;
    out vec3 vPos,vNormal,vColor,vLocal;
    flat out float vMaterial;
    out float vDistance, vAO;
    void main(){vec4 world=aInstance*vec4(aPos,1.),eye=uView*world;gl_Position=uProj*eye;
      vPos=world.xyz;vLocal=aPos;vNormal=mat3(aInstance)*aNormal;vColor=aColor;vMaterial=aMaterial;vDistance=-eye.z;vAO=aAO;}
  `;
  var MESH_FS = `#version 300 es
    precision highp float;
    in vec3 vPos,vNormal,vColor,vLocal;
    flat in float vMaterial;
    in float vDistance,vAO;
    uniform vec3 uEye;
    uniform sampler2D uTicketAtlas,uRideAtlas,uShoreAtlas,uVerandaAtlas,uPlanetariumAtlas,uCanopyShade,uBarkRelief;
    uniform sampler2D uCityAppearance;
    uniform vec3 uCityTile;
    uniform vec4 uShadeFrame,uParkFacadeCuts[2];
    uniform float uFogNear,uFogFar,uLight,uTime,uMeshCoverage;
  ` + COLOR + ParkAtmosphere.glsl + SHADOW_SAMPLE_GLSL + ParkAtmosphere.pointLightGLSL + ParkCity.appearanceGLSL + ParkCity.facadeGLSL + ParkCity.parkCutGLSL + `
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
    float noise(vec3 p){return smoothNoise(p);}
    float roughness(float material){
      if(material==2.||material==23.)return .24;
      if(material==3.||material==8.||material==83.)return .12;
      if(material==17.||material==20.)return .92;
      if(material==18.)return .78;
      if(material==5.||material==16.)return .95;
      return .68;
    }
    void main(){
      if (insideRect(vPos.xz,uParkCut) || insideRect(vPos.xz,uParkFacadeCuts[0]) ||
          insideRect(vPos.xz,uParkFacadeCuts[1])) discard;
      vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;
      vec3 light=uSunDirection;
      float ndl=max(0.,dot(n,light));
      float shade=.58+.42*ndl;
      float sunVis=1.;
      if(uNatural>.5&&uDay>.1&&ndl>.001&&uSunShadowStrength>.001){
        sunVis=sampleSunShadow(vPos+n*.045,mix(.0016,.00045,ndl)).x;
      }
      vec3 c=vColor;
      bool isSign=false;
      float detail=1.-smoothstep(35.,100.,vDistance);
      if(vMaterial==1.&&detail>0.){
        float fine=1.-smoothstep(.02,.12,length(fwidth(vPos)));
        float plaster=smoothNoise(vPos*7.)*.6+smoothNoise(vPos*22.)*.4;
        c*=mix(1.,.93+.14*plaster,detail*(.45+.55*fine));
      }
      if(vMaterial==4.)c*=mix(1.,.88+.12*step(.08,fract(vPos.x*2.+vPos.z*.25)),detail);
      if(vMaterial==2.)shade+=.12*pow(max(0.,dot(reflect(-light,n),normalize(uEye-vPos))),20.)*sunVis;
      if(vMaterial==5.&&detail>0.){
        float grain=smoothNoise(vec3(vPos.x*22.,vPos.y*2.4,vPos.z*22.))*.65+smoothNoise(vec3(vPos.x*48.,vPos.y*7.,vPos.z*48.))*.35;
        c*=mix(1.,.78+.36*grain,detail);
      }
      bool entranceWall=(vMaterial>=72.&&vMaterial<=75.)||vMaterial==88.;
      if((vMaterial>=64.&&vMaterial<=68.)||vMaterial==80.||entranceWall){
        float facadeDetail=1.-smoothstep(70.,190.,vDistance);
        c=cityFacade(c,vLocal.xy,entranceWall?vMaterial-8.:vMaterial,facadeDetail,entranceWall);
        shade=.69+.31*ndl;
      }
      if(vMaterial==24. && uNatural>.5){
        vec3 bark=texture(uBarkRelief,vLocal.xy).rgb;
        vec3 tangent=normalize(vec3(-n.z,0.,n.x));
        vec3 relief=normalize(n+.72*((bark.g*2.-1.)*tangent+(1.-bark.b*2.)*cross(tangent,n)));
        c*=mix(1.,.43+1.92*bark.r,detail);
        float sunlit=max(0.,dot(mix(n,relief,detail),light));
        ndl=sunlit;
        shade=.74+.36*sunlit;
        c*=mix(vec3(.97,.99,1.03),vec3(1.08,1.04,.95),sunlit*uDay);
      }
      if(vMaterial==3.){
        float f=pow(1.-abs(dot(n,normalize(uEye-vPos))),3.);
        c=mix(c,vec3(.61,.72,.77),.22+f*.42);
        shade=.8+.2*max(0.,n.y);
      }
      if(vMaterial==6.){c=texture(uTicketAtlas,vColor.rg).rgb;shade=.94;isSign=true;}
      if(vMaterial==78.){c=texture(uTicketAtlas,vLocal.xy).rgb;shade=.96;isSign=true;}
      if(vMaterial==79.&&uCityTile.z>0.){
        vec2 uv=(vPos.xz-uCityTile.xy)/uCityTile.z;
        c*=streetShade(streetAppearance(uCityAppearance,uv).b);
      }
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
        c+=vec3(.16)*pow(max(0.,dot(reflect(-light,n),normalize(uEye-vPos))),36.)*uDay*sunVis;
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
        shade=.64+.36*ndl;
        shade+=.07*roofDetail*pow(max(0.,dot(reflect(-light,roofNormal),normalize(uEye-vPos))),24.)*uDay*sunVis;
      }
      if(vMaterial==23.){
        float rain=skyNoise(vec2((vPos.x*.81+vPos.z*.64)*4.0,vPos.y*.48));
        float patina=skyNoise(vPos.xz*.62+vec2(vPos.y*.18,-vPos.y*.27));
        c*=1.-(.25*smoothstep(.36,.77,rain)+.14*patina)*detail;
        c=mix(c,c*vec3(1.06,1.015,.91),patina*.6*detail);
        shade+=.13*pow(max(0.,dot(reflect(-light,n),normalize(uEye-vPos))),15.)*uDay*sunVis;
      }
      if(vMaterial==8.||vMaterial==83.){
        vec3 v=normalize(uEye-vPos);
        vec3 reflection=mix(vec3(.07,.09,.11),daylightSky(reflect(-v,n),uTime),uDay);
        float fresnel=pow(1.-max(0.,dot(n,v)),5.);
        c=mix(vColor,reflection,.22+.35*fresnel);
        shade=.76+.24*ndl;
        c+=vec3(1.,.96,.88)*.32*pow(max(0.,dot(n,normalize(light+v))),65.)*uDay*sunVis;
      }
      float canopyWeight=0.;
      if(uNatural>.5&&uDay>.1&&vDistance<78.){
        vec2 shadowUV=(vPos.xz-uShadeFrame.xy)/uShadeFrame.zw;
        float canopy=texture(uCanopyShade,shadowUV).r*(1.-smoothstep(3.,18.,vPos.y));
        canopyWeight=canopy*(1.-smoothstep(46.,78.,vDistance));
      }
      float rough=roughness(vMaterial);
      vec3 viewDir=normalize(uEye-vPos),halfDir=normalize(light+viewDir);
      float spec=pow(max(0.,dot(n,halfDir)),mix(110.,8.,rough))*mix(.20,.025,rough)*uDay*uNatural*sunVis*(1.-canopyWeight*.75);
      float ao=mix(1.,vAO,uNatural)*(.78+.22*smoothstep(0.,1.2,vPos.y));
      if(uNatural>.5){
        float hemi=n.y*.5+.5;
        vec3 dayAmb=mix(vec3(.44,.41,.35),vec3(.48,.56,.68),hemi);
        vec3 nightAmb=mix(vec3(.24,.28,.36),vec3(.38,.48,.66),hemi);
        vec3 amb=mix(nightAmb,dayAmb,uDay);
        float lit=sunVis*(1.-canopyWeight*.78);
        vec3 lighting=isSign
          ? mix(vec3(.68,.73,.82),vec3(1.05,1.02,.96),.32+.68*lit*(.30+.70*ndl))*mix(.62,1.,uDay)
          : amb+vec3(1.06,1.01,.90)*(ndl*lit*uDay*.56);
        vec3 baseAlbedo=c;
        c=(baseAlbedo*lighting+vec3(1.,.96,.88)*spec)*ao*uLight*eveningTint();
        if(uPointLightCount>0||uFlashDir.w>.001){
          c+=baseAlbedo*evalDynamicLights(vPos,n)*ao;
        }
      }else{
        c=(c*shade+vec3(1.,.96,.88)*spec)*ao*uLight*eveningTint();
      }
      c+=eveningEmission(vPos,vMaterial,vColor);
      if((vMaterial>=64.&&vMaterial<=68.)||vMaterial==80.||entranceWall){
        float winDetail=1.-smoothstep(140.,260.,vDistance);
        c+=cityFacadeEmission(vColor,vLocal.xy,entranceWall?vMaterial-8.:vMaterial,winDetail,entranceWall,uEvening.z);
      }
      if(uEvening.z>.34&&uNatural>.5){
        float kGlow=smoothstep(.34,.74,uEvening.z);
        vec2 kA=vec2(-6625.,-1842.), kB=vec2(-5891.,-4842.), kAB=kB-kA;
        float kT=clamp(dot(vPos.xz-kA,kAB)/dot(kAB,kAB),0.,1.);
        float kDist=length(vPos.xz-(kA+kAB*kT));
        float kCorr=(1.-smoothstep(24.,76.,kDist))*step(.01,kT)*step(kT,.99);
        float wallFace=1.-smoothstep(.35,.72,abs(n.y));
        float archDist=length(vPos.xz-vec2(-6002.,-4286.));
        float archMask=1.-smoothstep(11.,20.,archDist);
        if((kCorr>.01||archMask>.01)&&wallFace>.05){
          float hFade=smoothstep(24.,4.,vPos.y)*smoothstep(2.,7.,vPos.y);
          float pilaster=.74+.26*cos((vPos.x*.85+vPos.z*.35)*1.15);
          float upStr=max(kCorr*.52*pilaster,archMask*1.05)*hFade*wallFace*kGlow;
          c+=vColor*vec3(1.18,.74,.34)*upStr;
        }
      }
      if(vMaterial==77.)c+=vec3(1.85,1.28,.58)*smoothstep(.30,.70,uEvening.z);
      if(vMaterial==81.)c+=vec3(2.15,2.00,1.58)*smoothstep(.26,.64,uEvening.z);
      if(vMaterial==82.)c+=vec3(1.95,.22,.12)*smoothstep(.28,.66,uEvening.z);
      if(vMaterial==83.)c+=vec3(1.18,.82,.42)*smoothstep(.34,.72,uEvening.z);
      vec3 viewRay=normalize(vPos-uEye);
      float fog=uNatural>.5?aerialFogFactor(vDistance,uFogNear,uFogFar):smoothstep(uFogNear,uFogFar,vDistance);
      vec3 fogCol=aerialFogColor(viewRay,uDay,uBg);
      o=vec4(colorizeFog(c,fog,fogCol),uMeshCoverage);
    }
  `;

  var SHADOW_VS = `#version 300 es
    layout(location=0) in vec3 aPos;
    layout(location=3) in float aMaterial;
    uniform mat4 uLightVP,uModel;
    uniform bool uVisitorRig;
    uniform mat4 uVisitorBones[` + ParkVisitorModel.boneCount + `];
    void main(){
      vec4 local=vec4(aPos,1.);
      if(uVisitorRig){
        int tag=int(aMaterial)-32;
        local=uVisitorBones[tag & 15]*local;
      }
      gl_Position=uLightVP*uModel*local;
    }
  `;
  var SHADOW_FS = `#version 300 es
    precision lowp float;
    void main(){}
  `;

  var MIRROR_MESH_FS = `#version 300 es
    precision highp float;
    in vec3 vPos,vNormal,vColor,vLocal;
    flat in float vMaterial;
    in float vDistance,vAO;
    uniform float uLight,uWaterLevel,uNatural;
    ${ParkAtmosphere.glsl}
    ${ParkCity.facadeGLSL}
    out vec4 o;
    void main(){
      if(vPos.y<uWaterLevel)discard;
      vec3 n=normalize(vNormal);
      if(!gl_FrontFacing)n=-n;
      float shade=.65+.35*max(0.,dot(n,uSunDirection));
      vec3 c=vColor*shade*uLight*eveningTint()+eveningEmission(vPos,vMaterial,vColor);
      bool entranceWall=vMaterial>=72.&&vMaterial<=75.;
      if((vMaterial>=64.&&vMaterial<=68.)||vMaterial==80.||entranceWall){
        float winDetail=1.-smoothstep(110.,210.,vDistance);
        c+=cityFacadeEmission(vColor,vLocal.xy,entranceWall?vMaterial-8.:vMaterial,winDetail,entranceWall,uEvening.z);
      }
      if(uEvening.z>.34){
        float kGlow=smoothstep(.34,.74,uEvening.z);
        vec2 kA=vec2(-6625.,-1842.), kB=vec2(-5891.,-4842.), kAB=kB-kA;
        float kT=clamp(dot(vPos.xz-kA,kAB)/dot(kAB,kAB),0.,1.);
        float kDist=length(vPos.xz-(kA+kAB*kT));
        float kCorr=(1.-smoothstep(24.,76.,kDist))*step(.01,kT)*step(kT,.99);
        float wallFace=1.-smoothstep(.35,.72,abs(n.y));
        float archMask=1.-smoothstep(11.,20.,length(vPos.xz-vec2(-6002.,-4286.)));
        if((kCorr>.01||archMask>.01)&&wallFace>.05){
          float hFade=smoothstep(24.,4.,vPos.y)*smoothstep(2.,7.,vPos.y);
          c+=vColor*vec3(1.18,.74,.34)*max(kCorr*.52,archMask*1.05)*hFade*wallFace*kGlow;
        }
      }
      if(vMaterial==77.)c+=vec3(1.85,1.28,.58)*smoothstep(.30,.70,uEvening.z);
      if(vMaterial==81.)c+=vec3(2.15,2.00,1.58)*smoothstep(.26,.64,uEvening.z);
      if(vMaterial==82.)c+=vec3(1.95,.22,.12)*smoothstep(.28,.66,uEvening.z);
      if(vMaterial==83.)c+=vec3(1.18,.82,.42)*smoothstep(.34,.72,uEvening.z);
      o=vec4(c,1.);
    }
  `;

  var MIRROR_POINT_VS = `#version 300 es
    layout(location=0) in vec3 aPos;
    layout(location=1) in vec4 aColor;
    layout(location=2) in float aSize;
    uniform mat4 uView,uProj;
    uniform float uFocal,uLight,uWaterLevel;
    out vec3 vColor;
    void main(){
      gl_Position=uProj*uView*vec4(aPos,1.);
      gl_PointSize=clamp(3.35*aSize*uFocal/max(gl_Position.w,.01),1.,15.);
      if(aPos.y<uWaterLevel)gl_Position=vec4(0.,0.,2.,1.);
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
    names.concat(['uMode', 'uPalN', 'uAccent', 'uBg', 'uPal', 'uDither', 'uSpread', 'uView', 'uProj', 'uFogNear', 'uFogFar', 'uLight', 'uTime', 'uNatural', 'uDay', 'uSunDirection', 'uEvening', 'uWeather'])
      .forEach(function (k) { u[k] = gl.getUniformLocation(p, k); });
    return u;
  }
  var dynLightUniforms = ['uPointLightCount', 'uPointLights[0]', 'uPointColors[0]', 'uFlashPos', 'uFlashDir'];
  var P = program(PTS_VS, PTS_FS, ['uModel', 'uEye', 'uFocal', 'uMaxPt', 'uAnim', 'uInstanced', 'uDensity', 'uPointSun', 'uRound', 'uFoliage', 'uParkCut']);
  var G = program(GROUND_VS, GROUND_FS, ['uGround', 'uAlbedo', 'uShadow', 'uAsphaltDetail', 'uEarthDetail', 'uPavementDistance', 'uCurbField', 'uBeachField', 'uPavementFrame', 'uForestContacts', 'uForestContactFrame', 'uEye', 'uStroller', 'uVisitorContacts[0]', 'uVisitorContactCount', 'uFrame', 'uTrainContact', 'uRampFrame', 'uRampShape', 'uRampPass', 'uWaterPass', 'uShoreMask', 'uEveningShade', 'uShoreLamps[0]', 'uForestJoin', 'uForestLegs', 'uWestLeg', 'uWaterMirror', 'uWoodlandFloor', 'uScenePixel', 'uMirrorStrength', 'uWakeRegion', 'uWakeSamples', 'uElephantTrough', 'uGiraffeFeeder', 'uSunShadow', 'uSunMatrix', 'uSunShadowStrength', 'uSunTexel'].concat(dynLightUniforms));
  G.uParkCut=gl.getUniformLocation(G.prog,'uParkCut');
  var meshUniforms=['uEye', 'uModel', 'uTicketAtlas', 'uRideAtlas', 'uShoreAtlas', 'uVerandaAtlas', 'uPlanetariumAtlas', 'uCanopyShade', 'uShadeFrame', 'uMeshCoverage', 'uBarkRelief', 'uCityAppearance', 'uCityTile', 'uParkCut', 'uParkFacadeCuts', 'uSunShadow', 'uSunMatrix', 'uSunShadowStrength', 'uSunTexel'].concat(dynLightUniforms);
  var M = program(MESH_VS, MESH_FS, meshUniforms.concat(['uVisitorRig','uVisitorBones[0]']));
  var I = program(INSTANCE_VS,MESH_FS,meshUniforms);
  var shadowProg = program(SHADOW_VS, SHADOW_FS, ['uLightVP', 'uModel', 'uVisitorRig', 'uVisitorBones[0]']);
  gl.useProgram(M.prog);
  gl.uniform1f(M.uMeshCoverage, 1);
  gl.useProgram(I.prog);gl.uniform1f(I.uMeshCoverage,1);
  var mirrorMesh = program(MESH_VS, MIRROR_MESH_FS, ['uModel','uWaterLevel','uTime','uVisitorRig','uVisitorBones[0]']);
  var mirrorPoint = program(MIRROR_POINT_VS, MIRROR_POINT_FS, ['uFocal','uWaterLevel']);
  var F = null;
  if (new URLSearchParams(location.search).get('scan') !== 'points') {
    try {
      F = program(ParkGaussians.vertex, ParkGaussians.fragment(COLOR), [
        'uFocal','uBufferSize','uEye','uOrigin','uYaw','uSplatData','uSplatBands','uBandCount','uSourceBandCount'
      ]);
    } catch (error) {
      console.warn('Резервная отрисовка сканов', error.message);
    }
  }

  var S = program(ParkAtmosphere.skyVS, ParkAtmosphere.skyFS + COLOR + `
    void main(){
      vec3 ray=normalize(uForward+vScreen.x*uAspect*uTanFov*uRight+vScreen.y*uTanFov*uUp);
      vec3 c=mix(nightSky(ray,uTime),daylightSky(ray,uTime),uDay);
      o=vec4(colorize(c,0.),1.);
    }
  `, ['uForward','uRight','uUp','uAspect','uTanFov']);
  var POST_VS = `#version 300 es
    out vec2 vUV;
    void main(){
      vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
      vUV=p;gl_Position=vec4(p*2.-1.,0.,1.);
    }
  `;
  var BLOOM_EXTRACT_FS = `#version 300 es
    precision highp float;
    in vec2 vUV;
    uniform sampler2D uScene;
    uniform float uThreshold;
    out vec4 o;
    void main(){
      vec3 c=texture(uScene,vUV).rgb;
      float luma=dot(c,vec3(.2126,.7152,.0722));
      float knee=.16;
      float soft=clamp(luma-uThreshold+knee,0.,2.*knee);
      soft=soft*soft/(4.*knee+1e-4);
      float contrib=max(luma-uThreshold,soft)/max(luma,1e-4);
      o=vec4(c*clamp(contrib,0.,1.5),1.);
    }
  `;
  var BLOOM_BLUR_FS = `#version 300 es
    precision highp float;
    in vec2 vUV;
    uniform sampler2D uSrc;
    uniform vec2 uDir;
    out vec4 o;
    void main(){
      vec3 acc=texture(uSrc,vUV).rgb*.227027;
      acc+=(texture(uSrc,vUV+uDir*1.384615).rgb+texture(uSrc,vUV-uDir*1.384615).rgb)*.316216;
      acc+=(texture(uSrc,vUV+uDir*3.230769).rgb+texture(uSrc,vUV-uDir*3.230769).rgb)*.070270;
      o=vec4(acc,1.);
    }
  `;
  var POST_COMPOSITE_FS = `#version 300 es
    precision highp float;
    in vec2 vUV;
    uniform sampler2D uScene,uBloom;
    uniform float uBloomStrength,uGrainStrength,uTime;
    out vec4 o;
    float hash12(vec2 p){
      vec3 p3=fract(vec3(p.xyx)*.1031);
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    void main(){
      vec3 c=texture(uScene,vUV).rgb;
      vec3 b=texture(uBloom,vUV).rgb;
      c=c+b*uBloomStrength;
      if(uGrainStrength>.001){
        vec2 d=vUV-.5;
        float vig=1.-dot(d,d)*.55;
        float n=(hash12(gl_FragCoord.xy+fract(uTime)*97.)-.5)*uGrainStrength;
        c=c*vig+n;
      }
      o=vec4(clamp(c,0.,1.),1.);
    }
  `;
  var bloomExtractProg = program(POST_VS, BLOOM_EXTRACT_FS, ['uScene','uThreshold']);
  var bloomBlurProg = program(POST_VS, BLOOM_BLUR_FS, ['uSrc','uDir']);
  var postCompositeProg = program(POST_VS, POST_COMPOSITE_FS, ['uScene','uBloom','uBloomStrength','uGrainStrength']);
  var RAIN_VS = `#version 300 es
    uniform mat4 uView,uProj;
    uniform vec3 uEye;
    uniform float uTime;
    out float vAlpha;
    float rHash(float n){return fract(sin(n)*43758.5453123);}
    void main(){
      int id=gl_VertexID>>1;
      int end=gl_VertexID&1;
      float fid=float(id);
      vec3 seed=vec3(rHash(fid*1.17+3.1),rHash(fid*2.31+7.3),rHash(fid*3.79+11.7));
      vec3 box=vec3(36.,16.,36.);
      vec3 rel=mod(seed*box-vec3(uEye.x-uTime*1.8,uEye.y+uTime*(13.+seed.x*4.),uEye.z-uTime*.9),box)-box*.5;
      vec3 pos=uEye+rel;
      if(end==1)pos+=vec3(-.06,-.52,-.03);
      vec4 v=uView*vec4(pos,1.);
      gl_Position=uProj*v;
      float d=-v.z;
      vAlpha=smoothstep(1.2,4.5,d)*(1.-smoothstep(14.,24.,d))*(end==0?.18:.52);
    }
  `;
  var RAIN_FS = `#version 300 es
    precision lowp float;
    in float vAlpha;
    uniform float uDay;
    out vec4 o;
    void main(){
      vec3 col=mix(vec3(.45,.56,.72),vec3(.82,.88,.94),uDay);
      o=vec4(col,vAlpha);
    }
  `;
  var rainProg = program(RAIN_VS, RAIN_FS, ['uEye']);
  var FESTIVE_VS = `#version 300 es
    layout(location=0) in vec3 aPos;
    layout(location=1) in vec3 aColor;
    layout(location=2) in float aSize;
    layout(location=3) in float aPhase;
    uniform mat4 uView,uProj;
    uniform float uFocal,uTime,uGlow,uMirrorPlane;
    out vec3 vColor;
    out float vAlpha;
    void main(){
      if(uMirrorPlane>-1e4 && aPos.y<uMirrorPlane){
        gl_Position=vec4(0.,0.,2.,1.);
        gl_PointSize=0.;
        vColor=vec3(0.);
        vAlpha=0.;
        return;
      }
      vec4 v=uView*vec4(aPos,1.);
      gl_Position=uProj*v;
      float d=-v.z;
      float twinkle=.82+.18*sin(uTime*2.6+aPhase);
      gl_PointSize=clamp(aSize*uFocal/max(d,.6),1.6,28.);
      float fade=1.-smoothstep(140.,235.,d);
      vColor=aColor*twinkle*uGlow;
      vAlpha=fade*uGlow;
    }
  `;
  var FESTIVE_FS = `#version 300 es
    precision highp float;
    in vec3 vColor;
    in float vAlpha;
    out vec4 o;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float r2=dot(p,p);
      if(r2>1.||vAlpha<.01)discard;
      float core=exp(-r2*7.5);
      float halo=exp(-r2*2.2)*.55;
      vec3 col=vColor*(core*1.6+halo)+vec3(1.,.96,.88)*core*.55;
      o=vec4(col,clamp((core+halo)*vAlpha,0.,1.));
    }
  `;
  var festiveProg = program(FESTIVE_VS, FESTIVE_FS, ['uFocal','uGlow','uMirrorPlane']);
  var SPRAY_VS = `#version 300 es
    uniform mat4 uView,uProj;
    uniform vec4 uCar;
    uniform float uTime,uFocal,uSpeed,uGroundY;
    out float vAlpha;
    float spHash(float n){return fract(sin(n)*43758.5453123);}
    void main(){
      float fid=float(gl_VertexID);
      float side=(gl_VertexID&1)==0?-1.:1.;
      float life=fract(uTime*3.6+spHash(fid*1.73));
      float spread=(spHash(fid*3.17)-.5)*2.;
      float lift=spHash(fid*5.41);
      float c=cos(uCar.z), s=sin(uCar.z);
      float back=1.35+life*(1.8+uSpeed*.28);
      float right=side*(.74+life*.55)+spread*life*.48;
      float up=.12+life*(.55+lift*.65)-life*life*.62;
      vec3 pos=vec3(uCar.x+c*right-s*back, uGroundY+max(.04,up), uCar.y+s*right+c*back);
      vec4 v=uView*vec4(pos,1.);
      gl_Position=uProj*v;
      float d=-v.z;
      gl_PointSize=clamp((.08+life*.22)*uFocal/max(d,.6),2.,22.);
      vAlpha=(1.-life)*smoothstep(.6,2.5,d)*min(1.,uSpeed/6.)*.36;
    }
  `;
  var SPRAY_FS = `#version 300 es
    precision lowp float;
    in float vAlpha;
    uniform float uDay;
    out vec4 o;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float r2=dot(p,p);
      if(r2>1.)discard;
      vec3 col=mix(vec3(.78,.56,.52),vec3(.88,.92,.95),uDay);
      o=vec4(col,exp(-r2*2.6)*vAlpha);
    }
  `;
  var sprayProg = program(SPRAY_VS, SPRAY_FS, ['uCar','uFocal','uSpeed','uGroundY']);
  var krasnayaLightsGPU = null, krasnayaStreetLamps = [], krasnayaParkedCars = null;
  var V = program(ParkGroundcover.vertex, ParkGroundcover.fragment(COLOR), ['uEye','uShadeFrame','uShade','uRadius']);
  var coverField, coverMeshes;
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
  var cloudId = 0;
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
    return {id: ++cloudId, vao: vaos[1], vaos: vaos, n: size.length, center: center, radius: radius, buffers: buffers, instances: gl.createBuffer()};
  }

  async function uploadMesh(entry,signal) {
    var response=await fetch(entry.src,{signal:signal});
    if(!response.ok)throw new Error(entry.src+' '+response.status);
    var bytes=await SPZ.gunzip(await response.arrayBuffer());
    if(signal&&signal.aborted)throw new DOMException('Aborted','AbortError');
    return uploadPackedMesh(ParkMeshFormat.decode(bytes));
  }
  function uploadMeshData(source) {
    return uploadPackedMesh(ParkMeshFormat.decode(ParkMeshFormat.pack(source)));
  }
  function uploadPackedMesh(source) {
    var vao=gl.createVertexArray(),buffer=gl.createBuffer(),indexBuffer=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,source.data,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,source.indices,gl.STATIC_DRAW);
    bindPackedMeshAttributes(source.vertexStride,4);
    gl.bindVertexArray(null);
    return {vao:vao,buffer:buffer,indexBuffer:indexBuffer,n:source.n,bytes:source.data.byteLength+source.indices.byteLength,
      vertexStride:source.vertexStride,center:source.center,radius:source.radius,forestLod:source.forestLod,trunksOnly:false};
  }
  function bindPackedMeshAttributes(stride, aoLocation) {
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,stride,0);
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.BYTE,true,stride,12);
    gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,3,gl.UNSIGNED_BYTE,true,stride,15);
    gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,1,gl.UNSIGNED_BYTE,false,stride,18);
    gl.enableVertexAttribArray(aoLocation);gl.vertexAttribPointer(aoLocation,1,gl.UNSIGNED_BYTE,true,stride,19);
    if (stride === ParkMeshFormat.barkStride) {
      gl.enableVertexAttribArray(9);
      gl.vertexAttribPointer(9,2,gl.FLOAT,false,stride,20);
    }
  }
  function drawMesh(part,count) {
    gl.drawElements(gl.TRIANGLES,count===undefined?part.n:count,gl.UNSIGNED_INT,0);
  }
  var instancedMeshes=new WeakMap();
  function drawMeshInstances(part,matrices) {
    if(!matrices.length)return;
    var batch=instancedMeshes.get(part);
    if(!batch) {
      var vao=gl.createVertexArray();gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,part.buffer);
      bindPackedMeshAttributes(part.vertexStride,8);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,part.indexBuffer);
      var buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      for(var i=0;i<4;i++){gl.enableVertexAttribArray(4+i);gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,64,i*16);gl.vertexAttribDivisor(4+i,1);}
      batch={vao:vao,buffer:buffer,capacity:0};instancedMeshes.set(part,batch);
    }
    gl.bindVertexArray(batch.vao);gl.bindBuffer(gl.ARRAY_BUFFER,batch.buffer);
    if(batch.capacity<matrices.byteLength){gl.bufferData(gl.ARRAY_BUFFER,matrices.byteLength,gl.DYNAMIC_DRAW);batch.capacity=matrices.byteLength;}
    gl.bufferSubData(gl.ARRAY_BUFFER,0,matrices);
    gl.drawElementsInstanced(gl.TRIANGLES,part.n,gl.UNSIGNED_INT,0,matrices.length/16);
  }
  function releaseMesh(mesh) {
    var batch=instancedMeshes.get(mesh);
    if (batch) {
      gl.deleteVertexArray(batch.vao);gl.deleteBuffer(batch.buffer);instancedMeshes.delete(mesh);
    }
    gl.deleteVertexArray(mesh.vao);gl.deleteBuffer(mesh.buffer);gl.deleteBuffer(mesh.indexBuffer);
  }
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
    // The oak has its own seed. Keep the existing random sequence for the next landmarks.
    for (var i = 0; i < 6035; i++) r();
    var leaves = rng(10191);
    ParkMeshes.titanCrown().tufts.forEach(function (bough) {
      var spread = bough[3], hue = leaves();
      var base = hue < .28 ? [76,111,43] : hue > .73 ? [99,132,48] : [63,99,44];
      var n = Math.round(25 + 13 * spread);
      for (var j = 0; j < n; j++) {
        var up = leaves()*2 - 1, az = leaves()*Math.PI*2;
        var ring = Math.sqrt(1 - up*up), fill = .42 + .58*Math.cbrt(leaves());
        var dx = ring*Math.cos(az), dz = ring*Math.sin(az);
        var light = (.66 + .44*Math.max(0,.35*dx+.81*up-.27*dz))*(.87+.28*leaves());
        cl.add(x + bough[0] + dx*spread*fill,bough[1] + up*spread*.68*fill,
               z + bough[2] + dz*spread*.84*fill,mul(base,light),.23 + .20*leaves(),false,true);
      }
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
    // Lamps mapped in OSM outside the park's hand-picked alleys.
    (park.streetFurniture || []).forEach(function (f) {
      if (f.kind !== 'street_lamp' || inside(plazaOpenSightline,f.x,f.z) || inside(bridgeLandingSightline,f.x,f.z)) return;
      var base = f.y || 0;
      for (var ly = 0; ly < 4; ly += 0.12) cl.add(f.x, base + ly, f.z, [52, 52, 56], 0.07, false);
      cl.add(f.x, base + 4.1, f.z, [255, 226, 160], 0.32, true);
      cl.add(f.x, base + 3.95, f.z, [255, 210, 130], 0.22, true);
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
    } else if (lm.kind === 'pier' && !ParkOuting.shortPier.landmark.every(function(v,i){return v===lm.at[i];}) && ParkOuting.dockHeight(x, z) === null) {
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

  var nearTrunk = ParkPerformance.trunkIndex([]);
  function indexTrunks(trees) {
    const parkTrunks=ParkPerformance.trunkIndex(trees);
    if (!city?.parkCut) {
      nearTrunk=parkTrunks;
      return;
    }
    const cityTrunks=ParkPerformance.trunkIndex(trees.filter(([x,z])=>!city.replacesPark(x,z)));
    nearTrunk=(x,z,radius)=>(outbreakScene()?parkTrunks:cityTrunks)(x,z,radius);
  }

  var park = null, cats = null, groundTex = null, albedoTex = null, shadowTex = null, foliageTex = null, ticketAtlasTex = null, rideAtlasTex = null, shoreAtlasTex = null, verandaAtlasTex = null, planetariumAtlasTex = null, groundVAO = null, waterVAO = null, waterVertexCount = 0, rampVAO = null, rampVertexCount = 0, rampBankVertexCount = 0, world = null, stroller = null;
  var city = null, cityGround = null, cityArrival = null, citySignsTex = null, cityAppearanceFallback = null;
  const NO_PARK_CUT=[0,0,0,0];
  const NO_PARK_FACADE_CUTS=[...NO_PARK_CUT,...NO_PARK_CUT];
  var cityLife = null, cityVehicles = null, bridgeRoute = null, cityMapData = null;
  var cityTraffic = null, cityLifeTime = 0;
  var curbFieldTex = null, beachFieldTex = null;
  var asphaltDetailTex = null, earthDetailTex = null, pavementDistanceTex = null, forestContactTex = null, shoreMaskTex = null;
  var ferris = null, jets = null, bottleGPU = null;
  var scanStream = null, detailedScanStream = null, scanRadius = 156, detailedScanRadius = 42;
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
    zoo.feeding=ParkZooFeeding.create();
    zooGPU.feeding={};
    for (var name of ['cart','wheel','branch','trunk']) {
      var geom=new ParkMeshes.Geometry();ParkZooFeeding.model(geom,name);
      var feedingSource={data:new Float32Array(geom.data),n:geom.data.length/10,center:[0,.5,0],radius:4};
      zooGPU.feeding[name]=uploadMeshData(feedingSource);
      zooMeshBytes+=feedingSource.data.byteLength;
    }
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
    if (city && !outbreakScene() && !city.isPark(x,z)) return city.surface(x,z);
    var j = Math.floor((x - park.x0) / park.mpp), i = Math.floor((z - park.z0) / park.mpp);
    if (i < 0 || j < 0 || i >= park.h || j >= park.w) return WATER;
    return cats[i * park.w + j];
  }
  function catAt(x, z) {
    var bridge = ParkMeshes.bridgeSurface(x, z) ?? ParkMeshes.suspension.surface(x, z);
    if (bridge !== null) return bridge;
    return ParkOuting.dockHeight(x, z) === null ? catRaw(x, z) & 31 : PATH;
  }

  function terrainHeight(x,z) {
    if (city && !outbreakScene() && !city.isPark(x,z) && city.contains(x,z)) return city.elevation.height(x,z);
    return ParkMeshes.terrainHeight(x,z);
  }

  function loadImage(url) {
    return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error(url)); }; im.src = url; });
  }

  // ---------------------------------------------------------------- math ---

  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function lookAt(e, t) {
    var z = norm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]);
    var x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
  }
  function ortho(l, r, b, t, n, f) {
    var rl = 1 / (r - l), tb = 1 / (t - b), fn = 1 / (f - n);
    return [2 * rl, 0, 0, 0, 0, 2 * tb, 0, 0, 0, 0, -2 * fn, 0, -(r + l) * rl, -(t + b) * tb, -(f + n) * fn, 1];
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
  var manualKeys = {}, keys = manualKeys;
  var gamepad = ParkGamepad.create(navigator), padFrame = null, padHud = false;
  var game = { mode: 'menu', milk: MILK_START, found: 0, time: 0, bottles: [], starveT: 0, lastTick: 0 };
  var skateArt = null;
  var outing = null, outingGPU = null, carouselGPU = null, horizonGPU = null, pausedMode = null;
  var parkSession, nightSession, roomSession=null, roomClient=null, createRoomOuting;
  var roomPreparing=false, roomPhase='idle', roomListKey='', roomFriends=[];
  var roomColors=['#8ce9c7','#f7be78','#93c7ff','#f2a4c7','#dad27e','#c7adff'];
  var roomNames=[];
  var walkProfile=ParkProfile.open(function () {return window.indexedDB;});
  var savedWalk=null, walkPreset='walk', walkPlace='Центральная аллея', applyingWalk=false;
  var saveStatus='', saveSequence=0, saveProbeAt=0, lastCheckpointAt=0, lastMilestone='', lastSnapshot='';
  var unsavedPhotos={}, photoSequence=0, writeFailed=false, pendingWalkSave=null;
  var journal=ParkJournal.create({action:journalAction});
  var venues = null, orbiter = null, visitors = [], visitorCrowd = null, survival = null;
  var visitorBones = new Float32Array(16 * ParkVisitorModel.boneCount);
  var visitorContacts = new Float32Array(12);
  var visitorDistances = new Float32Array(6);
  var combat = {pitch:-.10,x:0,y:0,drag:null,inside:false,locked:false,canCapture:!!stage.requestPointerLock,
    lockRequest:null,lockDenied:false,fire:new Set(),queued:null,precision:false,rightAim:false,wheelAt:0,wheelDelta:0};
  var photoInput = Object.freeze({});
  var photoUI = ParkPhotoUI.create(canvas,{
    outing:function () { return outing; }, enabled:function () {
      return !isRoomSession() && !calibrationMode && !doomMode && (game.mode==='walk' || game.mode==='free');
    },
    mode:function () { return game.mode==='walk' ? outing.state.mode : game.mode; },
    still:function () { return Math.abs(car.v)<.25; },
    nearRail:function () { return (game.mode==='free' || game.mode==='walk' && outing.state.mode==='walk') && ParkPhoto.atFeedingRail(car,ParkZooFeeding.start); },
    feedingMoment:function () { return ParkZooFeeding.photo(zoo); },
    bearing:function () { return cam.yaw + cam.orbit; }, clearInput:clearKeys, sound:sfx,
    photoSaved:function (id,src) {
      if (!isWalkingSession() && id==='elephant-feeding') {walkProfile.keepBonus(src);return;}
      unsavedPhotos[id]=src; ++photoSequence;
      if (isWalkingSession()) saveWalk();
    }
  });
  var worldUI = ParkWorldUI.create({
    outing:function () { return outing; }, startSurvival:function (event) {
      switchParkMode(true,event);
    },
    home:showParkMenu,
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
      manualKeys.moveRight=right;manualKeys.moveForward=forward;manualKeys.moveSprint=sprint;
    },
    look:function (dx,dy) { if (combatActive()) turnCombat(dx,dy,true); },
    nextWave:function () { if (combatActive()) survival.nextWave(); },
    rearm:function () { if (combatActive()) survival.rearm(); },
    canRearm:function () { return survival.canRearm(); },
    focus:function () { stage.focus({preventScroll:true}); }
  });
  var outingLabels = { walk: 'Пешком', skates: 'На роликах', drive: 'Электромобиль', bike:'Велосипед', scooter:'Самокат',
    train: 'Паровозик', carousel: 'Карусель', fish: 'Рыбалка',
    cafe:'Кафе',gallery:'Тир',attraction:'Аттракцион' };
  var outingControls = {
    drive:'W / S — газ и тормоз · A / D — руль',
    bike:'W / S — ход и тормоз · A / D — руль',
    scooter:'W / S — ход и тормоз · A / D — поворот',
    sail:'W / S — ход · A / D — поворот · Shift — тормоз',
    walk:'WASD / стрелки · Shift — бег · E — действие',
    skates:'Отпусти движение, чтобы затормозить. На асфальте быстрее.'
  };
  var outingYaw = { train: 1.14, carousel: Math.PI, fish: -.31 };

  function playerMode() { return game.mode==='walk' || game.mode==='survival'; }
  function outbreakScene() { return game.mode==='survival' || pausedMode==='survival'; }
  function inPark() { return game.mode === 'play' || game.mode === 'free' || playerMode(); }
  function steerable(mode) { return mode === 'drive' || mode === 'bike' || mode === 'scooter' || mode === 'sail'; }
  function combatActive() { return game.mode==='survival' && survival && !survival.state.over; }

  function combatPrecision() {
    return combatActive() && survival.state.weapon!=='axe' && (combat.precision || combat.rightAim || !!padFrame?.held('lt'));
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
    gamepad.reset();
    padFrame = null;
    padHud = false;
    keys = manualKeys;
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

  var titanOakEntry = null;

  function blockedCircle(x, z, radius, motorized) {
    if (city && !outbreakScene() && !city.readyAt(x,z,radius)) return true;
    return SOLID[catAt(x, z)] || SOLID[catAt(x + radius, z)] || SOLID[catAt(x - radius, z)] ||
      SOLID[catAt(x, z + radius)] || SOLID[catAt(x, z - radius)] ||
      motorized && (ParkOuting.dockHeight(x, z) !== null || ParkMeshes.suspension.height(x, z) !== null) ||
      ParkZoo.solid(x, z, radius) || ParkOutingMeshes.staticBlocked(x, z, radius) ||
      ParkSkateArt.solid(x,z,radius,ParkSkating.station) ||
      ParkIsland.solid(x, z, radius) || ParkPolyfork.solid(x, z, radius) ||
      titanOakEntry && ParkMeshes.titanSolid(titanOakEntry,x,z,radius) ||
      avenueTrain && ParkAvenueTrain.blockedAt(avenueTrain, x, z, radius) || nearTrunk(x, z, radius + .25);
  }

  function walkCameraBlocked(x, y, z, radius) {
    var above = y - terrainHeight(x, z);
    if (above < radius) return true;
    if (above > 7 + radius) return false;
    if (ParkSkateArt.solid(x,z,radius,ParkSkating.station,above)) return true;
    const cityScene=city && !outbreakScene();
    if (cityScene && !city.isPark(x,z,radius) &&
        [[x,z],[x-radius,z],[x+radius,z],[x,z-radius],[x,z+radius]].some(([sx,sz])=>{
          const surface=catRaw(sx,sz)&31;
          return surface===BUILDING || (surface===FENCE && above<2.8+radius && city.replacesPark(sx,sz));
        })) return true;
    // Use taller building footprints and a lower height for fences and kiosks.
    var minCol = Math.max(0, Math.floor((x - radius - park.x0) / park.mpp));
    var maxCol = Math.min(park.w - 1, Math.floor((x + radius - park.x0) / park.mpp));
    var minRow = Math.max(0, Math.floor((z - radius - park.z0) / park.mpp));
    var maxRow = Math.min(park.h - 1, Math.floor((z + radius - park.z0) / park.mpp));
    for (var row = minRow; row <= maxRow; row++) {
      for (var col = minCol; col <= maxCol; col++) {
        if (cityScene && city.replacesPark(park.x0+(col+.5)*park.mpp,park.z0+(row+.5)*park.mpp)) continue;
        var surface = cats[row * park.w + col] & 31;
        if (surface === BUILDING || (surface === FENCE && above < 2.8 + radius)) return true;
      }
    }
    return above<2.4+radius && ParkPolyfork.solid(x,z,radius) || nearTrunk(x, z, .24 + radius) || !!(titanOakEntry && above<1+radius && ParkMeshes.titanSolid(titanOakEntry,x,z,radius));
  }

  function combatOccluded(x,y,z) {
    if (walkCameraBlocked(x,y,z,.038)) return true;
    var above=y-ParkMeshes.terrainHeight(x,z);
    return above<2.35 && (ParkIsland.solid(x,z,.035) || ParkZoo.solid(x,z,.035) ||
      above<1.12 && ParkOutingMeshes.staticBlocked(x,z,.035) ||
      avenueTrain && ParkAvenueTrain.blockedAt(avenueTrain,x,z,.035));
  }

  function waterSurface(x,z) {
    return ParkMeshes.bridgeSurface(x,z) === null ? catAt(x,z) : catRaw(x,z) & 31;
  }

  function openWater(x,z,radius) {
    if (x - radius < park.x0 || z - radius < park.z0 ||
      x + radius >= park.x0 + park.w * park.mpp || z + radius >= park.z0 + park.h * park.mpp) return false;
    var diagonal = radius * Math.SQRT1_2;
    return waterSurface(x,z) === WATER &&
      waterSurface(x - radius,z) === WATER && waterSurface(x + radius,z) === WATER &&
      waterSurface(x,z - radius) === WATER && waterSurface(x,z + radius) === WATER &&
      waterSurface(x - diagonal,z - diagonal) === WATER && waterSurface(x + diagonal,z - diagonal) === WATER &&
      waterSurface(x - diagonal,z + diagonal) === WATER && waterSurface(x + diagonal,z + diagonal) === WATER;
  }

  // Strollers and electric cars use footprints that account for their length.
  var RAD = 0.3;
  function strollerFootprint(x, z, h) {
    var off = stroller.length / 2 - RAD, sx = Math.sin(h) * off, sz = -Math.cos(h) * off;
    return [{x:x-sx,z:z-sz,radius:RAD},{x:x+sx,z:z+sz,radius:RAD}];
  }

  function cityTrafficBlocked(probes,previous) {
    return !!cityTraffic?.actors.length && ParkCityLife.blocked(cityTraffic.actors,probes,previous);
  }

  function blockedAt(x, z, h, moving) {
    const probes=strollerFootprint(x,z,h);
    return probes.some(p=>blockedCircle(p.x,p.z,p.radius)) ||
      (moving && cityTrafficBlocked(probes,strollerFootprint(car.x,car.z,car.heading)));
  }

  function outingChanged(mode,preserveCamera) {
    const roadCar=mode==='drive' && outing.state.vehicle.kind==='car';
    if (!preserveCamera) {
      if (mode === 'walk') cam.yaw += cam.orbit;
      else cam.yaw = car.heading + (outingYaw[mode] || 0);
      cam.orbit = 0;
      cam.top = false;
      cam.pitch = { train:.145, carousel:.33, fish:.27, sail:.22,attraction:.16,gallery:.1,cafe:.22 }[mode] || .25;
      cam.dist = { walk:4.35, drive:roadCar?6.75:5.7, bike:4.65, scooter:4.85, sail:6.15, train:4.95, carousel:5.1, fish:4.55,
        attraction:3.6,gallery:2.7,cafe:4.35 }[mode];
      cam.footReach = 1;
    }
    const beetle=roadCar && outing.state.vehicle.model==='beetle';
    $('outingTitle').textContent = mode === 'sail' || beetle ? outing.state.vehicle.name : roadCar ? 'Машина' : outingLabels[mode];
    $('outingHelp').textContent = outingControls[mode] || '';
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
      document.body.classList.remove('outing-drive', 'outing-mounted', 'outing-sail', 'outing-skates');
      $('outingPrompt').hidden = true;
      $('pad').querySelector('[data-k="turbo"]').textContent = 'турбо';
    }
  }

  function physics(dt) {
    var starving = game.mode === 'play' && game.milk <= 0;
    var fwd = starving ? 0 : Number(keys.up || 0), back = starving ? 0 : Number(keys.down || 0);
    var steerIn = starving ? 0 : Number(keys.right || 0) - Number(keys.left || 0);
    car.steer += (steerIn - car.steer) * (1 - Math.exp(-dt * 10));        // a hand on the handle, not a switch

    var surf = SURF[catAt(car.x, car.z)] || [0.6, 2.4];
    var turbo = keys.turbo && fwd && car.stamina > 0;
    if (turbo) car.stamina = Math.max(0, car.stamina - dt);
    else car.stamina = Math.min(STAMINA, car.stamina + REGEN * dt);
    var top = (turbo ? TURBO : RUN) * state.speedMul * surf[0];
    var target = top * fwd;

    if (fwd && back) {
      car.v = Math.sign(car.v) * Math.max(0, Math.abs(car.v) - BRAKE * dt);
    } else if (fwd && !back) {
      if (car.v < 0) car.v = Math.min(0, car.v + BRAKE * dt);
      else if (car.v < target) car.v = Math.min(target, car.v + PUSH * fwd * state.speedMul * (turbo ? 1.6 : 1) * dt * (1 - 0.6 * car.v / Math.max(target, 0.1)));
      else car.v = Math.max(target, car.v - surf[1] * 2 * dt);
    } else if (back && !fwd) {
      if (car.v > 0) car.v = Math.max(0, car.v - BRAKE * dt);
      else {
        var reverse = -REVERSE * state.speedMul * back;
        car.v = car.v > reverse ? Math.max(reverse, car.v - PUSH * back * dt) : Math.min(reverse, car.v + surf[1] * 2 * dt);
      }
    } else {
      var drag = surf[1] + 0.04 * car.v * car.v;
      car.v = car.v > 0 ? Math.max(0, car.v - drag * dt) : Math.min(0, car.v + drag * dt);
    }
    if (!(fwd && back) && (fwd || back || Math.abs(car.v) > 0.05)) {
      var hx = Math.sin(car.heading) * 0.5, hz = -Math.cos(car.heading) * 0.5;
      var grade = terrainHeight(car.x + hx, car.z + hz) - terrainHeight(car.x - hx, car.z - hz);
      car.v = Math.max(-REVERSE * state.speedMul, Math.min(top, car.v - 6 * grade * dt));
    }

    var sp = Math.abs(car.v);
    var rate = TURN_PIVOT + (TURN_MAX - TURN_PIVOT) * Math.min(1, sp / 1.5);
    rate /= 1 + Math.max(0, sp - 3) * 0.18;
    var dh = car.steer * rate * dt * (car.v < -0.05 ? -1 : 1);
    if (!blockedAt(car.x, car.z, car.heading + dh, true)) car.heading += dh;

    var sx = Math.sin(car.heading), sz = -Math.cos(car.heading);
    var mx = sx * car.v * dt, mz = sz * car.v * dt;
    if (!mx && !mz) return;
    if (!blockedAt(car.x + mx, car.z + mz, car.heading, true)) {
      car.x += mx; car.z += mz; car.odo += sp * dt; car.wheelTravel += car.v * dt; return;
    }
    // Slide along whatever we hit, losing the speed that went into it.
    var canX = !blockedAt(car.x + mx, car.z, car.heading, true), canZ = !blockedAt(car.x, car.z + mz, car.heading, true);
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

  function isWalkingSession() {
    return !!parkSession && outing===parkSession.outing && (game.mode==='walk' || game.mode==='menu' && pausedMode==='walk');
  }

  function isRoomSession() {
    return !!roomSession && outing===roomSession.outing;
  }

  function checkpointLocation() {
    const s=outing.state;
    if (s.mode==='sail') return 'На воде · '+s.vehicle.name;
    if (s.visit.site) return s.visit.site.title;
    if (Math.hypot(car.x-ParkSkating.station.x,car.z-ParkSkating.station.z)<32) return 'Роллер-клуб';
    if (Math.hypot(car.x-ParkZooFeeding.start.x,car.z-ParkZooFeeding.start.z)<42) return 'У вольеров';
    if (Math.hypot(car.x-ParkOuting.dock.x,car.z-ParkOuting.dock.z)<40) return 'Причал';
    if (city && !city.isPark(car.x,car.z) && city.contains(car.x,car.z)) {
      const street=city.streets.find(({id})=>{
        const [x,z]=city.startFor(id);
        return Math.hypot(car.x-x,car.z-z)<70;
      });
      return street?.name || 'Городские кварталы';
    }
    return walkPlace;
  }

  function checkpointEnvironment() {
    return {venues:venues,train:avenueTrain,clock:eveningClock,place:checkpointLocation(),preset:walkPreset,bounds:city?.bounds,
      destination:$('outingPlaces').value,eveningTurn:eveningTurn,setNavigation:function (id,turn) {
        $('outingPlaces').value=id||''; eveningTurn=turn;
      }};
  }

  function milestone() {
    const s=outing.state;
    return [s.mode,s.money,s.caught,s.hotDogs,outing.route.started,outing.route.completed,s.hunt.phase,
      s.hunt.picked.length,s.delivery.phase,s.photo.active,s.photo.completed,s.chase.wins,
      s.race.best,s.visit.site?.id].join('|');
  }

  function walkObjective() {
    return outing.challengeStep()?.label || outing.deliveryStep()?.label || outing.routeStep()?.label || '';
  }

  function renderJournal() {
    if (!journal) return;
    const active=isWalkingSession(), live=active ? outing.club : null, gear=live ? live.state : savedWalk?.club;
    const wallet=active ? outing.state.money : savedWalk?.money ?? 600;
    const allowed=!!live?.permitted(), near=allowed && live.near(), busy=!!live?.active();
    const trial=gear?.trial||{}, job=gear?.errand||{}, checking=job.phase==='active'||job.active===true;
    const otherTask=live && (outing.routeStep() || outing.deliveryStep() || outing.photoTask() ||
      outing.state.chase.active || ['search','return'].includes(outing.state.hunt.phase) ||
      ['countdown','running'].includes(outing.state.race.phase));
    const ready=walkProfile.mode==='ready', canSpend=ready && !writeFailed && saveStatus!=='Сохраняется…';
    const idle=!(busy || otherTask), stopped=Math.abs(car.v||0)<.3;
    let message=saveStatus;
    if (!ready && walkProfile.mode!=='loading') message='Сохранение на устройстве недоступно · прогулка в этой вкладке';
    if (!message && walkProfile.record) {
      const when=new Date(walkProfile.record.savedAt);
      message='Сохранено '+when.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
    }
    const equipment=gear?.loaned ? 'Прокатные ролики' : gear?.equipped ?
      gear.bearings ? 'Ролики с быстрыми подшипниками' : 'Ролики надеты' :
      gear?.owned ? 'Ролики в рюкзаке' : 'Пешком';
    journal.render({location:active ? checkpointLocation() : savedWalk?.place || 'Центральная аллея',
      objective:active ? walkObjective() : savedWalk?.objective,
      positionSaved:!!savedWalk,wallet,equipment,
      saveStatus:message,canSave:active && ready,
      club:{atClub:near,owned:!!gear?.owned,equipped:!!gear?.equipped,bearings:!!gear?.bearings,loaned:!!gear?.loaned,
        blockedReason:live?.activeTrial() ? 'Заверши или прерви слалом.' :
          near && otherTask ? 'Заверши текущее задание, чтобы начать другое.' : '',
        equipHint:!allowed ? 'Ролики можно надеть или снять во время пешей прогулки.' :
          !stopped ? 'Остановись, чтобы надеть или снять ролики.' :
          checking ? 'Проверка отложится. Отмеченные конусы сохранятся.' : '',
        errandProgress:job.index||0,errandCleared:!!job.cleared,errandActive:checking,
        trialGateCount:ParkSkating.gates.length,trialTime:ParkSkating.duration,
        trialBest:trial.best??null,trialWon:!!trial.won,skatesPrice:ParkSkating.prices.skates,bearingsPrice:ParkSkating.prices.bearings,
        canBuySkates:near && canSpend && !gear.owned && wallet>=ParkSkating.prices.skates && !live.activeTrial(),
        canEquip:!!live?.canToggle(),
        canErrand:(allowed && checking) || (near && idle && !job.cleared && stopped),canSlalom:near && idle && stopped,
        canBuyBearings:near && canSpend && gear.owned && !gear.bearings && (job.cleared || trial.won) &&
          wallet>=ParkSkating.prices.bearings && !live.activeTrial(),canGo:!!stroller}});
  }

  function loadSavedWalk() {
    savedWalk=walkProfile.record?.data || null;
    photoUI.restoreAlbum(walkProfile.pictures);
  }

  function returnToSavedWalk(message) {
    ++saveSequence;
    unsavedPhotos={};
    loadSavedWalk();
    if (parkSession?.paused?.game.mode==='walk') {
      parkSession.paused=null;
      parkSession.outing.club.restore(savedWalk?.club || {version:1});
    }
    lastSnapshot=''; lastMilestone='';
    saveStatus=message || 'Прогресс обновлён в другой вкладке';
    if (isWalkingSession()) {
      applyingWalk=true;
      outing.begin();
      outing.club.restore({version:1});
      if (savedWalk) ParkWalkCheckpoint.restore(outing,car,cam,savedWalk,checkpointEnvironment(),
        city ? !city.needsCheckpoint(savedWalk.position) : savedWalk.world!=='city');
      applyingWalk=false;
      pausedMode=null;
      game.mode='menu';
      showMenu();
    }
    else if (game.mode==='menu') {
      if (pausedMode) renderJournal();
      else showMenu();
    }
  }
  walkProfile.onConflict(returnToSavedWalk);

  function saveWalk(manual) {
    if (applyingWalk || !isWalkingSession()) return;
    const data=ParkWalkCheckpoint.take(outing,car,cam,checkpointEnvironment());
    if (city && !city.isPark(car.x,car.z)) data.world='city';
    data.objective=outing.club.activeTrial() ? '' : walkObjective();
    const signature=JSON.stringify(data), album=Object.assign({},unsavedPhotos), version=photoSequence;
    lastCheckpointAt=performance.now(); lastMilestone=milestone();
    savedWalk=data;
    if (writeFailed && !manual || signature===lastSnapshot && !Object.keys(album).length && !manual) return;
    lastSnapshot=signature;
    const seq=++saveSequence;
    saveStatus='Сохраняется…';
    if (game.mode==='menu') renderJournal();
    const applied=walkProfile.save(data,album).then(function (result) {
      if (result==='failed') {
        writeFailed=true;
        returnToSavedWalk('Не удалось сохранить. Изменения отменены. Освободи место и нажми «Сохранить».');
        return;
      }
      if (result==='saved' && version===photoSequence) unsavedPhotos={};
      if (seq!==saveSequence || result==='conflict') return;
      if (result==='saved') {saveStatus='';writeFailed=false;}
      else { lastSnapshot=''; saveStatus='Не удалось сохранить · повтори в меню'; }
      if (game.mode==='menu') renderJournal();
    });
    pendingWalkSave=applied;
    applied.then(function () {if (pendingWalkSave===applied) pendingWalkSave=null;});
  }

  function checkWalkProgress(now) {
    if (!isWalkingSession() || game.mode!=='walk' || applyingWalk || now<saveProbeAt) return;
    saveProbeAt=now+250;
    if (!savedWalk || milestone()!==lastMilestone) {saveWalk(); return;}
    if (now-lastCheckpointAt<1600) return;
    const pos=savedWalk.position, s=outing.state;
    if (!pos || Math.hypot(car.x-pos.x,car.z-pos.z)>.2 || Math.abs(car.heading-pos.heading)>.08 ||
        Math.abs((savedWalk.evening||0)-eveningClock.time())>12 ||
        (s.delivery.phase==='carrying' && Math.abs(s.delivery.remaining-savedWalk.delivery.remaining)>2)) saveWalk();
  }

  function interactOuting() {
    outing.act();
    saveWalk();
  }

  function journalAction(id) {
    if (id==='saveWalk') {saveWalk(true); return;}
    if (id==='clubGo') {
      if (pausedMode==='walk' && outing.club.near() && outing.club.permitted()) {resumeGame();return;}
      startGame('walk');
      positionWalkTour(walkTour('skating'),'skating');
      if (game.mode==='walk') {showMenu();setMenuView('club',true);}
      return;
    }
    if (!isWalkingSession()) return;
    const club=outing.club;
    const checking=club.state.errand.phase==='active';
    const actions={clubBuySkates:()=>walkProfile.mode==='ready' && !writeFailed && club.purchase('skates'),
      clubBuyBearings:()=>walkProfile.mode==='ready' && !writeFailed && club.purchase('bearings'),clubEquip:()=>club.toggle(),
      clubErrand:()=>checking ? club.permitted() && club.cancel() : club.startErrand(),clubSlalom:()=>club.startSlalom()};
    if (actions[id]?.()) {
      const resume=id==='clubSlalom' || (id==='clubErrand' && !checking) || (id==='clubEquip' && club.state.equipped);
      if (resume && pausedMode==='walk') resumeGame();
      saveWalk();
    }
    renderJournal();
  }

  // The park, night and rooms share rendering and keep separate live outings.
  function selectSession(next) {
    const current=isRoomSession() ? roomSession : outing===nightSession.outing ? nightSession : parkSession;
    if (current===next) return;
    const mode=pausedMode || game.mode;
    const running=['walk','free','play'].includes(mode) || (mode==='survival' && !survival.state.over);
    current.paused=running ? {game:{...game,mode},actor:{...car},camera:{...cam},pitch:combat.pitch,doom:doomMode} : null;
    outing=next.outing;
    avenueTrain=next.train;
    if (current===roomSession) {
      roomSession=null;
      roomClient.leave();
      roomFriends=[];
      $('roomHud').hidden=true;
      roomNames.forEach(label=>{label.hidden=true;});
      document.body.classList.remove('room-active');
      window.__stats.room=null;
    }
  }

  function restoreSession(session) {
    const held=session.paused;
    if (!held) return null;
    session.paused=null;
    Object.assign(game,held.game);
    Object.assign(car,held.actor);
    Object.assign(cam,held.camera);
    combat.pitch=held.pitch;
    doomMode=held.doom;
    document.body.classList.toggle('doom',doomMode);
    $('doomScore').hidden=!doomMode;
    return held.game.mode;
  }

  function switchParkMode(toNight,event) {
    const target=toNight ? nightSession : parkSession;
    if (!target) return;
    selectSession(target);
    const mode=restoreSession(target);
    if (mode) {
      pausedMode=mode;
      resumeGame(event);
    } else {
      startGame(toNight ? 'survival' : 'walk',!toNight);
      if (toNight && isMouseActivation(event)) captureCombatMouse();
    }
  }

  function showParkMenu() {
    selectSession(parkSession);
    pausedMode=restoreSession(parkSession);
    game.mode='menu';
    showMenu();
  }

  function cancelCityArrival() {
    if (!cityArrival) return;
    cityArrival=null;
    $('cancelCityLoad').hidden=true;
    statusEl.style.display='none';
  }

  async function prepareCityArea(key,pose,message,failure,stillWanted=()=>true,refresh) {
    if (cityArrival?.key===key) return false;
    const request={key,revision:++menuRevision};
    cityArrival=request;
    const current=()=>cityArrival===request && (game.mode==='menu' || game.mode==='walk') && menuRevision===request.revision && stillWanted();
    statusEl.textContent=message;
    statusEl.style.display='';
    $('cancelCityLoad').hidden=false;
    let ready=false;
    try { ready=await city.prepare(pose,current,refresh); }
    catch (error) { console.warn('City arrival failed',error); }
    if (cityArrival!==request) return false;
    const wanted=current();
    cancelCityArrival();
    if (wanted && !ready) {
      statusEl.textContent=failure;
      statusEl.style.display='';
    }
    return wanted && ready;
  }

  async function restoreCityWalk() {
    const checkpoint=savedWalk;
    let updated=false;
    const ready=await prepareCityArea(checkpoint,checkpoint.position,'Загрузка сохранённого квартала…',
      'Квартал не загрузился. Нажми «Продолжить» ещё раз.',()=>savedWalk===checkpoint,async()=>{
        updated=await walkProfile.refresh();
      });
    if (!ready) return;
    if (updated) loadSavedWalk();
    startGame('walk',true);
  }

  function startGame(mode,restorePosition,session=mode==='survival' ? nightSession : parkSession) {
    if (!stroller || !outing) return;
    if (mode==='walk' && restorePosition && !city && savedWalk?.world==='city') {
      statusEl.textContent='Городская карта не загрузилась. Обнови страницу, чтобы продолжить.';
      statusEl.style.display='';
      return;
    }
    if (mode==='walk' && restorePosition && city?.needsCheckpoint(savedWalk?.position)) {
      restoreCityWalk();
      return;
    }
    cancelCityArrival();
    statusEl.style.display='none';
    if (isWalkingSession()) saveWalk();
    selectSession(session);
    session.paused=null;
    applyingWalk=true;
    if (mode!=='survival') {
      eveningTurn=-1;
      eveningClock.reset();
    }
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
      if (mode==='walk') $('outingPlaces').value = '';
      outing.begin();
      cam.yaw = car.heading;
      if (mode==='walk' && !isRoomSession()) {
        walkPreset=restorePosition && savedWalk?.preset || 'walk';
        walkPlace=restorePosition && savedWalk?.place || 'Центральная аллея';
        if (savedWalk) ParkWalkCheckpoint.restore(outing,car,cam,savedWalk,checkpointEnvironment(),!!restorePosition);
        if (restorePosition && savedWalk) outingChanged(outing.state.mode,true);
      }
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
    applyingWalk=false;
    if (mode==='walk') queueMicrotask(function () {if (game.mode==='walk') saveWalk();});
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
    if (id === 'city' || id?.startsWith('city-')) return city?.startFor(id) || null;
    if (id==='transport' && !city) return null;
    if (id === 'feeding') {
      var start=ParkZooFeeding.start;
      return [start.x,start.z,start.heading];
    }
    if (id === 'evening') return [139,-238,1.57];
    if (id === 'titan') return ParkMeshes.titanTour;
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

  async function beginWalkTour(id) {
    const stop=walkTour(id);
    if (!stop || !outing) return;
    if (city?.startFor(id)) {
      const [x,z]=stop;
      if (city.needsCheckpoint({x,z}) && !await prepareCityArea(id,{x,z},'Загрузка квартала…',
        'Квартал не загрузился. Выбери маршрут ещё раз.')) return;
      if (outing.walkBlocked(x,z) && !visitorCrowd.blocked(x,z)) {
        statusEl.textContent='Старт перекрыт. Выбери другой маршрут.';
        statusEl.style.display='';
        return;
      }
    }
    startGame('walk');
    positionWalkTour(stop,id);
    if (new URLSearchParams(location.search).get('drive') === '1' && outing.state.roadCars.length) {
      let nearest = null, bestD = 90;
      for (const rc of outing.state.roadCars) {
        const d = Math.hypot(rc.x - car.x, rc.z - car.z);
        if (d < bestD) { bestD = d; nearest = rc; }
      }
      if (nearest) {
        car.x = nearest.x; car.z = nearest.z; car.heading = nearest.heading; car.v = 0;
        outing.act();
        cam.yaw = car.heading; cam.orbit = 0;
      }
    }
    if (document.activeElement && document.activeElement !== stage) document.activeElement.blur?.();
    stage.focus({preventScroll:true});
  }

  const roomErrors={
    unavailable:'Сервер комнаты недоступен. Попробуй ещё раз.',
    name:'Введи ник до 24 символов.',
    world:'Версия карты отличается от сервера. Обнови страницу.',
    missing:'Комната уже закрыта или ссылка устарела.',
    full:'В комнате уже шестеро.',
    busy:'Сервер занят. Попробуй через минуту.',
    expired:'Время на переподключение истекло. Войди снова по приглашению.',
    replaced:'Эта сессия открыта в другой вкладке.',
    protocol:'Версии мультиплеера различаются. Обнови страницу.',
    pose:'Сервер прервал соединение. Войди снова.',
  };

  function updateRoom(state) {
    const inRoom=state.phase==='ready' || state.phase==='reconnecting';
    const players=state.players;
    const count=players.filter(player=>player.online).length;
    $('roomForm').hidden=inRoom;
    $('roomDetails').hidden=!inRoom;
    $('roomJoin').disabled=roomPreparing || state.phase==='joining';
    $('roomName').disabled=$('roomJoin').disabled;
    $('roomCopy').disabled=!state.room;
    setText($('roomPresence'),state.phase==='reconnecting' ? 'Переподключение…' : 'В комнате '+count+' из '+ParkRoomProtocol.LIMIT);
    if (inRoom && roomPhase!==state.phase) {
      setText($('roomNotice'),state.phase==='reconnecting' ? 'Переподключение…' : '');
    }
    if (state.phase==='ready' && roomPhase==='reconnecting') {
      // Requests rejected during the interruption can be retried immediately.
      for (const stream of [world,meshes,scanStream,detailedScanStream,city?.stream]) stream?.failed.clear();
    }
    roomPhase=state.phase;
    if (!inRoom) $('roomLink').hidden=true;
    const key=JSON.stringify(players.map(({id,name,online})=>[id,name,online]));
    if (key===roomListKey) return;
    roomListKey=key;
    $('roomPlayers').replaceChildren(...players.map(player=>{
      const item=document.createElement('li');
      item.style.setProperty('--friend-color',roomColors[player.slot]);
      item.textContent=player.name+(player.id===state.id ? ' (ты)' : player.online ? '' : ' · переподключается');
      return item;
    }));
  }

  function showRoomMenu() {
    if (!roomClient) return;
    setMenuView('room');
    const joining=!!ParkMultiplayer.inviteAt(location.href);
    setText($('roomTitle'),isRoomSession() ? 'Комната друзей' : joining ? 'Приглашение в комнату' : 'Играть с друзьями');
    setText($('roomJoin'),joining ? 'Войти в комнату' : 'Создать комнату');
    updateRoom(roomClient.state);
    (isRoomSession() ? $('roomContinue') : $('roomName')).focus({preventScroll:true});
  }

  function enterRoom(slot) {
    if (game.mode!=='menu' || menuView!=='room') {roomClient.leave();return;}
    const start=city.startFor(ParkRoomProtocol.START);
    // The six slots are spaced along the sidewalk at the same entrance.
    const spread=(slot-2.5)*.84;
    const pose=[start[0]-.972*spread,start[1]+.236*spread,start[2]];
    const train=ParkAvenueTrain.make();
    roomSession={outing:createRoomOuting(train),train,paused:null,previous:outing===nightSession.outing ? nightSession : parkSession,
    evening:eveningClock.time(),turn:eveningTurn,destination:$('outingPlaces').value};
    startGame('walk',false,roomSession);
    const spawn=[pose,start].find(([x,z])=>!outing.walkBlocked(x,z));
    if (!spawn) {leaveRoom('Тротуар у Lexica не загрузился. Войди ещё раз.');return;}
    positionWalkTour(spawn,'');
    outing.club.restore({version:1,owned:true});
    $('roomHud').hidden=false;
    document.body.classList.add('room-active');
    roomClient.publish(car.x,car.z,car.heading,0,'walk');
  }

  function leaveRoom(message) {
    if (isRoomSession()) {
      const {previous,evening,turn,destination}=roomSession;
      selectSession(previous);
      pausedMode=restoreSession(previous);
      eveningClock.restore(evening);
      eveningTurn=turn;
      $('outingPlaces').value=destination;
      game.mode='menu';
      showMenu();
    }
    if (message) {
      showRoomMenu();
      setText($('roomNotice'),message);
    }
  }

  async function submitRoom(event) {
    event.preventDefault();
    if (!roomClient || roomPreparing || roomClient.state.phase!=='idle') return;
    const room=ParkMultiplayer.inviteAt(location.href);
    const name=ParkRoomProtocol.nickname($('roomName').value);
    if (!name) {setText($('roomNotice'),roomErrors.name);return;}
    const [x,z]=city.startFor(ParkRoomProtocol.START);
    roomPreparing=true;
    updateRoom(roomClient.state);
    setText($('roomNotice'),'Загрузка квартала…');
    const ready=!city.needsCheckpoint({x,z}) || await prepareCityArea('friends',{x,z},
      'Загрузка квартала…','Квартал не загрузился. Попробуй ещё раз.',()=>menuView==='room');
    roomPreparing=false;
    updateRoom(roomClient.state);
    if (!ready || menuView!=='room') {
      setText($('roomNotice'),ready ? '' : 'Квартал не загрузился. Попробуй ещё раз.');
      return;
    }
    setText($('roomNotice'),'Подключение…');
    roomClient.join(room,name);
  }

  function setupRooms(stream, manifest, createOuting) {
    const version=ParkRoomProtocol.worldVersion(stream,manifest);
    const config=document.querySelector('meta[name=park-room-server]');
    const address=ParkMultiplayer.endpoint(location.href,config.content.trim(),config.dataset.origin);
    if (!city?.startFor(ParkRoomProtocol.START) || !version || !address) return;
    createRoomOuting=createOuting;
    roomClient=ParkMultiplayer.create({address,world:version,bounds:city.bounds,changed:updateRoom,entered:enterRoom,
      ended:code=>leaveRoom(roomErrors[code] || roomErrors.unavailable)});
    $('roomEntry').hidden=false;
    $('roomJoin').disabled=false;
    window.addEventListener('online',()=>roomClient.recover());
    roomNames=roomColors.map(color=>{
      const label=document.createElement('span');
      label.className='room-name';
      label.hidden=true;
      label.style.setProperty('--friend-color',color);
      $('roomNames').append(label);
      return label;
    });
  }

  var eveningTurns=[[139,-250.5],[138.5,-251],[139.5,-252],[157,-252],[170.5,-252.5],[188,-252.5],[205.5,-252]], eveningTurn=-1;

  function positionWalkTour(stop, id) {
    if (!stop) return;
    var x=stop[0], z=stop[1];
    if (outing.walkBlocked(x,z)) {
      if (!visitorCrowd.blocked(x,z)) return;
      var offset=[[.8,0],[-.8,0],[0,.8],[0,-.8],[.65,.65],[-.65,.65],[.65,-.65],[-.65,-.65]]
        .find(function ([dx,dz]) { return !outing.walkBlocked(x+dx,z+dz); });
      if (!offset) return;
      x+=offset[0];z+=offset[1];
    }
    Object.assign(car,{x:x,z:z,heading:stop[2]});
    Object.assign(cam,{yaw:car.heading,orbit:0,pitch:.18,dist:5,top:false});
    if (game.mode==='walk' && id) {
      walkPreset=id;
      var button=Array.from(document.querySelectorAll('[data-start-tour]')).find(function (el) {return el.dataset.startTour===id;});
      walkPlace=button?.querySelector('strong')?.textContent ||
        Array.from($('outingPlaces').options).find(function (option) {return option.value===id;})?.textContent || 'Центральная аллея';
    }
    if (id === 'safari') outing.trackDelivery();
    if (id==='transport') $('outingPlaces').value='city-road';
    if (id === 'evening') {
      eveningClock.startEarly();
      eveningTurn=0;
      $('outingPlaces').value='shore';
    }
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

  var parkAudio=ParkAudio.create(doomMusic,ParkZoo), mixAt=0, warmedAudio=false;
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
    if (document.hidden) clearKeys();
    if (!document.hidden && game.mode==='menu' && !pausedMode && outing && walkProfile.mode==='ready') {
      walkProfile.refresh().then(function (changed) {if (changed) returnToSavedWalk();});
    }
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
    if(cat===SAND || cat===OUTSIDE || cat===WATER)return null;
    return 'step-hard';
  }

  function footContact(x,z,side,fast) {
    if(!parkAudio.ready())return;
    var material=stepMaterial(x,z);
    if(!material)return;
    parkAudio.shot(material,{pan:side*.11,volume:fast?1.06:.79,rate:fast?1.06:1,variation:.14});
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
    var yaw=cam.yaw+cam.orbit, earHeight=terrainHeight(car.x,car.z)+1.55;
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
    var tramNear=null, tramDist=Infinity;
    if (active && !doomMode && cityTraffic?.actors?.length) {
      for (var ti=0; ti<cityTraffic.actors.length; ti++) {
        var ta=cityTraffic.actors[ti];
        if (ta.type!=='tram') continue;
        var td=Math.hypot(ta.x-car.x,ta.z-car.z);
        if (td<tramDist) { tramDist=td; tramNear=ta; }
      }
      if (tramNear && tramDist<18) parkAudio.tramBell?.(tramNear);
    }
    var trainVol = active&&!doomMode ? engine.volume*Math.min(.36,.05+avenueTrain.speed*.073) : 0;
    var trainPan = engine.pan, trainRate = Math.min(1.25,.72+avenueTrain.speed*.10);
    if (tramNear && tramDist<52) {
      var tramSp = ParkAudio.spatial(tramNear, {x:car.x,y:1.6,z:car.z,yaw:cam.yaw+cam.orbit}, 52);
      var tramVol = tramSp.volume * .30;
      if (tramVol > trainVol) { trainVol = tramVol; trainPan = tramSp.pan; trainRate = .86; }
    }
    parkAudio.layer('train',trainVol,trainPan,trainRate);
    var keeperCart=zoo?.feeding, cartAudio=active&&!doomMode&&keeperCart?.rolling ?
      ParkAudio.spatial(keeperCart.cart,{x:car.x,y:1.45,z:car.z,yaw:cam.yaw+cam.orbit},35) : {volume:0,pan:0};
    parkAudio.layer('zoo-cart',cartAudio.volume*.92,cartAudio.pan,.80);
    parkAudio.layer('wheel',rolling*.26,0,.74+rolling*.41);
    parkAudio.layer('bike',pedaling*.27,0,.75+pedaling*.45);
    parkAudio.layer('wake',wake*.28,0,.78+wake*.32);
    parkAudio.layer('ride',ride);
    var isRain = state.weather === 'rain' ? 1 : 0;
    var nightAmt = state.night ? 1 : Math.max(0, (sceneEvening.dusk - .35) / .65);
    var suspense = 0;
    if (active && game.mode === 'survival' && survival && !survival.state.over) {
      var nearestEnemy = 28;
      survival.state.enemies.forEach(function (e) {
        var d = Math.hypot(e.x - car.x, e.z - car.z);
        if (d < nearestEnemy) nearestEnemy = d;
      });
      suspense = Math.max(.18, Math.min(1, 1 - nearestEnemy / 26));
    }
    parkAudio.ambienceState?.({
      indoor: active && mode === 'cafe',
      rain: active ? isRain : 0,
      night: natural ? nightAmt : 0,
      suspense: suspense
    });
  }

  // ---------------------------------------------------------------- draw ---

  var resolution = ParkPerformance.adaptiveResolution(60), gpuTimer = ParkPerformance.gpuTimer(gl);
  var previewMode = new URLSearchParams(location.search).has('preview');
  var streamSchedules = new WeakMap();
  function updateStream(stream,x,z,radius,now) {
    var schedule=streamSchedules.get(stream);
    if(!schedule)schedule={x:Infinity,z:Infinity,radius:0,at:-Infinity},streamSchedules.set(stream,schedule);
    var moved=Math.hypot(x-schedule.x,z-schedule.z)>4 || radius!==schedule.radius;
    if(moved || (now-schedule.at>=120 && stream.pending.size<stream.limit)) {
      stream.update(x,z,radius);schedule={x:x,z:z,radius:radius,at:now};streamSchedules.set(stream,schedule);
    }
  }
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
  var paletteUniforms = {}, accentUniforms = {};
  function cachedColor(value) {
    return accentUniforms[value] || (accentUniforms[value]=hex(value));
  }
  var eveningClock=ParkAtmosphere.eveningClock(), noon=ParkAtmosphere.sampleEvening(0);
  var sceneEvening=noon, eveningEnabled=false, eveningLampMesh=null;
  function updateEvening(dt) {
    var walking=(game.mode==='walk'||pausedMode==='walk')&&!calibrationMode&&!previewMode
      && !benchmark&&!streamTest&&!doomMode;
    eveningEnabled=walking&&state.natural&&state.palette==='source';
    eveningClock.tick(dt,eveningEnabled&&game.mode==='walk'&&!state.night);
    sceneEvening=eveningEnabled&&!state.night?eveningClock.sample():noon;
    window.__stats.evening={seconds:eveningClock.time(),progress:sceneEvening.progress,warmth:sceneEvening.warmth,
      dusk:sceneEvening.dusk,shadows:sceneEvening.shadow,fixtures:eveningEnabled?(state.night?1:sceneEvening.progress):0};
  }
  function weatherVec() {
    if (calibrationMode) return [0, 0];
    return [state.weather === 'rain' ? 1 : 0, state.weather === 'mist' ? 1 : 0];
  }
  function atmosphereUniforms(u) {
    var w = weatherVec();
    if (u.uSunDirection) gl.uniform3fv(u.uSunDirection,sceneEvening.sun);
    if (u.uEvening) gl.uniform4f(u.uEvening,sceneEvening.warmth,sceneEvening.dusk,
      eveningEnabled?(state.night?1:sceneEvening.progress):0,sceneEvening.shadow);
    if (u.uWeather) gl.uniform2f(u.uWeather, w[0], w[1]);
  }
  function colorUniforms(u) {
    var mode = doomMode ? 0 : state.palette === 'accent' ? 0 : state.palette === 'source' ? 1 : 2;
    gl.uniform1i(u.uMode, mode);
    gl.uniform3fv(u.uAccent, doomMode ? [1, 0.09, 0.025] : cachedColor(state.accent));
    gl.uniform3fv(u.uBg, bgColor());
    if (mode === 2) {
      var pal = PALETTES[state.palette], flat = paletteUniforms[state.palette];
      if(!flat) {
        flat=paletteUniforms[state.palette]=new Float32Array(48);
        pal.forEach(function (c, i) { flat.set(hex(c), i * 3); });
      }
      gl.uniform3fv(u.uPal, flat);
      gl.uniform1i(u.uPalN, pal.length);
      gl.uniform1f(u.uSpread, state.dither ? SPREAD[state.palette] : 0);
    }
    gl.uniform1f(u.uDither, state.dither ? 1 : 0);
    gl.uniform1f(u.uNatural, state.natural ? 1 : 0);
    var outbreak=outbreakScene();
    gl.uniform1f(u.uDay, doomMode || state.night ? 0 : outbreak ? .18 : sceneEvening.daylight);
    gl.uniform1f(u.uLight, doomMode ? .65 : outbreak ? .77 : state.night ? .5 : sceneEvening.light);
    atmosphereUniforms(u);
  }
  function bgColor() {
    if (doomMode) return [.09,.004,.003];
    if (outbreakScene()) return [.17,.16,.25];
    if (state.night) return state.natural && state.palette==='source' ? [.032,.048,.095] : [10/255,10/255,10/255];
    return state.palette==='accent' ? [10/255,10/255,10/255] : state.natural ? sceneEvening.background : [.61,.74,.86];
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
  var shoreMirror = null;
  var waterWake = ParkWake.create();
  var reflectedMeshKinds = new Set(['forest', 'outingShore', 'shoreRoof', 'shoreMooring', 'khutorok', 'building', 'facadeSector', 'suspensionBridge', 'islandDetail', 'titanOak', 'shortPier']);
  var t0 = performance.now();

  function vesselBob(time,vessel) { return ParkWater.LEVEL+.035+.024*Math.sin(time*2.05+vessel.along); }
  function vesselModel(time, vessel) {
    var base = yawMat(vessel.heading, vessel.x, vesselBob(time, vessel), vessel.z);
    return vessel.roll ? mat4mul(base, rollMat(vessel.roll)) : base;
  }
  function vesselMesh(vessel) {
    return outingGPU[vessel.model || (vessel.kind === 'boat' ? 'rowboat' : 'catamaran')];
  }
  function vesselParts(vessel,time,draw) {
    var root=vesselModel(time,vessel);
    draw(vesselMesh(vessel),root);
    if(vessel.kind==='boat')[-1,1].forEach(function(side){
      var oar=ParkOuting.oarPose(vessel,side);
      var pivot=yawMat(oar.yaw,side*.582,.417,.34);
      draw(outingGPU[side<0?'rowOarLeft':'rowOarRight'],mat4mul(root,mat4mul(pivot,rollMat(oar.tilt))));
    });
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

  function drawShoreReflection(view, fov, aspect, time, dock, far, vessels, rider, showVisitors) {
    var target = shoreMirrorTarget();
    if (!target) return null;
    // Mirror around the lowered water plane while keeping the same screen projection.
    var mirrored=view.slice();
    for(var column=4;column<8;column++)mirrored[column]=-mirrored[column];
    for(var column=12;column<16;column++)mirrored[column]=view[column]+2*ParkWater.LEVEL*view[column-8];
    var projection = perspective(fov, aspect, .30, far);
    var light = outbreakScene() ? .65 : state.night ? .5 : sceneEvening.light, calls = 0, triangles = 0, points = 0;
    function nearby(x, z) { return Math.hypot(x - dock.x, z - dock.z) < far; }
    function visible(x, y, z, radius) { return ParkPerformance.visible(mirrored, x, y, z, radius, fov, aspect, far); }
    function part(mesh, transform, count) {
      gl.uniformMatrix4fv(mirrorMesh.uModel, false, transform);
      gl.bindVertexArray(mesh.vao);
      drawMesh(mesh,count);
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
    gl.uniform1f(mirrorMesh.uTime,time);
    gl.uniform1f(mirrorMesh.uLight,light);gl.uniform1f(mirrorMesh.uWaterLevel,ParkWater.LEVEL);
    atmosphereUniforms(mirrorMesh);
    meshes.resident.forEach(function (item) {
      var mesh = item.value, center = mesh.center;
      if (reflectedMeshKinds.has(item.entry.kind) && nearby(center[0], center[2]) &&
        visible(center[0], center[1], center[2], mesh.radius)) {
        part(mesh, IDENT, mesh.forestLod ? mesh.forestLod.trunkVertices : mesh.n);
      }
    });
    if (eveningLampMesh && nearby(212,-240) && visible(212,2,-240,60)) part(eveningLampMesh,IDENT,eveningLampMesh.n);
    vessels.forEach(function (vessel) {
      if (!nearby(vessel.x, vessel.z) || !visible(vessel.x, .5, vessel.z, 2.2)) return;
      vesselParts(vessel,time,function(mesh,model){part(mesh,model,mesh.n);});
    });
    if (rider && visible(rider.x, rider.y, rider.z, 1.2)) {
      var body = seatedModel(rider);
      part(outingGPU.body, body, outingGPU.body.n);
      part(outingGPU.seatedLegs, body, outingGPU.seatedLegs.n);
    }
    if (showVisitors) {
      drawVisitors(mirrorMesh,function (x,y,z) { return nearby(x,z) && visible(x,y,z,1.1); },part);
    }
    gl.frontFace(gl.CCW);

    gl.useProgram(mirrorPoint.prog);
    gl.uniformMatrix4fv(mirrorPoint.uView, false, mirrored);
    gl.uniformMatrix4fv(mirrorPoint.uProj, false, projection);
    gl.uniform1f(mirrorPoint.uFocal, target.height / (2 * Math.tan(fov / 2)));
    gl.uniform1f(mirrorPoint.uLight,light);gl.uniform1f(mirrorPoint.uWaterLevel,ParkWater.LEVEL);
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

  var KRASNAYA_AXIS = [
    [-6624.6, -1841.8], [-6547.9, -2141.8], [-6487.6, -2441.8], [-6392.9, -2741.8],
    [-6326.0, -3041.8], [-6273.5, -3341.8], [-6175.0, -3641.8], [-6116.7, -3941.8],
    [-6009.3, -4241.8], [-5928.7, -4541.8], [-5891.5, -4841.8]
  ];
  function ensureKrasnayaLights() {
    if (krasnayaLightsGPU || !city || !city.elevation) return krasnayaLightsGPU;
    var pts = [];
    krasnayaStreetLamps.length = 0;
    function pushLight(x, y, z, r, g, b, sz, phase) {
      pts.push(x, y, z, r, g, b, sz, phase);
    }
    var hAt = function (x, z) { return city.elevation.height(x, z); };
    var distAcc = 0, nextSpan = 6, nextArch = 10, nextTree = 8, nextLamp = 4;
    for (var s = 0; s < KRASNAYA_AXIS.length - 1; s++) {
      var a = KRASNAYA_AXIS[s], b = KRASNAYA_AXIS[s + 1];
      var dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      var ux = dx / len, uz = dz / len, rx = -uz, rz = ux;
      for (var t = 0; t < len; t += 2) {
        var cx = a[0] + ux * t, cz = a[1] + uz * t, d = distAcc + t;
        var gy = hAt(cx, cz);
        var isBoulevard = cz < -3550 && cz > -4720;
        // Street lamps for dynamic point lights on wet asphalt
        if (d >= nextLamp) {
          nextLamp = d + 24;
          [-12.5, 12.5].forEach(function (side) {
            var lx = cx + rx * side, lz = cz + rz * side;
            krasnayaStreetLamps.push({ x: lx, y: hAt(lx, lz) + 5.6, z: lz, r: 26, col: [1.48, .92, .42] });
          });
        }
        // Overhead festive catenary garlands ("starry sky") across Krasnaya
        if (d >= nextSpan) {
          nextSpan = d + (isBoulevard ? 14 : 20);
          var halfSpan = isBoulevard ? 13.5 : 12.5;
          var count = isBoulevard ? 19 : 15;
          for (var i = 0; i < count; i++) {
            var f = i / (count - 1), u = (f - .5) * 2;
            var sag = (1 - u * u) * 1.15;
            var px = cx + rx * (u * halfSpan), pz = cz + rz * (u * halfSpan);
            var py = gy + 7.6 - sag;
            var warm = (i % 3 === 0) ? [1.75, 1.48, 1.05] : [1.85, 1.24, .52];
            pushLight(px, py, pz, warm[0], warm[1], warm[2], i === Math.floor(count / 2) ? .34 : .20, d * .37 + i * 1.3);
          }
          // Glowing central star emblem hanging from the span
          if (isBoulevard && Math.abs(cz + 4286) > 28) {
            var sy = gy + 6.45;
            pushLight(cx, sy, cz, 2.2, 1.85, 1.15, .52, d * .21);
            for (var k = 0; k < 6; k++) {
              var ang = k * Math.PI / 3;
              pushLight(cx + rx * Math.cos(ang) * .65, sy + Math.sin(ang) * .65, cz + rz * Math.cos(ang) * .65,
                1.95, 1.52, .78, .22, d + k);
            }
          }
        }
        // Iconic Alexandrovsky Boulevard light arches over the central promenade
        if (isBoulevard && d >= nextArch && Math.abs(cz + 4286) > 26) {
          nextArch = d + 26;
          var archW = 4.6, archH = 5.4, steps = 21;
          for (var ai = 0; ai < steps; ai++) {
            var theta = Math.PI * ai / (steps - 1);
            var off = Math.cos(theta) * archW;
            var ay = gy + 1.2 + Math.sin(theta) * archH;
            var ax = cx + rx * off, az = cz + rz * off;
            pushLight(ax, ay, az, 1.95, 1.38, .62, .25, d * .19 + ai * .7);
          }
        }
        // LED-wrapped trees along both sides of the promenade
        if (d >= nextTree && Math.abs(cz + 4286) > 22) {
          nextTree = d + (isBoulevard ? 18 : 26);
          [-1, 1].forEach(function (side) {
            var tx = cx + rx * side * (isBoulevard ? 6.8 : 9.8);
            var tz = cz + rz * side * (isBoulevard ? 6.8 : 9.8);
            var ty = hAt(tx, tz);
            for (var ti = 0; ti < 14; ti++) {
              var frac = ti / 13;
              var ang = ti * 1.45 + side * 2.1;
              var rad = .22 + Math.pow(frac, 1.3) * 1.35;
              var py = ty + 1.3 + frac * 4.2;
              pushLight(tx + Math.cos(ang) * rad, py, tz + Math.sin(ang) * rad,
                1.72, 1.18, .48, .19, tx * .13 + ti);
            }
          });
        }
      }
      distAcc += len;
    }
    // Contour lights on the Triumphal Arch at Krasnaya / Babushkina
    var archX = -6002.0, archZ = -4286.0, archY = hAt(archX, archZ);
    var archYaw = 0.23, ac = Math.cos(archYaw), as = Math.sin(archYaw);
    function archPt(lx, ly, lz, r, g, b, sz, ph) {
      pushLight(archX + lx * ac - lz * as, archY + ly, archZ + lx * as + lz * ac, r, g, b, sz, ph);
    }
    for (var bx = -5.8; bx <= 5.81; bx += .95) {
      archPt(bx, 8.65, 1.65, 2.0, 1.45, .65, .28, bx);
      archPt(bx, 8.65, -1.65, 2.0, 1.45, .65, .28, bx + 3);
      archPt(bx, 6.42, 1.60, 1.8, 1.25, .52, .22, bx + 6);
      archPt(bx, 6.42, -1.60, 1.8, 1.25, .52, .22, bx + 9);
    }
    for (var ay = 1.6; ay <= 6.2; ay += 1.1) {
      [-5.6, -2.9, 2.9, 5.6].forEach(function (px, idx) {
        archPt(px, ay, 1.55, 1.75, 1.22, .50, .20, ay + idx);
        archPt(px, ay, -1.55, 1.75, 1.22, .50, .20, ay + idx + 4);
      });
    }
    archPt(0, 11.9, 0, 2.3, 1.9, 1.0, .55, 0);
    var data = new Float32Array(pts);
    var vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);
    krasnayaLightsGPU = { vao: vao, buf: buf, count: data.length / 8 };
    return krasnayaLightsGPU;
  }

  function ensureKrasnayaParkedCars() {
    if (krasnayaParkedCars || !city || !city.elevation) return krasnayaParkedCars;
    var list = [];
    var avoid = [
      [-6010, -4256], [-5984.5, -4256], [-6002, -4286],
      [-6518, -1832], [-6624, -1832], [-6275, -3120]
    ];
    function addRow(points, lateralOffset, step, flipHeading, seed) {
      var dist = 0, next = 8 + (seed % 5);
      for (var i = 0; i < points.length - 1; i++) {
        var a = points[i], b = points[i + 1];
        var dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
        var ux = dx / len, uz = dz / len, rx = -uz, rz = ux;
        var hdg = Math.atan2(dx, -dz) + (flipHeading ? Math.PI : 0);
        for (var t = 0; t < len; t += 1) {
          if (dist + t < next) continue;
          var x = a[0] + ux * t + rx * lateralOffset;
          var z = a[1] + uz * t + rz * lateralOffset;
          next = dist + t + step + ((Math.abs(Math.floor(x * 7 + z * 3)) % 3) * 1.8);
          var blocked = false;
          for (var k = 0; k < avoid.length; k++) {
            if (Math.hypot(x - avoid[k][0], z - avoid[k][1]) < 15) { blocked = true; break; }
          }
          if (blocked) continue;
          var hash = Math.abs(Math.floor(x * 13 + z * 19 + seed * 31));
          if (hash % 5 === 0) continue; // natural gaps between parked cars
          list.push({
            x: x, y: city.elevation.height(x, z), z: z,
            heading: hdg + ((hash % 7) - 3) * .012,
            color: hash % 6
          });
        }
        dist += len;
      }
    }
    var alexRoad = [[-6120.2, -3901.8], [-6050.2, -4141.8], [-5980.2, -4391.8], [-5920.2, -4661.8]];
    var teatRoad = [[-6390.2, -2761.8], [-6325.2, -3041.8], [-6290.2, -3221.8], [-6245.2, -3421.8]];
    var southRoad = [[-6575.0, -2140.0], [-6592.0, -1980.0], [-6608.0, -1860.0], [-6635.0, -1720.0], [-6662.0, -1580.0]];
    // Curbside parked rows strictly on asphalt lanes of Alexandrovsky Blvd + Krasnaya St
    addRow(alexRoad, -7.8, 8.5, true, 1);
    addRow(alexRoad, 41.2, 8.5, false, 3);
    addRow(teatRoad, -5.2, 9.0, true, 4);
    addRow(teatRoad, 5.4, 9.2, false, 5);
    addRow(southRoad, -5.0, 8.6, true, 6);
    addRow(southRoad, 5.2, 9.0, false, 7);
    krasnayaParkedCars = list;
    return krasnayaParkedCars;
  }

  function drawKrasnayaParkedCars(shader, view, fov, aspect, far) {
    if (!city || !cityVehicles || !cityVehicles.cars) return 0;
    if (Math.abs(car.x + 6250) > 650 || car.z > -1500 || car.z < -4900) return 0;
    var parked = ensureKrasnayaParkedCars();
    if (!parked || !parked.length) return 0;
    var calls = 0;
    for (var i = 0; i < parked.length; i++) {
      var pc = parked[i];
      if (!ParkPerformance.visible(view, pc.x, pc.y + 1.1, pc.z, 2.5, fov, aspect, far)) continue;
      var mesh = cityVehicles.cars[pc.color];
      gl.uniformMatrix4fv(shader.uModel, false, yawMat(pc.heading, pc.x, pc.y, pc.z));
      gl.bindVertexArray(mesh.vao);
      drawMesh(mesh);
      calls++;
    }
    if (calls) gl.uniformMatrix4fv(shader.uModel, false, IDENT);
    return calls;
  }

  function drawKrasnayaLights(view, proj, focal, time, nightGlow, mirrorPlane) {
    if (nightGlow < .12 || !city) return 0;
    if (Math.abs(car.x + 6250) > 650 || car.z > -1550 || car.z < -5100) return 0;
    var gpu = ensureKrasnayaLights();
    if (!gpu || !gpu.count) return 0;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.useProgram(festiveProg.prog);
    gl.uniformMatrix4fv(festiveProg.uView, false, view);
    gl.uniformMatrix4fv(festiveProg.uProj, false, proj);
    gl.uniform1f(festiveProg.uFocal, focal);
    gl.uniform1f(festiveProg.uTime, time);
    gl.uniform1f(festiveProg.uGlow, nightGlow);
    gl.uniform1f(festiveProg.uMirrorPlane, mirrorPlane);
    gl.bindVertexArray(gpu.vao);
    gl.drawArrays(gl.POINTS, 0, gpu.count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    return 1;
  }

  function drawCityReflection(view, fov, aspect, time, planeY, far, nightGlow) {
    var target = shoreMirrorTarget();
    if (!target || !city) return null;
    var mirrored = view.slice();
    for (var column = 4; column < 8; column++) mirrored[column] = -mirrored[column];
    for (var column = 12; column < 16; column++) mirrored[column] = view[column] + 2 * planeY * view[column - 8];
    var projection = perspective(fov, aspect, .30, far);
    var light = state.night ? .5 : sceneEvening.light, calls = 0, triangles = 0;

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.frontFace(gl.CW);
    gl.useProgram(mirrorMesh.prog);
    gl.uniformMatrix4fv(mirrorMesh.uView, false, mirrored);
    gl.uniformMatrix4fv(mirrorMesh.uProj, false, projection);
    gl.uniformMatrix4fv(mirrorMesh.uModel, false, IDENT);
    gl.uniform1f(mirrorMesh.uTime, time);
    gl.uniform1f(mirrorMesh.uLight, light);
    gl.uniform1f(mirrorMesh.uWaterLevel, planeY - .15);
    gl.uniform1i(mirrorMesh.uVisitorRig, 0);
    atmosphereUniforms(mirrorMesh);

    for (var pair of city.stream.resident.values()) {
      var mesh = pair.value.mesh;
      if (!mesh || !ParkPerformance.visible(mirrored, mesh.center[0], mesh.center[1], mesh.center[2], mesh.radius, fov, aspect, far)) continue;
      gl.bindVertexArray(mesh.vao);
      drawMesh(mesh);
      calls++;
      triangles += mesh.n / 3;
    }
    if (cityTraffic && cityTraffic.actors.length) {
      for (var ai = 0; ai < cityTraffic.actors.length; ai++) {
        var actor = cityTraffic.actors[ai];
        if (actor.type === 'person' || actor.opacity <= .1) continue;
        var ay = city.elevation.height(actor.x, actor.z);
        if (!ParkPerformance.visible(mirrored, actor.x, ay + 1.5, actor.z, actor.type === 'tram' ? 7.2 : 2.4, fov, aspect, far)) continue;
        var vmesh = actor.type === 'tram' ? cityVehicles.trams[actor.variant] : cityVehicles.cars[actor.color];
        gl.uniformMatrix4fv(mirrorMesh.uModel, false, yawMat(actor.heading, actor.x, ay + (actor.type === 'tram' ? .065 : 0), actor.z));
        gl.bindVertexArray(vmesh.vao);
        drawMesh(vmesh);
        calls++;
        triangles += vmesh.n / 3;
      }
      gl.uniformMatrix4fv(mirrorMesh.uModel, false, IDENT);
    }
    if (outing && outing.state && outing.state.roadCars && cityVehicles && cityVehicles.cars) {
      for (var ri = 0; ri < outing.state.roadCars.length; ri++) {
        var rc = outing.state.roadCars[ri];
        var rcy = terrainHeight(rc.x, rc.z);
        if (!ParkPerformance.visible(mirrored, rc.x, rcy + 1.0, rc.z, 2.5, fov, aspect, far)) continue;
        var rcm = rc.model === 'beetle' && cityVehicles.beetle ? cityVehicles.beetle.body : cityVehicles.cars[rc.color];
        if (!rcm) continue;
        gl.uniformMatrix4fv(mirrorMesh.uModel, false, yawMat(rc.heading, rc.x, rcy, rc.z));
        gl.bindVertexArray(rcm.vao);
        drawMesh(rcm);
        calls++;
      }
      gl.uniformMatrix4fv(mirrorMesh.uModel, false, IDENT);
    }
    calls += drawKrasnayaParkedCars(mirrorMesh, mirrored, fov, aspect, far);
    gl.frontFace(gl.CCW);
    calls += drawKrasnayaLights(mirrored, projection, target.height / (2 * Math.tan(fov / 2)), time, nightGlow, planeY - .05);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    return { calls: calls, triangles: triangles, points: 0, size: [target.width, target.height] };
  }

  function drawGroundcover(eye, view, proj, fogNear, fogFar, time, enabled) {
    var result = {instances:0, triangles:0, calls:0};
    if (!enabled) return result;
    var changed = coverField.update(eye[0],eye[2]);
    gl.useProgram(V.prog);
    colorUniforms(V);
    gl.uniformMatrix4fv(V.uView,false,view);
    gl.uniformMatrix4fv(V.uProj,false,proj);
    gl.uniform3fv(V.uEye,eye);
    gl.uniform1f(V.uTime,time);
    gl.uniform1f(V.uFogNear,fogNear);
    gl.uniform1f(V.uFogFar,fogFar);
    for (var i=0; i<coverMeshes.length; i++) {
      var group=coverField.groups[i], mesh=coverMeshes[i];
      if (!group.count) continue;
      if (changed) {
        gl.bindBuffer(gl.ARRAY_BUFFER,mesh.instances);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,group.data,0,group.count*8);
      }
      gl.bindVertexArray(mesh.vao);
      gl.drawArraysInstanced(gl.TRIANGLES,0,mesh.vertices,group.count);
      result.calls++;
      result.instances+=group.count;
      result.triangles+=group.count*mesh.vertices/3;
    }
    return result;
  }

  var sunShadow = null, sunShadowsEnabled = true;
  var dummyShadowTex = (function () {
    var t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, 1, 1, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    return t;
  })();
  function sunShadowTarget() {
    if (!sunShadowsEnabled) return null;
    if (sunShadow) return sunShadow;
    var size = 2048;
    var depth = gl.createTexture();
    gl.activeTexture(gl.TEXTURE9);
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
    var complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!complete) {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteTexture(depth);
      sunShadowsEnabled = false;
      return null;
    }
    sunShadow = { size: size, depth: depth, framebuffer: framebuffer, matrix: new Float32Array(16) };
    return sunShadow;
  }

  function drawSunShadow(eye, cfx, cfz, time, groundY, seated, walkingMode, infectedWorld, model) {
    var target = sunShadowTarget();
    if (!target) return null;
    var radius = 58, focusAhead = 22;
    var fx = eye[0] + cfx * focusAhead, fz = eye[2] + cfz * focusAhead;
    var sun = sceneEvening.sun;
    var lightDist = 92;
    var lv = lookAt([fx + sun[0] * lightDist, sun[1] * lightDist, fz + sun[2] * lightDist], [fx, 0, fz]);
    var texelWorld = (2 * radius) / target.size;
    lv[12] = Math.round(lv[12] / texelWorld) * texelWorld;
    lv[13] = Math.round(lv[13] / texelWorld) * texelWorld;
    var lp = ortho(-radius, radius, -radius, radius, 8, 220);
    var lvp = mat4mul(lp, lv);
    target.matrix.set(lvp);

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.size, target.size);
    gl.colorMask(false, false, false, false);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.8, 3.0);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(shadowProg.prog);
    gl.uniformMatrix4fv(shadowProg.uLightVP, false, lvp);
    gl.uniform1i(shadowProg.uVisitorRig, 0);

    var calls = 0;
    var maxDist = radius + 24;
    function inBox(x, z, r) { return Math.abs(x - fx) <= maxDist + r && Math.abs(z - fz) <= maxDist + r; }
    function castPart(mesh, transform, count) {
      if (!mesh) return;
      gl.uniformMatrix4fv(shadowProg.uModel, false, transform);
      gl.bindVertexArray(mesh.vao);
      drawMesh(mesh, count);
      calls++;
    }

    if (meshes) {
      meshes.resident.forEach(function (item) {
        var m = item.value;
        if (!inBox(m.center[0], m.center[2], m.radius)) return;
        var count = m.forestLod ? m.forestLod.trunkVertices : m.n;
        castPart(m, IDENT, count);
      });
    }
    if (city && !infectedWorld) {
      for (const { value: { mesh } } of city.stream.resident.values()) {
        if (mesh && inBox(mesh.center[0], mesh.center[2], mesh.radius)) castPart(mesh, IDENT, mesh.n);
      }
    }
    if (eveningLampMesh && inBox(192, -237, 41)) castPart(eveningLampMesh, IDENT, eveningLampMesh.n);
    if (outing && outing.state) {
      outing.state.vessels.forEach(function (vessel) {
        if (!inBox(vessel.x, vessel.z, 2.3)) return;
        vesselParts(vessel, time, function (part, mat) { castPart(part, mat, part.n); });
      });
      if (carouselGPU && inBox(outing.ride.x, outing.ride.z, 5)) {
        castPart(carouselGPU, yawMat(walkingMode ? outing.state.angle : 0, outing.ride.x, 0, outing.ride.z), carouselGPU.n);
      }
    }
    if (ferris && inBox(ferris.x, ferris.z, ferris.radius + 4)) {
      var phase = time * .05;
      if (walkingMode && outing.state.visit.site?.type === 'wheel' && seated) phase = seated.phase;
      castPart(ferris.frame, yawMat(ferris.yaw, ferris.x, 0, ferris.z), ferris.frame.n);
      castPart(ferris.wheel, mat4mul(yawMat(ferris.yaw, ferris.x, ferris.hub, ferris.z), rollMat(phase)), ferris.wheel.n);
    }
    if (trainMeshes && avenueTrain) {
      var trainKeys = ['engine', 'blue', 'yellow', 'red'];
      avenueTrain.units.forEach(function (unit, i) {
        var tm = trainMeshes[trainKeys[i]];
        if (tm && inBox(unit.x, unit.z, 4)) castPart(tm, yawMat(unit.heading, unit.x, 0, unit.z), tm.n);
      });
    }
    if (!calibrationMode && walkingMode && !infectedWorld) {
      drawVisitors(shadowProg, function (x, y, z) { return inBox(x, z, 1.5); }, castPart);
      gl.uniform1i(shadowProg.uVisitorRig, 0);
      if (outingGPU && inBox(car.x, car.z, 3)) {
        if (seated) {
          var sm = seatedModel(seated);
          castPart(outingGPU.body, sm, outingGPU.body.n);
          castPart(outingGPU.seatedLegs, sm, outingGPU.seatedLegs.n);
        } else if (outing.state.mode === 'walk') {
          var pm = yawMat(car.heading, car.x, groundY + .84, car.z);
          castPart(outingGPU.body, pm, outingGPU.body.n);
        }
      }
    } else if (!calibrationMode && !walkingMode && stroller && stroller.solid && inBox(car.x, car.z, 3)) {
      castPart(stroller.solid, model, stroller.solid.n);
    }

    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    return { target: target, calls: calls };
  }

  var worldLamps = [];
  var dynLightsPos = new Float32Array(32), dynLightsCol = new Float32Array(32), dynLightCount = 0;
  var flashPos = new Float32Array(4), flashDir = new Float32Array(4);
  function registerWorldLamps() {
    worldLamps.length = 0;
    ParkAtmosphere.shoreLamps.forEach(function (l) {
      worldLamps.push({ x: l[0], y: l[2], z: l[1], r: 16, col: [1.35, .78, .30] });
    });
    if (park && park.streetFurniture) {
      park.streetFurniture.forEach(function (item) {
        if (item.kind === 'street_lamp' && Number.isFinite(item.x) && Number.isFinite(item.z)) {
          worldLamps.push({ x: item.x, y: terrainHeight(item.x, item.z) + 4.2, z: item.z, r: 19, col: [1.22, .80, .38] });
        }
      });
    }
    if (park && park.props) {
      park.props.forEach(function (p) {
        if (p[0] === 'lamp') {
          worldLamps.push({ x: p[1], y: terrainHeight(p[1], p[2]) + 3.8, z: p[2], r: 17, col: [1.18, .76, .34] });
        }
      });
    }
  }
  function updateDynamicLights(eye, tgt, cfx, cfz, time, walkingMode, infectedWorld) {
    var nightGlow = state.night ? 1 : infectedWorld ? .90 : Math.max(0, Math.min(1, (sceneEvening.progress - .36) / .44));
    dynLightCount = 0;
    flashDir[3] = 0;
    if (!state.natural) return nightGlow;
    var focusX = eye[0] + cfx * 12, focusZ = eye[2] + cfz * 12;
    if (infectedWorld && survival && survival.state.shot && survival.state.shot.weapon !== 'axe' && survival.state.shot.age < .085) {
      var flashT = 1 - survival.state.shot.age / .085;
      dynLightsPos.set([eye[0] + cfx * .7, eye[1] - .15, eye[2] + cfz * .7, 16], 0);
      dynLightsCol.set([1.8, 1.25, .62, flashT * 1.45], 0);
      dynLightCount = 1;
    }
    if (infectedWorld && survival && survival.state.pickups) {
      survival.state.pickups.forEach(function (pk) {
        if (dynLightCount >= 8) return;
        var idx = dynLightCount * 4;
        var py = terrainHeight(pk.x, pk.z) + .55;
        dynLightsPos[idx] = pk.x; dynLightsPos[idx + 1] = py; dynLightsPos[idx + 2] = pk.z; dynLightsPos[idx + 3] = 8.5;
        if (pk.kind === 'medkit') { dynLightsCol[idx] = .35; dynLightsCol[idx + 1] = 1.45; dynLightsCol[idx + 2] = .55; }
        else { dynLightsCol[idx] = 1.45; dynLightsCol[idx + 1] = 1.05; dynLightsCol[idx + 2] = .25; }
        dynLightsCol[idx + 3] = .95 + .25 * Math.sin(time * 4 + pk.x);
        dynLightCount++;
      });
    }
    if (nightGlow > .02) {
      var inCity = city && !city.isPark(eye[0], eye[2]);
      if (inCity) ensureKrasnayaLights();
      var lampSource = inCity && krasnayaStreetLamps.length ? krasnayaStreetLamps : worldLamps;
      var best = [];
      if (inCity && cityTraffic && cityTraffic.actors.length) {
        for (var ci = 0; ci < cityTraffic.actors.length; ci++) {
          var act = cityTraffic.actors[ci];
          if (act.type === 'person' || act.opacity <= .2) continue;
          var cdx = act.x - focusX, cdz = act.z - focusZ, cd2 = cdx * cdx + cdz * cdz;
          if (cd2 > 52 * 52) continue;
          var ay = city.elevation.height(act.x, act.z);
          var fx = Math.sin(act.heading), fz = -Math.cos(act.heading);
          best.push({ lp: { x: act.x + fx * 2.6, y: ay + .85, z: act.z + fz * 2.6, r: 17, col: [1.55, 1.42, 1.12] }, d2: cd2 * .7 });
          best.push({ lp: { x: act.x - fx * 2.4, y: ay + .85, z: act.z - fz * 2.4, r: 14, col: [1.65, .18, .10] }, d2: cd2 * .75 });
        }
      }
      for (var i = 0; i < lampSource.length; i++) {
        var lp = lampSource[i];
        var dx = lp.x - focusX, dz = lp.z - focusZ, d2 = dx * dx + dz * dz;
        if (d2 > 64 * 64) continue;
        best.push({ lp: lp, d2: d2 });
      }
      best.sort(function (a, b) { return a.d2 - b.d2; });
      var limit = Math.min(best.length, 8 - dynLightCount);
      for (var j = 0; j < limit; j++) {
        var b = best[j].lp, idx = dynLightCount * 4;
        var flicker = .96 + .04 * Math.sin(time * 2.3 + b.x * .7 + b.z * .5);
        dynLightsPos[idx] = b.x; dynLightsPos[idx + 1] = b.y; dynLightsPos[idx + 2] = b.z; dynLightsPos[idx + 3] = b.r;
        dynLightsCol[idx] = b.col[0]; dynLightsCol[idx + 1] = b.col[1]; dynLightsCol[idx + 2] = b.col[2];
        dynLightsCol[idx + 3] = nightGlow * flicker * .95;
        dynLightCount++;
      }
    }
    if (infectedWorld) {
      var dx = tgt[0] - eye[0], dy = tgt[1] - eye[1], dz = tgt[2] - eye[2];
      var len = Math.hypot(dx, dy, dz) || 1;
      flashPos.set([eye[0], eye[1] - .12, eye[2], 32]);
      flashDir.set([dx / len, dy / len, dz / len, 1.35]);
    } else if (nightGlow > .25 && (!walkingMode || outing.state.mode === 'drive' || outing.state.mode === 'bike')) {
      var hx = Math.sin(car.heading), hz = -Math.cos(car.heading);
      var gy = terrainHeight(car.x, car.z);
      var isDriving = outing && outing.state.mode === 'drive';
      flashPos.set([car.x + hx * (isDriving ? 1.8 : .6), gy + .74, car.z + hz * (isDriving ? 1.8 : .6), isDriving ? 42 : 26]);
      flashDir.set([hx, -.12, hz, nightGlow * (isDriving ? 1.75 : 1.15)]);
      if (isDriving && dynLightCount < 8) {
        var bIdx = dynLightCount * 4;
        dynLightsPos[bIdx] = car.x - hx * 2.4; dynLightsPos[bIdx + 1] = gy + .75; dynLightsPos[bIdx + 2] = car.z - hz * 2.4; dynLightsPos[bIdx + 3] = 15;
        dynLightsCol[bIdx] = 1.75; dynLightsCol[bIdx + 1] = .18; dynLightsCol[bIdx + 2] = .10; dynLightsCol[bIdx + 3] = nightGlow * (car.v < .3 ? 1.15 : .65);
        dynLightCount++;
      }
    }
    return nightGlow;
  }
  function applyDynamicLights(u) {
    gl.uniform1i(u.uPointLightCount, dynLightCount);
    if (dynLightCount > 0) {
      gl.uniform4fv(u['uPointLights[0]'], dynLightsPos);
      gl.uniform4fv(u['uPointColors[0]'], dynLightsCol);
    }
    gl.uniform4fv(u.uFlashPos, flashPos);
    gl.uniform4fv(u.uFlashDir, flashDir);
  }

  var postFX = null, postEnabled = true;
  function makePostTex(w, h) {
    var tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }
  function postTarget(w, h) {
    if (!postEnabled || w < 2 || h < 2) return null;
    if (postFX && postFX.w === w && postFX.h === h) return postFX;
    if (postFX) {
      gl.deleteFramebuffer(postFX.sceneFBO);
      gl.deleteRenderbuffer(postFX.depth);
      gl.deleteTexture(postFX.sceneTex);
      gl.deleteFramebuffer(postFX.bloomAFBO);
      gl.deleteTexture(postFX.bloomATex);
      gl.deleteFramebuffer(postFX.bloomBFBO);
      gl.deleteTexture(postFX.bloomBTex);
      postFX = null;
    }
    var bw = Math.max(2, w >> 1), bh = Math.max(2, h >> 1);
    var sceneTex = makePostTex(w, h);
    var depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    var sceneFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    var ok1 = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

    var bloomATex = makePostTex(bw, bh), bloomAFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, bloomAFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomATex, 0);
    var ok2 = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

    var bloomBTex = makePostTex(bw, bh), bloomBFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, bloomBFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomBTex, 0);
    var ok3 = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    if (!ok1 || !ok2 || !ok3) {
      gl.deleteFramebuffer(sceneFBO); gl.deleteRenderbuffer(depth); gl.deleteTexture(sceneTex);
      gl.deleteFramebuffer(bloomAFBO); gl.deleteTexture(bloomATex);
      gl.deleteFramebuffer(bloomBFBO); gl.deleteTexture(bloomBTex);
      postEnabled = false;
      return null;
    }
    postFX = { w: w, h: h, bw: bw, bh: bh, sceneFBO: sceneFBO, sceneTex: sceneTex, depth: depth,
      bloomAFBO: bloomAFBO, bloomATex: bloomATex, bloomBFBO: bloomBFBO, bloomBTex: bloomBTex };
    return postFX;
  }
  function runPostFX(target, nightGlow, time) {
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.bindVertexArray(skyVAO);

    // 1. Threshold bright pixels into half-res bloomA
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.bloomAFBO);
    gl.viewport(0, 0, target.bw, target.bh);
    gl.useProgram(bloomExtractProg.prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, target.sceneTex);
    gl.uniform1i(bloomExtractProg.uScene, 0);
    gl.uniform1f(bloomExtractProg.uThreshold, 0.80 - nightGlow * 0.28);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Two-pass separable blur (tight + wide halo) for crisp festive glows
    gl.useProgram(bloomBlurProg.prog);
    gl.uniform1i(bloomBlurProg.uSrc, 0);
    var radii = [1.35, 2.75];
    for (var bi = 0; bi < radii.length; bi++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.bloomBFBO);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, target.bloomATex);
      gl.uniform2f(bloomBlurProg.uDir, radii[bi] / target.bw, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.bloomAFBO);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, target.bloomBTex);
      gl.uniform2f(bloomBlurProg.uDir, 0, radii[bi] / target.bh);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 3. Composite scene + bloom + optional GLSL grain/vignette to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, target.w, target.h);
    gl.useProgram(postCompositeProg.prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, target.sceneTex);
    gl.uniform1i(postCompositeProg.uScene, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, target.bloomATex);
    gl.uniform1i(postCompositeProg.uBloom, 1);
    gl.uniform1f(postCompositeProg.uBloomStrength, 0.26 + nightGlow * 0.56);
    gl.uniform1f(postCompositeProg.uGrainStrength, state.grain ? 0.055 : 0);
    gl.uniform1f(postCompositeProg.uTime, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
  }

  var batches = new WeakMap(), activeBatches = [];
  function draw(now, dt) {
    gpuTimer.begin();
    var renderStart = performance.now(), submitted = 0, calls = 1;
    updateEvening(dt);
    var time = (now - t0) / 1000;
    var infectedWorld=outbreakScene();
    var sp = Math.abs(car.v), walkingMode = playerMode() || pausedMode==='walk' || infectedWorld;
    var gallery=walkingMode && outing.state.mode==='gallery';
    var lens = photoUI.camera, takingPhoto = lens.open && (game.mode === 'walk' || game.mode === 'free');
    var topView = cam.top && !takingPhoto && !gallery && !infectedWorld;
    var footCamera = walkingMode && outing.state.mode === 'walk' && !topView && !takingPhoto && !calibrationMode;
    var photoBird = walkingMode && outing.photoTask()?.id === 'gull'
      ? ParkPhoto.gullPose(ParkOuting.photoCourse,outing.state.photo.time,time) : null;
    var bob = sp > 0.1 ? 0.012 * Math.sin(car.odo * 9) : 0;
    var seated = walkingMode ? outing.seat() : null;
    var sailing = seated && outing.state.mode === 'sail';
    if (sailing) seated.y += vesselBob(time, outing.state.vehicle);
    var groundY = terrainHeight(car.x, car.z);
    var fx = Math.sin(car.heading), fz = -Math.cos(car.heading);
    var rise = terrainHeight(car.x + fx * 0.6, car.z + fz * 0.6) -
      terrainHeight(car.x - fx * 0.6, car.z - fz * 0.6);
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
    var wv = weatherVec();
    var cityView = 0;
    const parkCut=(!infectedWorld && city?.parkCut) || NO_PARK_CUT;
    if (city && !infectedWorld && !topView && city.contains(car.x,car.z)) {
      const {minX,minZ,maxX,maxZ}=city.park;
      const cornerDepth=city.replacesPark(car.x,car.z) ? Math.min(parkCut[2]-car.x,parkCut[3]-car.z) : 0;
      const outside=Math.max(minX-car.x,car.x-maxX,minZ-car.z,car.z-maxZ,cornerDepth);
      cityView=Math.max(0,Math.min(1,(outside-12)/88));
    }
    var localFog = infectedWorld ? 104 : state.night ? (70 + 85 * cityView) : (170-36*sceneEvening.dusk)*(1-wv[0]*.32-wv[1]*.42);
    var fogNear = infectedWorld ? 29 : state.night ? (10 + 28 * cityView) : (60-20*sceneEvening.dusk)*(1-wv[0]*.45-wv[1]*.62);
    // A longer view over open water reveals the opposite bank while the park
    // continues to stream at its usual distance.
    var supView = Math.max(0, Math.min(1, (car.x - 199) / 16)) *
      Math.max(0, Math.min(1, (78 - Math.abs(car.z + 248)) / 24));
    var eastView = Math.max(0, Math.min(1, (car.x - 268) / 16)) *
      Math.max(0, Math.min(1, (95 - Math.abs(car.z)) / 30)) *
      Math.max(0, Math.min(1, (cfx - .42) / .42));
    var shoreView = state.night || infectedWorld ? 0 : Math.max(supView,eastView);
    var fogFar = localFog + 385 * shoreView + 65 * cityView;
    fogNear += 175 * shoreView + 39 * cityView;
    if (topView) { localFog *= 2; fogFar *= 2; fogNear *= 2; }
    var aspect = canvas.width / canvas.height, fov = takingPhoto || gallery ? ParkPhoto.lensFov(FOV0,aspect,takingPhoto ? lens.zoom : 1) : cam.fov;
    var proj = perspective(fov, aspect, 0.08, fogFar + 30);
    var focal = canvas.height / 2 / Math.tan(fov / 2);

    var mirrorStrength = 0, reflection = null;
    if (shoreReflections && state.natural && !topView && !calibrationMode && !doomMode && !infectedWorld) {
      var shoreDistance = Math.hypot(eye[0] - ParkOuting.dock.x, eye[2] - ParkOuting.dock.z);
      mirrorStrength = .84 * Math.max(0, Math.min(1, (90 - shoreDistance) / 32));
      var reflectionCenter = ParkOuting.dock, reflectionRange = 105;
      var entrance = ParkHouseSurroundings.pier;
      var entranceDistance = Math.hypot(eye[0] - entrance.x, eye[2] - entrance.z);
      if (entranceDistance < 66 && ParkPerformance.visible(view, entrance.x, 0, entrance.z, 44, fov, aspect, 76)) {
        reflectionCenter = entrance;
        reflectionRange = 80;
        mirrorStrength = .74 * Math.min(1, (66 - entranceDistance) / 23);
      }
      if (mirrorStrength > 0) {
        reflection = drawShoreReflection(view, fov, aspect, time, reflectionCenter, reflectionRange,
          outing.state.vessels, sailing ? seated : null, walkingMode);
      }
    }
    window.__stats.reflection = reflection;
    if (reflection) {
      calls += reflection.calls;
      submitted += reflection.points;
    }

    var sunPass = null;
    if (sunShadowsEnabled && state.natural && !state.night && !doomMode && !infectedWorld && !topView && sceneEvening.daylight > .25 && wv[0] < .8) {
      sunPass = drawSunShadow(eye, cfx, cfz, time, groundY, seated, walkingMode, infectedWorld, model);
      if (sunPass) calls += sunPass.calls;
    }
    var nightGlow = updateDynamicLights(eye, tgt, cfx, cfz, time, walkingMode, infectedWorld);
    var cityMirrorStrength = 0;
    if (!reflection && shoreReflections && state.natural && !topView && !calibrationMode && !doomMode && !infectedWorld && cityView > .1 && wv[0] > .02) {
      reflection = drawCityReflection(view, fov, aspect, time, groundY, Math.min(fogFar, 155), nightGlow);
      if (reflection) {
        cityMirrorStrength = .86 * cityView;
        calls += reflection.calls;
        window.__stats.reflection = reflection;
      }
    }
    var activePost = state.natural && !calibrationMode && state.palette === 'source' ? postTarget(canvas.width, canvas.height) : null;
    var grainEl = $('grain');
    if (grainEl) grainEl.classList.toggle('off', !state.grain || !!activePost);

    var cc = clearColor();
    gl.bindFramebuffer(gl.FRAMEBUFFER, activePost ? activePost.sceneFBO : null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(cc[0], cc[1], cc[2], 1);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(G.prog);
    colorUniforms(G);
    applyDynamicLights(G);
    gl.uniform1f(G.uSunShadowStrength, sunPass ? sceneEvening.daylight * .92 : 0);
    gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D, sunPass ? sunPass.target.depth : dummyShadowTex);
    gl.uniform1i(G.uSunShadow, 9);
    if (sunPass) {
      gl.uniformMatrix4fv(G.uSunMatrix, false, sunPass.target.matrix);
      gl.uniform1f(G.uSunTexel, 1 / sunPass.target.size);
    }
    gl.uniformMatrix4fv(G.uView, false, view);
    gl.uniformMatrix4fv(G.uProj, false, proj);
    avenueTrain.units.forEach(function(p,i){var c=Math.abs(Math.cos(p.heading)),s=Math.abs(Math.sin(p.heading)),l=ParkAvenueTrain.spec.lengths[i]*.42;trainContacts.set([p.x,p.z,c*.62+s*l,s*.62+c*l],i*4);});
    gl.uniform4fv(G.uTrainContact,trainContacts);
    gl.uniform4fv(G.uParkCut,parkCut);
    gl.uniform4f(G.uFrame, park.x0, park.z0, park.w * park.mpp, park.h * park.mpp);
    gl.uniform1f(G.uTime, time);
    gl.uniform1f(G.uFogNear, fogNear); gl.uniform1f(G.uFogFar, fogFar);
    gl.uniform3fv(G.uEye,eye);
    var shadowKind = !walkingMode ? 0 : outing.state.mode === 'drive' ? 2 : seated ? 3 : 1;
    gl.uniform4f(G.uStroller,car.x,car.z,car.heading,shadowKind);
    var contacts=walkingMode && !infectedWorld && !calibrationMode && state.natural ? nearbyVisitorContacts(eye) : 0;
    gl.uniform1i(G.uVisitorContactCount,contacts);
    if (contacts) gl.uniform2fv(G['uVisitorContacts[0]'],visitorContacts,0,contacts*2);
    waterWake.update(time,sailing ? outing.state.vehicle : null,car.v);
    gl.uniform4fv(G.uWakeRegion,waterWake.region);
    if (waterWake.region[3]>0) gl.uniform4fv(G.uWakeSamples,waterWake.samples,0,waterWake.region[3]*4);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, groundTex); gl.uniform1i(G.uGround, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, albedoTex); gl.uniform1i(G.uAlbedo, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, shadowTex); gl.uniform1i(G.uShadow, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, asphaltDetailTex); gl.uniform1i(G.uAsphaltDetail, 3);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, earthDetailTex); gl.uniform1i(G.uEarthDetail, 4);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, pavementDistanceTex);
    gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, curbFieldTex);
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, beachFieldTex); gl.uniform1i(G.uBeachField, 15);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, forestContactTex);
    gl.uniform1f(G.uMirrorStrength, reflection ? mirrorStrength : 0);
    if (reflection) {
      gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, shoreMirror.color);
      gl.uniform2f(G.uScenePixel, 1 / canvas.width, 1 / canvas.height);
    }
    var slope=ParkMeshes.terrainSpec;
    gl.uniform4f(G.uRampFrame,slope.anchor[0],slope.anchor[1],slope.direction[0],slope.direction[1]);
    gl.uniform4f(G.uRampShape,slope.cityS,slope.parkS,slope.deckHeight,ParkMeshes.bridgeSpec.roadWidth/2+ParkMeshes.bridgeSpec.walkWidth);
    gl.uniform1i(G.uRampPass,0);gl.uniform1i(G.uWaterPass,0);
    gl.bindVertexArray(groundVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.uniform1i(G.uRampPass,1);
    gl.bindVertexArray(rampVAO);
    gl.drawArrays(gl.TRIANGLES,0,rampVertexCount);
    gl.uniform1i(G.uRampPass,2);
    gl.drawArrays(gl.TRIANGLES,rampVertexCount,rampBankVertexCount);
    gl.uniform1i(G.uRampPass,0);gl.uniform1i(G.uWaterPass,1);
    gl.bindVertexArray(waterVAO);gl.drawArrays(gl.TRIANGLES,0,waterVertexCount);calls++;

    if (city && !infectedWorld) {
      if (!city.preparing) updateStream(city.stream,car.x,car.z,city.radius,now);
      calls+=drawCityGround(view,proj,fogNear,fogFar,time,eye,cityMirrorStrength);
    }
    if (city) window.__stats.city=city.stats();
    updateStream(meshes,eye[0],eye[2],localFog+96,now);
    gl.useProgram(M.prog);colorUniforms(M);
    applyDynamicLights(M);
    gl.uniform1f(M.uTime,time);
    gl.uniform1f(M.uSunShadowStrength, sunPass ? sceneEvening.daylight * .92 : 0);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, sunPass ? sunPass.target.depth : dummyShadowTex);
    gl.uniform1i(M.uSunShadow, 3);
    if (sunPass) {
      gl.uniformMatrix4fv(M.uSunMatrix, false, sunPass.target.matrix);
      gl.uniform1f(M.uSunTexel, 1 / sunPass.target.size);
    }
    gl.useProgram(I.prog);
    applyDynamicLights(I);
    gl.uniform1f(I.uSunShadowStrength, sunPass ? sceneEvening.daylight * .92 : 0);
    gl.uniform1i(I.uSunShadow, 3);
    if (sunPass) {
      gl.uniformMatrix4fv(I.uSunMatrix, false, sunPass.target.matrix);
      gl.uniform1f(I.uSunTexel, 1 / sunPass.target.size);
    }
    gl.useProgram(M.prog);
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,ticketAtlasTex);gl.uniform1i(M.uTicketAtlas,4);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,rideAtlasTex);gl.uniform1i(M.uRideAtlas,5);
    gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,shoreAtlasTex);gl.uniform1i(M.uShoreAtlas,6);
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,verandaAtlasTex);gl.uniform1i(M.uVerandaAtlas,7);
    gl.activeTexture(gl.TEXTURE9);gl.bindTexture(gl.TEXTURE_2D,planetariumAtlasTex);
    gl.uniformMatrix4fv(M.uView,false,view);gl.uniformMatrix4fv(M.uProj,false,proj);
    gl.uniformMatrix4fv(M.uModel,false,IDENT);
    gl.uniform3fv(M.uEye,eye);gl.uniform1f(M.uFogNear,fogNear);gl.uniform1f(M.uFogFar,fogFar);
    var meshTriangles=0,meshBytes=0,farTreeSectors=0,savedTreeTriangles=0,facadeTriangles=0,wheelTriangles=0;
    if (city && !infectedWorld) {
      // City signs share the park sign sampler only while drawing city meshes.
      if (citySignsTex) {
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D,citySignsTex);
      }
      for (const {entry,value:{mesh,appearance}} of city.stream.resident.values()) {
        if (!mesh || !ParkPerformance.visible(view,mesh.center[0],mesh.center[1],mesh.center[2],mesh.radius,fov,aspect,fogFar+30)) continue;
        gl.activeTexture(gl.TEXTURE15);
        gl.bindTexture(gl.TEXTURE_2D,appearance||cityAppearanceFallback);
        gl.uniform3f(M.uCityTile,entry.x,entry.z,appearance ? city.size : 0);
        gl.bindVertexArray(mesh.vao);drawMesh(mesh);meshTriangles+=mesh.n/3;calls++;
      }
      gl.uniform3f(M.uCityTile,0,0,0);
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_2D,cityAppearanceFallback);
      if (citySignsTex) {
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D,ticketAtlasTex);
      }
    }
    if (cityTraffic && !infectedWorld) {
      const traffic=drawCityLife(view,fov,aspect);
      window.__stats.cityLife=traffic;
      calls+=traffic.calls;
      meshTriangles+=traffic.triangles;
      gl.uniformMatrix4fv(M.uModel,false,IDENT);
    } else window.__stats.cityLife=null;
    if (city && !infectedWorld) {
      calls += drawKrasnayaParkedCars(M, view, fov, aspect, Math.min(fogFar, 165));
    }
    const [eastFacadeCut,westFacadeCut]=(!infectedWorld && city ? city.readyFacadeCuts() : []);
    const facadeCuts=eastFacadeCut || westFacadeCut ? [...(eastFacadeCut || NO_PARK_CUT),...(westFacadeCut || NO_PARK_CUT)] : null;
    gl.uniform4fv(M.uParkCut,parkCut);
    meshes.resident.forEach(function(item){
      var m=item.value;meshBytes+=m.bytes;
      if(!ParkPerformance.visible(view,m.center[0],m.center[1],m.center[2],m.radius,fov,canvas.width/canvas.height,fogFar+30))return;
      var count=m.n;
      if (m.forestLod && optimized && !calibrationMode) {
        var depth=-(view[2]*m.center[0]+view[6]*m.center[1]+view[10]*m.center[2]+view[14]);
        m.trunksOnly=ParkPerformance.trunksOnly(depth,m.radius,m.forestLod.branchWidth*focal,m.trunksOnly);
        if (m.trunksOnly) {
          count=m.forestLod.trunkVertices;
          farTreeSectors++;
          savedTreeTriangles+=(m.n-count)/3;
        }
      }
      if (facadeCuts) gl.uniform4fv(M.uParkFacadeCuts,item.entry.kind==='facadeSector' ? facadeCuts : NO_PARK_FACADE_CUTS);
      gl.bindVertexArray(m.vao);drawMesh(m,count);meshTriangles+=count/3;calls++;
      if (item.entry.kind==='facadeSector' || item.entry.kind==='approachWall') facadeTriangles+=count/3;
    });
    if (facadeCuts) gl.uniform4fv(M.uParkFacadeCuts,NO_PARK_FACADE_CUTS);
    curbFixtures.forEach(function(m){
      if(!ParkPerformance.visible(view,m.center[0],m.center[1],m.center[2],m.radius,fov,aspect,Math.min(fogFar,110)))return;
      meshBytes+=m.bytes;gl.bindVertexArray(m.vao);drawMesh(m);meshTriangles+=m.n/3;calls++;
    });
    surfaceFixtures.forEach(function(m){
      meshBytes+=m.bytes;
      if(!ParkPerformance.visible(view,m.center[0],m.center[1],m.center[2],m.radius,fov,aspect,44))return;
      gl.bindVertexArray(m.vao);drawMesh(m);meshTriangles+=m.n/3;calls++;
    });
    gl.uniform4fv(M.uParkCut,NO_PARK_CUT);
    if (skateArt) skateArt.forEach(function(m){
      meshBytes+=m.bytes;
      if(!ParkPerformance.visible(view,m.center[0],m.center[1],m.center[2],m.radius,fov,aspect,53))return;
      gl.bindVertexArray(m.vao);drawMesh(m);meshTriangles+=m.n/3;calls++;
    });
    if (eveningLampMesh && ParkPerformance.visible(view,192,2,-237,41,fov,aspect,fogFar+30)) {
      gl.bindVertexArray(eveningLampMesh.vao);
      drawMesh(eveningLampMesh);
      meshTriangles+=eveningLampMesh.n/3;calls++;
    }
    outing.state.vessels.forEach(function(vessel){
      if(!ParkPerformance.visible(view,vessel.x,.7,vessel.z,2.3,fov,aspect,Math.min(130,fogFar+30)))return;
      vesselParts(vessel,time,function(part,model){
        gl.uniformMatrix4fv(M.uModel,false,model);
        gl.bindVertexArray(part.vao);drawMesh(part);
        meshTriangles+=part.n/3;calls++;
      });
    });
    if(orbiter && ParkPerformance.visible(view,orbiter.ride.x,2.5,orbiter.ride.z,7,fov,aspect,fogFar+30)){
      var ride=orbiter.ride, visit=outing.state.visit;
      var frame=ParkVenues.orbitFrame(ride,visit.site===ride?visit.time:0);
      var hub=yawMat(0,ride.x,frame.y,ride.z);
      var rotor=mat4mul(mat4mul(hub,rollMat(frame.tilt)),yawMat(frame.angle,0,0,0));
      gl.uniformMatrix4fv(M.uModel,false,rotor);
      gl.bindVertexArray(orbiter.mesh.vao);drawMesh(orbiter.mesh);
      meshTriangles+=orbiter.mesh.n/3;calls++;
      if(frame.y>.82){
        var post=[1,0,0,0,0,frame.y-.62,0,0,0,0,1,0,ride.x,.62,ride.z,1];
        gl.uniformMatrix4fv(M.uModel,false,post);
        gl.bindVertexArray(orbiter.post.vao);drawMesh(orbiter.post);
        meshTriangles+=orbiter.post.n/3;calls++;
      }
    }
    gl.uniformMatrix4fv(M.uModel,false,IDENT);
    if (shoreView > 0 && ParkPerformance.visible(view, horizonGPU.center[0], horizonGPU.center[1], horizonGPU.center[2],
      horizonGPU.radius, fov, canvas.width / canvas.height, fogFar + 30)) {
      gl.bindVertexArray(horizonGPU.vao);
      drawMesh(horizonGPU);
      meshTriangles += horizonGPU.n / 3;
      calls++;
    }
    if (ParkPerformance.visible(view, outing.ride.x, 2.7, outing.ride.z, 4.4, fov, canvas.width / canvas.height, fogFar + 30)) {
      gl.uniformMatrix4fv(M.uModel, false, yawMat(walkingMode ? outing.state.angle : 0, outing.ride.x, 0, outing.ride.z));
      gl.bindVertexArray(carouselGPU.vao);
      drawMesh(carouselGPU);
      meshTriangles += carouselGPU.n / 3;
      calls++;
    }
    if (ferris && (!optimized || ParkPerformance.visible(view,ferris.x,ferris.hub,ferris.z,ferris.radius+4,fov,aspect,fogFar+30))) {
      var wheelBase=yawMat(ferris.yaw,ferris.x,0,ferris.z), phase=time*.05;
      if (walkingMode && outing.state.visit.site?.type==='wheel' && seated) phase=seated.phase;
      function drawWheelPart(part,transform) {
        gl.uniformMatrix4fv(M.uModel,false,transform);
        gl.bindVertexArray(part.vao);
        drawMesh(part);
        wheelTriangles+=part.n/3;
        calls++;
      }
      drawWheelPart(ferris.frame,wheelBase);
      drawWheelPart(ferris.wheel,mat4mul(yawMat(ferris.yaw,ferris.x,ferris.hub,ferris.z),rollMat(phase)));
      if(!ferris.cabinData)ferris.cabinData=ferris.cabins.map(function(){return new Float32Array(ParkFerris.cabinCount*16);});
      var cabinCounts=ferris.cabins.map(function(){return 0;});
      for (var i=0;i<ParkFerris.cabinCount;i++) {
        var offset=ParkFerris.cabinOffset(ferris.radius,phase,i);
        var cx=ferris.x+wheelBase[0]*offset[0],cy=ferris.hub+offset[1],cz=ferris.z+wheelBase[2]*offset[0];
        if (!optimized || ParkPerformance.visible(view,cx,cy-.62,cz,1.9,fov,aspect,fogFar+30)) {
          var kind=i%ferris.cabins.length,at=cabinCounts[kind]++;
          ferris.cabinData[kind].set(yawMat(ferris.yaw,cx,cy,cz),at*16);
        }
      }
      gl.useProgram(I.prog);colorUniforms(I);gl.uniform1f(I.uTime,time);
      gl.uniformMatrix4fv(I.uView,false,view);gl.uniformMatrix4fv(I.uProj,false,proj);
      gl.uniform3fv(I.uEye,eye);gl.uniform1f(I.uFogNear,fogNear);gl.uniform1f(I.uFogFar,fogFar);
      ferris.cabins.forEach(function(part,kind){
        var count=cabinCounts[kind];if(!count)return;
        drawMeshInstances(part,ferris.cabinData[kind].subarray(0,count*16));
        wheelTriangles+=part.n/3*count;calls++;
      });
      gl.useProgram(M.prog);
      meshTriangles+=wheelTriangles;
    }
    // The train reuses a wheel mesh and transforms each carriage along its travelled path.
    var trainTriangles=0,trainVisible=0,trainWheelCount=0;
    if(!draw.trainWheelData)draw.trainWheelData=new Float32Array(32*16);
    function drawTrainPart(part,transform){gl.uniformMatrix4fv(M.uModel,false,transform);gl.bindVertexArray(part.vao);drawMesh(part);trainTriangles+=part.n/3;calls++;}
    avenueTrain.units.forEach(function(unit,i){
      if(!ParkPerformance.visible(view,unit.x,1,unit.z,2.8,fov,canvas.width/canvas.height,fogFar+30))return;
      trainVisible++;
      var base=yawMat(unit.heading,unit.x,ParkMeshes.terrainHeight(unit.x,unit.z),unit.z);
      drawTrainPart(trainMeshes[['engine','blue','yellow','red'][i]],base);
      ParkAvenueTrain.spec.axles[i].forEach(function(z){[-1,1].forEach(function(side){
        draw.trainWheelData.set(mat4mul(base,ParkAvenueTrain.wheelPose(side*.73,z,avenueTrain.travel)),trainWheelCount++*16);
      });});
      if(i===0)return;
      var prev=avenueTrain.units[i-1],lengths=ParkAvenueTrain.spec.lengths;
      var ax=prev.x-Math.sin(prev.heading)*lengths[i-1]/2,az=prev.z+Math.cos(prev.heading)*lengths[i-1]/2;
      var bx=unit.x+Math.sin(unit.heading)*lengths[i]/2,bz=unit.z-Math.cos(unit.heading)*lengths[i]/2,dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      if(len>.001)drawTrainPart(trainMeshes.coupler,[dz/len,0,-dx/len,0,0,1,0,0,dx,0,dz,0,ax,.40,az,1]);
    });
    gl.useProgram(I.prog);colorUniforms(I);gl.uniform1f(I.uTime,time);
    gl.uniformMatrix4fv(I.uView,false,view);gl.uniformMatrix4fv(I.uProj,false,proj);
    gl.uniform3fv(I.uEye,eye);gl.uniform1f(I.uFogNear,fogNear);gl.uniform1f(I.uFogFar,fogFar);
    drawMeshInstances(trainMeshes.wheel,draw.trainWheelData.subarray(0,trainWheelCount*16));
    if(trainWheelCount){trainTriangles+=trainMeshes.wheel.n/3*trainWheelCount;calls++;}
    gl.useProgram(M.prog);
    var zooVisible=0,zooTriangles=0,zooLegCounts={};
    if(!draw.zooLegData)draw.zooLegData={};
    function drawZooPart(part,transform){gl.uniformMatrix4fv(M.uModel,false,transform);gl.bindVertexArray(part.vao);drawMesh(part);zooTriangles+=part.n/3;calls++;}
    zoo.animals.forEach(function(d){
      if(infectedWorld)return;
      if(!ParkPerformance.visible(view,d.x,2,d.z,6,fov,canvas.width/canvas.height,fogFar+30))return;
      zooVisible++;var parts=zooGPU[d.species],spec=ParkZoo.legSpec[d.species];
      var base=yawMat(d.heading,d.x,0,d.z);
      drawZooPart(parts.body,base);
      if(d.species==='elephant') {
        var trunk=ParkZooFeeding.trunk(zoo,d);
        for(var i=1;i<trunk.length;i++){
          var a=trunk[i-1],b=trunk[i],dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],length=Math.hypot(dx,dy,dz);
          var ux=dx/length,uy=dy/length,uz=dz/length,side=Math.hypot(ux,uz);
          var rx=uz/side,rz=-ux/side,r=.24-(i-1)*.025;
          drawZooPart(zooGPU.feeding.trunk,[rx*r,0,rz*r,0,uy*rz*r,side*r,-uy*rx*r,0,dx,dy,dz,0,a[0],a[1],a[2],1]);
        }
      }
      if(!draw.zooLegData[d.species])draw.zooLegData[d.species]=new Float32Array(zoo.animals.length*4*16);
      var legData=draw.zooLegData[d.species],legCount=zooLegCounts[d.species]||0;
      [-1,1].forEach(function(side){(d.species==='flamingo'?[0]:[-1,1]).forEach(function(end){
        var swing=d.v?Math.sin(d.phase+(side===end?Math.PI:0))*.28:0,c=Math.cos(swing),sn=Math.sin(swing);
        legData.set(mat4mul(base,[1,0,0,0,0,c,sn,0,0,-sn,c,0,side*spec.x,spec.y,end*spec.z,1]),legCount++*16);
      });});
      zooLegCounts[d.species]=legCount;
    });
    var feed=zoo.feeding;
    var keeperVisible=!infectedWorld && feed.visible &&
      ParkPerformance.visible(view,feed.keeper.x,1,feed.keeper.z,1.0,fov,canvas.width/canvas.height,fogFar);
    if(keeperVisible) {
      var cartBase=yawMat(feed.cart.heading,feed.cart.x,0,feed.cart.z);
      drawZooPart(zooGPU.feeding.cart,cartBase);
      var roll=feed.travel/.235, wheelC=Math.cos(roll),wheelS=Math.sin(roll);
      for(var side of [-1,1]){
        drawZooPart(zooGPU.feeding.wheel,mat4mul(cartBase,[1,0,0,0,0,wheelC,wheelS,0,0,-wheelS,wheelC,0,side*.50,.24,.09,1]));
      }
      if(feed.phase!=='depart') {
        var branchTarget=-Math.PI/2, branchDelta=branchTarget-feed.cart.heading;
        var branchYaw=feed.cart.heading+Math.atan2(Math.sin(branchDelta),Math.cos(branchDelta))*feed.raised;
        var slope=-.46*feed.raised,branchC=Math.cos(slope),branchS=Math.sin(slope);
        drawZooPart(zooGPU.feeding.branch,mat4mul(yawMat(branchYaw,feed.branch.x,feed.branch.y,feed.branch.z),
          [branchC,branchS,0,0,-branchS,branchC,0,0,0,0,1,0,0,0,0,1]));
      }
      gl.uniform1i(M.uVisitorRig,1);
      ParkVisitorModel.writePose(visitorBones,feed.keeper,4);
      gl.uniformMatrix4fv(M['uVisitorBones[0]'],false,visitorBones);
      drawZooPart(outingGPU.visitor4,yawMat(feed.keeper.heading,feed.keeper.x,0,feed.keeper.z));
      gl.uniform1i(M.uVisitorRig,0);
    }
    gl.useProgram(I.prog);
    Object.keys(zooLegCounts).forEach(function(species){
      var count=zooLegCounts[species],part=zooGPU[species].leg;
      drawMeshInstances(part,draw.zooLegData[species].subarray(0,count*16));
      zooTriangles+=part.n/3*count;calls++;
    });
    gl.useProgram(M.prog);
    window.__stats.zoo={animals:zoo.animals.length,visible:zooVisible,bytes:zooMeshBytes,triangles:zooTriangles,feedingPhase:feed.phase,keeperVisible:keeperVisible};
    gl.uniformMatrix4fv(M.uModel,false,IDENT);
    window.__stats.train={distance:avenueTrain.distance,speed:avenueTrain.speed,waiting:avenueTrain.waiting,phase:avenueTrain.units[0].phase,units:avenueTrain.units.map(function(p){return {x:p.x,z:p.z,heading:p.heading};}),visible:trainVisible,triangles:trainTriangles,bytes:trainMeshBytes};
    var cover=drawGroundcover(eye,view,proj,fogNear,fogFar,time,state.natural && !topView);
    calls+=cover.calls;
    meshTriangles+=cover.triangles;
    window.__stats.vegetation=cover;
    window.__stats.mesh={triangles:meshTriangles+trainTriangles+zooTriangles+(reflection ? reflection.triangles : 0),resident:meshes.resident.size,
      bytes:meshBytes+trainMeshBytes+zooMeshBytes+(ferris?.bytes||0),farTreeSectors:farTreeSectors,savedTreeTriangles:savedTreeTriangles,
      facadeTriangles:facadeTriangles,wheelTriangles:wheelTriangles};

    gl.useProgram(P.prog);
    colorUniforms(P);
    gl.uniform3fv(P.uEye, eye);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,foliageTex);gl.uniform1i(P.uFoliage,3);
    if(state.natural)gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.uniform3f(P.uPointSun,
      view[0]*sceneEvening.sun[0]+view[4]*sceneEvening.sun[1]+view[8]*sceneEvening.sun[2],
      view[1]*sceneEvening.sun[0]+view[5]*sceneEvening.sun[1]+view[9]*sceneEvening.sun[2],
      view[2]*sceneEvening.sun[0]+view[6]*sceneEvening.sun[1]+view[10]*sceneEvening.sun[2]);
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
      var cloudBatches=batches.get(c);
      if (!cloudBatches) { cloudBatches=new Map();batches.set(c,cloudBatches); }
      var key=maxPt+':'+stride,batch=cloudBatches.get(key);
      if (!batch) { batch={cloud:c, stride:stride, maxPt:maxPt, matrices:new Float32Array(256),count:0,active:false}; cloudBatches.set(key,batch); }
      if(!batch.active) {batch.active=true;activeBatches.push(batch);}
      if(batch.count+16>batch.matrices.length) {
        var expanded=new Float32Array(batch.matrices.length*2);expanded.set(batch.matrices);batch.matrices=expanded;
      }
      batch.matrices.set(m,batch.count);batch.count+=16;
    }
    function flushClouds() {
      gl.uniform1i(P.uInstanced,1);
      activeBatches.forEach(function (batch) {
        var c=batch.cloud; gl.bindVertexArray(c.vaos[batch.stride]);
        gl.bindBuffer(gl.ARRAY_BUFFER,c.instances);
        if(!c.instanceCapacity || c.instanceCapacity<batch.matrices.length) {
          gl.bufferData(gl.ARRAY_BUFFER,batch.matrices.byteLength,gl.DYNAMIC_DRAW);c.instanceCapacity=batch.matrices.length;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER,0,batch.matrices.subarray(0,batch.count));
        for(var i=0;i<4;i++) { gl.enableVertexAttribArray(3+i); gl.vertexAttribPointer(3+i,4,gl.FLOAT,false,64,i*16); gl.vertexAttribDivisor(3+i,1); }
        gl.uniform1f(P.uDensity,Math.sqrt(batch.stride)); gl.uniform1f(P.uMaxPt,batch.maxPt);
        gl.uniform1f(P.uRound,batch.maxPt<=14?1:0);
        gl.drawArraysInstanced(gl.POINTS,0,Math.ceil(c.n/batch.stride),batch.count/16); calls++;
        for(var i=0;i<4;i++) {gl.disableVertexAttribArray(3+i);gl.vertexAttribDivisor(3+i,0);}
        batch.count=0;batch.active=false;
      });
      activeBatches.length=0;gl.uniform1i(P.uInstanced,0);
    }
    var reach = localFog + CHUNK * 0.75;
    gl.uniform1f(P.uMaxPt, 48);
    gl.uniform1f(P.uRound,0);
    gl.uniformMatrix4fv(P.uModel, false, IDENT);
    updateStream(world,eye[0],eye[2],localFog+CHUNK*1.5,now);
    window.__stats.streaming=world.stats();
    updateStream(scanStream,eye[0],eye[2],scanRadius,now);
    updateStream(detailedScanStream,eye[0],eye[2],detailedScanRadius,now);
    var scanStats=scanStream.stats();
    window.__stats.scanStreaming=scanStats;
    window.__stats.detailedScanStreaming=detailedScanStream.stats();
    var notice=document.getElementById('streamNotice');
    var delayed=world.failed.size || meshes.failed.size || scanStats.failures || detailedScanStream.failed.size;
    notice.hidden=!delayed;
    setText(notice,delayed ? 'Часть парка не загрузилась. Повторяем загрузку…' : '');
    gl.uniform4fv(P.uParkCut,parkCut);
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
    gl.uniform4fv(P.uParkCut,NO_PARK_CUT);
    var detailedScans = [],scanDiagnostics=[];
    scanStream.resident.forEach(function(item){item.value.detailed=false;item.value.splats=null;});
    detailedScanStream.resident.forEach(function(item){
      var preview=scanStream.resident.get(item.entry.id);if(!preview)return;
      var scan=preview.value,dx=scan.at[0]-eye[0],dz=scan.at[1]-eye[2],distance=Math.hypot(dx,eye[1],dz);
      scan.detailed=state.natural&&!doomMode&&distance<(scan.wasDetailed?34:29);
      scan.wasDetailed=scan.detailed;
      var visible=false,center=scan.gpu.center;
      if(scan.detailed){
        scan.splats=item.value.splats;
        visible=ParkPerformance.visible(view,center[0],center[1],center[2],scan.gpu.radius,fov,canvas.width/canvas.height,fogFar+30);
        if(visible)detailedScans.push(scan);
      }
      scanDiagnostics.push({id:scan.id,distance:distance,detailed:scan.detailed,visible:visible,hasSplats:!!item.value.splats,center:center,radius:scan.gpu.radius});
    });
    window.__stats.scanDiagnostics=scanDiagnostics;
    scanStream.resident.forEach(function(item){
      var scan=item.value,dx=scan.at[0]-eye[0],dz=scan.at[1]-eye[2];
      if(!scan.detailed&&dx*dx+dz*dz<reach*reach)drawCloud(scan.gpu,IDENT,8);
    });

    mallards.birds.forEach(function (d) {
      if (infectedWorld || d.dead || doomMode || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      var waterY=ParkWater.LEVEL+.012*Math.sin(duckTime*2+d.phase);
      drawCloud(duckGPU[d.species === 'shelduck' ? (d.male ? 3 : 4) : d.species === 'coot' ? 2 : d.species === 'grebe' ? 5 : d.male ? 1 : 0],yawMat(d.heading,d.x,waterY,d.z),12);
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
        drawCloud(parts.tail, mat4mul(base, [1, 0, 0, 0, 0, tc, ts, 0, 0, -ts, tc, 0, 0, 0.085, d.species==='tit'?.031:.09, 1]), 10);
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
      if (d.kind === 'small') drawCloud(smallGPU[bird.species].tail, mat4mul(base, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0.085, d.species==='tit'?.031:.09, 1]), 10);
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
    if (!calibrationMode && !takingPhoto && !walkingMode && !stroller.solid) {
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
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, sunPass ? sunPass.target.depth : dummyShadowTex);
      var drawn = drawOuting(time, groundY, seated, view, fov, fogFar, playerCoverage,infectedWorld);
      calls += drawn.calls;
      window.__stats.mesh.triangles += drawn.triangles;
      if (isRoomSession()) {
        const friends=drawRoomFriends(view,proj,fov,aspect);
        calls+=friends.calls;
        window.__stats.mesh.triangles+=friends.triangles;
      }
    }
    if (!calibrationMode && !takingPhoto && !walkingMode && stroller.solid) {
      gl.useProgram(M.prog);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, sunPass ? sunPass.target.depth : dummyShadowTex);
      function drawPram(part,transform){gl.uniformMatrix4fv(M.uModel,false,transform);gl.bindVertexArray(part.vao);drawMesh(part);calls++;}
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
    if (city && !infectedWorld && state.natural) {
      calls += drawKrasnayaLights(view, proj, focal, time, nightGlow, -1e5);
    }
    if (wv[0] > .02 && state.natural && !topView && outing && outing.state.mode === 'drive' && Math.abs(car.v) > 1.2) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(sprayProg.prog);
      gl.uniformMatrix4fv(sprayProg.uView, false, view);
      gl.uniformMatrix4fv(sprayProg.uProj, false, proj);
      gl.uniform4f(sprayProg.uCar, car.x, car.z, car.heading, 0);
      gl.uniform1f(sprayProg.uTime, time);
      gl.uniform1f(sprayProg.uFocal, focal);
      gl.uniform1f(sprayProg.uSpeed, Math.abs(car.v));
      gl.uniform1f(sprayProg.uGroundY, groundY);
      gl.uniform1f(sprayProg.uDay, doomMode || state.night ? 0 : infectedWorld ? .18 : sceneEvening.daylight);
      gl.bindVertexArray(skyVAO);
      gl.drawArrays(gl.POINTS, 0, 160);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      calls++;
    }
    var driveHudEl = $('driveHud');
    if (driveHudEl) {
      var showDriveHud = walkingMode && !infectedWorld && !doomMode && outing && outing.state.mode === 'drive';
      driveHudEl.hidden = !showDriveHud;
      if (showDriveHud) {
        var kmh = Math.round(Math.abs(car.v) * 3.6);
        $('driveSpeedVal').textContent = kmh;
        $('driveSpeedBar').style.width = Math.min(100, Math.round(kmh / 75 * 100)) + '%';
      }
    }
    if (wv[0] > .02 && state.natural && !topView) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(rainProg.prog);
      gl.uniformMatrix4fv(rainProg.uView, false, view);
      gl.uniformMatrix4fv(rainProg.uProj, false, proj);
      gl.uniform3fv(rainProg.uEye, eye);
      gl.uniform1f(rainProg.uTime, time);
      gl.uniform1f(rainProg.uDay, doomMode || state.night ? 0 : infectedWorld ? .18 : sceneEvening.daylight);
      gl.bindVertexArray(skyVAO);
      gl.drawArrays(gl.LINES, 0, 3200);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      calls++;
    }
    if (activePost) {
      runPostFX(activePost, nightGlow, time);
      calls += 4;
    }
    window.__stats.gaussianScans = detailedScans.map(function (scan) {
      return { id: scan.id, splats: scan.splats.n, sorts: scan.splats.sorter.revisions() };
    });
    window.__stats.drawnPoints=submitted; window.__stats.drawCalls=calls;
    window.__stats.renderCpuMs=+(performance.now()-renderStart).toFixed(2);
    gl.bindVertexArray(null);
    gpuTimer.end();
    var gpuMs=gpuTimer.poll();
    if(gpuMs!==null)window.__stats.gpuMs=+gpuMs.toFixed(2);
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
    gl.uniform1i(F.uSplatData, 0);
    gl.uniform1i(F.uSplatBands, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    scans.forEach(function(scan){
      var center=scan.gpu.center,distance=Math.hypot(center[0]-eye[0],center[1]-eye[1],center[2]-eye[2]);
      ParkGaussians.draw(gl,F,scan.splats,view,distance<12?15:distance<22?8:3);
    });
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
      gl.bindVertexArray(mesh.vao);drawMesh(mesh);
      calls++;triangles+=mesh.n/3;
    }
    part(outingGPU[{axe:'combatAxe',pistol:'combatPistol',shotgun:'combatShotgun'}[gun]],pose);
    if (shot && !axe && shot.age<.071) {
      var flash=gun==='shotgun'?yawMat(shot.age*9,0,.079,-.963):yawMat(-shot.age*11,0,.116,-.473);
      part(outingGPU.combatFlash,mat4mul(pose,flash));
    }
    return {calls,triangles};
  }

  function nearbyVisitorContacts(eye) {
    // Keep just the nearest walkers in the fragment shader's small uniform array.
    var count=0, capacity=visitorDistances.length;
    for (var visitor of visitors) {
      var pose=visitorCrowd.pose(visitor);
      if (!pose) continue;
      var distance=(pose.x-eye[0])**2+(pose.z-eye[2])**2;
      if (distance>17*17 || count===capacity && distance>=visitorDistances[capacity-1]) continue;
      var i=Math.min(count,capacity-1);
      while (i>0 && distance<visitorDistances[i-1]) {
        visitorDistances[i]=visitorDistances[i-1];
        visitorContacts[i*2]=visitorContacts[i*2-2];
        visitorContacts[i*2+1]=visitorContacts[i*2-1];
        i--;
      }
      visitorDistances[i]=distance;
      visitorContacts[i*2]=pose.x;visitorContacts[i*2+1]=pose.z;
      count=Math.min(capacity,count+1);
    }
    return count;
  }

  function drawVisitor(program,pose,id,color,height,part) {
    ParkVisitorModel.writePose(visitorBones,pose,id);
    gl.uniformMatrix4fv(program['uVisitorBones[0]'],false,visitorBones);
    var mesh=outingGPU['visitor'+color];
    part(mesh,yawMat(pose.heading,pose.x,height,pose.z),mesh.n);
  }

  function drawVisitors(program, visible, part) {
    gl.uniform1i(program.uVisitorRig,1);
    for (var visitor of visitors) {
      var pose=visitorCrowd.pose(visitor);
      if (!pose) continue;
      var y=ParkMeshes.terrainHeight(pose.x,pose.z);
      if (!visible(pose.x,y+.85,pose.z)) continue;
      drawVisitor(program,pose,visitor.id,visitor.color,y,part);
    }
    gl.uniform1i(program.uVisitorRig,0);
  }

  function drawRoomFriends(view, proj, fov, aspect) {
    let calls=0, triangles=0;
    const drawn=[], vp=mat4mul(proj,view);
    for (const label of roomNames) label.hidden=true;
    function part(mesh, transform, count=mesh.n) {
      gl.uniformMatrix4fv(M.uModel,false,transform);
      gl.bindVertexArray(mesh.vao);
      drawMesh(mesh,count);
      calls++;
      triangles+=count/3;
    }
    for (const friend of roomFriends) {
      const {x,z,heading,speed,mode,travel,slot}=friend;
      if (!city.readyAt(x,z,1.1)) continue;
      const y=terrainHeight(x,z);
      if (!ParkPerformance.visible(view,x,y+.9,z,1.1,fov,aspect,86)) continue;
      if (mode==='skates') {
        const glide=Math.min(1,speed/4.4), phase=travel*2.75, waist=.935-.035*glide;
        const pose=yawMat(heading,x,y+waist,z);
        part(outingGPU.body,mat4mul(pose,rollMat(Math.sin(phase)*glide*.11)));
        for (const side of [-1,1]) {
          const skate=ParkSkateArt.step(side,phase,glide,waist);
          part(outingGPU.skatePants,mat4mul(pose,ParkSkateArt.legTransform(skate,side)));
          part(outingGPU.skateBoot,mat4mul(pose,yawMat(skate.heading,skate.x,skate.y,skate.z)));
          part(outingGPU.arm,mat4mul(pose,pitchAt(-.12-.19*side*Math.sin(phase)*glide,side*.235,.47,0)));
        }
      } else {
        const pose={x,z,heading,travel,strideWeight:Math.min(1,speed/2.55),lookYaw:0};
        gl.uniform1i(M.uVisitorRig,1);
        drawVisitor(M,pose,slot,slot%ParkVisitorModel.variantCount,y,part);
        gl.uniform1i(M.uVisitorRig,0);
      }
      drawn.push({id:friend.id,x,z,mode});
      const head=y+2.01, w=vp[3]*x+vp[7]*head+vp[11]*z+vp[15];
      if (w<=0 || w>42) continue;
      const sx=(vp[0]*x+vp[4]*head+vp[8]*z+vp[12])/w;
      const sy=(vp[1]*x+vp[5]*head+vp[9]*z+vp[13])/w;
      if (Math.abs(sx)>.94 || Math.abs(sy)>.94) continue;
      const label=roomNames[slot];
      setText(label,friend.name);
      label.style.transform=`translate(${(sx+1)*innerWidth/2}px,${(1-sy)*innerHeight/2}px) translate(-50%,-100%)`;
      label.hidden=false;
    }
    window.__stats.room={state:roomClient.state.phase,id:roomClient.state.id,
      players:roomClient.state.players.map(({id,name,online,pose})=>({id,name,online,pose})),drawn};
    return {calls,triangles};
  }

  function drawCityLife(view,fov,aspect) {
    const {district,actors}=cityTraffic;
    const stats={district,tram:0,car:0,person:0,calls:0,triangles:0};
    if(!actors.length)return stats;
    function part(mesh,pose,count=mesh.n) {
      gl.uniformMatrix4fv(M.uModel,false,pose);
      gl.bindVertexArray(mesh.vao);
      drawMesh(mesh,count);
      stats.calls++;
      stats.triangles+=count/3;
    }
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    for (const actor of actors) {
      const {x,z,type,heading}=actor;
      const walker=type==='person', radius=walker?1.05:type==='tram'?7.2:2.4;
      const coverage=actor.opacity;
      if (coverage<=0) continue;
      const y=city.elevation.height(x,z);
      if (!ParkPerformance.visible(view,x,y+(walker?.83:1.55),z,radius,fov,aspect,walker?90:185)) continue;
      gl.uniform1f(M.uMeshCoverage,coverage);
      if (walker) {
        gl.uniform1i(M.uVisitorRig,1);
        drawVisitor(M,actor,actor.id,actor.id%ParkVisitorModel.variantCount,y,part);
        gl.uniform1i(M.uVisitorRig,0);
      } else {
        const mesh=type==='tram'?cityVehicles.trams[actor.variant]:cityVehicles.cars[actor.color];
        const span=type==='tram'?5.2:1.28;
        const dx=Math.sin(heading)*span,dz=-Math.cos(heading)*span;
        const pitch=Math.atan2(city.elevation.height(x+dx,z+dz)-city.elevation.height(x-dx,z-dz),2*span);
        part(mesh,mat4mul(yawMat(heading,x,y+(type==='tram'?.065:0),z),pitchAt(pitch,0,0,0)));
      }
      stats[type]++;
    }
    gl.uniform1f(M.uMeshCoverage,1);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    return stats;
  }

  function drawOuting(time, groundY, seated, view, fov, fogFar, playerCoverage,infectedWorld) {
    var activity = outing.state, n = 0, tris = 0;
    function part(mesh, transform) {
      gl.uniformMatrix4fv(M.uModel, false, transform);
      gl.bindVertexArray(mesh.vao);
      drawMesh(mesh);
      n++;
      tris += mesh.n / 3;
    }

    function walkLeg(root, side, phase, hip, weight, direction) {
      var pose=ParkOutingMeshes.walkingLeg(phase,hip,weight,side,direction),x=side*.105;
      part(outingGPU.thigh,mat4mul(root,pitchAt(pose.upper,x,0,0)));
      part(outingGPU.shin,mat4mul(root,pitchAt(pose.lower,x,pose.kneeY-hip,pose.kneeZ)));
      part(outingGPU.walkingShoe,mat4mul(root,pitchAt(pose.pitch,x,pose.footY-hip,pose.footZ)));
    }

    var aspect = canvas.width / canvas.height;
    function drawCart(cart) {
      var height = terrainHeight(cart.x,cart.z);
      if (!ParkPerformance.visible(view,cart.x,height + .6,cart.z,1.55,fov,aspect,fogFar + 30)) return;
      var cartRoot = yawMat(cart.heading,cart.x,height,cart.z);
      if (activity.vehicle !== cart) {
        part(outingGPU[cart.model + 'Parked'],cartRoot);
        return;
      }
      part(outingGPU[cart.model],cartRoot);
      var wheel = ParkAvenueTrain.wheelPose(0, 0, cart.travel);
      [-ParkOuting.CART_AXLE, ParkOuting.CART_AXLE].forEach(function (z) {
        [-.56, .56].forEach(function (x) {
          var rotation = z < 0 ? cart.steer * .36 : 0;
          part(trainMeshes.wheel, mat4mul(mat4mul(cartRoot, yawMat(rotation, x, 0, z)), wheel));
        });
      });
    }
    activity.carts.forEach(drawCart);
    if (activity.vehicle === activity.raceCart) drawCart(activity.raceCart);
    function drawProp(model, pose, radius, offset) {
      var y = ParkMeshes.terrainHeight(pose.x,pose.z);
      if (ParkPerformance.visible(view,pose.x,y + offset,pose.z,radius,fov,aspect,fogFar)) {
        part(outingGPU[model],yawMat(pose.heading || 0,pose.x,y,pose.z));
      }
    }
    if (infectedWorld) {
      var night=survival.state;
      function drawInfected(enemy,fallen) {
        var height=ParkMeshes.terrainHeight(enemy.x,enemy.z);
        if (!ParkPerformance.visible(view,enemy.x,height+.7,enemy.z,1.48,fov,aspect,Math.min(fogFar,56))) return;
        var lift=fallen?enemy.lift:enemy.kind==='bird'?ParkSurvival.birdLift(enemy,night.time):0;
        var shake=fallen?enemy.fall:Math.min(.38,enemy.stagger*1.3)-(enemy.kind==='visitor'?.061:0);
        var base=yawMat(enemy.heading,enemy.x,height+lift,enemy.z);
        if (enemy.boss) {
          var bs = 1.42;
          base = mat4mul(base, [bs,0,0,0, 0,bs,0,0, 0,0,bs,0, 0,0,0,1]);
        }
        if (fallen) base=mat4mul(base,twist(enemy.tumble*enemy.fall*.26));
        if (shake) base=mat4mul(base,pitchAt(shake,0,.035*shake,0));
        if (!fallen && enemy.stagger>.13) gl.uniform1f(M.uLight,1.08);
        if (enemy.kind==='visitor') {
          var step=fallen?.57:Math.sin(enemy.travel*6.5)*.59;
          var hip=fallen?.83:ParkOutingMeshes.walkingHip(enemy.travel*6.5,.83);
          var torso=mat4mul(base,yawMat(0,0,hip,0));
          part(outingGPU.infectedVisitor,torso);
          [-1,1].forEach(function (side) {
            if(fallen)part(outingGPU.leg,mat4mul(torso,pitchAt(step*side,side*.105,.022,0)));
            else walkLeg(torso,side,enemy.travel*6.5,hip,.83,1);
          });
        } else if (enemy.kind==='dog') {
          if (!fallen) base[13]+=Math.abs(Math.sin(enemy.travel*9))*.051;
          part(outingGPU.infectedDog,base);
        } else {
          part(outingGPU.infectedBird,base);
          var flap=fallen?.86:Math.sin(night.time*21+enemy.travel)*.87, c=Math.cos(flap),s=Math.sin(flap);
          [-1,1].forEach(function(side){
            part(outingGPU.infectedWing,mat4mul(base,[side*c,s,0,0,-side*s,c,0,0,0,0,1,0,side*.07,.01,0,1]));
          });
        }
        if (!fallen && enemy.stagger>.13) gl.uniform1f(M.uLight,state.night?.5:.77);
      }
      night.enemies.forEach(function (enemy) { drawInfected(enemy,false); });
      night.fallen.forEach(function (enemy) { drawInfected(enemy,true); });
      if (night.pickups && night.pickups.length) {
        gl.uniform1f(M.uLight, 1.25);
        night.pickups.forEach(function (pk) {
          var py = ParkMeshes.terrainHeight(pk.x, pk.z) + .42 + .10 * Math.sin(night.time * 3.4 + pk.x);
          var sc = pk.kind === 'medkit' ? 3.8 : 4.2;
          var pm = mat4mul(yawMat(night.time * 1.6 + pk.z, pk.x, py, pk.z), [sc,0,0,0, 0,sc*.75,0,0, 0,0,sc,0, 0,0,0,1]);
          part(outingGPU.combatChip, pm);
        });
        gl.uniform1f(M.uLight, state.night ? .5 : .77);
      }
      if (night.particles && night.particles.length) {
        night.particles.forEach(function (pt) {
          var ps = 1.35 * (1 - pt.age / .65);
          var pm = mat4mul(yawMat(pt.age * 11, pt.x, pt.y, pt.z), [ps,0,0,0, 0,ps,0,0, 0,0,ps,0, 0,0,0,1]);
          part(outingGPU.combatChip, pm);
        });
      }
      var shot=night.shot;
      if (shot?.age<.16) {
        shot.ends.forEach(function (end,index) {
          if (!end.impact) return;
          var [x,y,z]=end.point, age=shot.age;
          for (var bit=0;bit<3;bit++) {
            var angle=index*2.4+bit*2.1;
            part(outingGPU.combatChip,yawMat(angle+age*9,x+Math.sin(angle)*age*1.3,y+.028+age*(.4+bit*.27),z+Math.cos(angle)*age*1.3));
          }
        });
      }
    } else {
      drawVisitors(M,function (x,y,z) {
        return ParkPerformance.visible(view,x,y,z,1.1,fov,aspect,Math.min(fogFar,58));
      },part);
    }
    function landModel(vehicle,y) {
      const dx=Math.sin(vehicle.heading)*vehicle.axle,dz=-Math.cos(vehicle.heading)*vehicle.axle;
      const pitch=Math.atan2(terrainHeight(vehicle.x+dx,vehicle.z+dz)-terrainHeight(vehicle.x-dx,vehicle.z-dz),2*vehicle.axle);
      return mat4mul(yawMat(vehicle.heading,vehicle.x,y,vehicle.z),pitchAt(pitch,0,0,0));
    }
    for (const vehicle of activity.roadCars) {
      if (!city.readyAt(vehicle.x,vehicle.z,vehicle.radius)) continue;
      const y=terrainHeight(vehicle.x,vehicle.z);
      if (ParkPerformance.visible(view,vehicle.x,y+.68,vehicle.z,2.4,fov,aspect,fogFar)) {
        const base=landModel(vehicle,y);
        if (vehicle.model==='beetle') {
          part(cityVehicles.beetle.body,base);
          for (const side of [-1,1]) for (const axle of [-1.20,1.20]) {
            const steering=(side<0 ? Math.PI : 0)+(axle<0 ? vehicle.steer*.32 : 0);
            const wheel=mat4mul(base,yawMat(steering,side*.688,.292,axle));
            part(cityVehicles.beetle.wheel,mat4mul(wheel,pitchAt(-side*vehicle.travel/.29,0,0,0)));
          }
        } else {
          part(cityVehicles.cars[vehicle.color],base);
        }
      }
    }
    for (const vehicle of activity.scooters) {
      if (city && !city.readyAt(vehicle.x,vehicle.z,vehicle.radius)) continue;
      const y=terrainHeight(vehicle.x,vehicle.z);
      if (!ParkPerformance.visible(view,vehicle.x,y+.55,vehicle.z,1.0,fov,aspect,fogFar)) continue;
      const base=landModel(vehicle,y), spin=-vehicle.travel/.127;
      const steering=mat4mul(base,yawMat(vehicle.steer*.43,0,0,-vehicle.axle));
      part(outingGPU.scooterDeck,base);
      part(outingGPU.scooterSteering,steering);
      part(outingGPU.scooterWheel,mat4mul(steering,pitchAt(spin,0,.127,0)));
      part(outingGPU.scooterWheel,mat4mul(base,pitchAt(spin,0,.127,vehicle.axle)));
    }
    var attraction=activity.visit.site;
    if (activity.mode==='attraction' && attraction.model!=='orbiter' && attraction.type!=='wheel' && attraction.type!=='jump' && attraction.type!=='slide') {
      var cartModel=outingGPU[attraction.type==='water' ? 'rowboat' : 'ridePod'];
      part(cartModel,yawMat(seated.heading,seated.x,seated.y-.50,seated.z));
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
    if (outing.club.activeTrial()) {
      drawProp('slalomGuide',ParkSkating.gates[outing.club.state.trial.passed],1.4,1.05);
    }
    var bike = activity.bike, bikeHeight = terrainHeight(bike.x,bike.z);
    if (ParkPerformance.visible(view,bike.x,bikeHeight + .5,bike.z,1.23,fov,aspect,fogFar + 30)) {
      part(outingGPU.bicycle,yawMat(bike.heading,bike.x,bikeHeight,bike.z));
    }
    var buoy = ParkOuting.fishingGround;
    if (ParkPerformance.visible(view,buoy.x,ParkWater.LEVEL+.5,buoy.z,1.12,fov,aspect,fogFar + 30)) {
      part(outingGPU.fishingBuoy,yawMat(0,buoy.x,ParkPhoto.buoyLift(time),buoy.z));
    }
    var guard = activity.guard, guardHeight = ParkMeshes.terrainHeight(guard.x,guard.z);
    if (!infectedWorld && ParkPerformance.visible(view,guard.x,guardHeight + .85,guard.z,1.15,fov,aspect,fogFar + 30)) {
      var guardSwing = Math.sin(guard.travel * 5.4) * Math.min(.62,guard.speed * .21);
      var phase=guard.travel*5.4,weight=Math.min(1,guard.speed*.34);
      var hip=ParkOutingMeshes.walkingHip(phase,weight);
      var guardModel = yawMat(guard.heading,guard.x,guardHeight + hip,guard.z);
      part(outingGPU.guardBody,guardModel);
      [-1,1].forEach(function (side) {
        walkLeg(guardModel,side,phase,hip,weight,1);
        part(outingGPU.guardArm,mat4mul(guardModel,pitchAt(-side * guardSwing,side * .235,.47,0)));
      });
    }

    // Keep the scene visible even if the camera retracts into the player's body.
    if (playerCoverage === 0 || activity.vehicle?.kind==='car') return { calls: n, triangles: tris };
    if (playerCoverage < 1) {
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.uniform1f(M.uMeshCoverage, playerCoverage);
    }
    var waterLine = activity.angling.bobber;
    var fishing = activity.mode === 'fish' || !!waterLine, biking = activity.mode === 'bike';
    var scooting = activity.mode === 'scooter';
    var snack = (activity.mode === 'walk' || activity.mode==='cafe') && activity.snackTime > 0;
    var carrying = activity.mode === 'walk' && activity.delivery.phase === 'carrying';
    var stride = Math.min(.65, Math.abs(car.v) * .20), phase = activity.gaitPhase;
    var club = outing.club && outing.club.state;
    var rolling = !seated && outing.club?.onSkates();
    var glide = rolling ? Math.min(1,Math.abs(car.v)/4.4) : 0;
    var walkWeight=Math.min(1,Math.abs(car.v)/2.55);
    var waist = rolling ? .935 - .035*glide : ParkOutingMeshes.walkingHip(phase,walkWeight);
    var body = seated ? seatedModel(seated)
      : yawMat(car.heading, car.x, groundY + waist, car.z);
    var lean = activity.mode === 'walk' ? -.13 * Math.min(1, Math.abs(car.v) / 4.9) : 0;
    var torso = lean ? mat4mul(body, pitchAt(lean, 0, 0, 0)) : body;
    if (rolling) torso = mat4mul(torso,rollMat(Math.sin(phase)*glide*.11));
    part(outingGPU.body, torso);
    var sitting=seated && !seated.standing;
    if (sitting && !biking) part(outingGPU.seatedLegs, body);
    [-1, 1].forEach(function (side) {
      var swing = side * Math.sin(phase) * stride;
      if (rolling) {
        var skate = ParkSkateArt.step(side,phase,glide,waist);
        part(outingGPU.skatePants,mat4mul(body,ParkSkateArt.legTransform(skate,side)));
        part(club.loaned ? outingGPU.loanBoot : outingGPU.skateBoot,
          mat4mul(body,yawMat(skate.heading,skate.x,skate.y,skate.z)));
      } else if (!sitting && seated) part(outingGPU.leg,mat4mul(body,pitchAt(0,side*.105,.022,0)));
      else if (!sitting) walkLeg(body,side,phase,waist,walkWeight,car.v<0?-1:1);
      if (biking) {
        var pedal = side * Math.sin(bike.travel * 4.4) * .29;
        part(outingGPU.cyclingLeg,mat4mul(body,pitchAt(pedal,side * .103,.022,0)));
      }
      var holdingOrder = carrying && side < 0;
      var holdingSnack = snack && side > 0;
      var walkPitch = holdingOrder ? .9 : holdingSnack ? 1.18 : rolling ? -.12-.32*swing : -.78 * swing;
      var armPitch = holdingSnack ? walkPitch : biking || scooting ? 1.37 : fishing ? side > 0 ? .99 : .52 : sitting ? .76 : walkPitch;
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
      var floatY = ParkWater.LEVEL+.014+Math.sin(time*(bite?15:3))*(bite?.065:.018);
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
      if (bite) part(outingGPU.ripple,yawMat(time*.32,floatX,ParkWater.LEVEL+.023,floatZ));
    }
    return { calls: n, triangles: tris };
  }

  function benchmarkSummary() {
    return 'scene / optimized / points / calls / CPU ms / GPU ms\n' + benchmarkRows.map(function (r) {
      return [r.scene, r.optimized ? 'on' : 'off', Math.round(r.points), r.calls, r.cpuMs, r.gpuMs].join(' / ');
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
    if(benchmarkFrame%120>=30)benchmarkSamples.push([window.__stats.drawnPoints||0,window.__stats.drawCalls||0,window.__stats.renderCpuMs||0,window.__stats.gpuMs||0]);
    benchmarkFrame++;
    if(benchmarkFrame%120===0) {
      var avg=benchmarkSamples.reduce(function(a,b){return a.map(function(v,i){return v+b[i];});},[0,0,0,0]).map(function(v){return +(v/benchmarkSamples.length).toFixed(2);});
      benchmarkRows.push({scene:Math.floor(block/2),optimized:optimized,points:avg[0],calls:avg[1],cpuMs:avg[2],gpuMs:avg[3]});benchmarkSamples=[];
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
  function cityActorReady(x,z,type) {
    const radius=type==='tram'?6.8:type==='car'?2.2:1;
    if (!city.contains(x,z,radius)) return false;
    const tiles=city.nearby(x,z,radius);
    return tiles.length>0 && tiles.every(tile=>city.stream.resident.has(tile.id));
  }

  var honkTimer = 0;
  function triggerHonk() {
    if (!inPark() || game.mode === 'survival') return;
    honkTimer = 1.4;
    if (outing && outing.state.mode === 'bike') parkAudio.shot('point', { volume: .75, rate: 1.55 });
    else parkAudio.shot('board', { volume: .65, rate: .78 });
  }
  function feedNearbyBirds() {
    if (game.mode !== 'walk' || !outing || outing.state.mode !== 'walk') return;
    var attracted = 0;
    if (pigeons && pigeons.birds) {
      pigeons.birds.forEach(function (b) {
        if (b.dead) return;
        var d = Math.hypot(b.x - car.x, b.z - car.z);
        if (d < 18 && d > 1.2) {
          b.heading = Math.atan2(car.x - b.x, -(car.z - b.z));
          b.x += Math.sin(b.heading) * Math.min(1.6, d * .25);
          b.z -= Math.cos(b.heading) * Math.min(1.6, d * .25);
          attracted++;
        }
      });
    }
    if (mallards && mallards.birds) {
      mallards.birds.forEach(function (b) {
        if (b.dead) return;
        var d = Math.hypot(b.x - car.x, b.z - car.z);
        if (d < 22 && d > 2.2) { b.heading = Math.atan2(car.x - b.x, -(car.z - b.z)); attracted++; }
      });
    }
    car.stamina = Math.min(STAMINA, car.stamina + 1.2);
    parkAudio.shot(attracted > 0 ? 'pigeon' : 'pick', { volume: .68 });
    outing.state.message = attracted > 0 ? 'Птицы слетелись на угощение (' + attracted + ')' : 'Крошки брошены · поблизости тихо';
    outing.state.messageTime = 2.4;
  }

  function advanceCityLife(step,walking) {
    if (!cityLife || outbreakScene()) { cityTraffic=null; return; }
    cityLifeTime+=step;
    const probes=step ? (walking ? outing.trafficFootprint() : strollerFootprint(car.x,car.z,car.heading)) : [];
    cityTraffic=cityLife.frame(cityLifeTime,car.x,car.z,probes,cityActorReady);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = 0; return; }
    var elapsed = last ? now - last : 0;
    var dt = Math.min(elapsed / 1000, 0.1);
    last = now;
    if (elapsed && inPark() && useAdaptiveResolution() && resolution.sample(elapsed,window.__stats.gpuMs)) place();
    if (benchmark) {dt=0;benchmarkTick();}
    if (streamTest) {dt=0;streamTestTick();}
    updateGamepad(now, dt);
    var walking=playerMode(), surviving=game.mode==='survival';
    if (inPark()) {
      acc += dt;
      if (acc < STEP) advanceCityLife(0,walking);
      while (acc >= STEP) {
        advanceCityLife(STEP,walking);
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
        else if (!photoUI.camera.open && !photoUI.album.open) physics(STEP);
        if (!surviving) {
          honkTimer = Math.max(0, honkTimer - STEP);
          var publicWalker=walking && outing.state.mode==='walk' ? car : null;
          var crowdActor = publicWalker ? { x: car.x, z: car.z, heading: car.heading, radius: .30, speed: Math.abs(car.v), honk: honkTimer }
            : (walking && (outing.state.mode === 'drive' || outing.state.mode === 'bike') ? { x: car.x, z: car.z, heading: car.heading, radius: .85, speed: Math.abs(car.v), honk: honkTimer } : null);
          if (!doomMode) {
            var feedingObserver=publicWalker || (game.mode==='free' ? car : null);
            ParkZooFeeding.update(zoo,STEP,feedingObserver,function(x,z,r,fromX,fromZ){
              if (blockedCircle(x,z,r) || visitorCrowd.blocked(x,z,r,fromX,fromZ)) return true;
              return feedingObserver && Math.hypot(x-car.x,z-car.z)<r+(publicWalker ? .30 : .62) &&
                Math.hypot(x-car.x,z-car.z)<=Math.hypot(fromX-car.x,fromZ-car.z);
            });
            var feedingPhase=zoo.feeding.phase;
            visitorCrowd.watch(ParkZooFeeding.audience,
              ['approach','present','stretch','take','lower'].includes(feedingPhase),publicWalker);
          }
          visitorCrowd.update(STEP,crowdActor);
        }
        acc -= STEP;
      }
      gameTick(dt);
    } else {
      advanceCityLife(0,walking);
      if (game.mode === 'menu' && !pausedMode) cam.orbit += dt * 0.15;
    }
    if (!avenueTrain.paused && !pausedMode) {
      ParkAvenueTrain.update(avenueTrain, dt, walking ? outing.trainObstacles() : car, walking ? ParkOuting.stops : undefined);
    }
    if (game.mode==='walk') {outing.tick(dt, STAMINA);checkWalkProgress(now);}
    if (isRoomSession()) {
      roomClient.publish(car.x,car.z,car.heading,car.v,outing.club.onSkates() ? 'skates' : 'walk',now);
      roomFriends=roomClient.friends(now);
    }
    if (photoUI.camera.open) photoUI.step(dt,manualKeys);
    // The walking camera keeps its own bearing. Vehicles get a chase camera.
    var mode = walking ? outing.state.mode : '';
    var chase = !pausedMode && (!walking || steerable(mode) || mode === 'train' || mode === 'carousel' || mode==='attraction' || mode==='cafe');
    if (chase) {
      var dy = car.heading + (outingYaw[mode] || 0) - cam.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      cam.yaw += dy * Math.min(1, dt * 4);
      if (!drag && !padFrame?.look.x && Math.abs(car.v) > 0.3 && game.mode !== 'menu') cam.orbit *= Math.exp(-dt * 1.5);
    }
    cam.shake *= Math.exp(-dt * 10);
    var turboFov = mode === 'walk' ? outing.state.sprinting : !!(mode !== 'sail' && keys.turbo && car.stamina > 0 && keys.up);
    var fovTarget=combatPrecision() ? .70 : FOV0 + (8 * Math.min(1, Math.abs(car.v) / 7) + 4 * turboFov) * Math.PI / 180;
    cam.fov += (fovTarget-cam.fov)*Math.min(1,dt*(surviving?12:4));
    mixParkAudio(dt,mode);
    duckTick(dt);
    syncDoomMusic();
    if (inPark() && !surviving) {
      Dogs.update(dogs, dt, car);
      ParkZoo.update(zoo,dt);
      if (!doomMode && game.mode!=='survival' && parkAudio.ready() && state.environmentVolume>0) {
        ParkZoo.soundTick(zoo,dt,car,parkAudio.zooVoice);
      }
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
    window.__stats.car = { x: +car.x.toFixed(2), y: +terrainHeight(car.x,car.z).toFixed(2), z: +car.z.toFixed(2), heading: +car.heading.toFixed(3), v: +car.v.toFixed(2), cat: catAt(car.x, car.z) };
    window.__stats.game = { mode: game.mode, milk: +game.milk.toFixed(1), found: game.found, bottles: game.bottles.length };
    if (debugEl && now - debugAt > 1000) {
      debugAt = now;
      var scans=window.__stats.scanStreaming;
      debugEl.textContent = 'FPS: ' + window.__stats.fps + '\nScans: ' + scans.chunks + '\nPoints: ' + scans.points +
        '\nBuffer: ' + canvas.width + ' × ' + canvas.height +
        '\nDrawn: ' + window.__stats.drawnPoints + ' / calls: ' + window.__stats.drawCalls + ' / CPU ms: ' + window.__stats.renderCpuMs + ' / GPU ms: ' + (window.__stats.gpuMs === undefined ? 'n/a' : window.__stats.gpuMs) + '\nCar: ' + JSON.stringify(window.__stats.car) + '\nMode: ' + game.mode + '\nResident: ' + JSON.stringify(window.__stats.streaming) + '\nMeshes: '+JSON.stringify(window.__stats.mesh);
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
    photoUI.refresh();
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
    var skating = outing.club.onSkates();
    document.body.classList.toggle('outing-skates',skating);
    if (activity.mode==='walk') {
      var movement = skating ? 'skates' : 'walk';
      setText($('outingTitle'),outingLabels[movement]);
      setText($('outingHelp'),outingControls[movement]);
    }
    if (isRoomSession()) {
      const button=$('roomSkates');
      setText(button,skating ? 'Снять ролики' : 'Надеть ролики');
      button.setAttribute('aria-pressed',String(skating));
      button.disabled=!outing.club.canToggle();
      setText($('outingHelp'),skating ? 'WASD / стрелки · движение' : 'WASD / стрелки · Shift — бег');
    }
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
    var atSea = activity.mode === 'sail', angling = activity.angling, reeling = angling.phase === 'reeling';
    var routeButton = $('outingRoute');
    routeButton.hidden = tag.active || !!challenge || (!delivery && (route.started || !parkRouteAvailable()));
    setText(routeButton,delivery ? 'Отменить доставку' : 'Начать маршрут');
    var control = outing.challengeControl(), challengeButton = $('outingChallengeControl');
    challengeButton.hidden = !control;
    if (control) {
      setText(challengeButton,control.label);
      challengeButton.disabled = !!control.disabled;
      const id=control.id||'';
      if (challengeButton.dataset.challengeId!==id) challengeButton.dataset.challengeId=id;
    }
    var clock = $('outingRaceClock'), race = activity.race;
    clock.hidden = activity.vehicle !== activity.raceCart;
    if (!clock.hidden) {
      var current = ParkChallenges.timeLabel(race.elapsed,race.phase === 'running' ? 1 : 2);
      setText(clock,current + (race.best === null ? '' : ' · Рекорд ' + ParkChallenges.timeLabel(race.best)));
    }
    $('outingPlaces').hidden = isRoomSession() || !!delivery || !!challenge || atSea;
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
      const destination=target.destination || target;
      const distance = Math.hypot(destination.x-car.x,destination.z-car.z);
      const arrived = target.city && distance<8;
      var angle = Math.atan2(target.x - car.x, car.z - target.z) - cam.yaw - cam.orbit;
      $('outingArrow').hidden = !!arrived;
      $('outingArrow').style.transform = 'rotate(' + angle + 'rad)';
      setText($('outingDistance'), arrived ? 'Вы на месте' : Math.round(distance) + ' м');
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
    if (id==='shore' && eveningTurn>=0) {
      while (eveningTurn<eveningTurns.length) {
        var corner=eveningTurns[eveningTurn];
        if (Math.hypot(car.x-corner[0],car.z-corner[1])>(eveningTurn<3 ? .58 : 1.65) && !(car.x>148 && car.x>corner[0]+2)) {
          return {x:corner[0],z:corner[1],color:'#f5bd77'};
        }
        eveningTurn++;
      }
    }
    if (id) return bridgeTarget(outing.destinations().find(function (d) { return d.id === id; }));
    return outing.routeStep()?.point;
  }

  function bridgeTarget(target) {
    if (!bridgeRoute || !target) return target;
    const intoPark=['transport','city','scooter-bridge','car-bridge'].includes(target.id);
    if (!intoPark && !target.city) return target;
    const first=bridgeRoute.at(0), last=bridgeRoute.at(bridgeRoute.length);
    const inPark=city.isPark(car.x,car.z);
    const progress=bridgeRoute.closest(car.x,car.z), nearest=bridgeRoute.at(progress);
    const near=Math.hypot(car.x-nearest.x,car.z-nearest.z)<32;
    if (intoPark ? inPark && car.z>=first.z : !inPark && (!near || car.z<=last.z)) return target;
    const look=Math.min(15,6+Math.abs(car.v)*.7);
    const next=near ? bridgeRoute.at(progress+(intoPark?-look:look)) : intoPark ? last : first;
    if (intoPark && near && progress<look && target.id!=='city') return target;
    return {...target,...next,destination:target,bridge:true};
  }

  function parkRouteAvailable() {
    return !city || city.isPark(car.x,car.z);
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
    if (city && !outbreakScene()) {
      const scale=mini.width/300;
      const x0=car.x-150,z0=car.z-150;
      for (const {entry,value} of city.stream.resident.values()) {
        miniCtx.drawImage(value.map,(entry.x-x0)*scale,(entry.z-z0)*scale,city.size*scale,city.size*scale);
      }
    }
    const cut=!outbreakScene() && city?.parkCut;
    if (cut) {
      const scale=mini.width/300;
      miniCtx.save();
      miniCtx.beginPath();
      miniCtx.rect(0,0,mini.width,mini.height);
      miniCtx.rect((cut[0]-car.x+150)*scale,(cut[1]-car.z+150)*scale,
        (cut[2]-cut[0])*scale,(cut[3]-cut[1])*scale);
      miniCtx.clip('evenodd');
    }
    miniCtx.drawImage(mapCanvas, cx - span / 2, cz - span / 2, span, span, 0, 0, mini.width, mini.height);
    if (cut) miniCtx.restore();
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
        if (goal.bridge) {
          miniCtx.beginPath();
          for (const [i,[x,z]] of ParkOuting.transport.road.entries()) {
            const px=mx+(x-car.x)*k/park.mpp,pz=my+(z-car.z)*k/park.mpp;
            if (i===0) miniCtx.moveTo(px,pz);
            else miniCtx.lineTo(px,pz);
          }
          miniCtx.strokeStyle='#ffdc86';miniCtx.lineWidth=2;miniCtx.stroke();miniCtx.lineWidth=1;
        }
        var dx = (goal.x-car.x)*k/park.mpp, dz = (goal.z-car.z)*k/park.mpp;
        var scale = Math.min(1, (mx-5)/Math.max(1,Math.abs(dx),Math.abs(dz)));
        var tx = Math.round(mx+dx*scale), tz = Math.round(my+dz*scale);
        miniCtx.fillStyle='#2c2114';miniCtx.fillRect(tx-3,tz-3,7,7);
        miniCtx.strokeStyle='#ffdc86';miniCtx.strokeRect(tx-2.5,tz-2.5,5,5);
      }
    }
    for (const friend of roomFriends) {
      const x=mx+(friend.x-car.x)/park.mpp*k, z=my+(friend.z-car.z)/park.mpp*k;
      if (x<3 || x>mini.width-3 || z<3 || z>mini.height-3) continue;
      miniCtx.fillStyle='#14251c';
      miniCtx.fillRect(Math.round(x)-3,Math.round(z)-3,7,7);
      miniCtx.fillStyle=roomColors[friend.slot];
      miniCtx.fillRect(Math.round(x)-2,Math.round(z)-2,5,5);
    }
    miniCtx.fillStyle = '#e4342a';
    miniCtx.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 3, 3);
    miniCtx.fillRect(Math.round(mx + sx * 4), Math.round(my + sz * 4), 1, 1);
    miniCtx.fillRect(Math.round(mx + sx * 3), Math.round(my + sz * 3), 1, 1);
  }

  // ------------------------------------------------------------- control ---

  var padHint = $('padMenuHint');

  function backOrPause() {
    if (photoUI.camera.open) photoUI.close();
    else if (inPark()) showMenu();
    else if (menuView !== 'home') setMenuView('home',true);
    else if (pausedMode) resumeGame();
    else if (game.mode === 'over') showMenu();
  }

  function updateGamepad(now, dt) {
    const pad = document.hasFocus() ? gamepad.poll(now) : null;
    keys = manualKeys;
    padFrame = pad;
    if (padHint.hidden === gamepad.connected) {
      padHint.hidden = !gamepad.connected;
      if (!gamepad.connected) document.body.classList.remove('gamepad-nav');
    }
    if (!pad) {
      if (combat.fire.delete('gamepad') && !combat.fire.size) {
        combat.queued = null;
        survival?.cancelAttack();
      }
      if (!gamepad.connected) padHud = false;
      return;
    }
    if (photoUI.album.open) {
      if (pad.pressed('back') || pad.pressed('start')) photoUI.album.close();
      else ParkGamepad.navigate(pad, photoUI.album);
      return;
    }
    if (pad.pressed('start')) {
      if (pausedMode) resumeGame();
      else if (inPark() || game.mode === 'over') showMenu();
      else $('walk').click();
      return;
    }
    if (!inPark()) {
      if (pad.pressed('back')) backOrPause();
      else ParkGamepad.navigate(pad, $('card'));
      if (pad.pressed('confirm') && state.sound && !parkAudio.ready()) parkAudio.unlock().then(audio);
      return;
    }
    if (game.mode === 'survival' && survival.state.over) {
      if (pad.pressed('back')) showParkMenu();
      else ParkGamepad.navigate(pad, $('survivalEnd'));
      return;
    }
    const look = pad.look;
    const zoomStep = Number(pad.pressed('rb')) - Number(pad.pressed('lb'));
    if (photoUI.camera.open) {
      if (pad.pressed('back') || pad.pressed('north')) { photoUI.close(); return; }
      photoUI.drag(-look.x * dt * 300, -look.y * dt * 250);
      if (zoomStep) photoUI.zoom(photoUI.camera.zoom * 2 ** zoomStep);
      if (pad.pressed('confirm') || pad.pressed('rt')) photoUI.shutter();
      return;
    }
    if (game.mode === 'walk' && outing.state.visit.site) {
      if (pad.pressed('back')) interactOuting();
      else ParkGamepad.navigate(pad, $('galleryTargets'), $('venueInfo'));
      return;
    }
    if (pad.pressed('view') && !combatActive()) {
      padHud = !padHud;
      if (!padHud) { stage.focus({preventScroll:true}); return; }
    }
    if (padHud) {
      if (pad.pressed('back')) { padHud = false; stage.focus({preventScroll:true}); }
      else ParkGamepad.navigate(pad, $('hud'), $('outingPrompt'), $('gameCorner'));
      return;
    }
    if (pad.pressed('back')) { backOrPause(); return; }
    keys = ParkGamepad.movement(manualKeys, pad, pad.held('sprint') || (!combatActive() && pad.held('rt')));
    if (combatActive()) {
      if (zoomStep) cycleCombatWeapon(zoomStep);
      if (look.x || look.y || pad.pressed('rt') || pad.pressed('lt')) turnCombat(look.x * dt * 550, look.y * dt * 410);
      combatTrigger('gamepad', pad.held('rt'));
      if (pad.pressed('west')) survival.reload();
      if (pad.pressed('north')) survival.rearm();
      if (pad.pressed('confirm')) survival.nextWave();
      return;
    }
    cam.orbit += look.x * dt * 2.45;
    if (look.y) cam.pitch = Math.max(.03, Math.min(1.4, cam.pitch + look.y * dt * 1.45));
    if (zoomStep) cam.dist = clampDist(cam.dist * 1.3 ** -zoomStep);
    if (pad.pressed('west')) cam.top = !cam.top;
    if (pad.pressed('north')) photoUI.toggle();
    else if (pad.pressed('confirm') && game.mode === 'walk') interactOuting();
  }

  function cycleCombatWeapon(step) {
    const slots = ParkSurvival.slots, index = slots.indexOf(survival.state.weapon);
    selectCombatWeapon(slots[(index + step + slots.length) % slots.length]);
  }

  window.addEventListener('gamepaddisconnected', e => gamepad.disconnect(e.gamepad.index));
  function useManualControls() {
    padHud = false;
    document.body.classList.remove('gamepad-nav');
  }
  document.addEventListener('pointerdown', useManualControls, true);
  var KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'turbo', ShiftRight: 'turbo' };
  document.addEventListener('keydown', function (e) {
    useManualControls();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (photoUI.album.open) return;
    var field = e.target.matches?.('input, select, textarea') || e.target.isContentEditable;
    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      backOrPause();
      return;
    }
    if (field && inPark() && KEYMAP[e.code] && e.target.matches?.('select')) {
      e.target.blur();
      stage.focus({preventScroll:true});
      field = false;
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
    if ((game.mode === 'walk' || game.mode === 'free') && e.code === 'KeyF') {
      e.preventDefault();
      if (!e.repeat) photoUI.toggle();
      return;
    }
    var k = KEYMAP[e.code];
    if (k) { manualKeys[k] = true; e.preventDefault(); }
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
      if (e.code==='KeyQ') manualKeys.lookLeft=true;
      if (e.code==='KeyE') manualKeys.lookRight=true;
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
    if (e.code === 'KeyM' && !e.repeat) toggleParkMap();
    if (e.code === 'KeyH') togglePanel();
    if (e.code === 'KeyB' && !e.repeat) triggerHonk();
    if (e.code === 'KeyG' && !e.repeat) feedNearbyBirds();
    if (e.code === 'KeyE' && game.mode === 'walk') {
      e.preventDefault();
      if (!e.repeat) interactOuting();
    }
  });
  document.addEventListener('keyup', function (e) {
    var k = KEYMAP[e.code];
    if (k) manualKeys[k] = false;
    if (e.code==='Space') combatTrigger('space',false);
    if (e.code==='KeyQ') manualKeys.lookLeft=false;
    if (e.code==='KeyE') manualKeys.lookRight=false;
  });
  window.addEventListener('blur', clearKeys);

  document.querySelectorAll('#pad button').forEach(function (b) {
    var k = b.dataset.k;
    function on(e) { e.preventDefault(); if (k === 'view') { cam.top = !cam.top; return; } manualKeys[k] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (err) { /* ok */ } }
    function off() { if (k !== 'view') { manualKeys[k] = false; b.classList.remove('on'); } }
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });

  // Unified analog touch joystick for walking & vehicle modes.
  (function setupWalkStick() {
    var el = $('walkStick');
    if (!el) return;
    var ptr = null;
    function updateStick(e) {
      if (!ptr || e.pointerId !== ptr.id) return;
      var dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
      var dist = Math.hypot(dx, dy), r = ptr.r, scale = Math.min(1, r / (dist || 1));
      el.style.setProperty('--ws-x', (dx * scale).toFixed(1) + 'px');
      el.style.setProperty('--ws-y', (dy * scale).toFixed(1) + 'px');
      var nx = dx / r, ny = dy / r, dead = .22;
      manualKeys.up = ny < -dead;
      manualKeys.down = ny > dead;
      manualKeys.left = nx < -dead;
      manualKeys.right = nx > dead;
      var sprint = ny < -.82 && dist >= r * .88;
      manualKeys.turbo = sprint;
      el.classList.toggle('sprint', sprint);
    }
    function endStick(e) {
      if (!ptr || (e && e.pointerId !== ptr.id)) return;
      ptr = null;
      el.classList.remove('sprint');
      el.style.removeProperty('--ws-x'); el.style.removeProperty('--ws-y');
      manualKeys.up = manualKeys.down = manualKeys.left = manualKeys.right = manualKeys.turbo = false;
    }
    el.addEventListener('pointerdown', function (e) {
      if (ptr || e.button !== 0) return;
      e.preventDefault();
      var box = el.getBoundingClientRect();
      ptr = { id: e.pointerId, x: box.left + box.width / 2, y: box.top + box.height / 2, r: box.width * .36 };
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      updateStick(e);
    });
    el.addEventListener('pointermove', updateStick);
    el.addEventListener('pointerup', endStick);
    el.addEventListener('pointercancel', endStick);
    el.addEventListener('lostpointercapture', endStick);
  })();

  // Interactive expandable park & city map dialog (click minimap or press M).
  var mapPins = [], mapView = 'park', mapSelectedPin = null;
  function setMapView(next) {
    mapView = (next === 'city' && city) ? 'city' : 'park';
    mapSelectedPin = null;
    if ($('mapViewPark')) $('mapViewPark').setAttribute('aria-pressed', String(mapView === 'park'));
    if ($('mapViewCity')) {
      $('mapViewCity').hidden = !city;
      $('mapViewCity').setAttribute('aria-pressed', String(mapView === 'city'));
    }
    if ($('parkMapTitle')) $('parkMapTitle').textContent = mapView === 'city' ? 'Карта города и парка' : 'Карта «Солнечного острова»';
    if ($('parkMapTravel')) $('parkMapTravel').hidden = true;
    if ($('parkMapHint')) $('parkMapHint').textContent = mapView === 'city'
      ? 'Нажми на район, чтобы проложить маршрут или перейти туда'
      : 'Нажми на метку на карте, чтобы проложить маршрут';
    drawParkMapModal();
  }
  function drawParkMapModal() {
    var cv = $('parkMapCanvas');
    if (!cv || !park || !mapCanvas) return;
    var ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    ctx.fillStyle = '#0c120e'; ctx.fillRect(0, 0, W, H);
    mapPins = [];
    var toX, toY, scale;
    if (mapView === 'city' && city) {
      var b = city.bounds;
      var worldW = b.maxX - b.minX, worldH = b.maxZ - b.minZ;
      scale = Math.min((W - 24) / worldW, (H - 24) / worldH);
      var ox = (W - worldW * scale) / 2, oy = (H - worldH * scale) / 2;
      toX = function (x) { return ox + (x - b.minX) * scale; };
      toY = function (z) { return oy + (z - b.minZ) * scale; };
      // Subtle tile grid with resident tiles softly highlighted.
      for (var tile of city.index.values()) {
        var tx = toX(tile.x), ty = toY(tile.z), ts = city.size * scale;
        ctx.fillStyle = city.stream.resident.has(tile.id) ? 'rgba(92,138,98,0.16)' : 'rgba(255,255,255,0.025)';
        ctx.fillRect(tx + 1, ty + 1, ts - 2, ts - 2);
        ctx.strokeStyle = 'rgba(130,152,132,0.16)';
        ctx.strokeRect(tx + .5, ty + .5, ts - 1, ts - 1);
      }
      // Embed the park raster at its real coordinates inside the city.
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mapCanvas, toX(park.x0), toY(park.z0), park.w * park.mpp * scale, park.h * park.mpp * scale);
      ctx.strokeStyle = 'rgba(168,220,161,0.55)';
      ctx.strokeRect(toX(park.x0), toY(park.z0), park.w * park.mpp * scale, park.h * park.mpp * scale);
      // Draw district roads.
      if (cityMapData?.districts) {
        ctx.strokeStyle = 'rgba(170,186,184,0.45)';
        ctx.lineWidth = 1.5;
        Object.values(cityMapData.districts).forEach(function (d) {
          (d.roads || []).forEach(function (pts) {
            if (!pts || pts.length < 2) return;
            ctx.beginPath();
            pts.forEach(function (pt, idx) {
              if (idx === 0) ctx.moveTo(toX(pt[0]), toY(pt[1]));
              else ctx.lineTo(toX(pt[0]), toY(pt[1]));
            });
            ctx.stroke();
          });
        });
      }
      // Draw tram routes in warm vermilion.
      if (cityMapData?.tramRoutes) {
        ctx.strokeStyle = 'rgba(232,116,74,0.82)';
        ctx.lineWidth = 2;
        cityMapData.tramRoutes.forEach(function (tr) {
          var pts = tr.points;
          if (!pts || pts.length < 2) return;
          ctx.beginPath();
          pts.forEach(function (pt, idx) {
            if (idx === 0) ctx.moveTo(toX(pt[0]), toY(pt[1]));
            else ctx.lineTo(toX(pt[0]), toY(pt[1]));
          });
          ctx.stroke();
        });
      }
      ctx.lineWidth = 1;
      if (outing) {
        var placedLabels = [];
        outing.destinations().forEach(function (t) {
          if (!t.city || t.transport) return;
          var px = toX(t.x), py = toY(t.z);
          var selected = mapSelectedPin && mapSelectedPin.id === t.id;
          mapPins.push({ id: t.id, name: t.name, px: px, py: py, city: true });
          ctx.fillStyle = selected ? '#ffffff' : '#111912';
          ctx.beginPath(); ctx.arc(px, py, selected ? 7.5 : 5.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = selected ? '#ff9d5c' : (t.color || '#f5bd77');
          ctx.beginPath(); ctx.arc(px, py, 3.8, 0, Math.PI * 2); ctx.fill();
          ctx.font = '10.5px ui-monospace, Menlo, monospace';
          var lw = ctx.measureText(t.name).width;
          var lx = px + 8, ly = py + 3;
          if (lx + lw > W - 8) lx = px - lw - 8;
          var box = [lx - 2, ly - 10, lx + lw + 2, ly + 3];
          var overlaps = !selected && placedLabels.some(function (r) {
            return box[0] < r[2] && box[2] > r[0] && box[1] < r[3] && box[3] > r[1];
          });
          if (!overlaps) {
            placedLabels.push(box);
            ctx.fillStyle = '#090e0a'; ctx.fillText(t.name, lx + 1, ly + 1);
            ctx.fillStyle = selected ? '#ffffff' : '#f5eedc'; ctx.fillText(t.name, lx, ly);
          }
        });
      }
    } else {
      var worldW = park.w * park.mpp, worldH = park.h * park.mpp;
      scale = Math.min((W - 20) / worldW, (H - 20) / worldH);
      var ox = (W - worldW * scale) / 2, oy = (H - worldH * scale) / 2;
      toX = function (x) { return ox + (x - park.x0) * scale; };
      toY = function (z) { return oy + (z - park.z0) * scale; };
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mapCanvas, ox, oy, worldW * scale, worldH * scale);
      if (outing) {
        outing.destinations().forEach(function (t) {
          if (t.venue || t.city) return;
          var px = toX(t.x), py = toY(t.z);
          mapPins.push({ id: t.id, name: t.name, px: px, py: py, city: false });
          ctx.fillStyle = '#111912'; ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = t.color || '#f4d082'; ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.font = '11px ui-monospace, Menlo, monospace';
          ctx.fillStyle = '#0a0f0a'; ctx.fillText(t.name, px + 9, py + 4);
          ctx.fillStyle = '#f5eedc'; ctx.fillText(t.name, px + 8, py + 3);
        });
      }
    }
    var ux = toX(car.x), uy = toY(car.z);
    ctx.fillStyle = '#ff5040'; ctx.beginPath(); ctx.arc(ux, uy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.lineWidth = 1;
  }
  function toggleParkMap() {
    var dlg = $('parkMapDialog');
    if (!dlg || !park) return;
    if (dlg.open) { dlg.close(); return; }
    if (!inPark() || game.mode === 'survival') return;
    clearKeys();
    setMapView(city && !city.isPark(car.x, car.z) ? 'city' : 'park');
    dlg.showModal();
  }
  if ($('mapViewPark')) $('mapViewPark').addEventListener('click', function () { setMapView('park'); });
  if ($('mapViewCity')) $('mapViewCity').addEventListener('click', function () { setMapView('city'); });
  if ($('mini')) $('mini').addEventListener('click', toggleParkMap);
  if ($('parkMapTravel')) $('parkMapTravel').addEventListener('click', function () {
    if (!mapSelectedPin) return;
    var targetId = mapSelectedPin.id;
    $('parkMapDialog').close();
    if (game.mode === 'walk' && walkTour(targetId)) beginWalkTour(targetId);
  });
  if ($('parkMapCanvas')) $('parkMapCanvas').addEventListener('click', function (e) {
    var cv = $('parkMapCanvas'), rect = cv.getBoundingClientRect();
    var sx = (e.clientX - rect.left) * (cv.width / rect.width);
    var sy = (e.clientY - rect.top) * (cv.height / rect.height);
    var hit = null, best = 24;
    for (var i = 0; i < mapPins.length; i++) {
      var d = Math.hypot(mapPins[i].px - sx, mapPins[i].py - sy);
      if (d < best) { best = d; hit = mapPins[i]; }
    }
    if (!hit) return;
    var sel = $('outingPlaces');
    if (sel) {
      sel.value = hit.id;
      sel.dispatchEvent(new Event('change'));
    }
    if (outing) {
      outing.state.message = 'Маршрут: ' + hit.name;
      outing.state.messageTime = 2.4;
    }
    if (hit.city && game.mode === 'walk' && walkTour(hit.id)) {
      if (mapSelectedPin && mapSelectedPin.id === hit.id) {
        $('parkMapDialog').close();
        beginWalkTour(hit.id);
        return;
      }
      mapSelectedPin = hit;
      if ($('parkMapHint')) $('parkMapHint').textContent = 'Маршрут: ' + hit.name + ' (нажми ещё раз или кнопку для перехода)';
      if ($('parkMapTravel')) $('parkMapTravel').hidden = false;
      drawParkMapModal();
      return;
    }
    $('parkMapDialog').close();
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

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
      cycleCombatWeapon(Math.sign(combat.wheelDelta));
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
    if ($('weather')) $('weather').value = state.weather || 'clear';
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
  if ($('weather')) bind('weather', 'weather', function (t) { return t.value; });
  bind('grainOn', 'grain', function (t) { return t.checked; });
  bind('miniOn', 'mini', function (t) { return t.checked; });
  bind('sound', 'sound', function (t) { return t.checked; });
  bind('masterVolume','masterVolume',function(t){return Number(t.value);});
  bind('environmentVolume','environmentVolume',function(t){return Number(t.value);});
  $('toggle').addEventListener('click', togglePanel);
  $('menu').addEventListener('click',showMenu);
  $('walk').addEventListener('click',function (event) {
    if (pausedMode) resumeGame(event);
    else startGame('walk',true);
  });
  $('roomEntry').addEventListener('click',()=>{
    setText($('roomNotice'),'');
    showRoomMenu();
  });
  $('roomForm').addEventListener('submit',submitRoom);
  $('roomContinue').addEventListener('click',resumeGame);
  $('roomInvite').addEventListener('click',()=>{
    showMenu();
    $('roomCopy').focus();
  });
  $('roomSkates').addEventListener('click',()=>{
    if (isRoomSession() && game.mode==='walk') {
      outing.club.toggle();
      stage.focus({preventScroll:true});
    }
  });
  $('roomLeave').addEventListener('click',()=>{
    if (ParkMultiplayer.inviteAt(location.href)) {
      const url=new URL(location.href);
      url.hash='';
      history.replaceState(null,'',url);
    }
    leaveRoom();
  });
  $('roomCopy').addEventListener('click',async ()=>{
    const room=roomClient?.state.room;
    if (!room) return;
    const invite=ParkMultiplayer.invitation(location.href,room);
    try {
      await navigator.clipboard.writeText(invite);
      if (room!==roomClient.state.room) return;
      setText($('roomNotice'),'Приглашение скопировано.');
    } catch {
      if (room!==roomClient.state.room) return;
      $('roomLink').hidden=false;
      $('roomUrl').value=invite;
      $('roomUrl').select();
    }
  });
  $('switchMode').addEventListener('click',function (event) {
    if (!pausedMode) return;
    if (pausedMode==='survival' && parkSession.paused?.game.mode==='walk' && pendingWalkSave) {
      // A rejected walk purchase must be rolled back before its parked player can return.
      const revision=menuRevision;
      pendingWalkSave.then(function () {
        if (revision===menuRevision && pausedMode==='survival') switchParkMode(false);
      });
      return;
    }
    switchParkMode(pausedMode!=='survival',event);
  });
  $('newGame').addEventListener('click',function () { setStartOptions($('menuStarts').hidden); });
  $('newWalk').addEventListener('click',function () { startGame('walk'); });
  $('outingAction').addEventListener('click', function () { if (game.mode === 'walk') interactOuting(); });
  $('outingDockReturn').addEventListener('click',function () {
    if (game.mode === 'walk' && outing.state.mode === 'sail' && outing.state.angling.phase === 'idle') outing.leaveActivity();
  });
  $('outingRoute').addEventListener('click', function (e) {
    e.currentTarget.blur();
    if (game.mode !== 'walk') return;
    if (outing.deliveryStep()) outing.cancelDelivery();
    else if (parkRouteAvailable() && outing.startRoute()) $('outingPlaces').value = '';
  });
  $('outingChallengeControl').addEventListener('click',function (e) {
    e.currentTarget.blur();
    if (game.mode !== 'walk') return;
    const control=outing.challengeControl();
    if (control && !control.disabled && (control.id||'')===(e.currentTarget.dataset.challengeId||'')) {
      outing.challengeAction();
    }
  });
  $('outingPlaces').addEventListener('change', function (e) { eveningTurn=-1;e.target.blur(); });
  $('play').addEventListener('click', function (e) { e.target.blur(); startGame('play'); });
  $('free').addEventListener('click', function (e) { e.target.blur(); startGame('free'); });
  function setPanelCollapsed(collapsed) {
    $('panel').classList.toggle('hidden',collapsed);
    $('toggle').textContent = collapsed ? '+' : '−';
    $('toggle').setAttribute('aria-expanded',String(!collapsed));
  }

  function togglePanel() { setPanelCollapsed(!$('panel').classList.contains('hidden')); }

  var menuView = 'home', menuRevision = 0, panelWasCollapsed = false;
  var menuPages = {home:'menuHome',room:'menuRoom',club:'menuClub',settings:'menuSettings',controls:'menuControls'};
  var menuTabs = Array.from(document.querySelectorAll('#card [data-menu-view]'));
  menuTabs.forEach(function (button) {
    button.addEventListener('click',function () { setMenuView(button.dataset.menuView); });
  });
  document.querySelectorAll('#card [data-start-tour]').forEach(function (button) {
    button.addEventListener('click',function () {
      beginWalkTour(button.dataset.startTour);
    });
  });
  $('cancelCityLoad').addEventListener('click',function () {
    cancelCityArrival();
    $('walk').focus({preventScroll:true});
  });

  function setMenuView(view,focusTab) {
    if (isRoomSession() && (view==='home'||view==='club')) view='room';
    if (view!=='room' && roomClient?.state.phase==='joining') {
      roomClient.leave();
      setText($('roomNotice'),'');
    }
    menuRevision++;
    cancelCityArrival();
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
    renderJournal();
    Object.keys(menuPages).forEach(function (key) { $(menuPages[key]).hidden = key !== view; });
    menuTabs.forEach(function (tab) {
      var current = tab.dataset.menuView === (view==='room' ? 'home' : view);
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
      $('switchMode').hidden = !pausedMode;
      $('nightStart').hidden = !!pausedMode;
      if (pausedMode==='survival') {
        const back=parkSession?.paused?.game.mode;
        $('switchMode').textContent=back==='play' ? 'Вернуться к игре «Молоко для малыша»' :
          back==='free' ? 'Вернуться к свободному заезду' : back==='walk' || savedWalk ? 'Вернуться к прогулке' : 'Перейти к прогулке';
      } else if (pausedMode) {
        $('switchMode').textContent=nightSession?.paused ? 'Продолжить зомби-режим · 18+' : 'Перейти в зомби-режим · 18+';
      }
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
    var target = open ? $(isRoomSession() ? 'roomContinue' : game.mode === 'over' ? 'play' : 'walk') : stage;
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
    if (game.mode==='walk') saveWalk();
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
      activity.mode === 'sail' ? activity.vehicle.name : outingLabels[outing.club.onSkates() ? 'skates' : activity.mode]) :
      pausedMode === 'play' ? 'Молоко для малыша' : pausedMode === 'free' ? 'Свободный заезд' : pausedMode==='survival' ? 'Ночь заражённых' : '';
    $('body').hidden = !description;
    $('body').textContent = description;
    var best = readBest();
    var stats = pausedMode === 'walk' ? (activity.caught ? 'Улов '+activity.caught : '') :
      pausedMode === 'play' ? Math.ceil(game.milk) + ' с молока · бутылочек ' + game.found :
      pausedMode==='survival' ? survival.state.score+' очк. · волна '+survival.state.wave :
      !pausedMode && best.found ? 'Рекорд заезда · ' + best.found + ' бут.' : '';
    $('stats').hidden = !stats;
    $('stats').textContent = stats;
    $('walk').textContent = pausedMode === 'walk' ? 'Продолжить прогулку' : pausedMode==='survival' ? 'Продолжить выживание' :
      pausedMode ? 'Продолжить заезд' : savedWalk ? 'Продолжить прогулку' : 'Гулять пешком';
    $('play').textContent = 'Молоко для малыша';
    setMenuOpen(true);
    if (isRoomSession()) showRoomMenu();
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

  async function initCity(manifest) {
    const source=manifest.elevation?.src;
    if (!/^elevation-[a-f0-9]{12}\.bin\.gz$/.test(source || '')) throw new Error('Invalid city elevation source');
    const elevation=await fetch('park/city/'+source);
    if (!elevation.ok) throw new Error('City elevation '+elevation.status);
    const heightBytes=await SPZ.gunzip(await elevation.arrayBuffer());
    const layer=new ParkCity.World(manifest,park,heightBytes,async (entry,signal)=>{
      const response=await fetch('park/city/'+entry.src,{signal});
      if (!response.ok) throw new Error('City tile '+response.status);
      const bytes=await SPZ.gunzip(await response.arrayBuffer());
      if (signal.aborted) throw new DOMException('Aborted','AbortError');
      const {cells,paving:coverage,appearance:street,mesh:packed}=ParkCity.decode(bytes,entry,layer.pixels);
      const map=document.createElement('canvas'), side=128;
      map.width=map.height=side;
      const ctx=map.getContext('2d'), image=ctx.createImageData(side,side), stride=layer.pixels/side;
      for (let z=0;z<side;z++) for (let x=0;x<side;x++) {
        const color=MAPCOL[cells[z*stride*layer.pixels+x*stride]] || MAPCOL[OUTSIDE];
        const index=(z*side+x)*4;
        image.data[index]=color[0];image.data[index+1]=color[1];image.data[index+2]=color[2];image.data[index+3]=255;
      }
      ctx.putImageData(image,0,0);
      const surface=texture(0,gl.R8,gl.RED,layer.pixels,layer.pixels,cells);
      const paddedSide=layer.pixels+2;
      const paving=coverage ? texture(4,gl.RG8,gl.RG,paddedSide,paddedSide,coverage) : null;
      if (paving) {
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      }
      const streetSide=layer.pixels/2+2;
      const appearance=street ? texture(15,gl.RGB8,gl.RGB,streetSide,streetSide,street) : null;
      if (appearance) {
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      }
      const mesh=packed.n ? uploadPackedMesh(packed) : null;
      const relief=layer.elevation.patch(entry.x,entry.z,layer.terrainSide);
      const elevationBuffer=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,elevationBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,relief,gl.STATIC_DRAW);
      return {cells,map,surface,paving,appearance,mesh,elevationBuffer,n:0,
        bytes:cells.length*2+image.data.length+relief.byteLength+(coverage?.byteLength||0)+
          (street ? streetSide**2*4 : 0)+(mesh?.bytes||0)};
    },value=>{
      gl.deleteTexture(value.surface);
      if (value.paving) gl.deleteTexture(value.paving);
      if (value.appearance) gl.deleteTexture(value.appearance);
      gl.deleteBuffer(value.elevationBuffer);
      if (value.mesh) releaseMesh(value.mesh);
      value.map.width=value.map.height=1;
    });
    cityGround=program(ParkCity.groundVS,ParkCity.groundFS(COLOR,ParkAtmosphere.glsl+ParkAtmosphere.pointLightGLSL),
      ['uTile','uLakeLevel','uGrid','uParkRect','uParkCut','uSurface','uGrain','uWater','uPaving','uHasPaving','uEarth',
        'uCityAppearance','uBeetleShadow','uEye','uCityMirror','uScenePixel','uMirrorStrength'].concat(dynLightUniforms));
    cityGround.vao=gl.createVertexArray();
    const indices=ParkCity.terrainIndices(layer.terrainSide);
    cityGround.count=indices.length;
    gl.bindVertexArray(cityGround.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindVertexArray(null);
    return layer;
  }

  function drawCityGround(view,proj,fogNear,fogFar,time,eye,cityMirrorStrength) {
    const shader=cityGround, rect=city.park;
    gl.useProgram(shader.prog);colorUniforms(shader);
    applyDynamicLights(shader);
    gl.uniformMatrix4fv(shader.uView,false,view);gl.uniformMatrix4fv(shader.uProj,false,proj);
    gl.uniform1f(shader.uFogNear,fogNear);gl.uniform1f(shader.uFogFar,fogFar);gl.uniform1f(shader.uTime,time);
    gl.uniform3fv(shader.uEye,eye);
    gl.uniform1f(shader.uMirrorStrength,cityMirrorStrength||0);
    if (cityMirrorStrength > 0 && shoreMirror) {
      gl.activeTexture(gl.TEXTURE8);
      gl.bindTexture(gl.TEXTURE_2D,shoreMirror.color);
      gl.uniform1i(shader.uCityMirror,8);
      gl.uniform2f(shader.uScenePixel,1/canvas.width,1/canvas.height);
    }
    gl.uniform4f(shader.uParkRect,rect.minX,rect.minZ,rect.maxX,rect.maxZ);
    gl.uniform4fv(shader.uParkCut,city.parkCut||NO_PARK_CUT);
    const beetle=outing?.state.roadCars.find(vehicle=>vehicle.model==='beetle');
    gl.uniform4f(shader.uBeetleShadow,beetle?.x||0,beetle?.z||0,beetle?.heading||0,beetle?1:0);
    gl.uniform1i(shader.uSurface,0);
    gl.uniform1i(shader.uPaving,4);
    gl.uniform1i(shader.uCityAppearance,15);
    gl.uniform1i(shader.uGrid,city.terrainSide);
    gl.uniform1f(shader.uLakeLevel,ParkWater.LEVEL);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D,asphaltDetailTex);
    gl.uniform1i(shader.uGrain,3);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,earthDetailTex);
    gl.uniform1i(shader.uEarth,5);
    gl.bindVertexArray(shader.vao);
    let calls=0;
    for (const {entry,value} of city.stream.resident.values()) {
      gl.uniform3f(shader.uTile,entry.x,entry.z,city.size);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D,value.paving||value.surface);
      gl.uniform1i(shader.uHasPaving,value.paving?1:0);
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_2D,value.appearance||cityAppearanceFallback);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,value.surface);
      gl.bindBuffer(gl.ARRAY_BUFFER,value.elevationBuffer);
      gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
      gl.uniform1i(shader.uWater,0);
      gl.drawElements(gl.TRIANGLES,shader.count,gl.UNSIGNED_SHORT,0);
      gl.uniform1i(shader.uWater,1);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      calls+=2;
    }
    return calls;
  }

  function transformScanPoints(points,scan) {
    var c=Math.cos(scan.yaw),s=Math.sin(scan.yaw),minX=Infinity,maxX=-Infinity;
    for(var j=0;j<points.n;j++){
      var x=points.pos[3*j]-scan.center[0],z=points.pos[3*j+2]-scan.center[1];
      points.pos[3*j]=scan.at[0]+c*x-s*z;points.pos[3*j+1]-=scan.ground;points.pos[3*j+2]=scan.at[1]+s*x+c*z;
      var extent=3*points.size[j];minX=Math.min(minX,points.pos[3*j]-extent);maxX=Math.max(maxX,points.pos[3*j]+extent);
    }
    return {cos:c,sin:s,minX:minX,maxX:maxX};
  }
  async function scanBytes(src,signal) {
    var response=await fetch(src,{signal:signal});
    if(!response.ok)throw new Error(src+' '+response.status);
    var bytes=await SPZ.gunzip(await response.arrayBuffer());
    if(signal.aborted)throw new DOMException('Aborted','AbortError');
    return bytes;
  }
  async function loadCapturedScan(scan,signal) {
    var points=ParkStreaming.decode(await scanBytes(scan.previewSrc,signal)),frame=transformScanPoints(points,scan);
    for(var i=3;i<points.col.length;i+=4)points.col[i]=255;
    var gpu=cloudVAO(points.pos,points.col,points.size);
    window.__stats.scans.find(function(s){return s.id===scan.id;}).points=gpu.n;
    return {id:scan.id,at:scan.at,n:gpu.n,gpu:gpu,minX:frame.minX,maxX:frame.maxX,detailed:false};
  }
  async function loadDetailedScan(scan,signal) {
    var points=SPZ.parse(await scanBytes(scan.src,signal),true),frame=transformScanPoints(points,scan);
    return {id:scan.id,n:points.n,splats:ParkGaussians.upload(gl,points,frame.cos,frame.sin,[scan.at[0],-scan.ground,scan.at[1]]),minX:frame.minX,maxX:frame.maxX};
  }
  function releaseCapturedScan(scan) {releaseCloud(scan.gpu);}
  function releaseDetailedScan(scan) {if(scan.splats)ParkGaussians.release(gl,scan.splats);}

  async function boot() {
    statusEl.textContent = 'Загрузка парка…';
    var res = await Promise.all([
      fetch('park/park.json?v=20261020-approach2').then(function (r) { if (!r.ok) throw new Error('park.json ' + r.status); return r.json(); }),
      loadImage('park/ground.png?v=20261020-approach2'),
      loadImage('park/albedo.webp').catch(function () { return loadImage('park/albedo.jpg'); }),
      fetch('park/scans.json').then(function (r) { if (!r.ok) throw new Error('scans.json ' + r.status); return r.json(); }),
      fetch('park/stream-manifest.json?v=20261204-rooms-release').then(function(r) {if(!r.ok) throw new Error('stream manifest '+r.status);return r.json();}),
      loadImage('park/recorded-asphalt.webp').catch(function () { return null; }),
      loadImage('park/bark-relief.webp').catch(function () { return null; }),
      loadImage('park/woodland-floor.webp').catch(function () { return null; }),
      fetch('park/city/manifest.json?v=37').then(r=>r.ok ? r.json() : null).catch(()=>null),
      fetch('park/street-furniture.json?v=20261204-osm-dressing').then(function (r) { return r.ok ? r.json() : {items:[]}; }).catch(function () { return {items:[]}; }),
    ]);
    if (res[4].version !== 2) throw new Error('Unsupported park stream manifest version');
    park = res[0];
    park.streetFurniture = (res[9] && res[9].items) || [];
    if (res[8]) {
      try { city=await initCity(res[8]); }
      catch (error) { console.warn('City preview unavailable',error); }
    }
    if (city) {
      cityMapData={tramRoutes:res[8].tramRoutes||[],districts:res[8].districts||{}};
      cityLife=ParkCityLife.create(res[8].districts,city.starts,res[8].tramRoutes);
      const models=ParkCityLife.build(ParkMeshes.Geometry);
      cityVehicles={trams:models.trams.map(uploadMeshData),cars:models.cars.map(uploadMeshData)};
      if (city.beetle) {
        const [body,wheel]=await Promise.allSettled([city.beetle.body,city.beetle.wheel].map(
          entry=>uploadMesh({src:'park/city/'+entry.src})));
        if (body.status==='fulfilled' && wheel.status==='fulfilled') {
          cityVehicles.beetle={body:body.value,wheel:wheel.value};
        } else {
          for (const result of [body,wheel]) if (result.status==='fulfilled') releaseMesh(result.value);
        }
      }
      bridgeRoute=ParkCityLife.route(ParkOuting.transport.road);
    }
    document.querySelectorAll('[data-city-tour]').forEach(button=>{
      button.hidden=!(city && (button.dataset.startTour==='transport' || city.startFor(button.dataset.startTour)));
    });
    $('cityCredit').hidden=!city;
    var meshEntries=ParkMeshes.entries(park);
    var meshContacts=meshEntries.filter(function(e){
      return ['khutorokAnnex','khutorokTealHut','khutorokVineShed','gardenKiosk','gardenPavilion','khutorok','building','bikeCafe','tutCoffee','ticketOffice','upsideDownHouse','policePost','shoreTicket','veranda','verandaGazebo','transylvania','bumper','carousel','coaster','carCarousel','toyCarousel','weddingCarousel','kiddieCarousel','serviceKiosk','alleyCafe','arcade','rideBooth','administration','planetarium','shoreRoof','polyfork'].includes(e.kind);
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
    titanOakEntry=meshEntries.find(function (entry) { return entry.kind==='titanOak'; });
    park.trees = ParkMeshes.visibleTrees(park,park.scans);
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
    var retiredForestPatches=ParkIsland.removeForestPaving(cats,park);
    var retiredDetachedPatches=ParkIsland.removeDetachedPaving(cats,park);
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
    ParkWater.applyBeach(park,cats);
    var beachField=ParkWater.beachField(park,cats);
    beachFieldTex=texture(15,gl.R8,gl.RED,beachField.w,beachField.h,beachField.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    var pavement = ParkIsland.pavementMap(cats,park);
    var curbs=ParkIsland.curbField(cats,park,pavement,ParkMeshes.Geometry,ParkMeshes.terrainHeight);
    curbFixtures=curbs.meshes.map(uploadMeshData);
    window.__stats.pavement={retiredForestPatches:retiredForestPatches,retiredDetachedPatches:retiredDetachedPatches,retiredVisiblePatches:curbs.retired,curbSectors:curbFixtures.length,curbChains:curbs.chains,straightSegments:curbs.straightSegments,rasterSegments:curbs.rasterSegments};
    curbFieldTex=texture(14,gl.RGBA8,gl.RGBA,pavement.w,pavement.h,curbs.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    var surfacePositions = ParkSurfaceDetails.layout(ParkZoo.pens);
    surfaceFixtures = ParkSurfaceDetails.meshes(ParkMeshes.Geometry,ParkMeshes.terrainHeight,
      pavement.pixels,park,ParkCentralAlley,surfacePositions).map(uploadMeshData);
    groundTex = texture(0, gl.R8, gl.RED, park.w, park.h, pavement.pixels);
    pavementDistanceTex = texture(5, gl.R8, gl.RED, pavement.w, pavement.h, pavement.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.useProgram(G.prog);
    gl.uniform1i(G.uWaterMirror, 8);
    gl.uniform2fv(G.uElephantTrough,surfacePositions.trough);
    gl.uniform2fv(G.uGiraffeFeeder,surfacePositions.feeder);
    gl.uniform4fv(G.uForestJoin,ParkIsland.forestJunction.frame);
    gl.uniform4fv(G.uForestLegs,ParkIsland.forestJunction.through);
    gl.uniform2fv(G.uWestLeg,ParkIsland.forestJunction.approach);
    gl.uniform1i(G.uPavementDistance,5);
    gl.uniform1i(G.uCurbField,14);
    gl.uniform4f(G.uPavementFrame,pavement.x0,pavement.z0,pavement.w*park.mpp,pavement.h*park.mpp);
    var contacts = ParkAtmosphere.contactMap(ParkIsland.forestContactFootprints());
    forestContactTex = texture(6, gl.R8, gl.RED, contacts.width, contacts.height, contacts.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.uniform1i(G.uForestContacts,6);
    gl.uniform4f(G.uForestContactFrame,contacts.x0,contacts.z0,contacts.width*contacts.mpp,contacts.height*contacts.mpp);
    meshes=new ParkStreaming.Stream(res[4].meshes,uploadMesh,releaseMesh,2);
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
    coverField=ParkGroundcover.createField(ParkGroundcover.surfaceSampler(park,cats,pavement,ParkChallenges.mushrooms,ParkOuting.dockPlantClearance),
      ParkMeshes.terrainHeight,matchMedia('(pointer:coarse), (max-width:640px)').matches);
    coverMeshes=ParkGroundcover.upload(gl,coverField);
    gl.useProgram(V.prog);
    gl.uniform1i(V.uShade,2);
    gl.uniform4f(V.uShadeFrame,park.x0,park.z0,park.w*park.mpp,park.h*park.mpp);
    gl.uniform1f(V.uRadius,coverField.radius);
    albedoTex = texture(1, gl.RGB8, gl.RGB, 0, 0, null, res[2]);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    asphaltDetailTex = texture(3, gl.RGB8, gl.RGB, 1, 1, new Uint8Array([128,128,128]), res[5]);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    // Dedicated units survive the per-pass reuse of units 0 through 9.
    function repeatPhoto(unit, image, fallback) {
      texture(unit,gl.RGB8,gl.RGB,1,1,new Uint8Array(fallback),image);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    repeatPhoto(10,res[6],[92,128,128]);
    repeatPhoto(11,res[7],[111,88,55]);
    gl.useProgram(M.prog);
    gl.uniform1i(M.uBarkRelief,10);
    gl.useProgram(G.prog);
    gl.uniform1i(G.uWoodlandFloor,11);
    var soil=ParkAtmosphere.earthDetail();
    earthDetailTex=texture(4,gl.RG8,gl.RG,soil.width,soil.height,soil.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    var shadeTrees=park.trees.concat(oakSites.map(function(o){return [o.at[0],o.at[1],25,12];}));
    var shadeCasters=ParkMeshes.shadowCasters(park,meshEntries);
    var shade=ParkAtmosphere.sceneShadeMap(park,shadeTrees,shadeCasters,meshContacts);
    var eveningShade=ParkAtmosphere.sceneShadeMap(park,shadeTrees,shadeCasters,[],896,2.55);
    var eveningChannels=new Uint8Array(eveningShade.width*eveningShade.height*2);
    for (var texel=0;texel<eveningChannels.length/2;texel++) {
      eveningChannels[texel*2]=eveningShade.data[texel*3];
      eveningChannels[texel*2+1]=eveningShade.data[texel*3+1];
    }
    texture(13,gl.RG8,gl.RG,eveningShade.width,eveningShade.height,eveningChannels);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.useProgram(G.prog);gl.uniform1i(G.uEveningShade,13);
    gl.uniform3fv(G['uShoreLamps[0]'],ParkAtmosphere.shoreLamps.flat());
    eveningLampMesh=uploadMeshData(ParkAtmosphere.buildShoreLamps(ParkMeshes.Geometry));
    registerWorldLamps();
    shadowTex=texture(2,gl.RGB8,gl.RGB,shade.width,shade.height,shade.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    cityAppearanceFallback=texture(15,gl.RGB8,gl.RGB,1,1,new Uint8Array(3));
    var leaves=ParkAtmosphere.foliageMask();
    foliageTex=texture(3,gl.RG8,gl.RG,leaves.width,leaves.height,leaves.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    if (city?.placards.length) {
      citySignsTex=texture(4,gl.RGBA8,gl.RGBA,0,0,null,ParkCity.signAtlas(city.placards, gl.getParameter(gl.MAX_TEXTURE_SIZE)));
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    }
    ticketAtlasTex=texture(4,gl.RGBA8,gl.RGBA,0,0,null,ParkTicketOffice.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    rideAtlasTex=texture(5,gl.RGBA8,gl.RGBA,0,0,null,ParkTransylvania.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    shoreAtlasTex=texture(6,gl.RGBA8,gl.RGBA,0,0,null,ParkHouseSurroundings.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    verandaAtlasTex=texture(7,gl.RGBA8,gl.RGBA,0,0,null,ParkVeranda.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    planetariumAtlasTex=texture(9,gl.RGBA8,gl.RGBA,0,0,null,ParkPlanetarium.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    [M,I].forEach(function(u){
      gl.useProgram(u.prog);
      gl.uniform1i(u.uTicketAtlas,4);gl.uniform1i(u.uRideAtlas,5);gl.uniform1i(u.uShoreAtlas,6);gl.uniform1i(u.uVerandaAtlas,7);
      gl.uniform1i(u.uPlanetariumAtlas,9);gl.uniform1i(u.uCanopyShade,2);
      gl.uniform1i(u.uCityAppearance,15);
      gl.uniform4f(u.uShadeFrame,park.x0,park.z0,park.w*park.mpp,park.h*park.mpp);
    });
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
      strip.push(...a,0,...b,0,...c,0,...a,0,...c,0,...d,0);
    }
    rampVertexCount=strip.length/3;
    var water=ParkWater.build(park,cats);
    // Close the raised approach wherever it meets the cutout for the water
    // and its bank. The open span has no land edge and gets no wall.
    function rampBankEdge(ax,az,bx,bz){
      if(Math.max(ParkMeshes.terrainHeight(ax,az),ParkMeshes.terrainHeight(bx,bz))<.035)return;
      strip.push(ax,az,0,bx,bz,0,bx,bz,1,ax,az,0,bx,bz,1,ax,az,1);
    }
    function wetCell(i){return (cats[i]&31)===WATER||water.mask[i]!==0;}
    var bridgeFrame=ParkMeshes.bridgeFrame(),mpp=park.mpp;
    var minX=Math.max(1,Math.floor((bridgeFrame.a[0]-25-park.x0)/mpp));
    var maxX=Math.min(park.w-2,Math.ceil((bridgeFrame.b[0]+32-park.x0)/mpp));
    var minZ=Math.max(1,Math.floor((bridgeFrame.a[1]-8-park.z0)/mpp));
    var maxZ=Math.min(park.h-2,Math.ceil((bridgeFrame.b[1]+35-park.z0)/mpp));
    for(var iz=minZ;iz<=maxZ;iz++)for(var ix=minX;ix<=maxX;ix++){
      var index=iz*park.w+ix;
      if(wetCell(index))continue;
      var x=park.x0+ix*mpp,z=park.z0+iz*mpp;
      if(wetCell(index-1))rampBankEdge(x,z+mpp,x,z);
      if(wetCell(index+1))rampBankEdge(x+mpp,z,x+mpp,z+mpp);
      if(wetCell(index-park.w))rampBankEdge(x,z,x+mpp,z);
      if(wetCell(index+park.w))rampBankEdge(x+mpp,z+mpp,x,z+mpp);
    }
    rampBankVertexCount=strip.length/3-rampVertexCount;
    rampVAO=gl.createVertexArray();
    gl.bindVertexArray(rampVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(strip),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,2,gl.FLOAT,false,12,0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1,1,gl.FLOAT,false,12,8);
    gl.bindVertexArray(null);

    waterVertexCount=water.n;
    waterVAO=gl.createVertexArray();gl.bindVertexArray(waterVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,water.data,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,16,0);
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,16,8);
    gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,1,gl.FLOAT,false,16,12);
    gl.bindVertexArray(null);
    shoreMaskTex=texture(12,gl.R8,gl.RED,park.w,park.h,water.mask);
    gl.useProgram(G.prog);gl.uniform1i(G.uShoreMask,12);
    window.__stats.water={level:ParkWater.LEVEL,bankWidth:ParkWater.BANK_WIDTH,vertices:waterVertexCount};

    statusEl.textContent = 'Загрузка ближайших участков…';
    await new Promise(function (r) { setTimeout(r, 0); });
    var r = rng(5);
    world = new ParkStreaming.Stream(res[4].chunks, async function(entry,signal) {
      var c=await loadPackedCloud(entry,signal);
      var gpu=cloudVAO(c.pos,c.col,c.size);gpu.cx=entry.cx;gpu.cz=entry.cz;return gpu;
    }, releaseCloud, 2);
    var launchParams=new URLSearchParams(location.search);
    var tour=launchParams.get('tour'),preview=launchParams.get('preview');
    var islandStop=walkTour(tour);
    var walkerStart=[ParkOuting.start.x,ParkOuting.start.z];
    var initial=tour==='fountains' ? park.scans[1].at
      : tour==='walk' || tour==='route' ? walkerStart : islandStop || park.start;
    window.__stats.scans=park.scans.map(function (scan) { return {id:scan.id,at:scan.at,points:0}; });
    scanStream=new ParkStreaming.Stream(park.scans.map(function (scan) {
      return Object.assign({cx:scan.at[0],cz:scan.at[1],previewSrc:res[4].scanPreviews[scan.id].src},scan);
    }),loadCapturedScan,releaseCapturedScan,2);
    detailedScanStream=new ParkStreaming.Stream(F?park.scans.map(function(scan){return Object.assign({cx:scan.at[0],cz:scan.at[1]},scan);}):[],loadDetailedScan,releaseDetailedScan,1);
    scanStream.update(initial[0],initial[1],scanRadius);
    detailedScanStream.update(initial[0],initial[1],detailedScanRadius);
    // Let the renderer stream the distant sectors once the nearest scenery is ready.
    var warmRadius=preview || benchmark || streamTest || tour==='details' || tour==='fountains' ? 220 : CHUNK*2;
    var warmStart=performance.now();
    while(true) {
      world.update(initial[0],initial[1],warmRadius);
      if(world.failed.size) throw new Error('Не загрузился участок парка. Обновите страницу.');
      var waited=performance.now()-warmStart;
      if(!world.pending.size && (!scanStream.pending.size || waited>10000)) break;
      if(waited>45000) throw new Error('Медленная загрузка парка. Обновите страницу.');
      await new Promise(function(resolve) {setTimeout(resolve,16);});
    }
    park.landmarks.forEach(function (lm) {
      if (lm.kind === 'wheel') ferris = buildWheel(lm, r);
      if (lm.kind === 'fountain') jets = buildFountainJets(lm, r);
    });
    bottleGPU = buildBottle();
    buildMallards();
    indexTrunks(park.trees.concat(oakSites.map(function (oak) { return [oak.at[0], oak.at[1], 25, 12]; })));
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
    avenueTrain=ParkAvenueTrain.make();
    Object.defineProperty(window,'__train',{get:()=>avenueTrain});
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
      [[30,-83],[60,-81],[81,-82],[110,-84],[139,-88]],ParkIsland.forestWalk,waterfront,
      [[-124,-59.9],[-108,-59.9]], [[-105,-66],[-105,-54]]
    ],blockedCircle);
    var visitorPlaces=ParkVisitorPlaces.build(venues,blockedCircle,meshEntries);
    visitorCrowd=ParkVenues.createVisitorCrowd(visitors,function(x,z,r){
      return blockedCircle(x,z,r) || ParkZooFeeding.blocked(zoo,x,z,r);
    },visitorPlaces);
    function visitorNearby(x,z) {
      var nearest=null, gap=1.35*1.35;
      for (var visitor of visitors) {
        var pose=visitorCrowd.pose(visitor);
        if (!pose) continue;
        var distance=(x-pose.x)**2+(z-pose.z)**2;
        if (distance<=gap) { nearest=pose;gap=distance; }
      }
      if (!nearest) return null;
      if (nearest.sit>.4) return 'Хорошая скамейка. Отсюда всю аллею видно.';
      if (nearest.hasCup) return 'Кофе ещё горячий. Я взял его в окошке у дорожки.';
      if (nearest.activity==='coffeeOrder') return 'Жду свой кофе. Здесь быстро готовят.';
      if (nearest.activity==='watchApproach') return 'Иду к северной ограде. Там скоро будут кормить слона.';
      if (nearest.activity==='watch') return 'Отсюда видно, как слон берёт ветку. Смотритель уже везёт её.';
      if (nearest.activity==='watchLeave') return 'Слон уже получил ветку. Через минуту кормление повторится.';
      if (nearest.x<-94 && nearest.z>-80 && nearest.z<-50) return 'Слонов кормят у северной ограды, со стороны дорожки.';
      if (nearest.activity==='chat') return 'Мы как раз решаем, куда дальше. Может, к причалу?';
      return nearest.x>180 ? 'Рыбаки обычно собираются у дальнего буйка.' : nearest.z<-300
        ? 'За каруселями по аллее будет «Тропиканка», чуть дальше тир.'
        : 'На мини-карте розовыми отмечены аттракционы, золотыми кафе.';
    }
    survival=ParkSurvival.create({blocked:blockedCircle,occludes:combatOccluded,height:ParkMeshes.terrainHeight,
      surface:catAt,best:readSurvivalBest(),saveBest:saveSurvivalBest,signal:sfx});
    var islandNames = {
      'east-bank': 'Восточный берег', erik: 'Казачий ерик', forest: 'Лесная развилка', visitors: 'Лесные скамейки',
      south: 'Южная петля', kuren: 'Ворота у Куреня'
    };
    var islandPlaces = Object.entries(ParkIsland.tours).map(function ([id,at]) {
      return { id:id, name:islandNames[id], color:'#a8dca1', x:at[0], z:at[1] };
    });
    islandPlaces.push({id:'feeding',name:'Кормление слона',color:'#eec28d',...ParkZooFeeding.start});
    [['planetarium', 'Планетарий', ParkPlanetarium.tour], ['administration', 'Администрация', ParkAdministration.tour],
      ['rink', 'Бывший каток', ParkRinkSite.tour], ['courts', 'Спортплощадки', ParkEastCourts.tour]].forEach(function ([id,name,at]) {
        islandPlaces.push({id:id, name:name, color:'#a8dca1', x:at[0], z:at[1]});
    });
    if (city) {
      const cityPlaces=[{id:'city',name:'Мост к парку'},...city.streets];
      if (city.startFor('city-kubanskaya-shore')) {
        cityPlaces.push({id:'city-kubanskaya-shore',name:'Кубанская у Старой Кубани'});
      }
      if (city.startFor('city-aquamarine')) {
        cityPlaces.push({id:'city-aquamarine',name:'Аквамарин'});
      }
      if (city.startFor('city-kubanskaya-shops')) {
        cityPlaces.push({id:'city-kubanskaya-shops',name:'Кубанская, 54'});
      }
      if (city.startFor('city-kubanskaya-corner')) {
        cityPlaces.push({id:'city-kubanskaya-corner',name:'Перекрёсток у Кубанской'});
      }
      if (city.startFor('city-kubanskaya-lexica')) {
        cityPlaces.push({id:'city-kubanskaya-lexica',name:'Кубанская у Lexica'});
      }
      if (city.startFor('city-bulgaria')) {
        cityPlaces.push({id:'city-bulgaria',name:'Кинотеатр «Болгария»'});
      }
      if (city.startFor('city-kubsu')) {
        cityPlaces.push({id:'city-kubsu',name:'КубГУ и сквер'});
      }
      if (city.startFor('city-starokubanskaya')) {
        cityPlaces.push({id:'city-starokubanskaya',name:'Старокубанское кольцо'});
      }
      if (city.startFor('city-tamanskaya')) {
        cityPlaces.push({id:'city-tamanskaya',name:'Таманская и Ставропольская'});
      }
      if (city.startFor('city-vishnyakovsky')) {
        cityPlaces.push({id:'city-vishnyakovsky',name:'Вишняковский сквер'});
      }
      if (city.startFor('city-krasnodar-one')) {
        cityPlaces.push({id:'city-krasnodar-one',name:'Вокзал Краснодар-1'});
      }
      if (city.startFor('city-krasnaya')) {
        cityPlaces.push({id:'city-krasnaya',name:'Улица Красная и сквер Жукова'});
      }
      if (city.startFor('city-teatralnaya')) {
        cityPlaces.push({id:'city-teatralnaya',name:'Театральная площадь и Театр драмы'});
      }
      if (city.startFor('city-alexandrovsky')) {
        cityPlaces.push({id:'city-alexandrovsky',name:'Александровский бульвар и Арка'});
      }
      if (city.startFor('city-galitsky')) {
        cityPlaces.push({id:'city-galitsky',name:'Парк «Краснодар» и Стадион'});
      }
      if (city.startFor('city-japanese-garden')) {
        cityPlaces.push({id:'city-japanese-garden',name:'Японский сад (Парк «Краснодар»)'});
      }
      if (city.startFor('city-cloud-park')) {
        cityPlaces.push({id:'city-cloud-park',name:'Парк Облаков и Ротонда'});
      }
      if (city.startFor('city-chistyakovskaya')) {
        cityPlaces.push({id:'city-chistyakovskaya',name:'Чистяковская роща'});
      }
      if (city.startFor('city-severnaya')) {
        cityPlaces.push({id:'city-severnaya',name:'Улица Северная и Садовая'});
      }
      cityPlaces.forEach(({id,name})=>{
        const [x,z]=city.startFor(id);
        islandPlaces.push({id,name,color:'#f5bd77',x,z,city:true});
      });
      const last=bridgeRoute.at(bridgeRoute.length), [x,z]=ParkOuting.transport.entrance;
      islandPlaces.push({id:'city-road',name:'К Трамвайной через мост',color:'#f5bd77',x:last.x,z:last.z,city:true,transport:true},
        {id:'transport',name:'Транспорт у моста',color:'#f5bd77',x,z,city:true,transport:true});
    }
    const outingWorld = {
      blocked: blockedCircle, height: terrainHeight, surface: catAt, water:openWater, changed: outingChanged,
      trafficBlocked:cityTrafficBlocked,
      pathBlocked:function (x,z,radius,fromX,fromZ) {
        if (!city || outbreakScene() || !Number.isFinite(fromX) || !Number.isFinite(fromZ)) return false;
        const reach=radius+Math.max(Math.abs(x-fromX),Math.abs(z-fromZ))/2;
        return !city.readyAt((x+fromX)/2,(z+fromZ)/2,reach);
      },
      equipmentAllowed:isWalkingSession,clubChanged:function () {saveWalk();},
      openClub:function () {showMenu();setMenuView('club',true);},
      slalomRestarted:function (heading) {
        cam.yaw=heading;
        padHud=false;
        stage.focus({preventScroll:true});
        saveWalk();
      },
      places: islandPlaces, cityTransport:!!city, cityBeetle:cityVehicles?.beetle ? city.beetle.home : null,
      fountain: park.scans[1].at, raceBest: readRaceBest(), saveRaceBest: saveRaceBest,
      playSound:sfx, step:footContact,
      venues:venues,nearVisitor:visitorNearby,
      pedestrianBlocked:function (x,z,radius,fromX,fromZ) {
        return game.mode==='walk' && ((!outing.club.inTrialLane(x,z) && visitorCrowd.blocked(x,z,radius,fromX,fromZ)) ||
          ParkZooFeeding.blocked(zoo,x,z,radius,fromX,fromZ));
      }
    };
    outing=ParkOuting.create(car,avenueTrain,carousel,outingWorld);
    parkSession={outing,train:avenueTrain,paused:null};
    const nightTrain=ParkAvenueTrain.make();
    nightSession={outing:ParkOuting.create(car,nightTrain,carousel,{...outingWorld,cityTransport:false,parkScooters:false}),train:nightTrain,paused:null};
    setupRooms(res[4],res[8],train=>ParkOuting.create(car,train,carousel,{
      ...outingWorld,friendsOnly:true,cityTransport:false,parkScooters:false,equipmentAllowed:()=>true,
      trafficBlocked:undefined,pedestrianBlocked:undefined,clubChanged:undefined,
    }));
    var newModels = ParkOutingMeshes.models(ParkMeshes.Geometry,trainParts.wheel);
    Object.assign(newModels,ParkSkateArt.actors(ParkMeshes.Geometry));
    skateArt=Object.values(ParkSkateArt.site(ParkMeshes.Geometry,ParkMeshes.terrainHeight,
      ParkSkating.station,ParkSkating.gates,ParkSkating.errand)).map(function(source){
        var model=uploadMeshData(source);
        model.center=source.center;
        return model;
      });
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
    var cityOptions=document.createElement('optgroup');
    cityOptions.label='Город';
    var transportOptions=document.createElement('optgroup');
    transportOptions.label='Транспорт';
    outing.destinations().forEach(function (target) {
      var option=new Option(target.name,target.id);
      if (target.venue) venueOptions.append(option);
      else if (target.transport) transportOptions.append(option);
      else if (target.city) cityOptions.append(option);
      else $('outingPlaces').add(option);
    });
    $('outingPlaces').append(venueOptions);
    if (cityOptions.childElementCount) $('outingPlaces').append(cityOptions);
    if (transportOptions.childElementCount) $('outingPlaces').append(transportOptions);
    if (new URLSearchParams(location.search).get('outingtest') === '1') {
      Object.defineProperty(window,'__outing',{get:()=>outing});
      window.__photoUI = photoUI;
      window.__venues = venues;
      window.__visitors = visitors;
      window.__visitorCrowd = visitorCrowd;
      window.__visitorPlaces = visitorPlaces;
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
    await walkProfile.ready;
    loadSavedWalk();
    document.querySelectorAll('#card [data-game-start]').forEach(function (button) { button.disabled = false; });
    showMenu();
    if (roomClient && ParkMultiplayer.inviteAt(location.href)) showRoomMenu();
    if (tour === 'fountains') visitScans(true);
    if (islandStop) beginWalkTour(tour);
    if (tour === 'walk' || tour === 'route') startGame('walk');
    if (tour === 'route') outing.startRoute();
    if (benchmark || streamTest) startGame('free');
    if(tour==='details') visitDetails();
    if(preview==='polyfork'){
      var polyforkAsset=launchParams.get('asset'),polyforkView=ParkPolyfork.previews[polyforkAsset]||ParkPolyfork.previews.map;
      startGame('free');car.x=polyforkView.x;car.z=polyforkView.z;car.heading=polyforkView.heading;car.v=0;
      cam.yaw=car.heading;cam.orbit=-.55;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:polyforkView.distance;cam.top=false;
    }else if(preview==='khutorok-toilet'){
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
  window.__catAt = catAt;
  window.__pigeons = function () { return pigeons; };
  window.__forestBirds = function () { return forestBirds; };
  window.__smallWildlife = function () { return smallWildlife; };
  window.__doom = function () { return { active: doomMode, music: doomMusic, horde: doomHorde, corpses: doomCorpses, kills: doomKills }; };
  window.__gulls = function () { return gulls; };
  window.__zoo=function(){return zoo;};
  window.__dogs = function () { return dogs; };
})();
