import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "jszrxtauyfecmbwfakfi.supabase.co" }],
  },
};

export default nextConfig;
