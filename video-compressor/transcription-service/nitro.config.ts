import { defineConfig } from 'nitro'
const config = {
  workspaceDir: import.meta.dirname, serverDir: './server', modules: ['workflow/nitro'],
  workflow: { dirs: ['workflows'], runtime: 'nodejs24.x', sourcemap: false },
  externals: { external: ['@ffmpeg-installer/linux-x64'] },
}
export default defineConfig(config)
