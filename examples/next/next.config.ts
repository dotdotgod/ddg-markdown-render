import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@dotdotgod/markdown-render-next'],
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }] }];
  },
};

export default config;
