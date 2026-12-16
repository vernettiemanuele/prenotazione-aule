import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

// Header di sicurezza statici (SPEC §7). La Content-Security-Policy, che richiede un nonce
// per richiesta, è impostata in proxy.ts.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(isProduction ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  // Cache Components disattivato: quasi tutte le pagine dipendono dall'utente e vanno
  // comunque renderizzate per richiesta (vedi README, "Scelte implementative").
  // Cartella di build separata per i test e2e, così possono girare accanto a `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  serverExternalPackages: ["@node-rs/argon2", "better-sqlite3"],
  experimental: {
    // Abilita forbidden() → risposta 403 per le pagine riservate.
    authInterrupts: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
