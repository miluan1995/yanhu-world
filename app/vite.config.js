import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const buildCommit = process.env.GITHUB_SHA || process.env.VERCEL_GIT_COMMIT_SHA || 'local';
const buildTime = new Date().toISOString();

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_COMMIT__: JSON.stringify(buildCommit),
    __BUILD_TIME__: JSON.stringify(buildTime),
  },
  plugins: [{
    name: 'yanhu-build-metadata',
    transformIndexHtml(html) {
      return html
        .replaceAll('__APP_VERSION__', pkg.version)
        .replaceAll('__BUILD_COMMIT__', buildCommit.slice(0, 7))
        .replaceAll('__BUILD_TIME__', buildTime);
    },
  }],
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
