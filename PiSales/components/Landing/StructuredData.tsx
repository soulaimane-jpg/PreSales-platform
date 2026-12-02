import { buildMarketingSchema, getSiteOrigin } from "@/lib/marketing/seo";

export default function StructuredData() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(buildMarketingSchema(getSiteOrigin())).replace(
          /</g,
          "\\u003c",
        ),
      }}
    />
  );
}
