import { colors } from "@oddly/ui-tokens";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OmeTwin",
    short_name: "OmeTwin",
    description: "Five picks. About 30 seconds. One stranger twin anywhere in the world.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: colors.cream,
    theme_color: colors.violet,
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
