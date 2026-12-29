import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "ajnzkntxudnzvpnbvruw.supabase.co",
      },
    ],
  },
};

export default nextConfig;
