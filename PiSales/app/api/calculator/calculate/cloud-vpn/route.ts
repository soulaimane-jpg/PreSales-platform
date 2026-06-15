import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface CloudVPNCalculationRequest {
  region: string;
  number_of_tunnels: number;
}

interface CostBreakdown {
  label: string;
  quantity: number;
  unit: string;
  unit_price: number;
  subtotal: number;
  details?: string;
}

interface CalculationResult {
  success: boolean;
  monthly_cost: number;
  breakdown: CostBreakdown[];
  pricing_date: string;
  errors?: string[];
}

const HOURS_PER_MONTH = 730;

export async function POST(request: NextRequest): Promise<NextResponse<CalculationResult>> {
  const client = await calculatorPool.connect();
  
  try {
    const body: CloudVPNCalculationRequest = await request.json();
    const breakdown: CostBreakdown[] = [];
    let totalMonthlyCost = 0;

    // Get pricing from database
    const vpnPricing = await client.query(
      `SELECT tunnel_price_per_hour FROM cloud_vpn_pricing WHERE region = $1`,
      [body.region]
    );
    
    if (vpnPricing.rows.length === 0) {
      return NextResponse.json({
        success: false,
        monthly_cost: 0,
        breakdown: [],
        pricing_date: new Date().toISOString(),
        errors: [`No pricing found for region: ${body.region}. Please run database initialization.`]
      }, { status: 400 });
    }
    
    const tunnelPricePerHour = Number.parseFloat(vpnPricing.rows[0].tunnel_price_per_hour);

    // Calculate VPN tunnel cost
    const numberOfTunnels = body.number_of_tunnels || 1;
    const monthlyTunnelCost = tunnelPricePerHour * HOURS_PER_MONTH * numberOfTunnels;

    breakdown.push({
      label: 'VPN Tunnels',
      quantity: numberOfTunnels,
      unit: 'tunnels',
      unit_price: tunnelPricePerHour,
      subtotal: monthlyTunnelCost,
      details: `${numberOfTunnels} tunnel(s) × ${HOURS_PER_MONTH} hours × $${tunnelPricePerHour.toFixed(4)}/hour`
    });

    totalMonthlyCost += monthlyTunnelCost;

    // Get pricing date from database
    let pricingDate = new Date().toISOString();
    try {
      const lastSync = await client.query(
        `SELECT last_synced_at FROM pricing_metadata WHERE service_name = 'cloud_vpn'`
      );
      if (lastSync.rows[0]?.last_synced_at) {
        pricingDate = lastSync.rows[0].last_synced_at.toISOString();
      }
    } catch {
      // Use current date if query fails
    }

    return NextResponse.json({
      success: true,
      monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
      breakdown,
      pricing_date: pricingDate
    });

  } catch (error: unknown) {
    console.error('Cloud VPN calculation error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({
      success: false,
      monthly_cost: 0,
      breakdown: [],
      pricing_date: new Date().toISOString(),
      errors: [errorMessage]
    }, { status: 400 });
  } finally {
    client.release();
  }
}
