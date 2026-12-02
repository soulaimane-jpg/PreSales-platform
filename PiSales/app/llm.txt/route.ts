import { buildProductText } from "@/lib/marketing/content";

export const dynamic = "force-static";

export function GET() {
  return new Response(buildProductText(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
