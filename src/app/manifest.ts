import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '오픽 돌려쓰기',
    short_name: '오픽',
    lang: 'ko',
    start_url: '/',
    display: 'standalone',
    background_color: '#f3f5f7',
    theme_color: '#f3f5f7',
    icons: [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  }
}
