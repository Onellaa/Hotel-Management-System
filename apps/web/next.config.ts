import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@mudandleaf/shared'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
