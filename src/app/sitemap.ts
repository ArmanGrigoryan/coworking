import type { MetadataRoute } from "next";
import { locales, siteUrl } from "@/lib/site";

// Public pages only. The pass page of a booking is a private link; thank-you pages, admin and login are excluded.
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["", "/plans", "/tour", "/pass", "/contact"];
  return paths.flatMap((p) =>
    locales.map((l) => ({
      url: `${siteUrl}/${l}${p}`,
      changeFrequency: "weekly" as const,
      priority: p === "" ? 1 : 0.8,
      alternates: { languages: Object.fromEntries(locales.map((x) => [x, `${siteUrl}/${x}${p}`])) },
    })),
  );
}
