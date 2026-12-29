// What the land and the weather do to everything drawn: hills and cliffs (hills.js), wet and snowy ground,
// puddles, sand, fog and headlights. It is
// written into three.js's own shaders once, so the road, the trees and the cars all share it, and every part
// that isn't needed costs nothing. The puddles and cleared snow are the storm's own mask (storm.js).
import { THREE } from './models.js'
import { LANES, WEATHER, fogAt } from './storm.js'
import { HILLS } from './hills.js'

const rgb = (c) => {
  const q = new THREE.Color(c)
  return new THREE.Vector3(q.r, q.g, q.b)
}
const blank = new THREE.DataTexture(new Uint8Array(2), 1, 1, THREE.RGFormat)
blank.needsUpdate = true
/** Shared by every material. */
export const U = {
  uBeach: { value: 0 },
  uCliffs: { value: 0 }, uRiver: { value: new THREE.Vector4() },
  uCrossing: { value: new THREE.Vector4() },
  uSection: { value: new THREE.Vector2() }, uLantern: { value: 0 }, uMotion: { value: 1 }, uPolish: { value: 1 },
  uMuzzle: { value: Array.from({length:4}, () => new THREE.Vector3()) },
  uBrake: { value: new THREE.Vector4() },
  uAmount: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uDust: { value: 0 }, uDustC: { value: rgb('#e0b070') }, uFog: { value: 0 }, uFogC: { value: rgb('#c8d2dc') },
  uSee: { value: new THREE.Vector2(420, 900) }, uMid: { value: new THREE.Vector2() }, uSky: { value: rgb('#9fb6dc') }, uTime: { value: 0 },
  uBeams: { value: 0 }, uCars: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
  uLand: { value: blank }, uBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uTall: { value: 0 }, uRock: { value: rgb('#7d7580') },
  uHaze: { value: blank }, uHazeBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uBanks: { value: 0 }, uIn: { value: 0 }, uEye: { value: 1 }, uLamp: { value: new THREE.Vector3() }, uLampOn: { value: 0 },
  // In an arena the mask is a plain picture of the ground from above, this big.
  uPlan: { value: new THREE.Vector2(0, 0) },
  uMask: { value: blank }, uGrid: { value: new THREE.Vector4(1, LANES, 200, 1) }
}
/** How each storm looks at full strength: the light, the ground, how far you see, and what falls. */
const LOOKS = {
  rain: { sky: '#8794c4', bounce: '#454a70', sun: '#b4c0e0', power: 0.32, fill: 0.75, wet: 1, mirror: '#7f9fe6', fog: 0.35, fogC: '#59658c', see: [440, 980], spray: '#cfdcf5' },
  snow: { sky: '#c8d4ff', bounce: '#8088b0', sun: '#ffeedd', power: 0.5, fill: 0.85, snow: 1, fog: 0.55, fogC: '#cdd8ec', see: [360, 820], spray: '#ffffff' },
  sand: { sky: '#ffd9a0', bounce: '#a06a40', sun: '#ffc27a', power: 0.62, fill: 0.85, dust: 0.85, fog: 0.8, fogC: '#dca765', see: [270, 660], spray: '#e6bb7c' },
  fog: { sky: '#d4deea', bounce: '#8890a8', sun: '#fff0e0', power: 0.34, fill: 0.95, wet: 0.45, mirror: '#c4d2e0', fog: 0.92, fogC: '#c3cfda', see: [250, 560], spray: '#dfe7ee' },
  mud: { sky: '#b0a0c0', bounce: '#6a4a50', sun: '#ffb070', power: 0.55, fill: 0.8, wet: 0.85, mirror: '#b0a4b8', fog: 0.3, fogC: '#8a6a60', see: [440, 980], spray: '#b4683c' }
}
/** What the night makes of any of them, and of a dry sky. */
const NIGHT = { sky: '#5a6cc0', bounce: '#2a2450', sun: '#8ea4ff', power: 0.2, fill: 0.58, mirror: '#5367b4', fog: 0.5, fogC: '#101330', see: [360, 820] }
export const sprayOf = (storm) => (storm?.amt > 0.15 ? LOOKS[storm.kind].spray : null)

/** The land's height at a spot. It comes in two parts, tall steps and what is left, to stay exact in a small texture. */
const LAND = `
uniform float uTime, uMotion; uniform highp sampler2D uLand; uniform vec4 uBox; uniform float uTall;
float landAt(vec2 p) { if (uTall < .5) return 0.; vec2 q = texture2D(uLand, (p - uBox.xy) / uBox.zw).rg; return q.r + q.g; }
vec2 landTilt(vec2 p) { return uTall < .5 ? vec2(0.) : vec2(landAt(p + vec2(20., 0.)) - landAt(p - vec2(20., 0.)), landAt(p + vec2(0., 20.)) - landAt(p - vec2(0., 20.))) / 40.; }
`
const COMMON = `
uniform float uBeach, uCliffs; uniform vec4 uRiver; uniform vec4 uCrossing, uBrake; uniform vec3 uMuzzle[4]; uniform vec2 uSection; uniform float uLantern, uPolish, uAmount, uSnow, uWet, uFog, uBeams, uDust, uTime; uniform vec3 uFogC, uSky, uDustC, uRock; uniform vec2 uSee, uMid, uPlan; uniform vec4 uCars[4], uGrid; uniform sampler2D uMask, uHaze; uniform vec4 uHazeBox; uniform float uBanks, uIn, uLampOn, uEye; uniform vec3 uLamp;
varying vec3 vAt; varying float vUp; varying vec2 vLand;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float soft21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }
float blots(vec2 p) { return soft21(p) * .6 + soft21(p * 2.3 + 7.) * .4; }
`
/** Colour before the light falls on it. kind: 'road' and 'runoff' lie on the mask, 'land' is flat ground, 'car' stays clean. */
const surface = (kind) => {
  const lane = kind === 'road' || kind === 'runoff'
  return `
float pool = 0.;
${lane ? `if (uPolish > .5 && (uAmount == 0. || uPlan.x <= 0.)) {
  // Fine aggregate, longer brushed streaks and darker road shoulders.
  float d = abs(mod(vMapUv.y+50.,100.)-50.) * 160.;
  float grain = soft21(vMapUv.xy*vec2(3.,69.) + soft21(vAt.xz*.018));
  float grit = soft21(vAt.xz*.29);
  diffuseColor.rgb *= (.87+.15*grain+.12*grit)*(1.-.18*smoothstep(97.,174.,d));
}
if (uBeach > .5) {
  float row = floor((vMapUv.y + 50.) / 100.);
  float d = abs(vMapUv.y - 100. * row) * 160.;
  float ripple = soft21(vAt.xz * vec2(.032, .085));
  float wind = soft21(vAt.xz * .011);
  float verge = smoothstep((row > .5 ? 120. : 155.) - 58., row > .5 ? 120. : 155., d + 23. * (wind - .5));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.91, .62, .27), verge * .95);
  diffuseColor.rgb *= .88 + .16 * wind + .11 * ripple;
}` : ''}
${kind === 'wood' ? `
vec2 timber = vec2(dot(vAt.xz-uRiver.xy,uRiver.zw), vAt.z);
diffuseColor.rgb *= .78+.33*soft21(timber*vec2(.44,.029)+.26*sin(vAt.z*.15));
` : ''}
${kind === 'surf' ? `
float wave = sin(vAt.z * .108 + sin(vAt.x * .023 + uTime) + uTime * 2.);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .99, 1.), .68 * smoothstep(.75, 1., wave));` : ''}
${kind === 'land' ? 'diffuseColor.rgb *= .74 + .32 * soft21(vAt.xz * .007) + .19 * blots(vAt.xz*.075);' : ''}
${kind === 'land' ? `// Rock where it is steep, in layers that follow the height.
float up = vLand.x, rock = 0.; vec3 bare = uRock;
if (vLand.y > ${(HILLS.steep - 0.15).toFixed(2)}) {
  rock = smoothstep(${HILLS.steep.toFixed(2)}, ${(HILLS.steep + 0.09).toFixed(2)}, vLand.y + (blots(vAt.xz * .03) - .5) * .28);
  bare *= .92 + .72 * floor(blots(vec2(vAt.x * .012 + up * .002, up * .03)) * 5.) / 4.;
  diffuseColor.rgb = mix(diffuseColor.rgb, bare, rock);
}` : ''}
${kind === 'water' ? `// White where it falls, blue where it lies.
float drop = vLand.y, run = vLand.x * .03 + uTime * 1.6;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .98, 1.), max(smoothstep(.35, .8, drop) * (.45 + .55 * step(.42, soft21(vec2(vAt.x * .16, run)))), step(.74, soft21(vAt.xz * vec2(.07, .03) + uTime * .3))));` : ''}
if (uSnow + uWet + uDust > 0.) {
  float thick = 1.;
  ${lane ? `// Along the road by its texture's own measure; each way has a hundred to itself.
  float row = floor((vMapUv.y + 50.) / 100.), off = (vMapUv.y - row * 100.) * 160.;
  vec2 mask = texture2D(uMask, vec2((vMapUv.x * 15.094 + .5) / uGrid.x, (row * uGrid.y + clamp((off / uGrid.z * .5 + .5) * uGrid.y, .5, uGrid.y - .5)) / uGrid.w)).rg;
  if (uPlan.x > 0.) mask = texture2D(uMask, vAt.xz / uPlan).rg;
  thick = 1. - mask.r * .92;` : ''}
  float snow = uSnow * ${kind === 'car' || kind === 'water' ? '0.' : kind === 'land' || lane ? 'smoothstep(.0, .3, blots(vAt.xz * .012) + thick * .3 + uSnow - 1.) * thick' : 'smoothstep(.2, .6, vUp) * (vAt.y < 5. ? .4 : .9)'};
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, 1.) * (.93 + .07 * soft21(vAt.xz * .05)), snow);
  ${kind === 'land' ? 'snow *= 1. - rock * .75; diffuseColor.rgb = mix(diffuseColor.rgb, bare, uSnow * rock * .75);' : ''}
  ${lane || kind === 'land' ? `float wet = uWet * (1. - snow);
  diffuseColor.rgb *= mix(1., ${kind === 'land' ? '.78' : '.52'}, wet);` : ''}
  ${lane ? 'float line = 1. - .5 * uAmount; pool = step(.01, uWet) * smoothstep(line - .02, line + .02, mask.g + (blots(vAt.xz * .03) - .5) * .16);' : ''}
  ${kind === 'car' ? '' : `diffuseColor.rgb = mix(diffuseColor.rgb, uDustC, uDust * .8 * ${lane || kind === 'land' ? 'smoothstep(.4, .64, blots(vAt.xz * vec2(.004, .011)))' : 'smoothstep(.35, .75, vUp) * .45'});`}
}
`
}
/** Colour after the light: headlights, sky in the puddles, and fog further from the player. */
const air = (kind) => `
{
  if (uBeams > 0.) {
    float beam = 0.;
    for (int i = 0; i < 4; i++) {
      float eye = i == 0 ? uEye : 1.;
      vec2 q = vAt.xz - uCars[i].xy; float a = dot(q, uCars[i].zw), s = abs(dot(q, vec2(-uCars[i].w, uCars[i].z))), w = (14. + a * .42) * eye; a /= eye;
      beam += smoothstep(10., 60., a) * (1. - smoothstep(300., 600., a)) * (1. - smoothstep(w * .55, w, s)) * (1. - a / 720.) + .4 * (1. - smoothstep(20., 100., length(q)));
    }
    outgoingLight += diffuseColor.rgb * vec3(1., .93, .76) * min(beam, 1.6) * uBeams * 1.6;
  }
  ${kind === 'road' || kind === 'runoff' ? `if (pool > 0.) {
    vec3 mirror = uSky * (.3 + .16 * soft21(vAt.xz * vec2(.006, .02))) + uSky * .12 * smoothstep(.86, 1., fract(soft21(vAt.xz * .09) * 7. - uTime * 2.));
    outgoingLight = mix(outgoingLight, mirror, pool * .8);
  }` : ''}
  ${kind === 'ocean' ? `
  // Read the coastline through the material's UVs. Ocean, breakers and
  // receding foam all share the same moving contour as the tyre contact.
  vec2 field = texture2D(map, vec2(vMapUv.x, 1. - vMapUv.y)).rg;
  float inland = field.r * 1020. - 780.;
  float tide = uCrossing.y > 0. ? uCrossing.z : -84.;
  float depth = -200. + (tide + 200.) * field.g - inland;
  if (uCliffs > .5) depth = -335. - inland;
  float swell = soft21(vAt.xz * .018 + vec2(.38, -.21) * uTime);
  depth += (swell - .5) * 13.;
  if (depth < -58.) discard;
  float shimmer = soft21(vAt.xz * vec2(.053, .13) - vec2(.7, .33) * uTime);
  float crest = .5 + .5 * cos(depth * .081 + 2.4 * uTime + 4. * swell);
  vec3 sea = mix(vec3(.16, .89, .72), vec3(.012, .52, .64), smoothstep(0., 190., depth));
  sea = mix(sea, vec3(.008, .19, .45), smoothstep(160., 575., depth));
  if (uCliffs > .5) sea *= vec3(.38,.64,.85);
  sea *= .85 + .23 * swell + .12 * crest;
  float bubbles = (1. - smoothstep(4., 21., depth)) * (.65 + .45 * shimmer);
  bubbles += smoothstep(.84, 1.13, crest + .22 * shimmer) * (1. - smoothstep(25., 135., depth)) * .8;
  sea = mix(sea, vec3(.97, 1., .93), min(1., bubbles + .66 * smoothstep(.86, .97, shimmer)));
  // The strand darkens where the previous breaker receded.
  diffuseColor.a = mix(.46 * smoothstep(-58., -14., depth), 1., smoothstep(-3., 2., depth));
  sea = mix(vec3(.48, .23, .12), sea, smoothstep(-3., 2., depth));
  outgoingLight = sea * (1. - .72 * uBeams) * (1. - .32 * uAmount);` : ''}
  ${['land','runoff','road'].includes(kind) ? `
  if (uSection.y == 5.) {
    vec2 p = vAt.xz - uRiver.xy;
    float bank = abs(dot(p,uRiver.zw) + 50.*sin(p.y/175.));
    float r = soft21(vAt.xz * vec2(.065,.022) - vec2(0.,uTime*1.7));
    // Same rounded spring and downstream pool as riverDistance in places.js.
    float width = 1. + .65 * clamp((p.y-370.)/220.,0.,1.);
    float edge = length(vec2(bank/width, max(0.,max(-p.y-510.,p.y-800.)))) + 9.*r;
    vec2 current = vec2(p.x*.14,p.y*.055-uTime*3.);
    float froth = blots(current + vec2(5.*r, r));
    vec3 water = mix(vec3(.005,.075,.17), vec3(.008,.68,.63), r*.6+froth*.62);
    water += vec3(.66,.84,.91)*smoothstep(.61,.85,froth+.08*r);
    water *= .75+.25*smoothstep(176.,232.,abs(p.y));
    water = mix(water,vec3(.89,1.,1.),min(1.,smoothstep(100.,118.,edge)+.5*smoothstep(.8,.99,r)));
    outgoingLight = mix(outgoingLight,water*(1.-.72*uBeams),1.-smoothstep(117.,124.,edge));
  }
  if (uSection.y == 3.) {
    float d = length((vAt.xz-vec2(2200.,2930.))/vec2(520.,330.));
    float r = soft21(vAt.xz*.013);
    vec3 ice = mix(vec3(.07,.41,.66), vec3(.52,.88,1.),r);
    ice += .32*(1.-smoothstep(.001,.014,abs(r-.5)));
    ${kind === 'road' ? 'ice = mix(ice,vec3(.87,.95,1.),.84);' : ''}
    outgoingLight = mix(outgoingLight,ice*(1.-.7*uBeams),1.-smoothstep(.94,1.05,d+.08*r));
  }` : ''}
  ${kind === 'road' ? `
  if (uSection.y == 1.) {
    float lawn = 1.-smoothstep(70.,95.,abs(vMapUv.x*160./10.6-uSection.x));
    outgoingLight = mix(outgoingLight, vec3(.22,.54,.087)*(.87+.12*cos(vMapUv.x*13.))*(1.-.7*uBeams), lawn*.92);
  }
  if (uLantern > .5) {
    vec2 p = vMapUv*vec2(10.,5.);
    p.y += .5*mod(floor(p.x),2.);
    vec2 edge = abs(fract(p)-.5);
    outgoingLight *= 1.13-.32*smoothstep(.435,.5,max(edge.x,edge.y));
  }` : ''}
  ${kind === 'inlay' ? `
  vec2 lane = vec2(vMapUv.x * (160. / 10.6) - uSection.x, vMapUv.y * 160.);
  vec3 ink = diffuseColor.rgb;
  if (uSection.y == 5. && ink.g < .87 && ink.g < ink.r*.65) {
    float seam = abs(fract(lane.x)-.5);
    float grain = soft21(lane*vec2(6.,.023) + .26*sin(lane.y*.085));
    ink *= (.71+.46*grain) * (1.-.38*smoothstep(.395,.49,seam));
    float nail = length(vec2((fract(lane.x*.5)-.5)*21.,abs(lane.y)-165.));
    ink = mix(ink,vec3(.075,.035,.021),1.-smoothstep(1.4,2.5,nail));
  }
  if (abs(lane.y) < 140. && ink.g < .87) {
    if (uSection.y == 2. || uSection.y == 3.) {
      float fleck = soft21(vAt.xz * .047);
      if (uSection.y == 2.) {
        float phase = lane.x * 1.5 + 2. * sin(lane.y * .07) + fleck * 3. - uTime * 4.;
        ink = mix(vec3(.01, .32, .58), ink, .5 + .5 * sin(phase));
        ink += vec3(.8) * smoothstep(.69, .97, sin(phase) + fleck * .2);
      } else {
        float crack = abs(fract((lane.x + lane.y * .06) * .12 + fleck * .14) - .5);
        ink = ink * (.62 + fleck * .35) + .25 * (1. - smoothstep(.0, .025, crack));
        ink += .18 * smoothstep(.78, 1., sin((vAt.x + vAt.z) * .042));
      }
    } else if (uSection.y == 1. || uSection.y == 4.) {
      float centre = uSection.y == 4. ? (abs(lane.x) > 20. ? -52. : 52.) : 0.;
      float arrow = fract((lane.x + abs(lane.y - centre) * .042) / 4.);
      ink = mix(ink, vec3(1., .94, .7), smoothstep(.6, .66, arrow));
    } else if (uSection.y == 5.) {
      ink *= .8 + .3 * soft21(lane * vec2(3., .025));
    }
  }
  outgoingLight = ink;` : ''}
  ${kind === 'road' || kind === 'runoff' || kind === 'inlay' ? `
  // Ground contact remains visible with shadow maps off. The wet streaks use
  // car-relative coordinates, so no second camera or reflection pass is needed.
  for (int i = 0; i < 4; i++) {
    vec2 q = vAt.xz - uCars[i].xy;
    float f = dot(q, uCars[i].zw), side = abs(dot(q, vec2(-uCars[i].w, uCars[i].z)));
    if (uMuzzle[i].z > 0. && uPolish > .5) {
      vec2 delta = vAt.xz-uMuzzle[i].xy;
      float hot = max(0.,1.-dot(delta,delta)/5600.);
      outgoingLight += vec3(1.,.38,.055)*hot*hot*uMuzzle[i].z;
    }
    outgoingLight *= .42 + .58 * smoothstep(.45, 1.25, length(vec2(f / 38., side / 23.)));
    if (uPolish > .5 && f < -22. && f > -150. && side < 28.) {
      float streak = (1. - smoothstep(0., 11., abs(side - 11.))) * smoothstep(-150., -26., f);
      outgoingLight += vec3(1., .038, .009) * streak * (.14 + uWet * .85) * (.22 + uBrake[i]);
    }
  }
  if (uLantern > .5 && uPolish > .5) {
    float edge = abs(fract(vMapUv.y * .01 + .5) - .5) * 100.;
    float glow = smoothstep(.35, 1., edge) * pow(.5 + .5 * cos(vMapUv.x * 6.), 4.);
    outgoingLight += vec3(.95, .25, .035) * glow * (.2 + uWet * soft21(vAt.xz * vec2(.1, .32)));
  }` : ''}
  ${kind === 'thing' || kind === 'land' || kind === 'road' ? `
  float luma = dot(outgoingLight, vec3(.21, .72, .07));
  outgoingLight = max(vec3(0.), mix(vec3(luma), outgoingLight, 1.09));` : ''}
  if (uBanks > 0.) {
    // Banks with clear road between them, white from outside; inside one you see a little way round you. The lighthouse shines through.
    float d = length((vAt.xz - uMid) * vec2(1., 1.2)) + (blots(vAt.xz * .008 + uTime * .1) - .5) * 130.;
    float h = smoothstep(.12, .62, texture2D(uHaze, (vAt.xz - uHazeBox.xy) / uHazeBox.zw).r * uBanks + (blots(vAt.xz * .006 + uTime * .05) - .5) * .3);
    float veil = smoothstep(170. * uEye, 430. * uEye, d), thick = max(h * mix(1., veil, uIn), uIn * veil), beam = 0.;
    if (uLampOn > 0.) {
      vec2 q = vAt.xz - uLamp.xy; float l = length(q), c = dot(q / max(l, 1.), vec2(cos(uLamp.z), sin(uLamp.z)));
      beam = uLampOn * smoothstep(${Math.cos(WEATHER.lamp.wide * 1.25).toFixed(4)}, ${Math.cos(WEATHER.lamp.wide * 0.8).toFixed(4)}, c) * (1. - smoothstep(${(WEATHER.lamp.reach * 0.8).toFixed(1)}, ${WEATHER.lamp.reach.toFixed(1)}, l));
      outgoingLight += (diffuseColor.rgb * .5 + .05) * vec3(1., .88, .55) * beam;
    }
    thick *= 1. - .88 * beam;
    outgoingLight = mix(outgoingLight, uFogC * (.94 + .1 * blots(vAt.xz * .01 - uTime * .06)), .95 * thick${kind === 'car' ? ' * .85' : ''});
  } else if (uFog > 0.) outgoingLight = mix(outgoingLight, uFogC, uFog * smoothstep(uSee.x, uSee.y, length((vAt.xz - uMid) * vec2(1., 1.2)) + (blots(vAt.xz * .004 + uTime * .08) - .5) * 300.)${kind === 'car' ? ' * .2' : ''});
}
#include <opaque_fragment>`

const SPRITE = 'vec4 mvPosition = modelViewMatrix[ 3 ];'
const kindOf = (m) => m.userData.kind ?? 'car'
/** Every lit or plain material three.js builds goes through here. userData.kind says what it is; 'plain' is left alone. */
THREE.Material.prototype.onBeforeCompile = function (shader) {
  // 'rigid' is a model with a middle of its own, which stays in one piece; otherwise the same as a car.
  const enamel = kindOf(this) === 'enamel', rigid = enamel || kindOf(this) === 'rigid', kind = rigid ? 'car' : kindOf(this)
  if (kind === 'sky') return
  if (shader.vertexShader.includes(SPRITE)) {
    Object.assign(shader.uniforms, U)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${LAND}`).replace(SPRITE, 'vec4 mvPosition = modelMatrix[ 3 ]; mvPosition.y += landAt(mvPosition.xz); mvPosition = viewMatrix * mvPosition;')
    return
  }
  if (!shader.vertexShader.includes('#include <project_vertex>')) return
  Object.assign(shader.uniforms, U)
  // Everything stands on the land, each corner on its own spot; its shadow too, since shadows are drawn this same way.
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${LAND}varying vec3 vAt; varying float vUp; varying vec2 vLand;`)
    .replace('#include <project_vertex>', `
  vec4 mvPosition = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  #endif
  mvPosition = modelMatrix * mvPosition;
  ${kind === 'fans' ? 'mvPosition.y += uMotion * 4. * pow(max(0., sin(6. * uTime + mvPosition.x * .025 + mvPosition.z * .018)), 4.);' : ''}
  vAt = mvPosition.xyz;
  ${rigid ? 'vec2 middle = modelMatrix[ 3 ].xz; mvPosition.y += landAt(middle) + dot(landTilt(middle), mvPosition.xz - middle)' : 'mvPosition.y += landAt(mvPosition.xz)'}${kind === 'car' ? ' + uTall * 1.5' : kind === 'runoff' ? ' - uTall * 3.' : ''};
  mvPosition = viewMatrix * mvPosition;
  ${kind === 'land' || kind === 'water' ? 'vLand = uTall < .5 ? vec2(0.) : vec2(landAt(vAt.xz), length(landTilt(vAt.xz)));' : ''}
  gl_Position = projectionMatrix * mvPosition;`)
    .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n#if defined(USE_SHADOWMAP) || defined(DISTANCE)\n${rigid ? 'worldPosition.y += landAt(modelMatrix[ 3 ].xz) + dot(landTilt(modelMatrix[ 3 ].xz), worldPosition.xz - modelMatrix[ 3 ].xz);' : 'worldPosition.y += landAt(worldPosition.xz);'}\n#endif`)
    .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
  #if (defined(LAMBERT) || defined(PHONG)) && !defined(FLAT_SHADED)
  {
    vec3 n = inverseTransformDirection(transformedNormal, viewMatrix);
    vUp = n.y;
    ${kind === 'road' || kind === 'runoff' ? `// The road takes the light by its slope; what stands on the land stands upright.
    vec2 tilt = landTilt((modelMatrix * vec4(position, 1.)).xz);
    transformedNormal = normalize((viewMatrix * vec4(n.x - tilt.x, n.y, n.z - tilt.y, 0.)).xyz);` : ''}
  }
  #else
  vUp = 1.;
  #endif`)
  if (kind === 'plain' || !shader.fragmentShader.includes('#include <opaque_fragment>')) return
  if (enamel) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    // Two studio softboxes reflected in the clear coat. View space keeps
    // the glint moving over the fenders in both race and garage cameras.
    vec3 reflected = reflect(-normalize(vViewPosition), normal);
    float rim = pow(1.-clamp(dot(normal, normalize(vViewPosition)),0.,1.), 3.);
    float band = abs(reflected.y + .32*reflected.x - .45);
    outgoingLight += vec3(.73,.87,1.) * (.34*rim + .23*(1.-smoothstep(.035,.13,band))
      + .12*(1.-smoothstep(.01,.045,abs(band-.2))));
    #include <opaque_fragment>`)
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${COMMON}`).replace('#include <color_fragment>', `#include <color_fragment>${surface(kind)}`).replace('#include <opaque_fragment>', air(kind))
}
THREE.Material.prototype.customProgramCacheKey = function () {
  return `land-${kindOf(this)}`
}

let lands = null
/** Put the picture on the current track's hills, or on the flat (null). */
export function layHills(hills) {
  U.uTall.value = hills ? 1 : 0
  if (!hills || lands?.of === hills) return
  lands?.map.dispose()
  const { data, nx, nz } = hills, two = new Uint16Array(data.length * 2), half = THREE.DataUtils.toHalfFloat
  for (let i = 0; i < data.length; i++) {
    const steps = Math.round(data[i] / 8) * 8
    two[i * 2] = half(steps)
    two[i * 2 + 1] = half(data[i] - steps)
  }
  const map = new THREE.DataTexture(two, nx, nz, THREE.RGFormat, THREE.HalfFloatType)
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  lands = { of: hills, map }
  U.uLand.value = map
  U.uBox.value.set(hills.x, hills.z, hills.wide, hills.deep)
}
let masks = null
let hazes = null
/** Set the scene's light and the ground to the storm as it is now; without one, back to a dry day, or a clear night. flash: 0 to 1, lightning. */
export function applyWeather(place, storm, { limit, flash = 0, me = null, far = 1, hour = 'day' }) {
  const t = storm?.amt ?? 0, L = t ? LOOKS[storm.kind] : {}, C = place.C, dark = hour === 'night'
  // The day's colour, towards the storm's, and then most of the way to the night's.
  const mix = (a, b, n) => (place.tint.set(a).lerp(place.other.set(b ?? a), t), dark ? place.tint.lerp(place.other.set(n), 0.88) : place.tint)
  const less = (day, k) => { const f = 1 + ((L[k] ?? 1) - 1) * t; return day * (dark ? NIGHT[k] * (0.7 + 0.3 * f) : f) }
  place.hemi.color.copy(mix(C.sky, L.sky, NIGHT.sky))
  place.hemi.groundColor.copy(mix(C.bounce, L.bounce, NIGHT.bounce))
  place.hemi.intensity = less(C.fill, 'fill') + flash * 2.6
  place.sun.color.copy(mix(C.sun, L.sun, NIGHT.sun))
  place.sun.intensity = less(C.power, 'power')
  U.uCliffs.value = place.cliffs ? 1 : 0
  if (place.river) U.uRiver.value.set(...place.river)
  U.uBeach.value = place.beach ? 1 : 0
  U.uAmount.value = t
  // Old ruts and rubber don't show through snow.
  place.rubber.opacity = 0.15 * (1 - (L.snow ?? 0) * t)
  place.ruts.opacity = (place.beach ? .17 : .45) * (1 - (L.snow ?? 0) * t * 0.85)
  for (const [u, k] of [['uSnow', 'snow'], ['uWet', 'wet'], ['uDust', 'dust'], ['uFog', 'fog']]) U[u].value = (L[k] ?? 0) * t
  // Snow throws the headlights back: half as bright there, or it is only white.
  U.uBeams.value = dark ? 1 - 0.55 * (L.snow ?? 0) * t : 0
  if (dark) U.uFog.value = Math.max(U.uFog.value, NIGHT.fog)
  U.uBanks.value = storm?.haze ? t : 0
  // Big lights: further through fog, dust and dark.
  U.uEye.value = far
  const see = (i) => { const wide = t ? L.see[i] * (2 - t) : 1e5; return (dark ? Math.min(wide, NIGHT.see[i]) : wide) * far }
  U.uFogC.value.copy(rgb(dark ? place.tint.set(L.fogC ?? NIGHT.fogC).lerp(place.other.set(NIGHT.fogC), 0.8) : L.fogC ?? '#c8d2dc'))
  // The fog closes in as it builds.
  U.uSee.value.set(see(0), see(1))
  if (!t) return
  if (storm.haze) {
    const q = storm.haze, { lamp } = storm
    if (hazes?.of !== q) {
      hazes?.map.dispose()
      const map = new THREE.DataTexture(q.data, q.nx, q.nz, THREE.RedFormat)
      map.minFilter = map.magFilter = THREE.LinearFilter
      map.unpackAlignment = 1
      map.needsUpdate = true
      hazes = { of: q, map }
      U.uHaze.value = map
      U.uHazeBox.value.set(q.x, q.z, q.wide, q.deep)
    }
    // Eased, so that driving into a bank or through the beam never blinks.
    const now = me ? fogAt(storm, ...me) : 0
    U.uIn.value += (Math.min(1, now * 1.5) - U.uIn.value) * 0.12
    U.uLampOn.value = lamp ? t : 0
    if (lamp) U.uLamp.value.set(lamp.x, lamp.y, lamp.a)
  }
  if (L.mirror) U.uSky.value.copy(rgb(dark ? NIGHT.mirror : L.mirror))
  const m = storm.mask
  if (masks?.of !== m) {
    masks?.map.dispose()
    const map = new THREE.DataTexture(m.data, m.w, m.h, THREE.RGFormat)
    map.minFilter = map.magFilter = THREE.LinearFilter
    map.wrapS = THREE.RepeatWrapping
    map.unpackAlignment = 1
    masks = { of: m, map, version: -1 }
    U.uPlan.value.set(m.wide ?? 0, m.deep ?? 0)
    U.uMask.value = map
    U.uGrid.value.set(m.w, LANES, limit, m.h)
  }
  if (masks.version !== m.version) {
    masks.version = m.version
    masks.map.needsUpdate = true
  }
}

/** Rain, snow, sand or leaves in the air round the camera: how many, how big, how fast (x, y, z a second), colour, how solid. */
const FALLS = {
  rain: { n: 700, size: [1.3, 78, 1.3], speed: [-120, -1500, 130], colours: ['#cfe0ff'], solid: 0.5 },
  snow: { n: 800, size: [5.5, 5.5, 5.5], speed: [-170, -190, 60], colours: ['#ffffff'], solid: 0.95 },
  sand: { n: 380, size: [120, 1.6, 2], speed: [900, -30, 0], colours: ['#ffe3b0'], solid: 0.4, blown: true },
  mud: { n: 340, size: [11, 2, 7], speed: [420, -130, 160], colours: ['#e8792b', '#d9402f', '#f2b33d', '#b8541f'], solid: 1, tumble: true }
}
const BOX = [1700, 430, 1300]
export function createFall() {
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.62, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }), 800)
  mesh.material.userData.kind = 'sky'
  mesh.frustumCulled = false
  mesh.renderOrder = 8
  mesh.count = 0
  const seeds = Array.from({ length: 800 }, () => [Math.random(), Math.random(), Math.random(), 0.6 + Math.random() * 0.8]), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color()
  let kind = null, wind = 9, t = 0
  return {
    mesh,
    /** share: how many of them the Graphics setting allows. */
    draw(storm, cam, lift, dt, share) {
      const F = storm?.amt && FALLS[storm.kind]
      mesh.count = 0
      if (!F) return
      t += dt * (F.blown ? 0.6 + (storm.gust ?? 0) * 1.1 : 1)
      const turn = F.blown ? storm.wind : 0, n = Math.min(800, Math.round(F.n * storm.amt * share * (F.blown ? 0.6 + (storm.gust ?? 0) * 0.9 : 1)))
      if (kind !== storm.kind) seeds.forEach((_, i) => mesh.setColorAt(i, tint.set(F.colours[i % F.colours.length])))
      const fresh = kind !== storm.kind || Math.abs(wind - turn) > 1e-3
      kind = storm.kind
      wind = turn
      if (fresh && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.material.opacity = F.solid
      const c = Math.cos(turn), s = Math.sin(turn), v = [F.speed[0] * c - F.speed[2] * s, F.speed[1], F.speed[0] * s + F.speed[2] * c], wrap = (a, b) => ((a % b) + b) % b
      for (let i = 0; i < n; i++) {
        const [a, b, d, k] = seeds[i]
        at.set(cam.x - BOX[0] / 2 + wrap(a * BOX[0] + v[0] * t * k - cam.x, BOX[0]), lift + 6 + wrap(b * BOX[1] + v[1] * t * k, BOX[1]), cam.y + 60 - BOX[2] / 2 + wrap(d * BOX[2] + v[2] * t * k - cam.y, BOX[2]))
        if (F.tumble) e.set(t * 3 * k + i, t * 2 * k, i)
        else if (F.blown) e.set(0, -turn + (a - 0.5) * 0.12, 0)
        else e.set(0.09, 0, -0.08)
        mesh.setMatrixAt(i, m.compose(at, q.setFromEuler(e), size.set(F.size[0] * k, F.size[1] * k, F.size[2] * k)))
      }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}
