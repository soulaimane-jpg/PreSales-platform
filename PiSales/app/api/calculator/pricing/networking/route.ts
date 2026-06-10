import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL
});

// GET /api/calculator/pricing/networking
// Returns all Networking pricing data for frontend
export async function GET(request: NextRequest) {
  const client = await calculatorPool.connect();
  
  try {
    const { searchParams } = new URL(request.url);
    const region = searchParams.get('region');
    
    // Get egress pricing
    const egressQuery = region
      ? `SELECT * FROM network_egress_pricing WHERE source_region = $1 ORDER BY egress_type, tier_start_gb`
      : `SELECT * FROM network_egress_pricing ORDER BY egress_type, source_region, tier_start_gb`;
    const egressPricing = await client.query(egressQuery, region ? [region] : []);
    
    // Get load balancer pricing
    const lbQuery = region
      ? `SELECT * FROM load_balancer_pricing WHERE region = $1 ORDER BY lb_type, component`
      : `SELECT * FROM load_balancer_pricing ORDER BY lb_type, component, region`;
    const lbPricing = await client.query(lbQuery, region ? [region] : []);
    
    // Get Cloud NAT pricing
    const natQuery = region
      ? `SELECT * FROM cloud_nat_pricing WHERE region = $1`
      : `SELECT * FROM cloud_nat_pricing ORDER BY region`;
    const natPricing = await client.query(natQuery, region ? [region] : []);
    
    // Get Cloud CDN pricing
    const cdnQuery = region
      ? `SELECT * FROM cloud_cdn_pricing WHERE region = $1`
      : `SELECT * FROM cloud_cdn_pricing ORDER BY region`;
    const cdnPricing = await client.query(cdnQuery, region ? [region] : []);
    
    // Get Cloud DNS pricing (not region-specific)
    const dnsPricing = await client.query(
      `SELECT * FROM cloud_dns_pricing ORDER BY zone_type`
    );
    
    return NextResponse.json({
      success: true,
      data: {
        egress_pricing: egressPricing.rows,
        load_balancer_pricing: lbPricing.rows,
        nat_pricing: natPricing.rows,
        cdn_pricing: cdnPricing.rows,
        dns_pricing: dnsPricing.rows
      }
    });
    
  } catch (error: any) {
    console.error('Error fetching networking pricing:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  } finally {
    client.release();
  }
}
