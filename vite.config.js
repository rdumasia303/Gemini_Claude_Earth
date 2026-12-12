import { defineConfig } from 'vite';

export default defineConfig({
    // Resolve art, fonts and chunks from the atlas directory, including on GitHub Pages.
    base: './',
    server: {
        proxy: {
            '/nominatim': {
                target: 'https://nominatim.openstreetmap.org',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/nominatim/, ''),
            },
            '/iss-api': {
                target: 'http://api.open-notify.org',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/iss-api/, ''),
            }
        }
    }
});
