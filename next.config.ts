import type { NextConfig } from "next";

// Where browsers load and upload video: the R2 S3 endpoint (or a local stand-in).
const r2Origin = process.env.R2_ENDPOINT
  ? new URL(process.env.R2_ENDPOINT).origin
  : process.env.R2_ACCOUNT_ID
    ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
    : "";

const dev = process.env.NODE_ENV !== "production";

// Media sources with visitor playback (Internet Archive). archive.org/download redirects to *.archive.org
// storage hosts, so both are needed. Thumbnails in the admin come from the same hosts.
const archiveOrigins = "https://archive.org https://*.archive.org";

// Pages are cached and prerendered, so a per-request nonce isn't possible without making every
// page dynamic. Inline scripts are limited to Next's own bootstrap and our JSON-LD.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: https://image.tmdb.org https://i.ytimg.com ${archiveOrigins}`,
  `media-src 'self' blob: ${r2Origin} ${archiveOrigins}`,
  `connect-src 'self' ${r2Origin}${dev ? " ws:" : ""}`,
  "frame-src https://www.youtube-nocookie.com",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

// Public pages also load Google Tag Manager, GA4 and Google Ads (src/components/google-tags.tsx), per Google's
// CSP guide. The admin and API keep the strict policy above and never load them.
const googleScript = "https://www.googletagmanager.com https://googleads.g.doubleclick.net https://www.google.com";
const googleConnect = "https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://www.google.com https://*.doubleclick.net https://pagead2.googlesyndication.com";
// Google Ads pixels come from the visitor's country domain (www.google.com.pk, .co.uk, …), which can't be listed.
const googleImg = "https:";
const googleFrame = "https://www.googletagmanager.com https://td.doubleclick.net https://*.doubleclick.net";
const siteCsp = csp
  .replace("script-src 'self' 'unsafe-inline'", `script-src 'self' 'unsafe-inline' ${googleScript}`)
  .replace(/img-src 'self' data: ([^;]*)/, `img-src 'self' data: $1 ${googleImg}`)
  .replace(/connect-src 'self' ([^;]*)/, `connect-src 'self' $1 ${googleConnect}`)
  .replace("frame-src https://www.youtube-nocookie.com", `frame-src https://www.youtube-nocookie.com ${googleFrame}`);

// Ad networks load scripts, frames and pop-ups from rotating domains, so with ads on the public
// pages get a looser policy. The admin and API always keep the strict one above.
const adsEnabled = process.env.NEXT_PUBLIC_ADS_ENABLED === "true";
const publicCsp = csp
  .replace("script-src 'self' 'unsafe-inline'", "script-src 'self' 'unsafe-inline' https:")
  .replace(`img-src 'self' data: https://image.tmdb.org https://i.ytimg.com ${archiveOrigins}`, "img-src 'self' data: https:")
  .replace(/connect-src 'self'/, "connect-src 'self' https: wss:")
  .replace("frame-src https://www.youtube-nocookie.com", "frame-src https:");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  { key: "X-Frame-Options", value: "DENY" },
];

// Monetag's service worker (public/sw.js) pulls its code from their domain with importScripts.
// It gets its own CSP so the rest of the site keeps the strict one above.
const monetagSwCsp = "default-src 'self'; script-src 'self' https://3nbf4.com; connect-src 'self' https:; img-src 'self' https: data:";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  poweredByHeader: false,
  images: { unoptimized: true }, // TMDB images load from TMDB's CDN directly
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/((?!sw\\.js$).*)", headers: securityHeaders },
      {
        source: "/sw.js",
        headers: [
          ...securityHeaders.filter((h) => h.key !== "Content-Security-Policy"),
          { key: "Content-Security-Policy", value: monetagSwCsp },
          { key: "Cache-Control", value: "no-cache" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      // Later entries override earlier ones for the same header key.
      { source: "/((?!b62125458|api|sw\\.js$).*)", headers: [{ key: "Content-Security-Policy", value: adsEnabled ? publicCsp : siteCsp }] },
      { source: "/b62125458/:path*", headers: [{ key: "Cache-Control", value: "no-store" }, { key: "X-Robots-Tag", value: "noindex" }] },
    ];
  },
};

export default nextConfig;
