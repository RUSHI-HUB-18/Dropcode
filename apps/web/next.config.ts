import type { NextConfig } from 'next';

const apiOrigin = process.env.API_INTERNAL_URL || 'http://localhost:4000';

const nextConfig: NextConfig = {
  transpilePackages: ['@dropcode/shared'],
  async rewrites() {
    // Same-origin proxy keeps HttpOnly SameSite=Lax cookies working on free subdomains.
    return [
      {
        source: '/api/:path*',
        destination: `${apiOrigin}/api/:path*`,
      },
      {
        source: '/auth/:path*',
        destination: `${apiOrigin}/auth/:path*`,
      },
    ];
  },
};

export default nextConfig;
