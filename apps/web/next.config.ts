import type { NextConfig } from "next";

// The in-browser code runner needs eval and WebAssembly, loads a module worker from a data: URL,
// and pulls Pyodide and its packages from jsdelivr; Monaco spins up blob workers; Next itself
// injects inline scripts and styles for hydration. So script-src and style-src stay permissive --
// with eval already required they would add little -- while the directives that actually stop
// clickjacking, base-tag and object injection, and cross-origin form posts are kept tight.
const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net",
  "worker-src 'self' blob: data:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  // The API base is deployment-chosen and may be a cross-origin http host (local and CI use
  // http://localhost), so connect-src cannot pin a scheme or host without breaking the app; it
  // stays open across transports. The real protections here are the tight directives above plus
  // the server-side SSRF guard, not connect-src.
  "connect-src 'self' http: https: ws: wss: data: blob:",
  "manifest-src 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  ...(process.env.MOCKLITH_STANDALONE === "1" ? { output: "standalone" as const, outputFileTracingRoot: process.cwd() } : {}),
  devIndicators: false,
  serverExternalPackages: ["playwright-core"],
  reactStrictMode: true,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
