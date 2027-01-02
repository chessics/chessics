import { front as hangs, PIECES, type Box, type Frame } from '@/lib/download/wall'

export interface Tile { board: Uint8Array; result: 'won' | 'drawn' | 'lost' }
export interface Room { left: number; top: number; width: number; height: number }
export interface Plan { ids: readonly number[]; cells: Int16Array; box: Box; frame: Frame }
export interface Turn {
  wave: number
  from: 'middle' | 'lamp' | 'words' | 'floor'
  stone?: boolean
  back?: number
  rises?: boolean
  done?: boolean
}
export interface Light { lit: number; power: number; place: number; dim: number }
export interface Wall {
  start(tiles: readonly Tile[]): void
  lay(plan: Plan, turn: Turn): void
  add(tiles: readonly Tile[], cells?: Int16Array): void
  rise(to: number): void
  risen(): number
  light(to: Partial<Light>, ms: number): void
  lean(x: number | null, y?: number): void
  resize(width: number, height: number, ratio: number): void
  hold(cell: number, x: number, y: number, room: Room): void
  fit(room: Room): void
  at(x: number, y: number): number | null
  front(ids: readonly number[]): void
  spot(i: number): { x: number; y: number } | null
  lift(i: number | null, x?: number, y?: number, size?: number): void
  into(d: CanvasRenderingContext2D, plan: Plan & { stone: boolean }, x: number, y: number, width: number, height: number): void
  watch(on: boolean): void
  dispose(): void
}

const WIDE = 2048
export const TONES = { won: 1, drawn: .66, lost: .4 } as const
const TURN = .5, APART = .22, FADE = .22
const PACE = .36, LOOSE = .05, SOON = .05, EDGE = 1 + LOOSE + SOON, MELT = .5
const SETTLE = 1700
const MOST = 12
const OUT = 820, NEXT = 70
const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), 0., 1.); }`
const FRAGMENT = `#version 300 es
precision highp float; precision highp int; precision highp usampler2D; precision highp isampler2D; precision highp sampler2DArray;
uniform usampler2D boards0, boards1; uniform sampler2D facts0, facts1, knight; uniform isampler2D cells0, cells1; uniform sampler2DArray pieces;
uniform vec2 size; uniform vec4 view[2], frame[2], whole[2]; uniform ivec2 origin[2]; uniform bool stones[2];
uniform float risen[2], mosaic[2]; uniform float now, turning, wave, mixing, lit, power, place, dim, few, brink, soft; uniform vec4 sweep; uniform vec3 lamp; uniform int lifted, flying; uniform mat3 fly[${MOST}]; uniform vec4 flew[${MOST}]; uniform float veil[${MOST}];
out vec4 color;
const vec3 LIGHT = vec3(223., 186., 133.) / 255., DARK = vec3(122., 79., 40.) / 255., IVORY = vec3(.937, .902, .831);
float any1(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
// One board: 'at' runs from 0 to 1 over it, 'wide' is how many pixels that is. 'men' is how many white and black pieces it has.
vec3 board(int L, int i, vec2 at, float wide, vec2 men) {
  // Squares near a pixel in size would weave a cloth of their own: the board then shows its own mean colour instead.
  float blur = smoothstep(22., 12., wide);
  // A board's own mean: a full one is darker than one with two kings left. Told a little louder than it is.
  vec3 mean = (LIGHT + DARK) * .5 * (1.16 - (men.x * .4 + men.y) / 64. * 1.5) + vec3(.9, .9, .86) * men.x / 64. * .3;
  if (blur >= 1.) return mean;
  vec2 p = clamp(at, 0., .99999) * 8.; ivec2 s = ivec2(p); int k = i * 64 + s.y * 8 + s.x; ivec2 where = ivec2(k % ${WIDE}, k / ${WIDE});
  vec3 wood = (s.x + s.y) % 2 == 0 ? LIGHT : DARK;
  uint piece = L == 0 ? texelFetch(boards0, where, 0).r : texelFetch(boards1, where, 0).r;
  if (piece > 0u) {
    vec4 ink = textureLod(pieces, vec3(fract(p), float(piece) - 1.), max(0., log2(128. * 8. / wide)));
    wood = wood * (1. - ink.a) + ink.rgb;
  }
  return mix(wood, mean, blur);
}
// The knight's picture at a place on the wall: which way it faces, across and up, and how open it lies to the light.
vec3 carved(vec2 at, float blur) {
  vec2 in3 = vec2(clamp(at.x, .004, .996) / 3., clamp(at.y, .002, .998));
  return vec3(textureLod(knight, in3, blur).r, textureLod(knight, in3 + vec2(1. / 3., 0.), blur).r, textureLod(knight, in3 + vec2(2. / 3., 0.), blur).r);
}
// What the lamp does to a pixel of the wall: how bright the wood is there, and the shine on top of it. 'is' is how much of it is knight.
struct Lamp { float wood, shine, is, pool; };
Lamp lamplight(vec2 at) {
  vec3 c = carved(at, 0.); float is = at.y > 1. ? 0. : smoothstep(.07, .2, c.b), open = clamp((c.b * 255. - 60.) / 195., 0., 1.);
  vec3 to = vec3(lamp.x - at.x, at.y - lamp.y, lamp.z), n = vec3(c.rg * 2. - 1., 0.);
  n.z = sqrt(max(.02, 1. - dot(n.xy, n.xy)));
  float far2 = dot(to, to), pool = power * .62 / (.2 + far2); vec3 l = to / sqrt(far2);
  float face = max(0., dot(n, l)), shine = pow(max(0., dot(n, normalize(l + vec3(0., 0., 1.)))), 30.);
  float edge = pow(1. - n.z, 2.5) * max(0., -n.x * .2 + n.y * .5 + .5);
  // Behind it the wall is flat, and the knight throws its shadow there, away from the lamp.
  float shade = carved(at - vec2(.055, .05) * normalize(vec2(at.x - lamp.x, at.y - lamp.y) + .001) * vec2(1.2, 1.2), 5.).b;
  float back = (.055 + .2 * pool * l.z) * (1. - .72 * smoothstep(.1, .8, shade));
  return Lamp(mix(back, open * (.1 + 1.55 * pool * face) + .1 * edge, is), is * open * shine * pool * .34, is, pool);
}
// Bare stone, with no lines between the places: cold, and only as bright as the lamp makes it. It is there behind every board that
// turns over, so the knight is never lost while they do.
vec4 rock(Lamp light) { return vec4(1. - exp(-vec3(.50, .47, .43) * (light.wood * 1.15 + light.shine * .5) * 1.8 / max(1., power * 1.5)), 1.) * lit; }
// The same wall where no game will ever stand, beside them and above: bare blocks, as bright as the dark boards next to them.
vec4 beyond(Lamp light, vec2 p, float zoom) {
  vec2 f = abs(fract(p) - .5); float joint = smoothstep(.5 - max(.02, .7 / zoom), .5, max(f.x, f.y)) * smoothstep(5., 16., zoom);
  vec3 cold = vec3(.50, .47, .43) * 2.07 / max(1., power * 1.5), warm = vec3(.56, .51, .45);
  return vec4(1. - exp(-mix(cold, warm, place) * light.wood * (1. + .1 * (any1(floor(p)) - .5)) * (1. - .22 * joint)), 1.) * lit;
}
// How far the boards are over a place at this height, from 0 at the top of the wall to 1 at its floor.
float over(int L, float y, float loose) { return risen[L] > 8. ? 1. : clamp((risen[L] - (1. - y) - loose * ${LOOSE}) / ${SOON}, 0., 1.); }
// Beside the boards, and above: stone before they have come so far, and wall after.
vec4 around(int L, Lamp light, vec2 p, float zoom) {
  if (risen[L] > 8.) return stones[L] ? rock(light) : beyond(light, p, zoom);
  return mix(rock(light), beyond(light, p, zoom), smoothstep(-.1, .1, risen[L] - 1. + (p.y - whole[L].y) / whole[L].w));
}
vec2 onKnight(int L, vec2 p) { return frame[L].xy + (p - whole[L].xy) / whole[L].zw * frame[L].zw; }
// The light on one small board, all over it. The four looks at a pixel nearly always fall on the same one.
ivec3 asked = ivec3(-99999); Lamp told;
Lamp stone1(int L, ivec2 c) { if (asked != ivec3(c, L)) { asked = ivec3(c, L); told = lamplight(onKnight(L, vec2(c) + .5)); } return told; }
vec4 wall(int L, vec2 px, Lamp light) {
  float zoom = view[L].z; vec2 p = (px - size * .5) / zoom + view[L].xy, in1 = (p - whole[L].xy) / whole[L].zw; ivec2 c = ivec2(floor(p)), t = c + origin[L];
  bool inside = all(greaterThanEqual(in1, vec2(0.))) && all(lessThan(in1, vec2(1.)));
  // While a wall turns to stone, what is beside it waits for that too, or a small account's would cut across the one that goes.
  if (!inside && lit > 0.) return wave > 0. && turning < 90. && (stones[0] || risen[0] < 8.) ? vec4(0.) : around(L, light, p, zoom);
  // Turning over: the old board narrows to an edge, and the new one opens from it.
  float narrow = 1.;
  if (wave > 0. && turning < 90.) {
    vec2 mid = (vec2(c) + .5 - whole[L].xy) / whole[L].zw;
    float far = clamp(sweep.w > 0. ? length(mid - .5) * 1.42 : dot(mid, sweep.xy) + sweep.z, 0., 1.), turn = clamp((turning - far * wave - any1(vec2(c)) * ${APART.toFixed(2)}) / ${TURN.toFixed(2)}, 0., 1.);
    if ((turn <= .5) != (L == 1)) return vec4(0.);
    narrow = abs(2. * turn - 1.);
  }
  int i = -1;
  if (all(greaterThanEqual(t, ivec2(0))) && all(lessThan(t, L == 0 ? textureSize(cells0, 0) : textureSize(cells1, 0)))) i = L == 0 ? texelFetch(cells0, t, 0).r : texelFetch(cells1, t, 0).r;
  vec4 fact = vec4(0.); float age = 0.;
  if (i >= 0) { ivec2 where = ivec2(i % ${WIDE}, i / ${WIDE}); fact = L == 0 ? texelFetch(facts0, where, 0) : texelFetch(facts1, where, 0); age = clamp((now - fact.y) / .5, 0., 1.); }
  float come = over(L, (float(c.y) + .5 - whole[L].y) / whole[L].w, any1(vec2(c))); age = min(age, come);
  float ease = 1. - pow(1. - age, 3.);
  vec4 stone = vec4(0.);
  if (inside && lit > 0. && (narrow < 1. || (stones[L] && age < 1.) || come < 1.)) {
    stone = rock(light);
  }
  // The few places no game fills once all are in: wood as well, as dark as a lost game.
  bool bare = i < 0 && !stones[L] && inside && lit > 0.;
  if (bare && come > 0.) { fact = vec4(.4, 0., 5., 5.); age = come; ease = 1. - pow(1. - age, 3.); } else if (i < 0 || age <= 0.) return stone;
  // The line between boards is never thinner than a part of a pixel the eye can hold.
  float gap = max(min(.5, zoom * .04) / zoom, .035 * smoothstep(24., 90., zoom)) + .16 * (1. - ease);
  vec2 f = (fract(p) - gap) / (1. - 2. * gap);
  f.x = (f.x - .5) / max(narrow, .001) + .5;
  // Between small boards the line is a shadow and not a hole, or the knight would stand behind a net.
  float line = 1.;
  if (any(lessThan(f, vec2(0.))) || any(greaterThan(f, vec2(1.)))) { line = lit * step(1., narrow) * (1. - smoothstep(30., 110., zoom)) * .5; if (line <= 0. || age < 1.) return stone; }
  // Small boards take the light as the stones of a mosaic do, each one all over, and no two lie quite alike.
  float one = .8 * smoothstep(15., 7., zoom) * mosaic[L];
  if (lit > 0. && one > 0.) { Lamp own = stone1(L, c); light = Lamp(mix(light.wood, own.wood, one), mix(light.shine, own.shine, one), mix(light.is, own.is, one), light.pool); }
  light.wood *= 1. + .16 * (fract(sin(float(i) * 12.9898) * 43758.5453) - .5);
  vec3 wood = bare ? vec3(.5, .4, .28) : board(L, i, line < 1. ? clamp(f, 0., 1.) : f, line < 1. ? 1. : zoom * (1. - 2. * gap), fact.zw); wood *= .45 + .55 * narrow;
  // With no lamp all the boards are wood, the lost ones a little darker.
  float tone = mix(1., fact.x, .4);
  vec3 plain = wood * mix(vec3(1., .8, .62), vec3(1.), tone) * tone;
  // By lamplight: warm where it falls, grey where it does not. A lost board stays darker than a won one in the same light.
  float grey = dot(wood, vec3(.3, .59, .11));
  vec3 by = mix(mix(vec3(grey), wood, .55) * vec3(.94, .97, 1.), wood * vec3(1.1, 1., .88), light.is) * light.wood * mix(.72, 1., fact.x);
  by += vec3(1., .93, .8) * light.shine * (.35 + grey);
  by = 1. - exp(-by * vec3(2.3, 2.3, 2.45));
  // A few games on the stone are there to be seen, each one of them: no lamp takes them into the dark.
  vec3 c3 = mix(plain, by, lit * (1. - few * place));
  // A board on its edge catches the lamp for a moment.
  if (narrow < 1.) c3 += IVORY * smoothstep(0., .3, narrow) * (1. - smoothstep(.3, .9, narrow)) * (.06 + .34 * light.is * min(1., light.wood * 1.6 + .25)) * lit;
  // Where the board held up came from.
  if (L == 0 && i >= 0 && i == lifted) c3 = mix(c3, IVORY, .9 * (1. - smoothstep(24., 90., zoom)));
  // A new one glows as it comes, warm, and only as much as the lamp would have it: off the knight there is next to nothing to see.
  c3 = mix(c3, vec3(1., .84, .58) * min(1., .1 + light.is * (.3 + light.wood * 1.5)), (1. - ease) * .8);
  float there = min(1., age * 4.);
  return mix(stone, vec4(c3 * line, 1.) * (bare ? lit : 1.), there);
}
Lamp on(int L, vec2 px) { if (lit <= 0.) return Lamp(0., 0., 0., 0.); return lamplight(onKnight(L, (px - size * .5) / view[L].z + view[L].xy)); }
vec4 look(int L, vec2 px) {
  Lamp light = on(L, px); vec4 c = vec4(0.);
  // Small boards: four looks at each pixel, or the squares shimmer as the wall draws back.
  if (view[L].z < 72.) { for (int k = 0; k < 4; k++) c += .25 * wall(L, px + vec2(k & 1, k >> 1) * .5 - .25, light); } else c = wall(L, px, light);
  return c;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec4 c = look(0, px);
  if (mixing < 1.) c = mix(look(1, px), c, mixing);
  else if (wave > 0. && turning < 90.) {
    c += look(1, px) * (1. - c.a);
    // Two walls with boards of two sizes do not meet: what is between them is stone too.
    vec2 in1 = ((px - size * .5) / view[0].z + view[0].xy - whole[0].xy) / whole[0].zw;
    if (lit > 0. && c.a < 1.) {
      if (all(greaterThanEqual(in1, vec2(0.))) && all(lessThan(in1, vec2(1.)))) c += rock(on(0, px)) * (1. - c.a);
      else if (stones[0] || risen[0] < 8.) c += around(0, on(0, px), (px - size * .5) / view[0].z + view[0].xy, view[0].z) * (1. - c.a);
    }
  }
  // Beside the words the boards end in bare wall, a little at a time.
  if (px.x < brink) {
    vec4 bare = vec4(0.);
    if (lit > 0.) bare = around(0, on(0, px), (px - size * .5) / view[0].z + view[0].xy, view[0].z);
    c = mix(bare, c, smoothstep(brink - soft, brink, px.x));
  }
  c.rgb *= 1. - .7 * dim;
  // The boards off the wall, the far ones first. Each has its own way from a pixel to a point on it.
  for (int k = 0; k < flying; k++) {
    vec3 h = fly[k] * vec3(px, 1.); if (h.z <= 0.) continue;
    vec2 at = h.xy / h.z, low = abs(at - vec2(.05, .08)) - .5; at = at + .5;
    vec2 off = abs(at - .5) - .5; float wide = flew[k].y, rim = flew[k].w, d = max(off.x, off.y) * wide;
    c.rgb *= 1. - .5 * veil[k] * exp(-max(0., length(max(low, 0.))) * 11.);
    float cover = clamp(.5 - d + rim, 0., 1.) * veil[k];
    if (cover <= 0.) continue;
    vec3 face = mix(board(0, int(flew[k].x), at, max(23., wide), vec2(0.)) * flew[k].z, IVORY, rim > 0. ? clamp(d + .5, 0., 1.) : 0.);
    c = mix(c, vec4(face, 1.), cover);
  }
  color = c;
}`

const SOFT = 90
const beside = (r: Room) => r.left > 40
const quick = (t: number) => 1 - (1 - t) ** 3
const weigh = (t: number) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

async function load(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}
async function relief(gl: WebGL2RenderingContext): Promise<WebGLTexture> {
  const img = await load('/download/knight.webp'), t = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return t
}
async function picture(gl: WebGL2RenderingContext): Promise<WebGLTexture> {
  const img = await load('/download/pieces.webp')
  const c = document.createElement('canvas'), d = c.getContext('2d', { willReadFrequently: true })!, t = gl.createTexture()!
  c.width = c.height = 128
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 8, gl.RGBA8, 128, 128, PIECES.length)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  for (let i = 0; i < PIECES.length; i++) {
    d.clearRect(0, 0, 128, 128)
    d.drawImage(img, i * 128, 0, 128, 128, 0, 0, 128, 128)
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 128, 128, 1, gl.RGBA, gl.UNSIGNED_BYTE, c)
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return t
}

interface Data { squares: Uint8Array; facts: Float32Array; total: number; boards: WebGLTexture; about: WebGLTexture;  from: number; rows: number }
interface View { x: number; y: number; zoom: number;  ax: number; ay: number }
interface Layer { data: Data; cells: Int32Array; table: WebGLTexture; across: number; down: number; box: Box; frame: Frame; view: View; stone: boolean;  few: number;  rises: boolean }
type Hung = ReturnType<typeof hangs>[number]
interface Pose { x: number; y: number; size: number; rx: number; ry: number; rz: number }
interface Held { i: number; from: Pose; to: Pose | null; now: Pose; began: number; ms: number }

function glance({ x, y, size, rx, ry, rz }: Pose, ratio: number): number[] {
  const s = size * ratio, far = Math.max(s * 2.6, 700 * ratio), [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)]
  const a = [cy * cz, sx * sy * cz + cx * sz, -cx * sy * cz + sx * sz], b = [-cy * sz, -sx * sy * sz + cx * cz, cx * sy * sz + sx * cz]
  const X = x * ratio, Y = y * ratio
  const m = [s * a[0]! + X * s * a[2]! / far, s * b[0]! + X * s * b[2]! / far, X, s * a[1]! + Y * s * a[2]! / far, s * b[1]! + Y * s * b[2]! / far, Y, s * a[2]! / far, s * b[2]! / far, 1]
  const [A, B, C, D, E, F, G, H, I] = m as [number, number, number, number, number, number, number, number, number], det = A * (E * I - F * H) - B * (D * I - F * G) + C * (D * H - E * G) || 1e-9
  return [E * I - F * H, F * G - D * I, D * H - E * G, C * H - B * I, A * I - C * G, B * G - A * H, B * F - C * E, C * D - A * F, A * E - B * D].map((v) => v / det)
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const seenIn = (f: Frame, from: Frame, to: Frame): Frame => ({ x: f.x + (to.x - from.x) / from.width * f.width, y: f.y + (to.y - from.y) / from.height * f.height, width: f.width * to.width / from.width, height: f.height * to.height / from.height })
const stage = (r: Room | null): Frame => (r ? { x: r.left, y: r.top, width: r.width, height: r.height } : { x: 0, y: 0, width: 1, height: 1 })
const between = (a: Pose, b: Pose, k: number): Pose => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), size: Math.exp(mix(Math.log(a.size), Math.log(b.size), k)), rx: mix(a.rx, b.rx, k), ry: mix(a.ry, b.ry, k), rz: mix(a.rz, b.rz, k) })

export async function createWall(canvas: HTMLCanvasElement, { still, onLost }: {  still: boolean; onLost: () => void }): Promise<Wall> {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'low-power' })
  if (!gl) throw new Error('no WebGL 2')
  const program = gl.createProgram()!
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'shader')
  gl.useProgram(program)
  const places = new Map<string, WebGLUniformLocation | null>(), u = (name: string) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name)); return places.get(name)! }
  const [pieces, knight] = await Promise.all([picture(gl), relief(gl)]), most = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number * (WIDE / 64)
  const plain = () => {
    const t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST)
    return t
  }
  const names = ['boards', 'facts', 'cells'].flatMap((n) => [n + '0', n + '1'])
  names.forEach((n, i) => gl.uniform1i(u(n), i)); gl.uniform1i(u('pieces'), 6); gl.uniform1i(u('knight'), 7)

  let data: Data | null = null, top: Layer | null = null, under: Layer | null = null
  let full = 1, ratio = 1, slow = false, late = 0, resting = true, posing = false
  let across = 0, up = 0, last = 0, gone = false, seen = true, frame = 0, room: Room | null = null
  let turn = { began: -99, wave: 0, sweep: [.5, .5, 0, 0], fade: 0, together: false }
  const front = { at: 0, pace: 0, to: 0 }
  let frame0: Frame | null = null, settles: { from: Frame; began: number } | null = null, next: [Plan, Turn] | null = null
  let trip: { from: View; began: number; ms: number } | null = null, held: Held | null = null, back: Held | null = null
  const light: Light = { lit: 0, power: 1, place: 1, dim: 0 }
  let row: { ids: readonly number[]; began: number;  gone: number | null; at: Hung[]; for: string } | null = null
  let glow: { from: Light; to: Light; began: number; ms: number } | null = null
  const PLACE = { x: -.12, y: -.08 }, BEHIND = { x: 1.02, y: -.24 }, lean = { x: 0, y: 0 }, leanTo = { x: 0, y: 0 }
  const clock = () => performance.now() / 1000

  const bind = (unit: number, t: WebGLTexture, kind: number = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, t) }
  const table = (t: WebGLTexture, inner: number, w: number, h: number, format: number, type: number, values: ArrayBufferView) => {
    bind(0, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, values)
  }
  const arrays = (n: number) => { const rows = Math.ceil(n * 64 / WIDE); return { squares: new Uint8Array(rows * WIDE), facts: new Float32Array(Math.ceil(rows / 64) * WIDE * 4) } }
  const fresh = (n: number): Data => ({ ...arrays(n), total: 0, boards: plain(), about: plain(), from: 0, rows: 0 })
  function take(d: Data, tiles: readonly Tile[], born: (k: number) => number) {
    if ((d.total + tiles.length) * 64 > d.squares.length) {
      const more = arrays(Math.min(most, 2 * (d.total + tiles.length)))
      more.squares.set(d.squares); more.facts.set(d.facts)
      Object.assign(d, more)
    }
    d.from = Math.min(d.from, d.total)
    tiles.forEach((t, k) => {
      let white = 0, black = 0
      for (const p of t.board) if (p > 6) black++; else if (p) white++
      d.squares.set(t.board, (d.total + k) * 64); d.facts.set([TONES[t.result], born(k), white, black], (d.total + k) * 4)
    })
    d.total += tiles.length
  }
  function upload(d: Data) {
    const rows = d.squares.length / WIDE, lines = d.facts.length / WIDE / 4
    if (rows !== d.rows) {
      table(d.boards, gl!.R8UI, WIDE, rows, gl!.RED_INTEGER, gl!.UNSIGNED_BYTE, d.squares)
      table(d.about, gl!.RGBA32F, WIDE, lines, gl!.RGBA, gl!.FLOAT, d.facts)
      d.rows = rows
    } else if (d.from < d.total) {
      const a = Math.floor(d.from * 64 / WIDE), b = Math.ceil(d.total * 64 / WIDE), e = Math.floor(d.from / WIDE), f = Math.ceil(d.total / WIDE)
      bind(0, d.boards); gl!.pixelStorei(gl!.UNPACK_ALIGNMENT, 1)
      gl!.texSubImage2D(gl!.TEXTURE_2D, 0, 0, a, WIDE, b - a, gl!.RED_INTEGER, gl!.UNSIGNED_BYTE, d.squares.subarray(a * WIDE, b * WIDE))
      bind(0, d.about)
      gl!.texSubImage2D(gl!.TEXTURE_2D, 0, 0, e, WIDE, f - e, gl!.RGBA, gl!.FLOAT, d.facts.subarray(e * WIDE * 4, f * WIDE * 4))
    }
    d.from = d.total
  }
  const shelf = (l: Layer) => table(l.table, gl.R32I, l.across, l.down, gl.RED_INTEGER, gl.INT, l.cells)
  const put = (l: Layer, x: number, y: number, i: number) => { l.cells[(y - l.box.top) * l.across + x - l.box.left] = i }
  function drop(l: Layer | null) {
    if (!l) return
    gl!.deleteTexture(l.table)
    if (l.data !== data && l.data !== top?.data) { gl!.deleteTexture(l.data.boards); gl!.deleteTexture(l.data.about) }
  }

  function whole({ box: b }: Layer, r: Room): View {
    const x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2, fits = Math.min(r.width / (b.right - b.left), r.height / (b.bottom - b.top), 340)
    const broad = r.width / (b.right - b.left), wide = Math.min(340, broad * (b.bottom - b.top) < r.height * (beside(r) ? 1.06 : 1.14) ? broad : fits), up = Math.ceil(wide * full) / full, down = Math.floor(wide * full) / full
    const zoom = up / wide < 1.05 ? up : (1 - down / wide) * r.width < (beside(r) ? 24 : 2) ? down : wide
    return { x, y, zoom, ax: Math.round((r.left + r.width) * full) / full - (b.right - x) * zoom, ay: Math.round((r.top + r.height) * full) / full - (b.bottom - y) * zoom }
  }
  const lies = ({ box: b, view: v }: Layer): Frame => ({ x: (b.left - v.x) * v.zoom + v.ax, y: (b.top - v.y) * v.zoom + v.ay, width: (b.right - b.left) * v.zoom, height: (b.bottom - b.top) * v.zoom })
  const hung = (i: number): Pose | null => {
    const k = row && room ? row.ids.indexOf(i) : -1
    if (k < 0) return null
    const key = `${room!.width}x${room!.height}`
    if (row!.for !== key) { row!.at = hangs(row!.ids.length, room!.width, room!.height); row!.for = key }
    const { x, y, size } = row!.at[k]!
    return { x: room!.left + x, y: room!.top + y, size, rx: 0, ry: 0, rz: 0 }
  }
  const home = (i: number): Pose | null => {
    const c = top ? top.cells.indexOf(i) : -1
    if (c < 0) return null
    const { box, view: v } = top!
    return { x: (c % top!.across + box.left + .5 - v.x) * v.zoom + v.ax, y: (Math.floor(c / top!.across) + box.top + .5 - v.y) * v.zoom + v.ay, size: v.zoom, rx: 0, ry: 0, rz: 0 }
  }

  const spot = (i: number) => (row && row.gone === null ? hung(i) : null) ?? home(i)

  function draw() {
    frame = 0
    if (gone || !seen || !top) return
    const now = clock(), ms = performance.now(), step = Math.min(.05, last ? now - last : .016), d = top.data
    if (!slow && last && !resting) { late = now - last > .027 ? late + 1 : 0; if (late >= 10) slow = true }
    last = now
    const fine = slow && !resting ? Math.min(full, .6 * full + .1) : full
    if (fine !== ratio && !posing) { ratio = fine; across = canvas.width = Math.round(canvas.clientWidth * ratio); up = canvas.height = Math.round(canvas.clientHeight * ratio) }
    let moving = false, dark = 1
    if (trip && room) {
      const to = whole(top, room), from = trip.from, t = Math.min(1, (ms - trip.began) / trip.ms), k = weigh(t), v = top.view
      v.zoom = Math.exp(mix(Math.log(from.zoom), Math.log(to.zoom), k))
      const part = from.zoom === to.zoom ? k : (1 / v.zoom - 1 / from.zoom) / (1 / to.zoom - 1 / from.zoom)
      v.x = mix(from.x, to.x, part); v.y = mix(from.y, to.y, part); v.ax = mix(from.ax, to.ax, k); v.ay = mix(from.ay, to.ay, k)
      if (t === 1) { Object.assign(v, to); trip = null } else moving = true
    }
    if (glow) {
      const t = glow.ms ? Math.min(1, (ms - glow.began) / glow.ms) : 1, k = weigh(t)
      for (const key of ['lit', 'power', 'place', 'dim'] as const) light[key] = mix(glow.from[key], glow.to[key], k)
      dark = k
      if (t === 1) glow = null; else moving = true
    }
    const swing = 1 - Math.exp(-step / .28)
    if (Math.hypot(leanTo.x - lean.x, leanTo.y - lean.y) < .002) Object.assign(lean, leanTo)
    else { lean.x += (leanTo.x - lean.x) * swing; lean.y += (leanTo.y - lean.y) * swing; moving = true }
    const sway = (1 - light.place) * (.5 - .5 * Math.cos(now * .5)), lampX = mix(BEHIND.x, PLACE.x, light.place) + lean.x - .5 * sway, lampY = mix(BEHIND.y, PLACE.y, light.place) + lean.y - .1 * sway
    if (light.place < 1 && !still) moving = true
    const turning = now - turn.began, over = turn.fade ? turning > turn.fade : turning > turn.wave + TURN + APART
    if (under && over) { drop(under); under = null }
    if (under) moving = true
    if (next && !under) { const [plan, how] = next; next = null; api.lay(plan, how); if (frame) cancelAnimationFrame(frame); return draw() }
    if (top.rises) {
      if (front.at < front.to) {
        front.pace += (Math.min(PACE, (front.to - front.at) / (front.to < 1 ? .22 : .45)) - front.pace) * (1 - Math.exp(-step / .2))
        front.at = still || front.to - front.at < .002 ? front.to : Math.min(front.to, front.at + front.pace * step)
        moving = true
      } else front.pace = 0
      const aim = seenIn(top.frame, lies(top), stage(room)), from = (frame0 ??= aim, settles?.from)
      if (settles && from) {
        const t = still ? 1 : Math.min(1, (ms - settles.began) / SETTLE), k = t * t * (3 - 2 * t)
        frame0 = { x: mix(from.x, aim.x, k), y: mix(from.y, aim.y, k), width: mix(from.width, aim.width, k), height: mix(from.height, aim.height, k) }
        if (t < 1) moving = true
      }
      const come = front.at * front.at * (3 - 2 * front.at); light.place = mix(light.place, come, dark); light.power = mix(light.power, .6 + .4 * come, dark)
    }

    upload(d)
    gl!.viewport(0, 0, across, up)
    gl!.uniform2f(u('size'), across, up)
    for (const [L, l] of [[0, top], [1, under ?? top]] as const) {
      const v = turn.together && under ? top.view : l.view, b = turn.together && under ? top.box : l.box, f = top.rises && (l.rises || l.stone) ? seenIn(frame0!, stage(room), lies(l)) : turn.together && under ? top.frame : l.frame
      gl!.uniform4f(u(`view[${L}]`), v.x + (across / ratio / 2 - v.ax) / v.zoom, v.y + (up / ratio / 2 - v.ay) / v.zoom, v.zoom * ratio, 0)
      gl!.uniform4f(u(`frame[${L}]`), f.x, f.y, f.width, f.height)
      gl!.uniform4f(u(`whole[${L}]`), b.left, b.top, b.right - b.left, b.bottom - b.top)
      gl!.uniform1i(u(`stones[${L}]`), l.stone ? 1 : 0); gl!.uniform1f(u(`risen[${L}]`), l.rises ? front.at * EDGE : 9)
      gl!.uniform1f(u(`mosaic[${L}]`), l.rises ? Math.max(0, front.at - .8) * 5 : 1)
      gl!.uniform2i(u(`origin[${L}]`), -l.box.left, -l.box.top)
      bind(L, l.data.boards); bind(2 + L, l.data.about); bind(4 + L, l.table)
    }
    bind(6, pieces, gl!.TEXTURE_2D_ARRAY); bind(7, knight)
    gl!.uniform1f(u('now'), now); gl!.uniform1f(u('turning'), under ? turning : 99); gl!.uniform1f(u('wave'), turn.fade ? 0 : Math.max(.001, turn.wave)); gl!.uniform4f(u('sweep'), ...(turn.sweep as [number, number, number, number]))
    gl!.uniform1f(u('mixing'), under && turn.fade ? Math.min(1, turning / turn.fade) : 1)
    gl!.uniform1f(u('lit'), light.lit); gl!.uniform1f(u('power'), light.power); gl!.uniform1f(u('place'), light.place); gl!.uniform1f(u('dim'), light.dim); gl!.uniform1f(u('few'), top.few)
    gl!.uniform1f(u('brink'), room && !posing && beside(room) ? (room.left + SOFT) * ratio : -1); gl!.uniform1f(u('soft'), SOFT * ratio); gl!.uniform3f(u('lamp'), lampX, lampY, .5)

    const air: { i: number; pose: Pose; rim: number; veil: number }[] = []
    if (row && !posing) {
      const { ids, began, gone: left } = row, away = left === null ? 0 : still ? 1 : weigh(Math.min(1, (ms - left) / 340))
      ids.forEach((i, k) => {
        const t = Math.min(1, Math.max(0, (ms - began - (still ? 0 : k * NEXT)) / (still ? 200 : OUT))), to = hung(i)
        if (t < 1) moving = true
        if (!to || i === held?.i || i === back?.i || t <= 0) return
        const from = home(i) ?? { ...to, y: room!.top + room!.height + to.size }, way = (still ? 1 : weigh(t)) * (1 - away), p = between(from, to, way)
        if (!still) { p.rx -= .7 * Math.sin(Math.PI * way); p.ry += .25 * Math.sin(Math.PI * way) }
        air.push({ i, pose: p, rim: 2 * way, veil: still ? t : Math.min(1, t * 6) })
      })
      if (away === 1) row = null; else if (left !== null) moving = true
    }
    for (const h of [back, held]) {
      if (!h) continue
      const t = h.ms ? Math.min(1, (ms - h.began) / h.ms) : 1, to = h.to ?? spot(h.i)
      if (!to || (h === back && t === 1)) { if (h === back) { back = null; moving = true } continue }
      const k = h === back ? weigh(t) : quick(t)
      h.now = between(h.from, to, k)
      if (t < 1) { moving = true; h.now.rx += (h === back ? .3 : -.4) * Math.sin(Math.PI * k) }
      air.push({ i: h.i, pose: h.now, rim: 3 * Math.min(1, h.now.size / 120), veil: 1 })
    }
    const shown = air.slice(-MOST)
    gl!.uniform1i(u('flying'), shown.length); gl!.uniform1i(u('lifted'), held ? held.i : back ? back.i : -1)
    shown.forEach(({ i, pose: p, rim, veil }, k) => {
      gl!.uniformMatrix3fv(u(`fly[${k}]`), false, glance(p, ratio))
      gl!.uniform4f(u(`flew[${k}]`), i, p.size * ratio, rim ? 1 : .8 + .24 * Math.cos(p.rx + .3) * Math.cos(p.ry - .3), rim * ratio)
      gl!.uniform1f(u(`veil[${k}]`), veil)
    })
    gl!.clearColor(0, 0, 0, 0); gl!.clear(gl!.COLOR_BUFFER_BIT)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    const rest = !moving
    if (moving || ratio < full && !posing) wake(); else last = 0
    resting = rest
  }
  const wake = () => { if (!frame && !gone && seen) frame = requestAnimationFrame(draw) }
  function build(d: Data, { ids, cells, box, frame: f }: Plan, stone: boolean, few: number, rises = false): Layer {
    const size = { across: box.right - box.left, down: box.bottom - box.top }
    const l: Layer = { data: d, cells: new Int32Array(size.across * size.down).fill(-1), table: plain(), ...size, box, frame: f, view: { x: 0, y: 0, zoom: 100, ax: 0, ay: 0 }, stone, few, rises }
    ids.forEach((i, k) => put(l, cells[k * 2]!, cells[k * 2 + 1]!, i))
    return l
  }
  const few = (n: number) => (n <= 24 ? 1 : .45)
  const lost = (e: Event) => { e.preventDefault(); gone = true; onLost() }
  canvas.addEventListener('webglcontextlost', lost)

  const api: Wall = {
    start(tiles) { const was = data; data = fresh(Math.max(1024, tiles.length)); take(data, tiles, () => -9); row = next = null; Object.assign(front, { at: 0, pace: 0, to: 0 }); if (was && was !== top?.data && was !== under?.data) { gl.deleteTexture(was.boards); gl.deleteTexture(was.about) } },
    lay(plan, how) {
      const { from, stone = false, back: ms = 0, done = false } = how
      if (!data) return
      const rises = !!how.rises || !!top?.rises && top.data === data && front.at < 1, wave = rises && top?.data === data ? 0 : how.wave
      next = null
      if (rises && done && under && !top?.stone && clock() - turn.began < (turn.fade || turn.wave + TURN + APART)) { next = [plan, how]; return wake() }
      const now = clock(), d = data, before = top, turns = rises && !!under && turn.wave > 0 && now - turn.began < turn.wave + TURN + APART
      const l = build(d, plan, stone, stone && done ? few(plan.ids.length) : 0, rises)
      for (let i = 0; i < d.total; i++) d.facts[i * 4 + 1] = -9
      d.from = 0; held = back = null
      top = l
      shelf(l)
      if (rises && !before?.rises) settles = null, frame0 = before?.stone ? seenIn(before.frame, lies(before), stage(room)) : null
      if (turns) drop(before); else { drop(under); under = before }
      if (rises && done && frame0) settles = { from: { ...frame0 }, began: performance.now() }
      const wide = !!room && beside(room)
      if (!turns) turn = { began: now, wave, fade: wave ? 0 : rises ? MELT : FADE, together: !!ms, sweep: from === 'middle' ? [0, 0, 0, 1] : from === 'lamp' ? [.5, .5, 0, 0] : wide && from !== 'floor' ? [1, 0, 0, 0] : [0, -1, 1, 0] }
      trip = null
      if (ms && before) { l.view = { ...before.view }; trip = { from: { ...before.view }, began: performance.now(), ms } } else if (room) l.view = whole(l, room)
      wake()
    },
    add(tiles, cells) {
      if (!data) return
      const some = tiles.slice(0, Math.max(0, most - data.total)), first = data.total
      take(data, some, () => -9)
      if (!cells || !top || top.data !== data) return
      some.forEach((_, k) => put(top!, cells[k * 2]!, cells[k * 2 + 1]!, first + k))
      shelf(top); wake()
    },
    rise(to) { front.to = Math.max(front.to, to); wake() },
    risen: () => front.at * EDGE,
    light(to, ms) { glow = { ms: still ? 0 : ms, from: { ...light }, to: { ...(glow?.to ?? light), ...to }, began: performance.now() }; wake() },
    lean(x, y = 0) {
      if (x === null || !top) Object.assign(leanTo, { x: 0, y: 0 })
      else {
        const { view: v, box: b, frame: f } = top, px = ((x - v.ax) / v.zoom + v.x - b.left) / (b.right - b.left), py = ((y - v.ay) / v.zoom + v.y - b.top) / (b.bottom - b.top)
        leanTo.x = .4 * f.width * px; leanTo.y = .3 * f.height * py
      }
      wake()
    },
    resize(w, h, r) { full = ratio = r; across = canvas.width = Math.round(w * r); up = canvas.height = Math.round(h * r); if (top && room && turn.began > -99 && !trip) top.view = whole(top, room); if (frame) cancelAnimationFrame(frame); draw() },
    hold(cell, x, y, r) { room = r; trip = null; turn.began = -99; if (top) top.view = { x: 0, y: 0, zoom: cell, ax: x, ay: y }; wake() },
    fit(r) { room = r; if (top && !trip) top.view = whole(top, r); wake() },
    at(x, y) {
      if (!top) return null
      for (const i of row && row.gone === null ? row.ids : []) { const p = hung(i); if (p && Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) < p.size / 2) return i }
      const v = top.view, cx = Math.floor((x - v.ax) / v.zoom + v.x) - top.box.left, cy = Math.floor((y - v.ay) / v.zoom + v.y) - top.box.top
      const i = cx < 0 || cy < 0 || cx >= top.across || cy >= top.down ? -1 : top.cells[cy * top.across + cx]!
      return i >= 0 ? i : null
    },
    front(ids) {
      if (ids.length) row = { ids, began: performance.now(), gone: null, at: [], for: '' }
      else if (row && row.gone === null) row.gone = performance.now()
      wake()
    },
    spot,
    lift(i, x = 0, y = 0, size = 200) {
      const ms = performance.now()
      if (i === null) { if (held) { back = still ? null : { ...held, from: held.now, to: null, began: ms, ms: 300 }; held = null } }
      else {
        const to: Pose = { x: x + size / 2, y: y + size / 2, size, rx: 0, ry: 0, rz: 0 }, home = held?.now ?? spot(i) ?? to
        held = { i, from: home, to, now: home, began: ms, ms: still ? 0 : held ? 160 : 260 }
      }
      wake()
    },
    into(d, plan, x, y, width, height) {
      if (!top) return
      const own = top
      top = build(own.data, plan, plan.stone, plan.stone ? few(plan.ids.length) : 0)
      shelf(top)
      const was = { under, held, back, ratio, w: across, h: up, seen, light: { ...light }, glow, lean: { ...lean }, trip }
      const b = top.box, cell = Math.ceil(width / (b.right - b.left)), wide = cell * (b.right - b.left), high = cell * (b.bottom - b.top)
      under = held = back = glow = trip = null; ratio = 1; seen = posing = true; Object.assign(lean, { x: 0, y: 0 }); Object.assign(light, was.glow?.to, { place: 1, power: 1, dim: 0 })
      top.view = { x: b.left, y: b.top, zoom: cell, ax: 0, ay: 0 }
      across = canvas.width = wide; up = canvas.height = high
      draw()
      d.imageSmoothingQuality = 'high'
      d.drawImage(canvas, x, y, width, height)
      gl.deleteTexture(top.table)
      top = own; Object.assign(light, was.light); Object.assign(lean, was.lean)
      ;({ under, held, back, ratio, seen, glow, trip } = was)
      across = canvas.width = was.w; up = canvas.height = was.h; posing = false
      draw()
    },
    watch(on) { seen = on; if (on) wake() },
    dispose() { gone = true; cancelAnimationFrame(frame); canvas.removeEventListener('webglcontextlost', lost); gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
  return api
}
