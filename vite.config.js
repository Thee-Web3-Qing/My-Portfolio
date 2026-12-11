import { defineConfig } from 'vite'
  import react from '@vitejs/plugin-react'

  export default defineConfig({
    plugins: [react()],
    define: { __NG_VIDEO_LIVE__: JSON.stringify(process.env.VERCEL_ENV === 'production') },
    server: {
      allowedHosts: ['terminal.local'],
      proxy: {
        '/api': {
          target: 'http://localhost:8080',
          changeOrigin: true,
        },
      },
    },
  })
  
