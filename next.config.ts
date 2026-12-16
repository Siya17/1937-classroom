import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Bundle the jwks-rsa → jose import with Firebase Admin. Vercel's Node
  // runtime can reject require() of the ESM-only jose package at startup.
  transpilePackages: ["firebase-admin"],
  serverExternalPackages: ["@google-cloud/firestore"],
};

export default nextConfig;
