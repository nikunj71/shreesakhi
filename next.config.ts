import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    '192.168.1.8',
    '192.168.1.8:3000',
    'localhost',
    '127.0.0.1',
    '*.ngrok-free.app',
    '*.loca.lt',
    '*.lhr.life',
  ],
};

export default nextConfig;
