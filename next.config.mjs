const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
]

const nextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  transpilePackages: ['chessground'],
  outputFileTracingIncludes: {
    '/api/play/move': ['./vendor/maia/{moves.json,maia2-rapid-fp16.onnx}', './node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.{mjs,wasm}'],
    '/api/**/*': ['./vendor/stockfish/*.{js,wasm}'],
    '/games/**/*': ['./vendor/stockfish/*.{js,wasm}'],
  },
  serverExternalPackages: ['onnxruntime-web'],
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/:path*', headers: SECURITY_HEADERS },
      { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/pieces/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }] },
      { source: '/engine/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/landing/:file*.:ext(avif|webp)', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
    ]
  },
}

export default nextConfig
