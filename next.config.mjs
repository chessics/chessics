const nextConfig = {
  transpilePackages: ['chessground'],
  experimental: {
    outputFileTracingIncludes: {
      '/api/**/*': ['./vendor/stockfish/*.{js,wasm}'],
      '/games/**/*': ['./vendor/stockfish/*.{js,wasm}'],
    },
  },
  async headers() {
    return [
      { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/pieces/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }] },
      { source: '/landing/:file*.:ext(avif|webp)', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
    ]
  },
}

export default nextConfig
