import * as THREE from 'three'
import { assemble, foot, turn } from './staunton'

type Station = [at: number, low: number, high: number, halfWidth: number]
const sides = 48
const TAU = Math.PI * 2
const { smoothstep, lerp } = THREE.MathUtils
const bell = (x: number) => Math.exp(-x * x)

function sweep(stations: Station[], part: 'neck' | 'face' | 'ear') {
  const points: THREE.Vector3[] = []
  const triangles: number[] = []
  const recesses: THREE.BufferGeometry[] = []
  const horizontal = part === 'face'
  for (const [at, low, high, width] of stations) {
    for (let i = 0; i < sides; i++) {
      const a = TAU * i / sides
      const s = Math.sin(a), c = Math.cos(a)
      let v = (high + low + (high - low) * s) / 2
      let z = width * c
      if (part === 'neck') {
        const t = smoothstep(at, .31, .95)
        const weight = smoothstep(at, .32, .5) * (1 - smoothstep(at, .76, 1.015))
        const cut = s + .54 - t * .465
        z *= 1 + weight * (.17 * bell((cut - .35) / .46) - .27 * bell(cut / .19)
          + .125 * bell((cut + .27) / .18) - .055 * bell((s - .85) / .11))
      } else if (part === 'face') {
        const bridge = smoothstep(at, .098, .185) * (1 - smoothstep(at, .29, .355))
        v -= .063 * bell((at - .146) / .041) * smoothstep(-s, .16, 1)
        v -= .018 * bridge * bell((s - .9) / .145)
        z *= 1 + .26 * bell((at - .115) / .064) * bell((s - .31) / .135)
          - .105 * bell((at - .115) / .065) * bell((s - .08) / .12)
          - .145 * bell((at - .008 - .07 * s) / .033) * bell((s + .05) / .55)
          - .193 * bridge * bell((s - .44) / .19)
          + .175 * bell((at - .049) / .052) * bell((s + .43) / .33)
        const lip = smoothstep(at, .19, .23) * (1 - smoothstep(at, .353, .38))
        z *= 1 + .36 * s * s * smoothstep(at, .175, .22)
          + lip * (.14 * bell((s + .845) / .115) - .17 * bell((s + .605) / .073))
      } else if (part === 'ear') {
        v -= .049 * smoothstep(s, .48, .99) * bell((at - 1.173) / .042) * (1 - smoothstep(at, 1.19, 1.233))
      }
      points.push(horizontal ? new THREE.Vector3(at, v, -z) : new THREE.Vector3(v, at, z))
    }
  }
  const index = (row: number, i: number) => row * sides + (i + sides) % sides
  const openings = new Set<number>()
  function carve(row: number, side: number, feature: 'eye' | 'nostril') {
    const col = side < 0 ? 0 : sides / 2
    for (const r of [row - 1, row]) for (const i of [col - 1, col]) openings.add(index(r, i))
    const centre = points[index(row, col)].clone()
    centre.z -= side * .018
    const loop = [[-1,-1], [-1,0], [-1,1], [0,1], [1,1], [1,0], [1,-1], [0,-1]]
    const rim = loop.map(([dr, di]) => {
      const edge = points[index(row + dr, col + di)]
      if (dr && di) {
        edge.x = lerp(edge.x, centre.x, .22)
        edge.y = lerp(edge.y, centre.y, .36)
      }
      return edge
    })
    const inset = rim.map(p => {
      const inner = p.clone().lerp(centre, .28)
      if (feature === 'eye') inner.z = centre.z - side * .007
      return inner
    })
    const edge = new THREE.BufferGeometry().setFromPoints([...rim, ...inset])
    const indices: number[] = []
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      indices.push(i, j, i + 8, i + 8, j, j + 8)
    }
    edge.setIndex(indices)
    edge.computeVertexNormals()
    bevels.push(edge)
    const cup = new THREE.BufferGeometry().setFromPoints([centre, ...inset])
    cup.setIndex(rim.flatMap((_, i) => [0, i + 1, (i + 1) % rim.length + 1]))
    cup.computeVertexNormals()
    recesses.push(cup)
  }
  const bevels: THREE.BufferGeometry[] = []
  if (part === 'face') {
    const back = stations.findIndex(([x]) => x === .12)
    const front = stations.findIndex(([x]) => x === .219)
    const left = sides * 5 / 8, right = sides * 7 / 8
    for (let r = back; r < front; r++) {
      for (let j = left; j < right; j++) openings.add(index(r, j))
    }
    const rim: number[] = []
    for (let r = back; r < front; r++) rim.push(index(r, left))
    for (let j = left; j < right; j++) rim.push(index(front, j))
    for (let r = front; r > back; r--) rim.push(index(r, right))
    for (let j = right; j > left; j--) rim.push(index(back, j))
    chin(points, triangles, rim, (front - back) / 2)
    for (const side of [-1, 1]) {
      carve(stations.findIndex(([x]) => x === .12), side, 'eye')
      carve(stations.findIndex(([x]) => x === .32), side, 'nostril')
    }
  }
  for (let r = 0; r < stations.length - 1; r++) {
    for (let i = 0; i < sides; i++) {
      const a = index(r, i), b = index(r, i + 1)
      if (!openings.has(a)) triangles.push(a, b, b + sides, a, b + sides, a + sides)
    }
  }
  const surface = new THREE.BufferGeometry().setFromPoints(points).setIndex(triangles)
  surface.computeVertexNormals()
  return { surface, bevels, recesses }
}

function chin(points: THREE.Vector3[], triangles: number[], rim: number[], offset: number) {
  const profile: Station[] = [
    [.657,.254,.254,0], [.659,.24,.269,.034], [.663,.232,.28,.047],
    [.668,.226,.291,.053], [.675,.203,.301,.056], [.681,.188,.302,.057],
    [.688,.182,.298,.058], [.695,.181,.29,.059], [.711,.183,.275,.06],
    [.733,.184,.257,.062], [.749,.18,.245,.062], [.758,.176,.239,.061],
    [.764,.171,.23,.059],
  ]
  let previous: number[] = []
  function connect(ring: number[]) {
    for (let i = 0; i < previous.length; i++) {
      const j = (i + 1) % ring.length
      triangles.push(previous[i], previous[j], ring[j], previous[i], ring[j], ring[i])
    }
    previous = ring
  }
  for (const [y, low, high, width] of profile) {
    const edge = smoothstep(y, .66, .691) * (1 - smoothstep(y, .748, .781))
    connect(rim.map((_, i) => {
      const a = TAU * (i - offset) / rim.length
      const s = Math.sin(a)
      const z = width * Math.cos(a) * (1 + .49 * s * s - .165 * edge * bell((s - .67) / .12))
      return points.push(new THREE.Vector3(lerp(low, high, (1 + s) / 2), y, z)) - 1
    }))
  }
  const root = previous
  for (const t of [.25, .55, .8]) {
    connect(rim.map((end, i) => {
      const p = points[root[i]].clone().lerp(points[end], t)
      const corner = smoothstep(p.x, .185, .217)
      p.x -= Math.sin(t * Math.PI) * (.009 * corner + .003)
      return points.push(p) - 1
    }))
  }
  connect(rim)
}

function mane() {
  const path = new THREE.CatmullRomCurve3([
    [-.239,.366], [-.175,.467], [-.184,.604], [-.23,.784],
    [-.228,.955], [-.155,1.095], [-.042,1.152], [.074,1.151], [.174,1.1],
  ].map(([x, y]) => new THREE.Vector3(x, y, 0)))
  const points: THREE.Vector3[] = []
  const indices: number[] = []
  const flutes = 39, count = 20
  const profile = [0, .12, .96, 1, 1, .96, .12]
  for (let row = 0; row <= flutes * profile.length; row++) {
    const t = row / (flutes * profile.length)
    const p = path.getPointAt(t)
    const tangent = path.getTangentAt(t)
    const cut = profile[row % profile.length]
    const width = (.048 - .015 * t) * (.78 + .22 * cut)
    const rake = .009 + .004 * t
    for (let j = 0; j < count; j++) {
      const a = TAU * j / count
      const z = Math.sin(a)
      const outward = Math.cos(a)
      const face = Math.sign(outward) * Math.abs(outward) ** .56
      const ridge = .062 * face - .03 - .006 * bell(z / .33)
        + smoothstep(face, -.5, .4) * .017 * cut
      points.push(new THREE.Vector3(
        p.x - tangent.y * ridge - tangent.x * rake * face,
        p.y + tangent.x * ridge - tangent.y * rake * face,
        width * Math.sign(z) * Math.abs(z) ** .72
      ))
      if (row) {
        const i = row * count + j, next = row * count + (j + 1) % count
        indices.push(i - count, next - count, i, i, next - count, next)
      }
    }
  }
  const end = points.length - count
  for (let i = 1; i < count - 1; i++) indices.push(0, i + 1, i, end, end + i, end + i + 1)
  const result = new THREE.BufferGeometry().setFromPoints(points).setIndex(indices)
  result.computeVertexNormals()
  return result
}

export function knightGeo() {
  const pedestal = turn([
    ...foot(.361), [.238, .251], [.232, .267], [.231, .282],
    [.226, .294], [.209, .304], [0, .304],
  ])
  const neck = sweep([
    [.29,-.176,.184,.173], [.306,-.191,.209,.19], [.33,-.201,.23,.202],
    [.36,-.204,.249,.21], [.396,-.18,.256,.212], [.438,-.158,.253,.206],
    [.485,-.142,.238,.197], [.54,-.141,.206,.184], [.593,-.149,.167,.164],
    [.655,-.169,.115,.143], [.71,-.187,.069,.13], [.77,-.193,.033,.118],
    [.829,-.199,.024,.112], [.875,-.199,.049,.109], [.932,-.181,.084,.103],
    [.99,-.158,.099,.092], [1.05,-.109,.076,.07], [1.096,-.063,.035,.061], [1.13,-.018,-.018,0],
  ], 'neck').surface
  const face = sweep([
    [-.152,.991,.991,0], [-.13,.935,1.058,.053], [-.098,.886,1.106,.092],
    [-.058,.862,1.139,.11], [-.025,.846,1.156,.13], [.009,.823,1.164,.143],
    [.047,.813,1.155,.144], [.075,.814,1.139,.138], [.095,.827,1.122,.13],
    [.12,.85,1.112,.122], [.146,.852,1.094,.113], [.164,.84,1.07,.103],
    [.187,.788,1.034,.094], [.203,.765,1.01,.088], [.212,.771,.998,.085],
    [.219,.777,.988,.081], [.231,.78,.972,.079],
    [.245,.773,.954,.078], [.26,.757,.934,.076], [.278,.737,.912,.077],
    [.298,.717,.896,.081], [.32,.702,.88,.084], [.34,.695,.861,.083],
    [.355,.697,.847,.08], [.365,.704,.836,.075], [.371,.724,.828,.071],
    [.381,.737,.816,.064], [.394,.744,.801,.052], [.403,.752,.787,.041],
    [.407,.761,.779,.029], [.408,.77,.77,0],
  ], 'face')
  const parts = [pedestal, neck, face.surface, ...face.bevels, mane()]
  for (const side of [-1, 1]) {
    const ear = sweep([
      [1.067,-.079,.049,.034], [1.112,-.084,.049,.049], [1.142,-.09,.04,.052],
      [1.166,-.091,.026,.05], [1.184,-.089,.011,.043], [1.201,-.085,-.008,.036],
      [1.218,-.08,-.024,.029], [1.233,-.075,-.041,.018], [1.244,-.068,-.068,0],
    ], 'ear').surface
    ear.translate(0, -1.08, 0).rotateZ(.19).rotateX(side * .32).translate(0, 1.08, side * .071)
    parts.push(ear)
  }
  return { body: assemble(parts), eyes: assemble(face.recesses) }
}
