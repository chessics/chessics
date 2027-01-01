import * as THREE from 'three'
import { kingGeo } from '@/components/landing/scroll/staunton'
import occlusion from '@/components/landing/scroll/data/occlusion.json'
import { mapGrain } from '@/components/landing/scroll/wood'
import { lie, placeOf, squareAt, TILE, type Framing, type Game } from './games'

const SIDE = 10, FLOOR = SIDE * TILE, STILL = 72
const FALL_S = 1.05, RISE_S = .5
const MOVING = 1400, LEAST = 800
const INK = [13, 11, 9]

function halton(i: number, b: number) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r }

async function wood(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  const t = new THREE.Texture(image)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.needsUpdate = true
  return t
}

export async function createField(canvas: HTMLCanvasElement, { light = false, onLost }: { light?: boolean; onLost?: () => void } = {}) {
  const [boardTex, frameTex] = await Promise.all([wood('/landing/staunton-board.webp'), wood('/landing/staunton-frame.webp')])
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: light ? 'default' : 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  boardTex.anisotropy = frameTex.anisotropy = 8
  boardTex.repeat.set(SIDE / 8, SIDE / 8)
  const lost = (e: Event) => { e.preventDefault(); onLost?.() }
  canvas.addEventListener('webglcontextlost', lost)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0)
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 120)
  const lamp = new THREE.SpotLight(0xffd9b0, 4.9, 0, .62, .9, 0)
  lamp.castShadow = true
  lamp.shadow.mapSize.setScalar(light ? 2048 : 4096)
  lamp.shadow.bias = -.0002
  lamp.shadow.normalBias = .012
  lamp.shadow.camera.near = 8
  lamp.shadow.camera.far = 44
  const room = new THREE.HemisphereLight(0xfff0dc, 0x8a5c3c, .1)
  const rim = new THREE.DirectionalLight(0xe9dccb, .28)
  rim.position.set(2, 7, -12)
  lamp.target.position.set(0, 0, 0)
  scene.add(lamp, lamp.target, room, rim)

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR, FLOOR).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: boardTex, roughness: .5, clearcoat: .2, clearcoatRoughness: .4 }))
  floor.receiveShadow = true
  const edge = new THREE.Mesh(new THREE.BoxGeometry(FLOOR + .7, .5, FLOOR + .7), new THREE.MeshStandardMaterial({ map: frameTex, color: 0x9a7a62, roughness: .5 }))
  edge.position.y = -.262
  edge.receiveShadow = true
  scene.add(floor, edge)

  const geo = kingGeo()
  mapGrain(geo, .09)
  geo.setAttribute('woodVisibility', new THREE.BufferAttribute(Uint8Array.from(atob((occlusion as Record<string, string>).k), (c) => c.charCodeAt(0)), 1, true))
  geo.computeBoundingBox()
  const { foot, rest } = lie(geo.getAttribute('position').array as Float32Array, geo.boundingBox!.max.z, geo.boundingBox!.max.y)
  const ivory = new THREE.MeshPhysicalMaterial({ color: 0xffe9c2, roughness: .34, map: frameTex, clearcoat: .28, clearcoatRoughness: .32 })
  ivory.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float woodVisibility; varying float vVisibility;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vVisibility = woodVisibility;')
    shader.fragmentShader = 'varying float vVisibility; vec3 toWorld(vec3 d) { return normalize((vec4(d, 0.) * viewMatrix).xyz); }\n' + shader.fragmentShader
      .replace('#include <opaque_fragment>', `
        vec3 bounce = toWorld(reflect(-geometryViewDir, normal));
        vec2 strip = vec2(dot(bounce.xz, vec2(.55, .835)), bounce.y - .22);
        float warm = exp(-dot(strip * strip, vec2(33., 3.8))) * smoothstep(0., .6, bounce.x);
        float sky = smoothstep(.38, .97, bounce.y) * (.7 + .3 * bounce.x);
        outgoingLight += vec3(.2, .16, .122) * warm + vec3(.07, .068, .064) * sky;
        outgoingLight *= mix(vec3(.18, .12, .08), vec3(1.), pow(max(vVisibility, 0.), 1.25));
        #include <opaque_fragment>`)
  }
  const kings = new THREE.InstancedMesh(geo, ivory, SIDE * SIDE)
  kings.castShadow = kings.receiveShadow = true
  kings.frustumCulled = false
  scene.add(kings)
  const tile = new THREE.PlaneGeometry(TILE, TILE).rotateX(-Math.PI / 2)
  const reds = Array.from({ length: SIDE * SIDE }, (_, i) => {
    const m = new THREE.Mesh(tile, new THREE.MeshStandardMaterial({ color: (i + Math.floor(i / SIDE)) % 2 ? 0xa8141f : 0x8a0f19, roughness: .5, transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
    const [x, z] = placeOf(i)
    m.position.set(x, .003, z)
    m.receiveShadow = true
    m.visible = false
    scene.add(m)
    return m
  })

  let W = 1, H = 1
  const type = THREE.HalfFloatType
  const one = new THREE.WebGLRenderTarget(1, 1, { type, samples: light ? 2 : 4 })
  const sum = new THREE.WebGLRenderTarget(1, 1, { type: renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('EXT_float_blend') ? THREE.FloatType : type, depthBuffer: false })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  flat.add(quad)
  const near = 'vec2 near(sampler2D t, vec2 v, float part) { return min(v * part, vec2(part) - .5 / vec2(textureSize(t, 0))); }\n'
  const vert = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }'
  const add = new THREE.ShaderMaterial({ uniforms: { t: { value: one.texture }, part: { value: 1 } }, vertexShader: vert, fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform float part; ' + near + 'void main(){ gl_FragColor = vec4(min(texture2D(t, near(t, v, part)).rgb, vec3(3.)), 1.); }', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, depthTest: false, depthWrite: false })
  const out = new THREE.ShaderMaterial({ uniforms: { t: { value: sum.texture }, k: { value: 1 }, part: { value: 1 } }, vertexShader: vert, depthTest: false, fragmentShader: `varying vec2 v; uniform sampler2D t; uniform float k; uniform float part; ${near}
    vec3 fit(vec3 x){ vec3 a = x * (x + .0245786) - .000090537; vec3 b = x * (.983729 * x + .4329510) + .238081; return a / b; }
    void main(){ vec3 c = texture2D(t, near(t, v, part)).rgb * k * 1.1 / .6;
      c = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777) * c; c = fit(c);
      c = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * c;
      c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
      vec3 ink = vec3(${INK.map((n) => (n / 255).toFixed(5)).join(', ')});
      float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
      gl_FragColor = vec4(ink + c * (1. - ink) + grain / 255., 1.); }` })

  let view: Framing = { eye: [-9, 15, 21], look: [0, 0, 0], fov: 32, shift: [0, 0] }
  let samples = 0
  let across = MOVING, slow = 0
  function sample(still: boolean) {
    const i = samples + 1
    const eye = new THREE.Vector3(...view.eye), look = new THREE.Vector3(...view.look), dir = look.clone().sub(eye), far = dir.length()
    dir.normalize()
    const right = dir.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), up = right.clone().cross(dir)
    const a = halton(i, 2) * Math.PI * 2, r = still ? Math.sqrt(halton(i, 3)) * (view.lens ?? .11) : 0, dx = Math.cos(a) * r, dy = Math.sin(a) * r
    camera.fov = view.fov
    camera.aspect = W / H
    camera.position.copy(eye).addScaledVector(right, dx).addScaledVector(up, dy)
    camera.up.copy(up)
    camera.lookAt(camera.position.clone().add(dir))
    const h = 2 * far * Math.tan(view.fov * Math.PI / 360), w = h * W / H
    camera.setViewOffset(W, H, (-dx / w - view.shift[0]) * W + (still ? halton(i, 5) - .5 : 0), (dy / h - view.shift[1]) * H + (still ? halton(i, 7) - .5 : 0), W, H)
    camera.updateProjectionMatrix()
    const la = halton(i, 11) * Math.PI * 2, lr = still ? Math.sqrt(halton(i, 13)) * .9 : 0
    lamp.position.set(-11 + Math.cos(la) * lr, 20, 5 + Math.sin(la) * lr)
    const part = still ? 1 : Math.min(1, across / Math.max(W, 1)), pw = Math.ceil(W * part), ph = Math.ceil(H * part)
    for (const t of [one, sum]) { t.viewport.set(0, 0, pw, ph); t.scissor.set(0, 0, pw, ph); t.scissorTest = part < 1 }
    add.uniforms.part!.value = out.uniforms.part!.value = part
    renderer.setRenderTarget(one)
    renderer.render(scene, camera)
    renderer.autoClear = false
    renderer.setRenderTarget(sum)
    if (!still || samples === 0) { renderer.setClearColor(0, 1); renderer.clear() }
    quad.material = add
    renderer.render(flat, ortho)
    samples = still ? samples + 1 : 0
    quad.material = out
    out.uniforms.k.value = 1 / Math.max(1, samples)
    renderer.setRenderTarget(null)
    renderer.render(flat, ortho)
    renderer.autoClear = true
  }

  const state = Array.from({ length: SIDE * SIDE }, () => ({ down: false, t: 0, red: false, glow: 0, wait: 0 }))
  const M = new THREE.Matrix4(), step = new THREE.Matrix4()
  function pose() {
    state.forEach((s, i) => {
      const [x, z] = placeOf(i), head = (45 + ((i * 37) % 23) - 11) * Math.PI / 180
      M.makeTranslation(x - TILE * .24 + Math.cos(head) * foot, 0, z - TILE * .24 + Math.sin(head) * foot)
      M.multiply(step.makeRotationY(-head)).multiply(step.makeRotationZ(-rest * bounce(s.t))).multiply(step.makeTranslation(-foot, 0, 0)).multiply(step.makeRotationY(.4 + head + ((i * 53) % 17) * .04))
      kings.setMatrixAt(i, M)
      const red = reds[i]!
      red.visible = s.glow > .004
      red.material.opacity = s.glow
    })
    kings.instanceMatrix.needsUpdate = true
  }

  let raf = 0, before = 0
  function draw(now: number) {
    raf = 0
    if (before && samples === 0) { slow = now - before > 21 ? slow + 1 : Math.max(0, slow - 1); if (slow > 12 && across > LEAST) { across = Math.max(LEAST, across * .8); slow = 0 } }
    const dt = Math.min(.05, before ? (now - before) / 1000 : .016)
    before = now
    let busy = false
    for (const s of state) {
      if (s.wait > 0) { s.wait -= dt; busy = true; continue }
      const to = s.down ? 1 : 0
      if (s.t !== to) { s.t = s.down ? Math.min(1, s.t + dt / FALL_S) : Math.max(0, s.t - dt / RISE_S); busy = true }
      const glow = s.red && s.down && s.t > .42 ? 1 : 0
      if (s.glow !== glow) { s.glow = Math.abs(glow - s.glow) < .01 ? glow : s.glow + (glow - s.glow) * (1 - Math.exp(-dt * 11)); busy = true }
    }
    if (busy) { pose(); sample(false) } else if (samples < (light ? 24 : STILL)) sample(true)
    if (busy || samples < (light ? 24 : STILL)) raf = requestAnimationFrame(draw)
    else before = 0
  }
  let seen = true
  const wake = () => { samples = 0; if (!raf && seen) raf = requestAnimationFrame(draw) }
  pose()

  return {
    show(games: readonly Game[], move: number, now = false) {
      state.forEach((s, i) => {
        const g = games[i]!, down = g.move <= move
        if (now) { s.t = down ? 1 : 0; s.glow = down && g.kind === 'b' ? 1 : 0; s.wait = 0 }
        else if (down && !s.down) s.wait = ((i * 29) % 7) * .022
        s.down = down
        s.red = g.kind === 'b'
      })
      if (now) pose()
      wake()
    },
    pick(x: number, y: number) {
      const ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), camera)
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -.25), new THREE.Vector3())
      return hit && squareAt(hit.x, hit.z)
    },
    watch(on: boolean) {
      seen = on
      if (on) { if (!raf) raf = requestAnimationFrame(draw) } else if (raf) { cancelAnimationFrame(raf); raf = 0; before = 0 }
    },
    frame(next: Framing) { view = next; wake() },
    resize(w: number, h: number, ratio: number) {
      renderer.setPixelRatio(1)
      W = Math.max(1, Math.round(w * ratio)); H = Math.max(1, Math.round(h * ratio))
      renderer.setSize(W, H, false)
      one.setSize(W, H); sum.setSize(W, H)
      wake()
    },
    settle(n: number) { cancelAnimationFrame(raf); raf = 0; samples = 0; for (let i = 0; i < n; i++) sample(true); return canvas.toDataURL('image/png') },
    dispose() {
      if (raf) cancelAnimationFrame(raf)
      canvas.removeEventListener('webglcontextlost', lost)
      scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose() } })
      ;[add, out].forEach((m) => m.dispose()); quad.geometry.dispose()
      ;[boardTex, frameTex, one, sum].forEach((t) => t.dispose())
      lamp.shadow.dispose(); kings.dispose(); renderer.dispose()
    },
  }
}
export type Field = Awaited<ReturnType<typeof createField>>

function bounce(t: number) {
  if (t < .5) return Math.pow(t / .5, 2.6)
  const a = (t - .5) / .22
  if (a < 1) return 1 - .07 * 4 * a * (1 - a)
  const b = (t - .72) / .13
  return b < 1 ? 1 - .018 * 4 * b * (1 - b) : 1
}
