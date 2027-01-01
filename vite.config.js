import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // tools.html: 관리자용 데이터 정리 페이지 (앱과 별개, 앱 번들에 안 섞임)
  build: { rollupOptions: { input: { main: 'index.html', tools: 'tools.html', play: 'play.html', check: 'play-check.html' } } },
})
