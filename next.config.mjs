import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingExcludes: { "/real-estate": ["./private/portfolio-scenes/**/*"], "/real-estate/*": ["./private/portfolio-scenes/**/*"], "/api/property-scenes/*": ["./private/portfolio-scenes/**/*"] },
  images: {
    localPatterns: [{ pathname: "/icon.png" }, { pathname: "/_next/static/media/**" }],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co"
      },
      {
        protocol: "https",
        hostname: "api.mapbox.com"
      }
    ]
  }
};

export default function config(phase) {
  if (phase !== PHASE_DEVELOPMENT_SERVER) return nextConfig;
  // Builds and fixture tests may run while the local portfolio is open.
  const distDir = process.env.ASSETBOARD_WORKFLOW_TEST === "1" ? ".next-workflow" : process.env.ASSETBOARD_E2E_FIXTURES === "1" ? ".next-fixture" : ".next-dev";
  return { ...nextConfig, distDir };
}
