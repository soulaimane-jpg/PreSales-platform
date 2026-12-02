const { test } = require("node:test");
const assert = require("node:assert/strict");
require("ts-node").register({
  transpileOnly: true,
  compilerOptions: { module: "CommonJS", moduleResolution: "node" },
});
const {
  resolveSiteOrigin,
  buildMarketingSchema,
  buildPublicSitemap,
  buildRobotsRules,
} = require("../lib/marketing/seo.ts");
const { faqs, productDescription } = require("../lib/marketing/content.ts");

test("canonical origin rejects invalid URLs and credentials rather than inventing a domain", () => {
  for (const value of [
    undefined,
    "",
    "not-a-domain",
    "javascript:alert(1)",
    "https://name:secret@example.com",
  ])
    assert.equal(resolveSiteOrigin(value), undefined);
  assert.equal(
    resolveSiteOrigin("https://beforestack.example/path?q=1#anchor")?.origin,
    "https://beforestack.example",
  );
});
test("schema answers are exactly the visible FAQ answers and avoid unsupported commercial claims", () => {
  const schema = buildMarketingSchema("https://beforestack.example");
  const faq = schema["@graph"].find((item) => item["@type"] === "FAQPage");
  assert.deepEqual(
    faq.mainEntity.map((item) => [item.name, item.acceptedAnswer.text]),
    faqs.map((item) => [item.question, item.answer]),
  );
  const app = schema["@graph"].find(
    (item) => item["@type"] === "SoftwareApplication",
  );
  assert.equal(app.description, productDescription);
  assert.equal(app.offers, undefined);
  assert.equal(app.aggregateRating, undefined);
  assert.equal(
    schema["@graph"].some((item) =>
      JSON.stringify(item).includes("pisales.cloud"),
    ),
    false,
  );
});
test("unknown production domain omits URL identities, and sitemap contains only public marketing pages", () => {
  assert.deepEqual(buildPublicSitemap(undefined), []);
  const schema = JSON.stringify(buildMarketingSchema(undefined));
  assert.equal(schema.includes("localhost"), false);
  assert.equal(schema.includes("example.com"), false);
  const sitemap = buildPublicSitemap("https://beforestack.example");
  assert.deepEqual(
    sitemap.map((item) => new URL(item.url).pathname),
    ["/", "/privacy", "/terms"],
  );
  assert.equal(
    sitemap.some((item) =>
      /login|signup|platform|api|diana/.test(new URL(item.url).pathname),
    ),
    false,
  );
});
test("one crawler policy protects application paths without permissive bot-specific exceptions", () => {
  const rules = buildRobotsRules();
  assert.equal(rules.userAgent, "*");
  for (const path of [
    "/api/",
    "/platform/",
    "/enterprise-platform/",
    "/client/",
  ])
    assert.ok(rules.disallow.includes(path));
  for (const root of [
    "/platform",
    "/enterprise-platform",
    "/design-architecture",
    "/diana",
  ]) {
    assert.ok(rules.disallow.includes(`${root}$`));
    assert.ok(rules.disallow.includes(`${root}/`));
  }
  assert.equal(rules.allow, "/");
});
