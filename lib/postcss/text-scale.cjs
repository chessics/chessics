const SCALE = 'var(--text-scale, 1)'
const LANDING = /components[\\/]landing[\\/]/
const BOARD = /\bcoords?\b/

function scaled(size) {
  return `calc(${size} * ${SCALE})`
}

function fontSize(value) {
  const v = value.trim()
  if (v.includes('--text-scale') || !/\d(px|rem)\b/.test(v)) return null
  return scaled(v)
}

function fontShorthand(value) {
  if (value.includes('--text-scale')) return null
  const m = /(^|\s)(\d*\.?\d+(?:px|rem))(?=\s|\/|$)/.exec(value)
  if (!m) return null
  const from = m.index + m[1].length
  return value.slice(0, from) + scaled(m[2]) + value.slice(from + m[2].length)
}

const plugin = () => ({
  postcssPlugin: 'chessics-text-scale',
  OnceExit(root) {
    const file = root.source?.input?.file ?? ''
    if (LANDING.test(file) || /node_modules/.test(file)) return
    root.walkDecls(/^font(-size)?$/, (decl) => {
      const parent = decl.parent
      if (parent.type === 'atrule') return
      if (parent.selector && BOARD.test(parent.selector)) return
      const next = decl.prop === 'font' ? fontShorthand(decl.value) : fontSize(decl.value)
      if (next !== null) decl.value = next
    })
  },
})
plugin.postcss = true
module.exports = plugin
module.exports.fontSize = fontSize
module.exports.fontShorthand = fontShorthand
