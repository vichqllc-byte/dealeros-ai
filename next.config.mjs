/** @type {import('next').NextConfig} */
const nextConfig = {
  // Produces a self-contained .next/standalone build (only the files a
  // production server actually needs, node_modules pruned to runtime
  // deps) - see Dockerfile, which copies this output directly.
  output: process.env.NEXT_OUTPUT_STANDALONE ? 'standalone' : undefined,
  poweredByHeader: false,
  // No remote images are used; this also turns off the optimizer endpoint.
  images: { unoptimized: true },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }
      ]
    }];
  },
  // @node-rs/argon2 ships native .node binaries; keep it out of the bundle
  // so Node's native `require` loads it at runtime instead.
  serverExternalPackages: ['@node-rs/argon2', 'exceljs']
};

export default nextConfig;
