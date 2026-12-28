import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allows uploading large backup files.
  experimental: { proxyClientMaxBodySize: "50mb" },};

export default nextConfig;
