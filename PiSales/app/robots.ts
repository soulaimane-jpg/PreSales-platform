import type { MetadataRoute } from "next";
import { buildRobotsRules, getSiteOrigin } from "@/lib/marketing/seo";

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteOrigin();
  return {
    rules: buildRobotsRules(),
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
