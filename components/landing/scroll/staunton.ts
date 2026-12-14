import * as THREE from 'three'

type Point = [number, number]
const TAU = Math.PI * 2

function arc(x: number, y: number, r: number, from: number, to: number, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + (to - from) * i / steps
    return [Math.max(0, x + r * Math.cos(a)), y + r * Math.sin(a)]
  })
}

export function turn(profile: Point[], segments = 48) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments)
}

export function assemble(parts: THREE.BufferGeometry[]) {
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  for (const part of parts) {
    const offset = positions.length / 3
    const pos = part.getAttribute('position')
    const normal = part.getAttribute('normal')
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i))
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
    }
    const index = part.getIndex()
    const count = index ? index.count : pos.count
    for (let i = 0; i < count; i++) indices.push(offset + (index ? index.getX(i) : i))
  }
  const result = new THREE.BufferGeometry()
  result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  result.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  result.setIndex(indices)
  return result
}

export function foot(r: number): Point[] {
  return [
    [0, 0], [r * .91, 0], [r * .95, .006], [r * .974, .016],
    [r * .98, .028], [r * .978, .043], [r * .97, .052],
    [r * .948, .061], [r * .927, .065], [r * .92, .072],
    [r * .93, .081], [r * .971, .094], [r * .992, .111], [r, .131],
    [r * .994, .151], [r * .977, .169], [r * .95, .186],
    [r * .906, .203], [r * .847, .219], [r * .779, .232],
    [r * .726, .245], [r * .69, .258],
  ].map(([x, y]) => [x, y * r / .38])
}

function stem(r: number, neck: number, height: number, collar: number): Point[] {
  const y = .258 * r / .38
  const taper: Point[] = []
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    taper.push([neck + (r * .634 - neck) * (1 - t) ** 2.7 + .008 * t ** 6,
      y + .036 + (height - y - .09) * t])
  }
  return [
    ...foot(r), [r * .677, y + .008], [r * .675, y + .021],
    [r * .668, y + .029], ...taper, [neck + .015, height - .043],
    ...arc(collar - .035, height, .035, -1.42, 1.35, 8),
    [collar * .81, height + .04], [collar * .78, height + .046],
  ]
}

export function pawnGeo() {
  return turn([
    ...foot(.296),
    [.196, .214], [.195, .229], [.189, .24], [.173, .248],
    [.161, .266], [.144, .305], [.127, .359], [.113, .423], [.107, .487],
    [.106, .533], [.111, .561], [.126, .573], [.161, .58],
    ...arc(.158, .607, .027, -1.29, 1.39, 7),
    [.095, .639], [.082, .651], ...arc(0, .793, .165, -1.062, Math.PI / 2, 16),
  ], 40)
}

export function rookGeo() {
  const tower = turn([
    ...foot(.359), [.246, .26], [.242, .283], [.236, .297], [.219, .304],
    [.207, .323], [.193, .379], [.18, .482], [.171, .62], [.17, .759],
    [.174, .823], [.183, .84], [.205, .849], [.213, .862], [.214, .877],
    [.209, .889], [.217, .899], [.235, .908], [.24, .92], [.24, .964],
    [.238, .972], [.228, .976], [.169, .976], [.159, .971],
    [.156, .962], [.156, .929], [.152, .919], [.143, .916], [0, .916],
  ], 72)
  const section: Point[] = [
    [.24, .965], [.24, 1.047], [.239, 1.053], [.236, 1.057], [.23, 1.059],
    [.166, 1.059], [.16, 1.057], [.157, 1.053], [.156, 1.047], [.156, .965],
  ]
  const half = Math.PI / 9
  const wall = new THREE.LatheGeometry(section.map(([r, y]) => new THREE.Vector2(r, y)), 8, -half, 2 * half)
  const end = new THREE.ShapeGeometry(new THREE.Shape(section.map(([r, y]) => new THREE.Vector2(r, y))))
  const start = end.clone().rotateY(-Math.PI / 2 - half)
  const index = end.getIndex()!
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i)
    index.setX(i, index.getX(i + 2))
    index.setX(i + 2, first)
  }
  end.computeVertexNormals()
  const block = assemble([wall, start, end.rotateY(-Math.PI / 2 + half)])
  const blocks = Array.from({ length: 6 }, (_, i) => block.clone().rotateY(i * TAU / 6))
  return assemble([tower, ...blocks])
}

function mitre() {
  const outside: THREE.BufferGeometry[] = []
  const inside: THREE.BufferGeometry[] = []
  const bottom = .9
  const start = .993
  const top = 1.306
  const width = .025
  const radius = (y: number) => {
    const t = (y - bottom) / (top - bottom)
    return .16 * Math.sqrt(Math.max(0, 4 * t * (1 - t))) * (1.14 - .56 * t)
  }
  const centre = (y: number) => -.023 + (y - start) * .35
  const rows = [bottom, .908, .918, .933, .95, .967, .982, start]
  for (let i = 1; i <= 6; i++) rows.push(start + width * (1 - Math.cos(i * Math.PI / 12)))
  const exit = (side: number) => {
    let lo = start, hi = top
    for (let i = 0; i < 24; i++) {
      const y = (lo + hi) / 2
      if (centre(y) + side * width < radius(y)) lo = y
      else hi = y
    }
    return hi
  }
  const near = exit(1), far = exit(-1)
  for (const end of [near, far, top]) {
    const from = rows[rows.length - 1]
    const steps = Math.ceil((end - from) / .015) + 3
    for (let i = 1; i <= steps; i++) rows.push(from + (end - from) * Math.sin(i / steps * Math.PI / 2))
  }
  for (const side of [-1, 1]) {
    const points: THREE.Vector3[] = [], faces: number[] = []
    const edges: THREE.Vector3[] = [], walls: number[] = []
    const n = side > 0 ? 22 : 36
    for (const y of rows) {
      if (side > 0 && y > near + 1e-7) break
      const r = radius(y)
      const dy = Math.max(0, start + width - y)
      const gap = Math.sqrt(Math.max(0, width * width - dy * dy))
      const x = THREE.MathUtils.clamp(centre(y) + side * gap, -r, r)
      const angle = Math.acos(x / (r || 1))
      const a = side > 0 ? -angle : angle
      const b = side > 0 ? angle : TAU - angle
      const row = points.length
      for (let j = 0; j <= n; j++) {
        const theta = a + (b - a) * j / n
        const i = points.length
        points.push(new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta)))
        if (row && j) faces.push(i - n - 2, i - 1, i, i - n - 2, i, i - n - 1)
      }
      if (y >= start && y <= far + 1e-7) {
        const steps = 10
        for (let j = 0; j <= steps; j++) {
          const i = edges.length
          edges.push(points[row].clone().lerp(points[row + n], j / steps))
          if (i > steps && j) walls.push(i - steps - 2, i - steps - 1, i - 1, i - 1, i - steps - 1, i)
        }
      }
    }
    const shell = new THREE.BufferGeometry().setFromPoints(points).setIndex(faces)
    const lining = new THREE.BufferGeometry().setFromPoints(edges).setIndex(walls)
    shell.computeVertexNormals()
    lining.computeVertexNormals()
    outside.push(shell)
    inside.push(lining)
  }
  return assemble([...outside, ...inside])
}

export function bishopGeo() {
  const body = turn([
    ...stem(.364, .124, .78, .218),
    [.158, .834], [.156, .846], ...arc(.154, .871, .024, -1.48, 1.44, 6),
    [.13, .897], [.123, .905], [.124, .916],
    ...arc(.129, .939, .022, -1.4, 1.43, 6), [.109, .964], [0, .964],
  ])
  const tip = turn([[0, 1.27], [.041, 1.29], ...arc(0, 1.327, .052, -.88, Math.PI / 2, 10)], 32)
  return assemble([body, mitre(), tip])
}

export function queenGeo() {
  const body = turn([
    ...stem(.383, .132, 1.065, .224),
    [.173, 1.122], [.178, 1.133], [.184, 1.144], [.182, 1.156], [.172, 1.166],
    [.15, 1.169], [.143, 1.181], [.141, 1.232], [.154, 1.293],
    [.16, 1.338], [.156, 1.387], [.144, 1.423], [.119, 1.458],
    [.079, 1.484], [.044, 1.492], [.037, 1.504], ...arc(0, 1.554, .06, -.94, Math.PI / 2, 10),
  ], 60)
  const crown = turn([
    [.131, 1.175], [.15, 1.183], [.156, 1.197], [.156, 1.218],
    [.162, 1.25], [.175, 1.286], [.193, 1.32], [.209, 1.344], [.219, 1.361],
    [.222, 1.371], [.219, 1.38], [.212, 1.385], [.197, 1.385],
    [.19, 1.38], [.184, 1.367], [.169, 1.33], [.146, 1.278], [.13, 1.246],
  ], 120)
  const pos = crown.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const wave = .5 + .5 * Math.cos(10 * Math.atan2(x, z))
    const t = THREE.MathUtils.smoothstep(y, 1.215, 1.375) * wave ** 1.7
    pos.setXYZ(i, x * (1 + .085 * t), y + .071 * t, z * (1 + .085 * t))
  }
  crown.computeVertexNormals()
  return assemble([body, crown])
}

export function kingGeo() {
  const body = turn([
    ...stem(.404, .144, 1.115, .244),
    [.188, 1.173], [.191, 1.182], [.197, 1.192], [.196, 1.208],
    [.186, 1.22], [.159, 1.225], [.153, 1.238], [.159, 1.267],
    [.189, 1.318], [.216, 1.356], [.228, 1.38], [.233, 1.405],
    [.23, 1.429], [.218, 1.449], [.199, 1.464], [.162, 1.475],
    [.104, 1.483], [.078, 1.493], [.077, 1.504],
    ...arc(.067, 1.527, .024, -1.22, 1.3, 6), [.047, 1.553], [0, 1.553],
  ], 60)
  const cross = new THREE.Shape()
  const outline: Point[] = [
    [-.048, 0], [.048, 0], [.032, .09], [.034, .1], [.048, .105],
    [.117, .091], [.117, .171], [.045, .157], [.032, .162],
    [.031, .174], [.045, .235], [-.045, .235], [-.031, .174], [-.032, .162],
    [-.045, .157], [-.117, .171], [-.117, .091], [-.048, .105], [-.034, .1], [-.032, .09],
  ]
  cross.setFromPoints(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  const finial = new THREE.ExtrudeGeometry(cross, { depth: .064, bevelSize: .009, bevelThickness: .009, bevelSegments: 4 })
  finial.translate(0, 1.544, -.032)
  return assemble([body, finial])
}
