/** @type {import('next').NextConfig} */
const apiProxyUrl = process.env.API_PROXY_URL ?? 'http://localhost:4001';

const nextConfig = {
  reactStrictMode: true,
  // En Windows sin Modo Desarrollador, `standalone` falla con EPERM al crear symlinks de pnpm.
  // En Linux/Docker se mantiene `standalone` porque lo requiere frontend/Dockerfile.
  ...(process.platform !== 'win32' || process.env.NEXT_OUTPUT_STANDALONE === 'true'
    ? { output: 'standalone' }
    : {}),
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: 'http', hostname: 'localhost' },
      { protocol: 'https', hostname: '**.unyxsolutions.com' },
      { protocol: 'https', hostname: 'unyxsolutions.com' },
      { protocol: 'https', hostname: '**.altosamobiliario.com' },
      { protocol: 'https', hostname: 'altosamobiliario.com' },
      { protocol: 'https', hostname: 'api.altosamobiliario.com' },
    ],
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiProxyUrl}/api/:path*` }];
  },
};

export default nextConfig;
