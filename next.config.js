const path = require('path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Export as a fully static site
  output: 'export',

  // Required if using next/image
  images: {
    unoptimized: true,
  },

  allowedDevOrigins: ['10.91.248.177'],

  turbopack: {
    root: path.join(__dirname),
  },
};

module.exports = nextConfig;