import * as THREE from 'three'
import { bishopGeo, kingGeo, pawnGeo, queenGeo, rookGeo } from '@/components/landing/scroll/staunton'
import occlusion from '@/components/landing/scroll/data/occlusion.json'
import { knightGeo } from '@/components/landing/scroll/knight'
import { frameGeometry, mapGrain } from '@/components/landing/scroll/wood'
import type { Color } from '@/lib/supabase/types'

type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
export interface Box { x: number; y: number; width: number; height: number }
export type Glow = 'blunder' | 'mistake'

const FOV = 30
const COLORS: Record<Glow, number> = { blunder: 0xd4232c, mistake: 0xd97a22 }
const X = (square: string) => square.charCodeAt(0) - 97 - 3.5
const Z = (square: string) => 3.5 - (Number(square[1]) - 1)

interface Piece {
  type: Kind; white: boolean; mesh: THREE.Mesh; shade: THREE.Mesh
  to: string | null
  x: number; y: number; z: number; size: number
}
interface View { az: number; el: number; r: number; dx: number; dy: number }

export function piecesOf(fen: string): Array<{ type: Kind; white: boolean; square: string }> {
  return fen.split(' ')[0].split('/').flatMap((row, r) => {
    let f = 0
    return Array.from(row).flatMap(ch => {
      if (/\d/.test(ch)) { f += Number(ch); return [] }
      const type = ch.toLowerCase() as Kind
      return [{ type, white: ch !== type, square: 'abcdefgh'[f++] + (8 - r) }]
    })
  })
}

export function matchPieces(now: ReadonlyArray<{ type: Kind; white: boolean; square: string | null }>, next: ReadonlyArray<{ type: Kind; white: boolean; square: string }>): number[] {
  const used = new Set<number>()
  const out = next.map(n => {
    const i = now.findIndex((p, k) => !used.has(k) && p.square === n.square && p.type === n.type && p.white === n.white)
    if (i >= 0) used.add(i)
    return i
  })
  next.forEach((n, k) => {
    if (out[k] >= 0) return
    let near = -1, least = Infinity
    now.forEach((p, i) => {
      if (used.has(i) || !p.square || p.type !== n.type || p.white !== n.white) return
      const d = Math.hypot(X(p.square) - X(n.square), Z(p.square) - Z(n.square))
      if (d < least) { least = d; near = i }
    })
    if (near >= 0) { used.add(near); out[k] = near }
  })
  return out
}

async function wood(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  const t = new THREE.Texture(image)
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

function shadeTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,.95)')
  grad.addColorStop(.57, 'rgba(9,4,1,.88)')
  grad.addColorStop(.66, 'rgba(19,9,3,.4)')
  grad.addColorStop(.8, 'rgba(24,12,4,.12)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

export async function createTable(canvas: HTMLCanvasElement, { light = false, onLost }: { light?: boolean; onLost?: () => void } = {}) {
  const [boardTex, frameTex] = await Promise.all([wood('/landing/staunton-board.webp'), wood('/landing/staunton-frame.webp')])
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: light ? 'default' : 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, light ? 1.5 : 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = !light
  renderer.shadowMap.type = THREE.PCFShadowMap
  boardTex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  frameTex.anisotropy = 4
  const lost = (e: Event) => { e.preventDefault(); onLost?.() }
  canvas.addEventListener('webglcontextlost', lost)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1.5, 140)
  const lamp = new THREE.SpotLight(0xffd9b0, 3.5, 0, .58, .85, 0)
  lamp.castShadow = !light
  lamp.shadow.mapSize.set(2048, 2048)
  lamp.shadow.bias = -.00025
  lamp.shadow.normalBias = .013
  lamp.shadow.radius = 3
  lamp.shadow.camera.near = 6
  lamp.shadow.camera.far = 24
  const room = new THREE.HemisphereLight(0xfff0dc, 0x8a5c3c, .5)
  const rim = new THREE.DirectionalLight(0xe9dccb, .6)
  scene.add(lamp, lamp.target, room, rim)

  const board = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), light
    ? new THREE.MeshStandardMaterial({ map: boardTex, roughness: .5 })
    : new THREE.MeshPhysicalMaterial({ map: boardTex, roughness: .46, clearcoat: .4, clearcoatRoughness: .35 }))
  board.rotation.x = -Math.PI / 2
  board.receiveShadow = !light
  const frame = new THREE.Mesh(frameGeometry(), new THREE.MeshStandardMaterial({ map: frameTex, roughness: .43 }))
  frame.receiveShadow = !light
  scene.add(board, frame)

  function timber(color: number, roughness: number) {
    const mat = light ? new THREE.MeshStandardMaterial({ color, roughness, map: frameTex })
      : new THREE.MeshPhysicalMaterial({ color, roughness, map: frameTex, clearcoat: .28, clearcoatRoughness: .32 })
    mat.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float woodVisibility; varying float vVisibility;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vVisibility = woodVisibility;')
      shader.fragmentShader = 'varying float vVisibility; vec3 toWorld(vec3 d) { return normalize((vec4(d, 0.) * viewMatrix).xyz); }\n' + shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor += .3 * (.715 - sampledDiffuseColor.g);')
        .replace('#include <opaque_fragment>', `
          vec3 bounce = toWorld(reflect(-geometryViewDir, normal));
          vec2 strip = vec2(dot(bounce.xz, vec2(.55, .835)), bounce.y - .22);
          float warm = exp(-dot(strip * strip, vec2(33., 3.8))) * smoothstep(0., .6, bounce.x);
          float skylight = smoothstep(.38, .97, bounce.y) * (.7 + .3 * bounce.x);
          float edge = pow(1. - saturate(dot(geometryViewDir, normal)), 3.);
          outgoingLight += vec3(.24, .191, .146) * warm + vec3(.08, .078, .074) * skylight + vec3(.066, .058, .05) * edge;
          outgoingLight *= mix(vec3(.18, .12, .08), vec3(1.), pow(vVisibility, 1.25));
          #include <opaque_fragment>`)
    }
    return mat
  }
  const ivory = timber(0xffe9c2, .33), ebony = timber(0x3a2c26, .3)
  const cutDark = new THREE.MeshStandardMaterial({ color: 0x82512a, roughness: .37 })
  const cutDeep = new THREE.MeshStandardMaterial({ color: 0x160f0c, roughness: .46 })
  const breathe = () => new Promise(done => setTimeout(done, 0))
  await breathe()
  const knight = knightGeo()
  await breathe()
  const geos: Record<Kind, THREE.BufferGeometry> = { p: pawnGeo(), n: knight.body, b: bishopGeo(), r: rookGeo(), q: queenGeo(), k: kingGeo() }
  ;(Object.keys(geos) as Kind[]).forEach((type, i) => {
    mapGrain(geos[type], (i - 2.5) * .036)
    geos[type].setAttribute('woodVisibility', new THREE.BufferAttribute(Uint8Array.from(atob((occlusion as Record<string, string>)[type]), c => c.charCodeAt(0)), 1, true))
    geos[type].computeBoundingBox()
  })
  const shadeTex = shadeTexture()
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const over = { transparent: true, depthWrite: false, polygonOffset: true } as const
  const shadeMat = new THREE.MeshBasicMaterial({ ...over, map: shadeTex, opacity: .9, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })

  const pieces: Piece[] = []
  function bring(type: Kind, white: boolean, square: string): Piece {
    const mesh = new THREE.Mesh(geos[type], white ? ivory : ebony)
    mesh.castShadow = !light
    const n = pieces.length
    if (type === 'p') mesh.rotation.y = n * 2.4
    if (type === 'n') { mesh.rotation.y = white ? Math.PI / 2 : -Math.PI / 2; mesh.add(new THREE.Mesh(knight.eyes, white ? cutDark : cutDeep)) }
    if (type === 'b') mesh.rotation.y = white ? Math.PI - .15 : .15
    const shade = new THREE.Mesh(flat, shadeMat)
    scene.add(mesh, shade)
    const p: Piece = { type, white, mesh, shade, to: square, x: X(square), y: 0, z: Z(square), size: 0 }
    pieces.push(p)
    return p
  }

  const glows = new Map<string, { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; now: number; to: number }>()
  const last = [0, 1].map(() => {
    const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ ...over, color: 0xc9a55c, opacity: .34, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))
    m.position.y = .002
    m.visible = false
    scene.add(m)
    return m
  })

  let W = 1, H = 1
  let view: View = { az: 0, el: 40, r: 24, dx: 0, dy: 0 }
  let aim: View = { ...view }
  let rise: { from: View; to: View; at: number; ms: number; done: () => void } | null = null
  let quick = false
  let raf = 0, before = 0, first = true

  function set(v: View) {
    const el = v.el * Math.PI / 180, az = v.az * Math.PI / 180
    camera.position.set(Math.sin(az) * Math.cos(el) * v.r, Math.sin(el) * v.r, Math.cos(az) * Math.cos(el) * v.r)
    camera.lookAt(0, 0, 0)
    camera.setViewOffset(W, H, -v.dx, -v.dy, W, H)
    camera.updateProjectionMatrix()
    lamp.position.set(Math.sin(az - .9) * 8, 11.5, Math.cos(az - .9) * 8)
    rim.position.set(Math.sin(az + 2.4) * 8, 5, Math.cos(az + 2.4) * 8)
  }

  const CORNERS = [-4.35, 4.35].flatMap(x => [-4.35, 4.35].flatMap(z => [new THREE.Vector3(x, -.35, z), new THREE.Vector3(x * .9, 1.7, z * .9)]))
  function fit(az: number, el: number, box: Box): View {
    let near = 8, far = 90
    let b = { x0: 0, x1: 0, y0: 0, y1: 0 }
    const keep = view
    for (let i = 0; i < 18; i++) {
      const r = (near + far) / 2
      set({ az, el, r, dx: 0, dy: 0 })
      camera.updateMatrixWorld()
      const at = CORNERS.map(c => c.clone().project(camera))
      const xs = at.map(p => (p.x + 1) / 2 * W), ys = at.map(p => (1 - p.y) / 2 * H)
      b = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
      if (b.x1 - b.x0 > box.width || b.y1 - b.y0 > box.height) near = r; else far = r
    }
    set(keep)
    return { az, el, r: far, dx: box.x + box.width / 2 - (b.x0 + b.x1) / 2, dy: box.y + box.height / 2 - (b.y0 + b.y1) / 2 }
  }

  function draw(now: number) {
    raf = 0
    const dt = Math.min(.05, before ? (now - before) / 1000 : .016)
    before = now
    let busy = false
    const ease = (rate: number) => 1 - Math.exp(-dt * rate)
    const k = ease(quick ? 26 : 9), slow = ease(5)
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i]
      const size = p.to ? 1 : 0
      p.size += (size - p.size) * ease(p.to ? 11 : 16)
      let away = 0
      if (p.to) {
        const dx = X(p.to) - p.x, dz = Z(p.to) - p.z
        away = Math.hypot(dx, dz)
        p.x += dx * k
        p.z += dz * k
      }
      const lift = p.to ? Math.min(.55, away * .3) : 0
      p.y += (lift - p.y) * ease(quick ? 30 : 14)
      if (!p.to && p.size < .02) {
        scene.remove(p.mesh, p.shade)
        pieces.splice(i, 1)
        busy = true
        continue
      }
      if (away > .002 || Math.abs(size - p.size) > .004 || p.y > .004) busy = true
      else if (p.to) { p.x = X(p.to); p.z = Z(p.to); p.y = 0; p.size = 1 }
      p.mesh.position.set(p.x, p.y, p.z)
      p.mesh.scale.setScalar(Math.max(.001, p.size))
      p.shade.position.set(p.x, .004, p.z)
      p.shade.scale.setScalar(Math.max(.001, p.size * 1.16 * geos[p.type].boundingBox!.max.z / .35 * (1 - p.y * .5)))
    }
    glows.forEach((g, square) => {
      g.now += (g.to - g.now) * ease(8)
      if (Math.abs(g.to - g.now) > .004) busy = true
      g.mesh.material.opacity = g.now
      if (g.to === 0 && g.now < .01) { scene.remove(g.mesh); g.mesh.material.dispose(); glows.delete(square) }
    })
    if (rise) {
      const t = Math.min(1, (now - rise.at) / rise.ms)
      const e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      const mix = (key: keyof View) => rise!.from[key] + (rise!.to[key] - rise!.from[key]) * e
      view = { az: mix('az'), el: mix('el'), r: mix('r'), dx: mix('dx'), dy: mix('dy') }
      busy = true
      if (t === 1) { const { done, to } = rise; aim = view = { ...to }; rise = null; done() }
    } else {
      for (const key of Object.keys(view) as Array<keyof View>) {
        const d = aim[key] - view[key]
        if (Math.abs(d) > .004) { view[key] += d * slow; busy = true } else view[key] = aim[key]
      }
    }
    set(view)
    renderer.render(scene, camera)
    if (busy) raf = requestAnimationFrame(draw)
    else before = 0
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(draw) }

  return {
    place(fen: string, { move, fast = false }: { move?: [string, string] | null; fast?: boolean } = {}) {
      quick = fast
      const next = piecesOf(fen)
      const now = pieces.map(p => ({ type: p.type, white: p.white, square: p.to }))
      const how = matchPieces(now, next)
      const kept = new Set(how.filter(i => i >= 0).map(i => pieces[i]))
      const old = pieces.slice()
      old.forEach(p => { if (!kept.has(p)) p.to = null })
      next.forEach((n, i) => {
        if (how[i] >= 0) old[how[i]].to = n.square
        else { const p = bring(n.type, n.white, n.square); if (first) p.size = 1 }
      })
      first = false
      last.forEach((m, i) => {
        m.visible = !!move && !glows.get(move[1])?.to
        if (move) m.position.set(X(move[i]), .002, Z(move[i]))
      })
      wake()
    },
    light(square: string, kind: Glow, k = .85) {
      glows.forEach(g => { if (g.to > .3) g.to = .3 })
      let g = glows.get(square)
      if (!g) {
        g = { mesh: new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ ...over, color: COLORS[kind], opacity: 0, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), now: 0, to: k }
        g.mesh.position.set(X(square), .003, Z(square))
        scene.add(g.mesh)
        glows.set(square, g)
      }
      g.mesh.material.color.setHex(COLORS[kind])
      g.to = k
      wake()
    },
    dark() { glows.forEach(g => { g.to = 0 }); wake() },
    look(side: Color, box: Box, { turn = -22, height = 42, now = false }: { turn?: number; height?: number; now?: boolean } = {}) {
      rise = null
      aim = fit((side === 'white' ? 0 : 180) + turn, height, box)
      if (now) view = { ...aim }
      wake()
    },
    land(side: Color, box: Box, ms = 1000): Promise<void> {
      quick = false
      const r = 8 * H / box.height / (2 * Math.tan(FOV * Math.PI / 360))
      const to: View = { az: side === 'white' ? 0 : 180, el: 89.99, r, dx: box.x + box.width / 2 - W / 2, dy: box.y + box.height / 2 - H / 2 }
      return new Promise(done => { rise = { from: { ...view }, to, at: performance.now(), ms, done }; wake() })
    },
    resize(w: number, h: number) {
      W = Math.max(1, w); H = Math.max(1, h)
      renderer.setSize(W, H, false)
      camera.aspect = W / H
      camera.fov = FOV
      wake()
    },
    dispose() {
      if (raf) cancelAnimationFrame(raf)
      rise?.done()
      canvas.removeEventListener('webglcontextlost', lost)
      const mats = new Set<THREE.Material>(), gs = new Set<THREE.BufferGeometry>()
      scene.traverse(o => { if (o instanceof THREE.Mesh) { gs.add(o.geometry); ([] as THREE.Material[]).concat(o.material).forEach(m => mats.add(m)) } })
      ;[ivory, ebony, cutDark, cutDeep, shadeMat].forEach(m => mats.add(m))
      Object.values(geos).forEach(g => gs.add(g))
      mats.forEach(m => m.dispose())
      gs.forEach(g => g.dispose())
      lamp.shadow.dispose()
      ;[boardTex, frameTex, shadeTex].forEach(t => t.dispose())
      renderer.dispose()
    },
  }
}
export type Table = Awaited<ReturnType<typeof createTable>>
