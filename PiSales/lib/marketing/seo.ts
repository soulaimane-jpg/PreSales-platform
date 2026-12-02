import { faqs, productDescription } from "./content";

export function resolveSiteOrigin(value?: string): URL | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return undefined;
    return new URL(url.origin);
  } catch {
    return undefined;
  }
}

export function getSiteOrigin(): string | undefined {
  return (
    resolveSiteOrigin(process.env.SITE_URL) ??
    resolveSiteOrigin(process.env.NEXT_PUBLIC_APP_URL)
  )?.origin;
}

export function buildMarketingSchema(origin?: string) {
  const url = resolveSiteOrigin(origin)?.origin;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "BeforeStack",
        description: productDescription,
        ...(url
          ? {
              "@id": `${url}/#organization`,
              url: `${url}/`,
              logo: `${url}/brand/beforestack-logo.png`,
            }
          : {}),
      },
      {
        "@type": "SoftwareApplication",
        name: "BeforeStack",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        description: productDescription,
        ...(url
          ? {
              "@id": `${url}/#software`,
              url: `${url}/`,
              publisher: { "@id": `${url}/#organization` },
            }
          : {}),
        featureList: [
          "Requirements discovery",
          "Editable cloud architecture design",
          "Cost estimation and design review",
          "RFP analysis and source-referenced proposal preparation",
          "Architecture, Terraform, cost summary, and document exports",
        ],
      },
      {
        "@type": "FAQPage",
        ...(url ? { "@id": `${url}/#faq` } : {}),
        mainEntity: faqs.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
      ...(url
        ? [
            {
              "@type": "WebPage",
              "@id": `${url}/#webpage`,
              url: `${url}/`,
              name: "BeforeStack | AI Cloud Presales & Architecture Software",
              description: productDescription,
              about: { "@id": `${url}/#software` },
              inLanguage: "en",
            },
          ]
        : []),
    ],
  };
}

export function buildPublicSitemap(origin?: string) {
  const url = resolveSiteOrigin(origin)?.origin;
  return url
    ? ["/", "/privacy", "/terms"].map((path) => ({ url: `${url}${path}` }))
    : [];
}

export function buildRobotsRules() {
  return {
    userAgent: "*",
    allow: "/",
    disallow: [
      "/api/",
      "/platform$",
      "/platform/",
      "/enterprise-platform$",
      "/enterprise-platform/",
      "/design-architecture$",
      "/design-architecture/",
      "/client/",
      "/auth/",
      "/login",
      "/signup",
      "/forgot-password",
      "/verify-email",
      "/diana$",
      "/diana/",
    ],
  };
}
