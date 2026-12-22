import type { NextConfig } from "next";

// L'application est intégralement dynamique (session admin via cookies,
// photos et correspondances récupérées à la demande) : les fonctionnalités
// expérimentales de mise en cache/pré-rendu partiel de Next.js n'apportent
// rien ici et compliquent inutilement le build.
const nextConfig: NextConfig = {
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
