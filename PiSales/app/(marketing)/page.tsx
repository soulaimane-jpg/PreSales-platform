import type { Metadata } from "next";
import BeforeStackLanding from "@/components/Landing/BeforeStack/BeforeStackLanding";
import StructuredData from "@/components/Landing/StructuredData";
import { getSiteOrigin } from "@/lib/marketing/seo";

const title = "BeforeStack | AI Cloud Presales & Architecture Software";
const description =
  "BeforeStack connects cloud requirements discovery, editable architecture design, cost estimation, and RFP proposal preparation for presales teams.";

export function generateMetadata(): Metadata {
  const origin = getSiteOrigin();
  const home = origin ? `${origin}/` : undefined;
  const socialImage = origin
    ? `${origin}/brand/beforestack-share.png`
    : undefined;
  return {
    title,
    description,
    ...(home ? { alternates: { canonical: home } } : {}),
    icons: { icon: { url: "/brand/beforestack-mark.png", type: "image/png" } },
    openGraph: {
      type: "website",
      siteName: "BeforeStack",
      title,
      description,
      ...(home ? { url: home } : {}),
      ...(socialImage
        ? {
            images: [
              {
                url: socialImage,
                width: 1200,
                height: 630,
                alt: "BeforeStack",
              },
            ],
          }
        : {}),
    },
    twitter: {
      card: socialImage ? "summary_large_image" : "summary",
      title,
      description,
      ...(socialImage
        ? { images: [{ url: socialImage, alt: "BeforeStack" }] }
        : {}),
    },
  };
}

export default function LandingPage() {
  return (
    <>
      <StructuredData />
      <BeforeStackLanding />
    </>
  );
}
