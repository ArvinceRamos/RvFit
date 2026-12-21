import type { NextConfig } from "next";

// Security headers on every response. The CSP only limits framing, forms, plugins and <base>; it does not
// restrict scripts, so the inline theme script in layout.tsx keeps working without a nonce.
const securityHeaders = [
  // Nobody can show RvFit inside a frame (clickjacking on the delete-account and password pages).
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // Browsers ignore this over plain http, so local development is unaffected.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Preferences became Food settings and Training plan. Me links to both, so old links land there.
  async redirects() {
    return [{ source: "/preferences", destination: "/profile", permanent: false }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
