import path from 'node:path'

const config = {
  plugins: {
    tailwindcss: {},
    [path.join(process.cwd(), 'lib/postcss/text-scale.cjs')]: {},
  },
}

export default config
