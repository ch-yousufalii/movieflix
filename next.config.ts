import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

// Pages are cached and prerendered, so a per-request nonce isn't possible without making every
// page dynamic. Inline scripts are limited to Next's own bootstrap and our JSON-LD.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://image.tmdb.org https://i.ytimg.com https://pub-d61b25fecbf14204ab5585517b48e41d.r2.dev",
  `connect-src 'self'${dev ? " ws:" : ""}`,
  "frame-src https://www.youtube-nocookie.com https://drive.google.com https://player.vimeo.com https://archive.org https://movieboxhd.net",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

// Public pages also load Google Tag Manager, GA4 and Google Ads (app/_components/google-tags.tsx), per Google's
// CSP guide.
const googleScript = "https://www.youtube.com/iframe_api https://www.youtube.com/s/player/ https://www.googletagmanager.com https://googleads.g.doubleclick.net https://www.google.com";
const googleConnect = "https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://www.google.com https://*.doubleclick.net https://pagead2.googlesyndication.com";
// Google Ads pixels come from the visitor's country domain (www.google.com.pk, .co.uk, …), which can't be listed.
const googleImg = "https:";
const googleFrame = "https://www.googletagmanager.com https://td.doubleclick.net https://*.doubleclick.net";
// Uploaded videos stream straight from R2 using temporary links.
const mediaOrigin = "https://*.r2.cloudflarestorage.com";
const siteCsp = csp
  .replace("script-src 'self' 'unsafe-inline'", `script-src 'self' 'unsafe-inline' ${googleScript}`)
  .replace(/img-src 'self' data: ([^;]*)/, `img-src 'self' data: $1 ${googleImg}`)
  .replace(/connect-src 'self'/, `connect-src 'self' ${googleConnect} https://formspree.io ${mediaOrigin}`)
  .replace("frame-src https://www.youtube-nocookie.com", `frame-src 'self' https://www.youtube-nocookie.com ${googleFrame} https://movieflix-five-nu.vercel.app`)
  + `; media-src 'self' blob: ${mediaOrigin}`;

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  { key: "X-Frame-Options", value: "DENY" },
];

// Ads are framed from a second address of this project (app/_lib/site.ts), so they keep their own storage.
const adHost = "movieflix-five-nu.vercel.app";
const onAdHost = [{ type: "host" as const, value: adHost.replaceAll(".", "\\.") }];
const adCsp = (sandbox: string, ancestors: string) => ({ key: "Content-Security-Policy", value: `sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox${sandbox}; default-src https: data: blob: 'unsafe-inline' 'unsafe-eval'; frame-ancestors ${ancestors}` });

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  poweredByHeader: false,
  images: { unoptimized: true }, // TMDB images load from TMDB's CDN directly
  turbopack: {
    rules: {
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // team.movieflix.xyz serves the admin; the rewrite runs at the edge, not in a function.
  async rewrites() {
    return { beforeFiles: [{ source: "/", has: [{ type: "host" as const, value: "team\\.(movieflix\\.xyz|localhost)" }], destination: "/team" }], afterFiles: [], fallback: [] };
  },
  async headers() {
    const localStreams = process.env.LOCAL_ADMIN_ENABLED === "true" && !process.env.VERCEL;
    const pageCsp = localStreams ? siteCsp.replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:3011").replace("media-src 'self'", "media-src 'self' http://127.0.0.1:3011") : siteCsp;
    return [
      { source: "/((?!sw\\.js$|ad-frame\\.html$).*)", headers: securityHeaders },
      {
        source: "/sw.js",
        headers: [
          ...securityHeaders,
          { key: "Cache-Control", value: "no-cache" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      // Later entries override earlier ones for the same header key.
      { source: "/((?!sw\\.js$|ad-frame\\.html$).*)", headers: [{ key: "Content-Security-Policy", value: siteCsp }] },
      ...(localStreams ? [{
        source: "/((?!sw\\.js$).*)",
        headers: [{ key: "Content-Security-Policy", value: pageCsp }],
      }] : []),
      { source: "/:kind(movie|tv)/:id", headers: [{
        key: "Content-Security-Policy",
        value: pageCsp.replace("frame-src ", "frame-src https://vidrock.to https://vidsrc.sh https://primesrc.me https://111movies.net https://player.vidmario.net https://vidnest.fun "),
      }] },
      { source: "/ad-frame.html", missing: onAdHost, headers: [...securityHeaders.filter((h) => !["X-Frame-Options", "Content-Security-Policy"].includes(h.key)), { key: "X-Frame-Options", value: "SAMEORIGIN" }, adCsp("", "'self'")] },
      { source: "/ad-frame.html", has: onAdHost, headers: [adCsp(" allow-same-origin", "https://www.movieflix.xyz https://movieflix.xyz")] },
    ];
  },
};

export default nextConfig;
