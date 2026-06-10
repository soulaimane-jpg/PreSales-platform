import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL
});

// GET /api/calculator/pricing/cloudrun
// Returns all Cloud Run pricing data for frontend
export async function GET(request: NextRequest) {
  const client = await calculatorPool.connect();
  
  try {
    const { searchParams } = new URL(request.url);
    const region = searchParams.get('region');
    const tier = searchParams.get('tier');
    
    // Get Cloud Run pricing
    const pricingQuery = region
      ? `SELECT * FROM cloudrun_pricing WHERE region = $1 ORDER BY tier`
      : `SELECT * FROM cloudrun_pricing ORDER BY tier, region`;
    const pricing = await client.query(pricingQuery, region ? [region] : []);
    
    // Filter by tier if specified
    let filteredPricing = pricing.rows;
    if (tier) {
      filteredPricing = filteredPricing.filter(
        (row: { tier: string }) => row.tier === tier
      );
    }
    
    return NextResponse.json({
      success: true,
      data: {
        pricing: filteredPricing
      }
    });
    
  } catch (error: any) {
    console.error('Error fetching Cloud Run pricing:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  } finally {
    client.release();
  }
}
