import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";
import crypto from "crypto";

// A new revision per build forces the service worker to re-fetch these
// non-hashed routes, keeping the offline cache up to date.
const revision = crypto.randomUUID();

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
  additionalPrecacheEntries: [
    { url: "/", revision },
    { url: "/editor", revision },
    { url: "/player", revision },
    { url: "/settings", revision },
  ],
});

const nextConfig: NextConfig = {
  /* config options here */
};

export default withSerwist(nextConfig);
