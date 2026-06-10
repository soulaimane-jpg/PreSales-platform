import { NextRequest, NextResponse } from 'next/server';

// Proxy to cloud-armor-calculator backend (Playwright automation)
const CALCULATOR_API = 'http://localhost:3001';

// Open browser session and fill form (keeps browser open)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = body.action || 'calculate'; // 'open', 'calculate', 'close'
    
    // Map our format to cloud-armor-calculator format
    const calculatorRequest = {
      serviceTier: body.serviceTier || 'Standard',
      globalRequests: body.globalRequests || 0,
      globalRequestsUnit: body.globalRequestsUnit || 'Million',
      regionalRequests: body.regionalRequests || 0,
      regionalRequestsUnit: body.regionalRequestsUnit || 'Million',
      securityPolicies: body.securityPolicies || 0,
      rules: body.rules || 0,
    };

    let endpoint = '/api/calculate';
    
    if (action === 'open') {
      endpoint = '/api/open';
      console.log('Opening browser session with:', calculatorRequest);
    } else if (action === 'calculate') {
      endpoint = '/api/calculate-session';
      console.log('Calculating with session:', calculatorRequest);
    } else if (action === 'close') {
      endpoint = '/api/close';
      console.log('Closing browser session');
    }

    const response = await fetch(`${CALCULATOR_API}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(calculatorRequest),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || errorData.error || `Calculator API error: ${response.status}`);
    }

    const result = await response.json();
    
    return NextResponse.json({
      success: true,
      totalCost: result.totalCost,
      shareableLink: result.shareableLink,
      sessionId: result.sessionId,
      ...result,
    });

  } catch (error: any) {
    console.error('Cloud Armor Playwright calculator error:', error);
    
    // Check if calculator backend is running
    if (error.code === 'ECONNREFUSED' || error.message?.includes('ECONNREFUSED')) {
      return NextResponse.json({
        success: false,
        error: 'Cloud Armor calculator backend is not running. Please start it with: cd cloud-armor-calculator/backend && npm start',
      }, { status: 503 });
    }
    
    return NextResponse.json({
      success: false,
      error: error.message || 'Failed to calculate pricing',
    }, { status: 500 });
  }
}
