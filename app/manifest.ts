import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Proxy Carpeta',
    short_name: 'Proxy Carpeta',
    description: 'Inventario y préstamos de cartas de Omega Proxy',
    start_url: '/',
    display: 'standalone',
    background_color: '#09090b',
    theme_color: '#09090b',
    icons: [
      {
        src: '/logo-omega.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}