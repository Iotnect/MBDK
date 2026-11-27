import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
    const projectRoot = decodeURIComponent(new URL('..', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1');
    const backend = loadEnv(mode, projectRoot, '');
    const cctvTarget = backend.CCTV_BACKEND_URL || 'http://127.0.0.1:8000';
    if (!/^https:\/\//.test(cctvTarget) && !/^http:\/\/(127\.0\.0\.1|localhost):8000\/?$/.test(cctvTarget)) {
        throw new Error('CCTV_BACKEND_URL must use HTTPS or the local Laravel server.');
    }
    return {
        base: mode === 'github-pages' ? '/demo-ai-dashboard/' : '/',
        plugins: [react(), tailwindcss()],
        server: {
            host: '127.0.0.1',
            port: 5173,
            proxy: {
                '/api/v1/cctv': {
                    target: cctvTarget, changeOrigin: true,
                    headers: { Authorization: `Bearer ${backend.CCTV_API_KEY || ''}`, Cookie: '' },
                    bypass(request, response) {
                        const origin = request.headers.origin;
                        if (request.headers['sec-fetch-site'] === 'cross-site' || (origin && !['http://localhost:5173', 'http://127.0.0.1:5173'].includes(origin))) {
                            response.statusCode = 403;
                            response.end();
                            return false;
                        }
                    },
                },
                '/api/v1': 'http://127.0.0.1:8000',
            },
        },
    };
});
