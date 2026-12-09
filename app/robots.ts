import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/#*"],
        disallow: ["/admin/", "/productores", "/change-password", "/register", "/maintenance"],
      },
    ],
    sitemap: "https://sosagro.vercel.app/sitemap.xml",
  };
}
