import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
export default defineConfig(function (_a) {
    var mode = _a.mode;
    return ({
        base: mode === 'production' ? '/dots/' : '/',
        plugins: [react()],
        test: {
            environment: 'jsdom',
            setupFiles: './vitest.setup.ts',
            css: true
        }
    });
});
