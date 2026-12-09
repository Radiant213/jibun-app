import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nadi — Manajemen Diri",
    short_name: "Nadi",
    description: "Tugas, kalender habit & agenda, keuangan, fokus SNBT, target tahunan, dan workout.",
    start_url: "/",
    display: "standalone",
    background_color: "#FFF7FA",
    theme_color: "#EC4899",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
