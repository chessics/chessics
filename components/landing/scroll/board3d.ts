import * as THREE from 'three'
import { bishopGeo, kingGeo, pawnGeo, queenGeo, rookGeo } from './staunton'
import occlusion from './data/occlusion.json'
import { knightGeo } from './knight'
import { frameGeometry, mapGrain } from './wood'

export interface ProofPiece {
  type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
  color: 'w' | 'b'
  squares: Array<string | null>
}

export interface SceneTarget {
  cam: number
  ply: number
  played: number
  ring: number
  spot: number
  fork: number
  focus: number
}

export interface MarkSpec {
  played: [string, string]
  ring: string
  spotA: string[]
  spotB: string[]
  forks: Array<[string, string]>
}

export interface SceneOptions {
  light?: boolean
  signal?: AbortSignal
  onLost?: () => void
  onSlow?: () => void
}

const SQ = 1
const fileX = (f: number) => (f - 3.5) * SQ
const rankZ = (r: number) => (3.5 - r) * SQ
function squareXZ(s: string): [number, number] {
  return [fileX(s.charCodeAt(0) - 97), rankZ(Number(s[1]) - 1)]
}

const RED = '#d6344f'
const BRASS = '#c9a55c'

function shadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,.96)')
  grad.addColorStop(.57, 'rgba(9,4,1,.91)')
  grad.addColorStop(.64, 'rgba(19,9,3,.44)')
  grad.addColorStop(.78, 'rgba(24,12,4,.13)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

function arrowGeometry(a: [number, number], b: [number, number], t: number, width = 0.2, head = 0.46): THREE.BufferGeometry {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const full = Math.hypot(dx, dz) - 0.16
  const shaftFull = Math.max(0.0001, full - head)
  const ts = Math.min(1, t / 0.72)
  const th = Math.max(0, Math.min(1, (t - 0.72) / 0.28))
  const shaft = Math.max(0.0001, shaftFull * ts)
  const hw = width / 2
  const s = new THREE.Shape()
  s.moveTo(0, -hw)
  s.lineTo(shaft, -hw)
  if (th > 0) {
    const headW = width * 2.4 * th
    s.lineTo(shaft, -Math.max(hw, headW / 2))
    s.lineTo(shaft + head * th, 0)
    s.lineTo(shaft, Math.max(hw, headW / 2))
  } else {
    s.lineTo(shaft + hw * 0.6, 0)
  }
  s.lineTo(shaft, hw)
  s.lineTo(0, hw)
  const g = new THREE.ShapeGeometry(s)
  g.rotateX(Math.PI / 2)
  g.rotateY(-Math.atan2(dz, dx))
  g.translate(a[0], 0, a[1])
  return g
}

function kingHighlight() {
  const plane = new THREE.PlaneGeometry(1, 1, 24, 24)
  const pos = plane.getAttribute('position')
  const colors = new Float32Array(pos.count * 4).fill(1)
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i))
    colors[i * 4 + 3] = 1 - THREE.MathUtils.smoothstep(r, .36, .64)
  }
  plane.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  return plane.rotateX(-Math.PI / 2)
}

interface Shot { r: number; el: number; az: number; tx: number; tz: number; ty?: number }

const SHOTS: Shot[] = [
  { r: 34, el: 8, az: 90, tx: 0, tz: -2.3, ty: -1.1 },
  { r: 22.3, el: 36, az: 149, tx: .06, tz: -.51 },
  { r: 15, el: 51, az: 204, tx: 1.1, tz: -1.88 },
  { r: 13, el: 62, az: 176, tx: 0.5, tz: -1.0 },
  { r: 12.5, el: 60, az: 182, tx: -0.5, tz: -1.15 },
]

function shotAt(c: number): Shot {
  const i = Math.max(0, Math.min(SHOTS.length - 2, Math.floor(c)))
  const t = Math.max(0, Math.min(1, c - i))
  const e = t * t * (3 - 2 * t)
  const a = SHOTS[i]
  const b = SHOTS[i + 1]
  const l = (x: number, y: number) => x + (y - x) * e
  return { r: l(a.r, b.r), el: l(a.el, b.el), az: l(a.az, b.az), tx: l(a.tx, b.tx), tz: l(a.tz, b.tz), ty: l(a.ty ?? 0, b.ty ?? 0) }
}

export function materialKind(m: THREE.Material): string {
  const t = m as THREE.Material & { map?: THREE.Texture | null; clearcoat?: number; sheen?: number }
  return [m.type, !!t.map, m.transparent, m.toneMapped, m.side, !!t.clearcoat, !!t.sheen, m.customProgramCacheKey()].join('|')
}

async function woodTexture(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  const texture = new THREE.Texture(image)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

export async function createBoardScene(canvas: HTMLCanvasElement, pieces: ProofPiece[], marks: MarkSpec, opts: SceneOptions = {}) {
  let light = !!opts.light
  const [boardTex, frameTex] = await Promise.all([
    woodTexture('/landing/staunton-board.webp'),
    woodTexture('/landing/staunton-frame.webp'),
  ])
  const cancelled = () => new DOMException('Board scene cancelled', 'AbortError')
  if (opts.signal?.aborted) throw cancelled()
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: light ? 'default' : 'high-performance' })
  let dprCap = light ? 1.5 : 2
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.shadowMap.enabled = !light
  renderer.shadowMap.type = THREE.PCFShadowMap
  const maxAniso = renderer.capabilities.getMaxAnisotropy()

  const onLost = (e: Event) => {
    e.preventDefault()
    opts.onLost?.()
  }
  canvas.addEventListener('webglcontextlost', onLost)

  async function yieldToPage() {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0))
    if (opts.signal?.aborted) {
      canvas.removeEventListener('webglcontextlost', onLost)
      renderer.dispose()
      throw cancelled()
    }
  }
  await yieldToPage()

  const scene = new THREE.Scene()
  const fog = new THREE.Fog(0x0d0b09, 26, 60)
  scene.fog = fog
  const camera = new THREE.PerspectiveCamera(30, 1, 1.5, 120)

  const LAMP_ANGLE = 0.71
  const lamp = new THREE.SpotLight(0xffdfc0, 2.65, 0, LAMP_ANGLE, 0.75, 0)
  lamp.position.set(-5, 13, -3)
  lamp.target.position.set(0, 0, 0)
  lamp.castShadow = !light
  lamp.shadow.mapSize.set(2048, 2048)
  lamp.shadow.bias = -0.00025
  lamp.shadow.normalBias = 0.013
  lamp.shadow.radius = 2.7
  lamp.shadow.camera.near = 7
  lamp.shadow.camera.far = 22
  scene.add(lamp, lamp.target)
  const room = new THREE.HemisphereLight(0xfff0dc, 0xc1926e, 0.62)
  scene.add(room)
  const rim = new THREE.DirectionalLight(0xe0e9ff, 0.95)
  rim.position.set(6, 5, 8)
  scene.add(rim)

  const table = new THREE.Mesh(
    new THREE.CircleGeometry(60, 64),
    new THREE.MeshStandardMaterial({ color: 0x130f0b, roughness: 0.92, metalness: 0 })
  )
  table.rotation.x = -Math.PI / 2
  table.position.y = -0.36
  table.receiveShadow = !light
  scene.add(table)

  boardTex.anisotropy = maxAniso
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    light
      ? new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.5 })
      : new THREE.MeshPhysicalMaterial({ map: boardTex, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 })
  )
  board.rotation.x = -Math.PI / 2
  board.receiveShadow = !light
  scene.add(board)

  frameTex.anisotropy = Math.min(4, maxAniso)
  const frameMat = light
    ? new THREE.MeshStandardMaterial({ map: frameTex, roughness: 0.45 })
    : new THREE.MeshPhysicalMaterial({ map: frameTex, roughness: 0.42, clearcoat: 0.34, clearcoatRoughness: 0.37 })
  const frame = new THREE.Mesh(frameGeometry(), frameMat)
  frame.castShadow = !light
  frame.receiveShadow = !light
  scene.add(frame)

  const tintMat = new THREE.MeshBasicMaterial({ color: BRASS, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const tintGeo = new THREE.PlaneGeometry(1, 1)
  tintGeo.rotateX(-Math.PI / 2)
  const tints = [new THREE.Mesh(tintGeo, tintMat), new THREE.Mesh(tintGeo, tintMat)]
  tints.forEach((t) => { t.position.y = 0.01; scene.add(t) })

  const reflections = { value: 1 }
  function timber(color: number, roughness: number) {
    const params = { color, roughness, map: frameTex }
    const mat = light ? new THREE.MeshStandardMaterial(params)
      : new THREE.MeshPhysicalMaterial({ ...params, clearcoat: .24, clearcoatRoughness: .34 })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.roomReflection = reflections
      shader.vertexShader = 'attribute float woodVisibility; varying float vVisibility;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n vVisibility = woodVisibility;'
      )
      shader.fragmentShader = 'varying float vVisibility; uniform float roomReflection;\n' + shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor += .3 * (.715 - sampledDiffuseColor.g);`
      ).replace(
        '#include <opaque_fragment>',
        `
        vec3 bounce = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, normal), viewMatrix);
        vec2 strip = vec2(dot(bounce.xz, vec2(0.55, 0.835)), bounce.y - 0.22);
        vec2 windowLight = vec2(dot(bounce.xz, vec2(-0.32, 0.947)), bounce.y - 0.44);
        float warm = exp(-dot(strip * strip, vec2(33., 3.8))) * smoothstep(0., 0.6, bounce.x);
        float cool = exp(-dot(windowLight * windowLight, vec2(21., 3.))) * smoothstep(0., 0.6, -bounce.x);
        float skylight = smoothstep(.38, .97, bounce.y) * (.7 + .3 * bounce.x);
        float edge = pow(1. - saturate(dot(geometryViewDir, normal)), 3.);
        outgoingLight += roomReflection * (vec3(.24, .191, .146) * warm + vec3(.1, .107, .12) * cool
          + vec3(.116, .124, .14) * skylight + vec3(.066, .058, .05) * edge);
        outgoingLight *= mix(vec3(.18, .12, .08), vec3(1.), pow(vVisibility, 1.25));
        #include <opaque_fragment>
        `
      )
    }
    return mat
  }
  const ivory = timber(0xffda9c, .315)
  const ebony = timber(0x40302a, .33)
  const cutDark = new THREE.MeshStandardMaterial({ color: 0x82512a, roughness: .37 })
  const cutDeep = new THREE.MeshStandardMaterial({ color: 0x160f0c, roughness: .46 })
  const shadowTex = shadowTexture()
  const blobMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  const blobGeo = new THREE.PlaneGeometry(1.16, 1.16)
  blobGeo.rotateX(-Math.PI / 2)

  await yieldToPage()
  const knight = knightGeo()
  await yieldToPage()
  const geos: Record<ProofPiece['type'], THREE.BufferGeometry> = {
    p: pawnGeo(), n: knight.body, b: bishopGeo(), r: rookGeo(), q: queenGeo(), k: kingGeo(),
  }
  await yieldToPage()
  const types = Object.keys(geos) as ProofPiece['type'][]
  types.forEach((type, i) => {
    const geometry = geos[type]
    mapGrain(geometry, (i - 2.5) * .036)
    const visibility = Uint8Array.from(atob(occlusion[type]), c => c.charCodeAt(0))
    geometry.setAttribute('woodVisibility', new THREE.BufferAttribute(visibility, 1, true))
    geometry.computeBoundingBox()
  })
  const meshes = pieces.map((p, index) => {
    const m = new THREE.Mesh(geos[p.type], p.color === 'w' ? ivory : ebony)
    m.castShadow = !light
    if (p.type === 'p') m.rotation.y = index * 2.4
    if (p.type === 'n') {
      m.rotation.y = p.color === 'w' ? Math.PI / 2 : -Math.PI / 2
      m.add(new THREE.Mesh(knight.eyes, p.color === 'w' ? cutDark : cutDeep))
    }
    if (p.type === 'b') {
      m.rotation.y = p.color === 'w' ? Math.PI - .15 : .15
    }
    const blob = new THREE.Mesh(blobGeo, blobMat.clone())
    const footprint = m.geometry.boundingBox!.max.z / .35
    scene.add(m, blob)
    return { m, blob, footprint }
  })

  const playedMat = new THREE.MeshBasicMaterial({ color: RED, toneMapped: false, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 })
  const playedMesh = new THREE.Mesh(new THREE.BufferGeometry(), playedMat)
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xc4383e, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
  })
  const glow = new THREE.Mesh(kingHighlight(), glowMat)
  const [gx, gz] = squareXZ(marks.ring)
  glow.position.set(gx, .005, gz)
  playedMesh.position.y = 0.03
  playedMesh.renderOrder = 2
  scene.add(playedMesh, glow)
  const forkMeshes = marks.forks.map(() => {
    const f = new THREE.Mesh(new THREE.BufferGeometry(), playedMat)
    f.position.y = 0.03
    f.renderOrder = 2
    scene.add(f)
    return { f }
  })
  const pA = squareXZ(marks.played[0])
  const pB = squareXZ(marks.played[1])
  const pool = (sqs: string[]) => {
    const pts = sqs.map(squareXZ)
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length
    const cz = pts.reduce((a, p) => a + p[1], 0) / pts.length
    const r = Math.max(...pts.map((p) => Math.hypot(p[0] - cx, p[1] - cz))) + 0.95
    return { cx, cz, r }
  }
  const poolA = pool(marks.spotA)
  const poolB = pool(marks.spotB)

  const cur: SceneTarget = { cam: 0, ply: 0, played: 0, ring: 0, spot: 0, fork: 0, focus: 0 }
  let target: SceneTarget = { ...cur }
  const drawn = { played: -1, fork: -1 }
  let raf = 0
  let running = false
  let visible = true
  let last = 0
  let width = 1
  let height = 1
  const lastPly = pieces[0].squares.length - 1
  const times: number[] = []
  let phase = light ? 1 : 0
  let settle = false
  let settleTimer = 0

  function placePieces(ply: number) {
    const f = Math.max(0, Math.min(lastPly, ply))
    const i0 = Math.min(lastPly - 1, Math.floor(f))
    const raw = f - i0
    const t = Math.max(0, Math.min(1, (raw - 0.12) / 0.76))
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    let tintFrom: string | null = null
    let tintTo: string | null = null
    pieces.forEach((p, i) => {
      const { m, blob, footprint } = meshes[i]
      const a = p.squares[i0]
      const b = p.squares[i0 + 1]
      if (!a && !b) { m.visible = blob.visible = false; return }
      m.visible = blob.visible = true
      let x: number, z: number, y = 0, s = 1
      if (a && b && a !== b) {
        const [ax, az] = squareXZ(a)
        const [bx, bz] = squareXZ(b)
        x = ax + (bx - ax) * e
        z = az + (bz - az) * e
        const hop = p.type === 'n' ? 0.55 : 0.14 + Math.hypot(bx - ax, bz - az) * 0.025
        y = Math.sin(Math.PI * e) * hop
        if (e > 0.02) { tintFrom = a; tintTo = b }
      } else if (a && !b) {
        ;[x, z] = squareXZ(a)
        const k = Math.max(0, Math.min(1, (e - 0.6) / 0.3))
        s = 1 - k
        y = -0.2 * k
        if (s <= 0.001) { m.visible = blob.visible = false; return }
      } else if (!a && b) {
        ;[x, z] = squareXZ(b)
        const k = Math.max(0, Math.min(1, (0.4 - e) / 0.3))
        s = k
        if (s <= 0.001) { m.visible = blob.visible = false; return }
      } else {
        ;[x, z] = squareXZ(a as string)
      }
      m.position.set(x, y, z)
      m.scale.setScalar(s)
      blob.position.set(x, .003, z)
      blob.scale.setScalar(Math.max(0.001, s * footprint * (1 - y * 0.6)))
      ;(blob.material as THREE.MeshBasicMaterial).opacity = (light ? 1 : .94) * s * (1 - Math.min(0.8, y))
    })
    if (!tintFrom && i0 >= 0) {
      const restPly = raw < 0.12 ? i0 : i0 + 1
      if (restPly > 0) {
        const prev = restPly - 1
        for (const p of pieces) {
          if (p.squares[prev] && p.squares[restPly] && p.squares[prev] !== p.squares[restPly]) {
            tintFrom = p.squares[prev]
            tintTo = p.squares[restPly]
            break
          }
        }
      }
    }
    if (tintFrom && tintTo) {
      const [fx, fz] = squareXZ(tintFrom)
      const [tx, tz] = squareXZ(tintTo)
      tints[0].position.set(fx, 0.01, fz)
      tints[1].position.set(tx, 0.01, tz)
      tintMat.opacity = 0.42 * Math.max(0, 1 - cur.spot * 1.6) * (1 - cur.ring)
    } else tintMat.opacity = 0
  }

  function placeCamera(c: number) {
    const aspect = width / height
    const stacked = width <= 760 || aspect <= 1
    const s = shotAt(stacked ? Math.max(1, c) : c)
    const wideFit = stacked ? Math.max(1, .87 / aspect) : Math.max(1, 1.67 / aspect)
    const closeFit = stacked ? Math.max(1, .65 / aspect) : Math.max(1, 1.49 / aspect)
    const r = s.r * THREE.MathUtils.lerp(wideFit, closeFit, THREE.MathUtils.smoothstep(c, 1, 2))
    fog.near = Math.max(26, r + 6.5)
    fog.far = fog.near + 34
    const el = (s.el * Math.PI) / 180
    const az = (s.az * Math.PI) / 180
    const ty = s.ty ?? 0
    camera.position.set(s.tx + Math.sin(az) * Math.cos(el) * r, ty + Math.sin(el) * r, s.tz + Math.cos(az) * Math.cos(el) * r)
    camera.up.set(0, 1, 0)
    camera.lookAt(s.tx, ty, s.tz)
  }

  function updateMarks() {
    const q = (v: number) => Math.round(v * 200) / 200
    const pt = q(cur.played)
    if (pt !== drawn.played) {
      playedMesh.geometry.dispose()
      playedMesh.geometry = pt > 0.005 ? arrowGeometry(pA, pB, pt) : new THREE.BufferGeometry()
      drawn.played = pt
    }
    const ft = q(cur.fork)
    if (ft !== drawn.fork) {
      marks.forks.forEach(([from, to], i) => {
        const { f } = forkMeshes[i]
        f.geometry.dispose()
        f.geometry = ft > 0.005 ? arrowGeometry(squareXZ(from), squareXZ(to), ft) : new THREE.BufferGeometry()
      })
      drawn.fork = ft
    }
    glow.visible = cur.ring > .001
    glowMat.opacity = .34 * cur.ring
  }

  function render() {
    const sp = cur.spot
    const fo = cur.focus
    const cx = poolA.cx + (poolB.cx - poolA.cx) * fo
    const cz = poolA.cz + (poolB.cz - poolA.cz) * fo
    const pr = poolA.r + (poolB.r - poolA.r) * fo
    const H = 13
    const narrow = Math.atan(pr / H) * 1.5
    lamp.angle = LAMP_ANGLE - (LAMP_ANGLE - narrow) * sp
    lamp.penumbra = 0.75 + 0.2 * sp
    lamp.intensity = 2.65 + 4.6 * sp
    lamp.target.position.set(cx * sp, 0, cz * sp)
    lamp.position.set(-5 + (cx + 5) * sp, H, -3 + (cz + 3) * sp)
    room.intensity = 0.62 * (1 - 0.91 * sp)
    rim.intensity = 0.95 * (1 - 0.91 * sp)
    reflections.value = 1 - 0.87 * sp
    placeCamera(cur.cam)
    placePieces(cur.ply)
    updateMarks()
    renderer.render(scene, camera)
  }

  function stepDown() {
    light = true
    dprCap = 1
    renderer.setPixelRatio(1)
    renderer.setSize(width, height, false)
    renderer.shadowMap.enabled = false
    lamp.castShadow = false
    frame.castShadow = false
    meshes.forEach(({ m }) => { m.castShadow = false })
  }

  function tick(now: number) {
    raf = 0
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 0.016)
    if (phase < 2 && last) {
      times.push(now - last)
      if (times.length >= 24) {
        const sorted = [...times].sort((a, b) => a - b)
        const median = sorted[Math.floor(sorted.length / 2)]
        times.length = 0
        if (phase === 0 && median > 30) { stepDown(); phase = 1 }
        else if (phase === 1 && median > 45) {
          phase = 2
          settle = true
          opts.onSlow?.()
          Object.assign(cur, target)
          render()
          running = false
          last = 0
          return
        } else phase = 2
      }
    }
    last = now
    const k = 1 - Math.exp(-dt * 7.5)
    let moving = false
    for (const key of Object.keys(cur) as Array<keyof SceneTarget>) {
      const d = target[key] - cur[key]
      if (Math.abs(d) > 0.0005) { cur[key] += d * k; moving = true }
      else cur[key] = target[key]
    }
    render()
    if (moving && visible) raf = requestAnimationFrame(tick)
    else { running = false; last = 0 }
  }

  function kick() {
    if (!visible || running) return
    running = true
    raf = requestAnimationFrame(tick)
  }

  async function prewarm() {
    const keep = { ...cur }
    Object.assign(cur, { played: 1, ring: 1, fork: 1, spot: 1 })
    updateMarks()
    try {
      const r = renderer as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Scene, c: THREE.Camera) => Promise<unknown> }
      if (r.compileAsync) await r.compileAsync(scene, camera)
      else renderer.compile(scene, camera)
    } catch {  }
    for (const t of [boardTex, frameTex, shadowTex]) {
      await yieldToPage()
      renderer.initTexture(t)
    }
    const all: THREE.Mesh[] = []
    scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) all.push(o as THREE.Mesh) })
    const saved = all.map((m) => [m.visible, m.frustumCulled] as const)
    const kinds = new Map<string, THREE.Mesh[]>([['', []]])
    for (const m of all) {
      for (const mat of ([] as THREE.Material[]).concat(m.material)) {
        const k = materialKind(mat)
        kinds.set(k, [...(kinds.get(k) ?? []), m])
      }
    }
    for (const group of Array.from(kinds.values())) {
      await yieldToPage()
      for (const m of all) { m.visible = false; m.frustumCulled = false }
      for (const m of group) for (let o: THREE.Object3D | null = m; o; o = o.parent) o.visible = true
      renderer.render(scene, camera)
    }
    all.forEach((m, i) => { m.visible = saved[i][0]; m.frustumCulled = saved[i][1] })
    Object.assign(cur, keep)
    updateMarks()
    await yieldToPage()
  }

  return {
    prewarm,
    set(next: Partial<SceneTarget>, immediate = false) {
      target = { ...target, ...next }
      if (immediate) { Object.assign(cur, target); render() }
      if (settle) {
        window.clearTimeout(settleTimer)
        settleTimer = window.setTimeout(() => { Object.assign(cur, target); if (visible) render() }, 140)
        return
      }
      kick()
    },
    resize(w: number, h: number) {
      width = Math.max(1, w)
      height = Math.max(1, h)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      const stacked = width <= 760 || width <= height
      camera.fov = stacked ? 38 : 30
      if (stacked) camera.setViewOffset(width, height, width * .004, -height * .04, width, height)
      else camera.setViewOffset(width, height, -width * .165, -height * .045, width, height)
      camera.updateProjectionMatrix()
      kick()
    },
    setVisible(v: boolean) {
      visible = v
      if (v && settle) { Object.assign(cur, target); render() }
      else if (v) kick()
      else if (raf) { cancelAnimationFrame(raf); raf = 0; running = false; last = 0 }
    },
    dispose() {
      if (raf) cancelAnimationFrame(raf)
      window.clearTimeout(settleTimer)
      canvas.removeEventListener('webglcontextlost', onLost)
      const materials = new Set<THREE.Material>()
      const geometries = new Set<THREE.BufferGeometry>()
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        geometries.add(o.geometry)
        for (const mat of ([] as THREE.Material[]).concat(o.material)) materials.add(mat)
      })
      materials.forEach((m) => m.dispose())
      geometries.forEach((g) => g.dispose())
      lamp.shadow.dispose()
      ;[boardTex, frameTex, shadowTex].forEach((t) => t.dispose())
      renderer.dispose()
    },
  }
}

export type BoardScene = Awaited<ReturnType<typeof createBoardScene>>
