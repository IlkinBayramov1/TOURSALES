/** @type {import('next').NextConfig} */
const apiTarget = (process.env.API_INTERNAL_URL || 'http://127.0.0.1:5000').replace(/\/+$/, '');
const vendorTarget = (process.env.VENDOR_INTERNAL_URL || 'http://127.0.0.1:5174').replace(/\/+$/, '');
const adminTarget = (process.env.ADMIN_INTERNAL_URL || 'http://127.0.0.1:5175').replace(/\/+$/, '');

const nextConfig = {
  skipTrailingSlashRedirect: true,
  transpilePackages: ['@toursales/ui', '@toursales/types'],
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/api/:path*',
          destination: `${apiTarget}/api/:path*`,
        },
        {
          source: '/uploads/:path*',
          destination: `${apiTarget}/uploads/:path*`,
        },
        {
          source: '/public/:path*',
          destination: `${apiTarget}/public/:path*`,
        },
        {
          source: '/vendor',
          destination: `${vendorTarget}/vendor/`,
        },
        {
          source: '/vendor/',
          destination: `${vendorTarget}/vendor/`,
        },
        {
          source: '/vendor/:path*',
          destination: `${vendorTarget}/vendor/:path*`,
        },
        {
          source: '/admin',
          destination: `${adminTarget}/admin/`,
        },
        {
          source: '/admin/',
          destination: `${adminTarget}/admin/`,
        },
        {
          source: '/admin/:path*',
          destination: `${adminTarget}/admin/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
