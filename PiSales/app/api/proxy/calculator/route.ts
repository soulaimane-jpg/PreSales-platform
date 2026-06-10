import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const provider = searchParams.get('provider') || 'gcp';
  
  const urls: Record<string, string> = {
    gcp: 'https://cloud.google.com/products/calculator?hl=en',
    aws: 'https://calculator.aws/',
    azure: 'https://azure.microsoft.com/en-us/pricing/calculator/',
  };
  
  const targetUrl = urls[provider] || urls.gcp;
  
  try {
    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
      },
    });
    
    if (!response.ok) {
      return NextResponse.json({ error: 'Failed to fetch calculator' }, { status: response.status });
    }
    
    let html = await response.text();
    
    // Inject base tag to fix relative URLs
    const baseUrl = new URL(targetUrl).origin;
    html = html.replace(/<head>/i, `<head><base href="${baseUrl}/" target="_self">`);
    
    // Return HTML with proper headers (no X-Frame-Options)
    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error) {
    console.error('Proxy error:', error);
    return NextResponse.json({ error: 'Proxy failed' }, { status: 500 });
  }
}
