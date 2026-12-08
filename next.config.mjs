/** @type {import('next').NextConfig} */
// Security headers on every response (no framing by other sites, no MIME sniffing).
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
];

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // The automated tests run a second server with its own build folder
  // (NEXT_DIST_DIR=.next/test, inside .next so the file watcher ignores it), so it can run next to your dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // On the test server, browser console forwarding wrote to the dev log on every
  // page load, which triggered a recompile and reload: an endless reload loop.
  ...(process.env.NEXT_DIST_DIR ? { logging: { browserToTerminal: false } } : {}),
  reactCompiler: true,
  // pdfkit reads its font files from disk at runtime, so it must not be bundled.
  serverExternalPackages: ["pdfkit", "exceljs"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
