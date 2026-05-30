import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Reduce memory usage on low-end hardware
  allowedDevOrigins: ["192.168.0.52"],
  experimental: {
    optimizePackageImports: ["leaflet"],
  },
};

export default nextConfig;
