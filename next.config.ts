import type { NextConfig } from "next";
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  // "Knowledge Hub" was renamed to "Kids Hub" — keep old links working.
  // Post ids exclude "." so static files under /public/knowledge-hub/ are not redirected.
  async redirects() {
    return [
      { source: "/knowledge-hub", destination: "/kids-hub", permanent: true },
      { source: "/knowledge-hub/:id([^./]+)", destination: "/kids-hub/:id", permanent: true },
      { source: "/:locale(en|ar)/knowledge-hub", destination: "/:locale/kids-hub", permanent: true },
      { source: "/:locale(en|ar)/knowledge-hub/:id([^./]+)", destination: "/:locale/kids-hub/:id", permanent: true },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'plus.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
      },
    ],
  },
};

export default withNextIntl(nextConfig);
