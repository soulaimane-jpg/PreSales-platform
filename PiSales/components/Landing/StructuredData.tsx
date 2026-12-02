export default function StructuredData() {
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "BeforeStack",
        description:
          "AI-powered presales workspace for cloud solution architects and teams",
      },
      {
        "@type": "SoftwareApplication",
        name: "BeforeStack",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        description:
          "Design multi-cloud architectures, compare estimated costs, validate designs, and create proposals with Diana AI.",
        offers: {
          "@type": "Offer",
          name: "Free",
          price: "0",
          priceCurrency: "USD",
        },
        featureList: [
          "Multi-cloud architecture design across AWS, Google Cloud, and Microsoft Azure",
          "AI requirements gathering with Diana",
          "Cost estimation and scenario comparison",
          "Architecture validation",
          "Proposal generation and Terraform export",
        ],
      },
    ],
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
