import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface CloudRunCalculationRequest {
  tier: 'first_gen' | 'second_gen';
  region: string;
  vcpu_seconds: number;
  memory_gib_seconds: number;
  requests_millions: number;
  include_free_tier: boolean;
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

export async function POST(request: NextRequest): Promise<NextResponse<CalculationResult>> {
  const client = await calculatorPool.connect();
  
  try {
    const body: CloudRunCalculationRequest = await request.json();
    const breakdown: CostBreakdown[] = [];
    let totalMonthlyCost = 0;
    
    // Get Cloud Run pricing
    const pricing = await client.query(
      `SELECT vcpu_price_per_second, memory_price_per_gb_second, request_price_per_million,
              free_tier_vcpu_seconds, free_tier_memory_gb_seconds, free_tier_requests
       FROM cloudrun_pricing 
       WHERE tier = $1 AND region = $2`,
      [body.tier, body.region]
    );
    
    if (pricing.rows.length > 0) {
      const p = pricing.rows[0];
      
      // Calculate billable amounts (after free tier if applicable)
      let billableVcpuSeconds = body.vcpu_seconds;
      let billableMemorySeconds = body.memory_gib_seconds;
      let billableRequests = body.requests_millions * 1000000;
      
      if (body.include_free_tier) {
        billableVcpuSeconds = Math.max(0, body.vcpu_seconds - Number.parseInt(p.free_tier_vcpu_seconds));
        billableMemorySeconds = Math.max(0, body.memory_gib_seconds - Number.parseInt(p.free_tier_memory_gb_seconds));
        billableRequests = Math.max(0, billableRequests - Number.parseInt(p.free_tier_requests));
      }
      
      // vCPU cost
      const vcpuPrice = Number.parseFloat(p.vcpu_price_per_second);
      const vcpuCost = vcpuPrice * billableVcpuSeconds;
      
      breakdown.push({
        label: 'vCPU Time',
        quantity: body.vcpu_seconds,
        unit: 'vCPU-seconds',
        unit_price: vcpuPrice,
        subtotal: vcpuCost,
        details: body.include_free_tier 
          ? `${p.free_tier_vcpu_seconds} free seconds included` 
          : 'No free tier applied'
      });
      
      totalMonthlyCost += vcpuCost;
      
      // Memory cost
      const memPrice = Number.parseFloat(p.memory_price_per_gb_second);
      const memCost = memPrice * billableMemorySeconds;
      
      breakdown.push({
        label: 'Memory Time',
        quantity: body.memory_gib_seconds,
        unit: 'GiB-seconds',
        unit_price: memPrice,
        subtotal: memCost,
        details: body.include_free_tier 
          ? `${p.free_tier_memory_gb_seconds} free GiB-seconds included` 
          : 'No free tier applied'
      });
      
      totalMonthlyCost += memCost;
      
      // Request cost
      const reqPrice = Number.parseFloat(p.request_price_per_million);
      const reqCost = reqPrice * (billableRequests / 1000000);
      
      breakdown.push({
        label: 'Requests',
        quantity: body.requests_millions,
        unit: 'million requests',
        unit_price: reqPrice,
        subtotal: reqCost,
        details: body.include_free_tier 
          ? `${p.free_tier_requests / 1000000}M free requests included` 
          : 'No free tier applied'
      });
      
      totalMonthlyCost += reqCost;
    }
    
    // Get pricing date
    const lastSync = await client.query(
      `SELECT last_synced_at FROM pricing_metadata WHERE service_name = 'cloud_run'`
    );
    
    return NextResponse.json({
      success: true,
      monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
      breakdown,
      pricing_date: lastSync.rows[0]?.last_synced_at?.toISOString() || new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('Cloud Run calculation error:', error);
    return NextResponse.json({
      success: false,
      monthly_cost: 0,
      breakdown: [],
      pricing_date: new Date().toISOString(),
      errors: [error.message]
    }, { status: 400 });
  } finally {
    client.release();
  }
}
