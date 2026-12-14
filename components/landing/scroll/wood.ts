import * as THREE from 'three'

export function frameGeometry() {
  const profile = [
    [4, 0], [4.41, 0], [4.445, -.002], [4.465, -.008],
    [4.49, -.032], [4.5, -.052],
    [4.5, -.052], [4.5, -.09], [4.49, -.109],
    [4.46, -.125], [4.444, -.142], [4.444, -.161], [4.455, -.177],
    [4.465, -.184], [4.465, -.267], [4.447, -.279], [4.44, -.295],
    [4.444, -.312], [4.465, -.331], [4.465, -.345], [4.444, -.36],
  ]
  const vertices: number[] = []
  const uv: number[] = []
  const indices: number[] = []
  for (let side = 0; side < 4; side++) {
    const angle = side * Math.PI / 2
    const c = Math.cos(angle), s = Math.sin(angle)
    profile.forEach(([radius, y], i) => {
      const start = vertices.length / 3
      for (const sign of [-1, 1]) {
        const x = radius * (c * sign + s)
        const z = radius * (c - s * sign)
        vertices.push(x, y, z)
        if (i < 6) uv.push(.5 + x / 9, .5 - z / 9)
        else uv.push(.5 + sign * .415, .908 - y * .074)
      }
      if (i && i !== 6) indices.push(start - 2, start, start - 1, start - 1, start, start + 1)
    })
  }
  const frame = new THREE.BufferGeometry()
  frame.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  frame.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  frame.setIndex(indices)
  frame.computeVertexNormals()
  return frame
}

export function mapGrain(geometry: THREE.BufferGeometry, offset: number) {
  const pos = geometry.getAttribute('position')
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    uv[i * 2] = .5 + offset + .49 * x + .26 * z + .15 * z * z
    uv[i * 2 + 1] = .14 + .37 * y + .055 * z
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}
