import * as THREE from 'three'
import { kingGeo, pawnGeo } from '@/components/landing/scroll/staunton'
import occlusion from '@/components/landing/scroll/data/occlusion.json'
import { mapGrain } from '@/components/landing/scroll/wood'
import { PLACES, RUN } from '@/lib/insights/count'
import { EDGE, HUB, placeOf, RIM, RINGS, spot, timeAt, turnOf, type Framing } from './layout'

const STILL = 72, MOVING = 1500
const INK = [13, 11, 9]
const SIZE = 1.34, KING = 2.7
const PACE = 9
export const COLOURS = [0xfff0d2, 0xa9713b, 0x392a23].map((c) => new THREE.Color(c))
const DROP = 2.6, LAND_S = .42, LEAVE_S = .22, HOP_S = .5

function halton(i: number, b: number) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r }
const slow = (t: number) => 1 - Math.pow(1 - t, 3)

async function wood(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  const t = new THREE.Texture(image)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

const LIFT = 1.1, LIFT_S = .9

function squares(first: number, hours: number) {
  const position: number[] = [], uv: number[] = [], index: number[] = []
  RINGS.forEach(({ from, to, across }, ring) => {
    for (let c = first * across; c < (first + hours) * across; c++) {
      const light = (ring + c) % 2, n = 4, start = position.length / 3
      const rank = (c * 5 + ring * 3) % 8, file = ((c * 3 + ring) % 4) * 2 + ((rank + light) % 2)
      for (let i = 0; i <= n; i++) for (const r of [from, to]) {
        const [x, z] = spot(turnOf((c + i / n) / across), r)
        position.push(x, 0, z)
        uv.push((file + .04 + .92 * i / n) / 8, 1 - (rank + .04 + .92 * (r === from ? 0 : 1)) / 8)
      }
      for (let i = 0; i < n; i++) { const a = start + i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function sides(first: number, hours: number) {
  const position: number[] = [], index: number[] = []
  const wall = (points: [number, number][]) => points.forEach(([x, z], i) => {
    position.push(x, 0, z, x, -LIFT, z)
    if (i) { const a = position.length / 3 - 4; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) }
  })
  for (const h of [first, first + hours]) wall([spot(turnOf(h), HUB), spot(turnOf(h), EDGE)])
  for (const r of [HUB, EDGE]) wall(Array.from({ length: hours * 4 + 1 }, (_, i) => spot(turnOf(first + i / 4), r)))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

async function inlay(size: number, small: boolean) {
  try { await document.fonts.load('400 40px "EB Garamond"') } catch {  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!, k = size / (2 * RIM)
  ctx.translate(size / 2, size / 2)
  ctx.scale(k, k)
  const ring = (r: number, width: number, color: string) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke() }
  ctx.strokeStyle = 'rgba(28, 17, 11, .8)'
  ctx.lineWidth = .07
  for (let h = 0; h < 24; h++) {
    ctx.beginPath()
    ctx.moveTo(...spot(turnOf(h), HUB))
    ctx.lineTo(...spot(turnOf(h), EDGE))
    ctx.stroke()
  }
  ring(HUB - .04, .12, '#1f130d'); ring(HUB - .17, .07, '#d9b27e'); ring(HUB - .3, .1, '#1f130d')
  ring(EDGE + .05, .12, '#1f130d'); ring(EDGE + .18, .07, '#d9b27e'); ring(RIM - .24, .06, '#1f130d')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let h = 0; h < 24; h += small ? 3 : 1) {
    const [x, y] = spot(turnOf(h), (EDGE + RIM) / 2 + .02), main = h % 6 === 0
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(1, 1.22)
    ctx.fillStyle = main ? '#f3dfb6' : '#cfa978'
    ctx.font = `${main ? 500 : 400} ${(h % 12 === 0 ? 1.06 : main ? .9 : .98) * (!small ? 1 : h % 12 === 6 ? 1.12 : 1.45)}px "EB Garamond", Georgia, serif`
    ctx.fillText(h === 0 ? 'Midnight' : h === 12 ? 'Noon' : h === 6 ? '6 AM' : h === 18 ? '6 PM' : String(h % 12), 0, .04)
    ctx.restore()
  }
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function half(g: THREE.BufferGeometry, columns: number): THREE.BufferGeometry {
  const rows = g.getAttribute('position').count / (columns + 1), out = new THREE.BufferGeometry(), index: number[] = []
  for (const name of ['position', 'normal', 'uv', 'woodVisibility']) {
    const from = g.getAttribute(name), n = from.itemSize, to = new Float32Array((columns / 2 + 1) * rows * n)
    for (let c = 0; c <= columns; c += 2) for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) to[((c / 2) * rows + r) * n + i] = from.getComponent(c * rows + r, i)
    out.setAttribute(name, new THREE.BufferAttribute(to, n))
  }
  for (let c = 0; c < columns / 2; c++) for (let r = 0; r < rows - 1; r++) { const a = c * rows + r, b = a + rows; index.push(a, b, a + 1, b + 1, a + 1, b) }
  out.setIndex(index)
  return out
}

interface Pawn { kind: number; next: number; on: number; to: 0 | 1; hop: number; wait: number; colour: THREE.Color }

export async function createDial(canvas: HTMLCanvasElement, { light = false, small = false, onLost }: { light?: boolean; small?: boolean; onLost?: () => void } = {}) {
  const [boardTex, frameTex, inlayTex] = await Promise.all([wood('/landing/staunton-board.webp'), wood('/landing/staunton-frame.webp'), inlay(light ? 2048 : 4096, small)])
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: light ? 'default' : 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const lost = (e: Event) => { e.preventDefault(); onLost?.() }
  canvas.addEventListener('webglcontextlost', lost)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0)
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 200)
  const lamp = new THREE.SpotLight(0xffd9b0, 1, 0, .5, 1, 0)
  lamp.castShadow = true
  lamp.shadow.mapSize.setScalar(light ? 2048 : 4096)
  lamp.shadow.bias = -.0002
  lamp.shadow.normalBias = .014
  lamp.shadow.camera.near = 6
  lamp.shadow.camera.far = 60
  const room = new THREE.HemisphereLight(0xfff0dc, 0x8a5c3c, .5)
  const fill = new THREE.DirectionalLight(0xffe2c0, .5)
  fill.position.set(-9, 14, 7)
  const rim = new THREE.DirectionalLight(0xe9dccb, .5)
  rim.position.set(3, 8, -14)
  scene.add(lamp, lamp.target, room, fill, rim)

  const flat = (g: THREE.BufferGeometry, m: THREE.Material, y = 0) => { const mesh = new THREE.Mesh(g, m); mesh.position.y = y; mesh.receiveShadow = true; scene.add(mesh); return mesh }
  const boardWood = new THREE.MeshPhysicalMaterial({ map: boardTex, color: 0xd8c8b4, roughness: .5, clearcoat: .25, clearcoatRoughness: .4 })
  const plain = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute('position'), uv = g.getAttribute('uv')
    for (let i = 0; i < p.count; i++) uv.setXY(i, .5 + p.getX(i) * .021, .5 + p.getZ(i) * .021)
    return g
  }
  const railTint = new THREE.MeshPhysicalMaterial({ map: frameTex, color: 0x64402c, roughness: .6, clearcoat: .12, clearcoatRoughness: .5 })
  flat(plain(new THREE.CircleGeometry(HUB, 96).rotateX(-Math.PI / 2)), railTint)
  const RAIL = [[EDGE, 0], [RIM - .2, 0], [RIM - .06, -.03], [RIM, -.14], [RIM, -.34], [RIM - .1, -.44], [RIM - .1, -.62], [RIM + .06, -.72], [RIM + .06, -1]].reverse().map(([x, y]) => new THREE.Vector2(x, y))
  const lines = new THREE.MeshStandardMaterial({ map: inlayTex, transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false })
  flat(plain(new THREE.LatheGeometry(RAIL, 160)), railTint).castShadow = true
  flat(new THREE.PlaneGeometry(2 * RIM, 2 * RIM).rotateX(-Math.PI / 2), lines, .004)
  const cut = new THREE.MeshStandardMaterial({ color: 0x7a4c30, roughness: .7, side: THREE.DoubleSide })
  function part(first: number, hours: number, sided = false) {
    const g = new THREE.Group()
    const put = (geo: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; g.add(mesh); return mesh }
    put(squares(first, hours), boardWood)
    if (sided) { put(sides(first, hours), cut).castShadow = true; g.scale.set(.998, 1, .998) }
    scene.add(g)
    return g
  }
  const clear = (g: THREE.Group) => { scene.remove(g); g.children.forEach((m) => (m as THREE.Mesh).geometry.dispose()) }
  const slice = { from: 0, up: 0, to: 0 as 0 | 1, next: 0 }
  let others = part(RUN, 24 - RUN), piece = part(0, RUN, true)
  function cutAt(from: number) {
    if (from === slice.from) return
    clear(others); clear(piece)
    slice.from = from
    others = part(from + RUN, 24 - RUN); piece = part(from, RUN, true)
  }
  const mark = flat(new THREE.RingGeometry(EDGE - .3, EDGE - .04, 48, 1, 0, 3 * Math.PI / 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xefe6d4, transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), .006)
  mark.visible = false
  let raised = 0
  function raise() {
    raised = LIFT * (slice.up < .5 ? 4 * slice.up ** 3 : 1 - Math.pow(-2 * slice.up + 2, 3) / 2)
    piece.position.y = raised
    mark.position.y = raised + .006
    piece.children[1]!.visible = raised > 0
  }
  const cloth = new THREE.MeshStandardMaterial({ color: 0x1d130d, roughness: .9 })
  cloth.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec2 vAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAt = position.xz;')
    shader.fragmentShader = 'varying vec2 vAt;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight *= 1. - smoothstep(${RIM.toFixed(1)}, 19.6, length(vAt));\n#include <opaque_fragment>`)
  }
  flat(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), cloth, -1)

  const timber = (color: number) => {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: .34, map: frameTex, clearcoat: .28, clearcoatRoughness: .32 })
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = 'attribute float woodVisibility; varying float vVisibility;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vVisibility = woodVisibility;')
      shader.fragmentShader = 'varying float vVisibility; vec3 toWorld(vec3 d) { return normalize((vec4(d, 0.) * viewMatrix).xyz); }\n' + shader.fragmentShader
        .replace('#include <opaque_fragment>', `
          vec3 bounce = toWorld(reflect(-geometryViewDir, normal));
          vec2 strip = vec2(dot(bounce.xz, vec2(.55, .835)), bounce.y - .22);
          float warm = exp(-dot(strip * strip, vec2(33., 3.8))) * smoothstep(0., .6, bounce.x);
          float sky = smoothstep(.38, .97, bounce.y) * (.7 + .3 * bounce.x);
          float edge = pow(1. - saturate(dot(geometryViewDir, normal)), 3.);
          outgoingLight += vec3(.16, .13, .1) * warm + vec3(.07, .068, .064) * sky + vec3(.075, .066, .056) * edge;
          outgoingLight *= mix(vec3(.18, .12, .08), vec3(1.), pow(max(vVisibility, 0.), 1.25));
          #include <opaque_fragment>`)
    }
    return m
  }
  const carved = (g: THREE.BufferGeometry, name: 'p' | 'k', grain: number) => {
    mapGrain(g, grain)
    g.setAttribute('woodVisibility', new THREE.BufferAttribute(Uint8Array.from(atob((occlusion as Record<string, string>)[name]!), (c) => c.charCodeAt(0)), 1, true))
    return g
  }
  const whole = carved(pawnGeo(), 'p', -.09)
  const pieces = new THREE.InstancedMesh(light ? half(whole, 40) : whole, timber(0xffffff), 24 * PLACES)
  pieces.castShadow = pieces.receiveShadow = true
  pieces.frustumCulled = false
  const king = new THREE.Mesh(carved(kingGeo(), 'k', .09), timber(0xfff0d2))
  king.scale.setScalar(KING)
  king.castShadow = king.receiveShadow = true
  const under = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 v; void main(){ gl_FragColor = vec4(.03, .015, .008, .62 * (1. - smoothstep(.3, 1., length(v)))); }',
  }), 24 * PLACES + 1)
  under.frustumCulled = false
  scene.add(pieces, king, under)

  let W = 1, H = 1
  const type = THREE.HalfFloatType
  const one = new THREE.WebGLRenderTarget(1, 1, { type, samples: light ? 2 : 4 })
  const sum = new THREE.WebGLRenderTarget(1, 1, { type: renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('EXT_float_blend') ? THREE.FloatType : type, depthBuffer: false })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), paper = new THREE.Scene(), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  paper.add(quad)
  const vert = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }'
  const add = new THREE.ShaderMaterial({ uniforms: { t: { value: one.texture }, part: { value: 1 } }, vertexShader: vert, fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform float part; void main(){ gl_FragColor = vec4(min(texture2D(t, v * part).rgb, vec3(3.)), 1.); }', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, depthTest: false, depthWrite: false })
  const out = new THREE.ShaderMaterial({ uniforms: { t: { value: sum.texture }, k: { value: 1 }, part: { value: 1 } }, vertexShader: vert, depthTest: false, fragmentShader: `varying vec2 v; uniform sampler2D t; uniform float k; uniform float part;
    vec3 fit(vec3 x){ vec3 a = x * (x + .0245786) - .000090537; vec3 b = x * (.983729 * x + .4329510) + .238081; return a / b; }
    void main(){ vec3 c = texture2D(t, v * part).rgb * k * 1.1 / .6;
      c = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777) * c; c = fit(c);
      c = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * c;
      c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
      vec3 ink = vec3(${INK.map((n) => (n / 255).toFixed(5)).join(', ')});
      float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
      gl_FragColor = vec4(ink + c * (1. - ink) + grain / 255., 1.); }` })

  let view: Framing = { eye: [0, 34, 31], look: [0, 0, 0], fov: 36, shift: [0, 0], lens: .16 }
  function aim(dx = 0, dy = 0, jx = 0, jy = 0, w = W, h = H) {
    const eye = new THREE.Vector3(...view.eye), dir = new THREE.Vector3(...view.look).sub(eye), far = dir.length()
    dir.normalize()
    const right = dir.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), up = right.clone().cross(dir)
    camera.fov = view.fov
    camera.aspect = w / h
    camera.position.copy(eye).addScaledVector(right, dx).addScaledVector(up, dy)
    camera.up.copy(up)
    camera.lookAt(camera.position.clone().add(dir))
    const tall = 2 * far * Math.tan(view.fov * Math.PI / 360), wide = tall * w / h
    camera.setViewOffset(w, h, (-dx / wide - view.shift[0]) * w + jx, (dy / tall - view.shift[1]) * h + jy, w, h)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  const hand = { at: 12.5, near: 0 }
  let samples = 0
  function sample(still: boolean) {
    const i = samples + 1
    const a = halton(i, 2) * Math.PI * 2, r = still ? Math.sqrt(halton(i, 3)) * view.lens : 0
    aim(Math.cos(a) * r, Math.sin(a) * r, still ? halton(i, 5) - .5 : 0, still ? halton(i, 7) - .5 : 0)
    const la = halton(i, 11) * Math.PI * 2, lr = still ? Math.sqrt(halton(i, 13)) * .8 : 0, turn = turnOf(hand.at), k = hand.near
    const [lx, lz] = spot(turn, -(13 + 3 * k)), [tx, tz] = spot(turn, 1 + 8.4 * k)
    lamp.position.set(lx + Math.cos(la) * lr, 18 + 2 * k, lz + Math.sin(la) * lr)
    lamp.target.position.set(tx, 0, tz)
    const up = raised / LIFT
    lamp.angle = .86 - .5 * k - .035 * up
    lamp.intensity = 2.5 + 3.4 * k + 1.2 * up
    room.intensity = .66 - .12 * k - .14 * up
    fill.intensity = .82 - .26 * k - .1 * up
    const part = still ? 1 : Math.min(1, MOVING / Math.max(W, 1)), pw = Math.ceil(W * part), ph = Math.ceil(H * part)
    for (const t of [one, sum]) { t.viewport.set(0, 0, pw, ph); t.scissor.set(0, 0, pw, ph); t.scissorTest = part < 1 }
    add.uniforms.part!.value = out.uniforms.part!.value = part
    renderer.setRenderTarget(one)
    renderer.render(scene, camera)
    renderer.autoClear = false
    renderer.setRenderTarget(sum)
    if (!still || samples === 0) { renderer.setClearColor(0, 1); renderer.clear() }
    quad.material = add
    renderer.render(paper, ortho)
    samples = still ? samples + 1 : 0
    quad.material = out
    out.uniforms.k!.value = 1 / Math.max(1, samples)
    renderer.setRenderTarget(null)
    renderer.render(paper, ortho)
    renderer.autoClear = true
  }

  const pawns: Pawn[] = Array.from({ length: 24 * PLACES }, () => ({ kind: 0, next: 0, on: 0, to: 0, hop: 0, wait: 0, colour: COLOURS[0]!.clone() }))
  const places = pawns.map((_, i) => placeOf(Math.floor(i / PLACES), i % PLACES))
  const wanted: number[][] = Array.from({ length: 24 }, () => [])
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3()
  const onPiece = (h: number) => slice.up > 0 && (h - slice.from + 24) % 24 < RUN
  function pose() {
    raise()
    pawns.forEach((p, i) => {
      const [x, z] = places[i]!, base = onPiece(Math.floor(i / PLACES)) ? raised : 0, landing = p.to ? slow(p.on) : p.on
      const up = (p.to ? (1 - landing) * DROP : (1 - p.on) * .9) + Math.sin(Math.PI * p.hop) * .55
      const size = p.on <= 0 ? 0 : SIZE * (p.to ? Math.min(1, .5 + p.on * 2) : p.on)
      pieces.setMatrixAt(i, M.compose(P.set(x, base + up, z), Q.setFromAxisAngle(UP, i * 2.4), S.setScalar(size)))
      pieces.setColorAt(i, p.colour)
      under.setMatrixAt(i, M.compose(P.set(x, base + .006, z), Q.identity(), S.setScalar(p.on <= 0 ? 0 : Math.max(0, 1 - up / DROP))))
    })
    under.setMatrixAt(pawns.length, M.compose(P.set(0, .006, 0), Q.identity(), S.setScalar(2.5)))
    under.instanceMatrix.needsUpdate = pieces.instanceMatrix.needsUpdate = pieces.instanceColor!.needsUpdate = true
  }
  function settleHour(h: number, now = false) {
    for (let i = 0; i < PLACES; i++) {
      const p = pawns[h * PLACES + i]!, kind = wanted[h]![i]
      p.to = kind === undefined ? 0 : 1
      if (kind !== undefined) p.next = kind
      if (now) { p.on = p.to; p.hop = 0; p.wait = 0; p.kind = p.next; p.colour.copy(COLOURS[p.next]!); continue }
      p.wait = i * .018
      if (p.to && p.on === 0) { p.kind = p.next; p.colour.copy(COLOURS[p.next]!) } else if (p.to) p.hop = .001
    }
  }

  type Way = { kind: 'rest' } | { kind: 'turning' } | { kind: 'home'; from: number; to: number; near: number; then: number; t: number; seconds: number } | { kind: 'follow'; to: number; near: number }
  let way: Way = { kind: 'rest' }
  let passed = 0
  function move(dt: number): boolean {
    const before = hand.at
    if (way.kind === 'rest') return false
    if (way.kind === 'turning') { hand.at += PACE * dt; hand.near += (.62 - hand.near) * (1 - Math.exp(-dt * 4)) }
    if (way.kind === 'home') {
      way.t = Math.min(1, way.t + dt / way.seconds)
      const k = way.t < .5 ? 2 * way.t * way.t : 1 - Math.pow(-2 * way.t + 2, 2) / 2
      hand.at = way.from + (way.to - way.from) * k
      hand.near = way.near + (way.then - way.near) * Math.min(1, way.t * 1.6)
      if (way.t >= 1) way = { kind: 'rest' }
    } else if (way.kind === 'follow') {
      const k = 1 - Math.exp(-dt * 11)
      hand.at += (way.to - hand.at) * k
      hand.near += (way.near - hand.near) * k
      if (Math.abs(way.to - hand.at) < .004 && Math.abs(way.near - hand.near) < .004) { hand.at = way.to; hand.near = way.near; way = { kind: 'rest' } }
      passed = Math.floor(hand.at)
      return true
    }
    for (let h = Math.floor(before) + 1; h <= Math.floor(hand.at); h++) if (h > passed) { passed = h; settleHour(((h % 24) + 24) % 24) }
    return true
  }

  let raf = 0, last = 0
  function draw(now: number) {
    raf = 0
    const dt = Math.min(.05, last ? (now - last) / 1000 : .016)
    last = now
    let busy = move(dt)
    const goal = slice.next === slice.from ? slice.to : 0
    if (slice.up !== goal && !(goal && way.kind !== 'rest' && way.kind !== 'follow')) { slice.up = goal ? Math.min(1, slice.up + dt / LIFT_S) : Math.max(0, slice.up - dt / (LIFT_S * .5)); busy = true }
    else if (!slice.up && slice.next !== slice.from) { cutAt(slice.next); busy = true }
    for (const p of pawns) {
      if (p.wait > 0 && (p.on !== p.to || p.hop > 0)) { p.wait -= dt; busy = true; continue }
      if (p.on !== p.to) { p.on = p.to ? Math.min(1, p.on + dt / LAND_S) : Math.max(0, p.on - dt / LEAVE_S); busy = true }
      if (p.hop > 0) { p.hop += dt / HOP_S; if (p.hop > .5) p.kind = p.next; if (p.hop >= 1) p.hop = 0; busy = true }
      const c = COLOURS[p.kind]!
      if (Math.abs(p.colour.r - c.r) > .004) { p.colour.lerp(c, 1 - Math.exp(-dt * 14)); busy = true } else if (p.colour.r !== c.r) p.colour.copy(c)
    }
    const enough = light ? 24 : STILL
    if (busy) { pose(); sample(false) } else if (samples < enough) sample(true)
    if (busy || samples < enough) raf = requestAnimationFrame(draw)
    else last = 0
  }
  let seen = true
  const wake = () => { samples = 0; if (!raf && seen) raf = requestAnimationFrame(draw) }
  const nearest = (time: number) => time + 24 * Math.round((hand.at - time) / 24)
  pose()

  return {
    show(hours: readonly (readonly number[])[], now = false) {
      hours.forEach((h, i) => { wanted[i] = [...h] })
      if (now) { for (let h = 0; h < 24; h++) settleHour(h, true); pose() }
      wake()
    },
    turn() { way = { kind: 'turning' }; passed = Math.floor(hand.at); wake() },
    rest(time: number, near: number, now = false) {
      if (now) { hand.at = time; hand.near = near; way = { kind: 'rest' }; passed = Math.floor(time); return wake() }
      const gap = (((time - hand.at) % 24) + 24) % 24
      passed = Math.floor(hand.at)
      way = { kind: 'home', from: hand.at, to: hand.at + 24 + gap, near: hand.near, then: near, t: 0, seconds: 3.4 + gap / 12 }
      wake()
    },
    follow(time: number, near: number) { way = { kind: 'follow', to: nearest(time), near }; wake() },
    timeUnder(x: number, y: number): number | null {
      aim()
      const ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), camera)
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3())
      if (!hit) return null
      const r = Math.hypot(hit.x, hit.z)
      return r < 1.2 || r > RIM + .6 ? null : timeAt(hit.x, hit.z)
    },
    mark(from: number | null, lift = false, now = false) {
      mark.visible = from !== null
      slice.to = lift && from !== null ? 1 : 0
      if (from !== null) {
        mark.rotation.y = Math.PI / 2 - turnOf(from + 3)
        if (lift) slice.next = from
      }
      if (now) { cutAt(slice.next); slice.up = slice.to; pose() }
      wake()
    },
    watch(on: boolean) {
      seen = on
      if (on) { if (!raf) raf = requestAnimationFrame(draw) } else if (raf) { cancelAnimationFrame(raf); raf = 0; last = 0 }
    },
    frame(next: Framing) { view = next; wake() },
    resize(w: number, h: number, ratio: number) {
      renderer.setPixelRatio(1)
      W = Math.max(1, Math.round(w * ratio)); H = Math.max(1, Math.round(h * ratio))
      renderer.setSize(W, H, false)
      one.setSize(W, H); sum.setSize(W, H)
      wake()
    },
    settle(n: number, type = 'image/png') { cancelAnimationFrame(raf); raf = 0; samples = 0; for (let i = 0; i < n; i++) sample(true); return canvas.toDataURL(type) },
    photo(as: Framing, w: number, h: number, n = 64) {
      const now = [W, H] as const, was = view
      view = as
      this.resize(w, h, 1)
      const url = this.settle(n)
      view = was
      this.resize(now[0], now[1], 1)
      return url
    },
    dispose() {
      if (raf) cancelAnimationFrame(raf)
      canvas.removeEventListener('webglcontextlost', lost)
      scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose() } })
      ;[add, out].forEach((m) => m.dispose()); quad.geometry.dispose(); whole.dispose()
      ;[boardTex, frameTex, inlayTex, one, sum].forEach((t) => t.dispose())
      lamp.shadow.dispose(); pieces.dispose(); under.dispose(); renderer.dispose()
    },
  }
}
export type Dial = Awaited<ReturnType<typeof createDial>>
