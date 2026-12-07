import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AeroDrift",
    short_name: "AeroDrift",
    description: "Search flights, plan trips, and manage travel bookings.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#111914",
    theme_color: "#17372c",
    categories: ["travel"],
    icons: [
      {
        src: "/icons/aerodrift-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/aerodrift-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
