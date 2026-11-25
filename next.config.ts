import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: process.env.NODE_ENV === 'production' ? 'export' : undefined,
  assetPrefix: process.env.NODE_ENV === 'production' ? './' : undefined,
  images: { unoptimized: true },
  transpilePackages: ['@seance/pulse-core'],
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
