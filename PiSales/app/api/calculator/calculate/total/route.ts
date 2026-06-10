import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface ServiceEstimate {
  service: string;
  monthly_cost: number;
  breakdown: Array<{
    label: string;
    quantity: number;
    unit: string;
    unit_price: number;
    subtotal: number;
    details?: string;
  }>;
}

interface TotalCalculationRequest {
  estimates: ServiceEstimate[];
  discount_percent?: number;
  support_plan?: 'basic' | 'standard' | 'enhanced' | 'premium';
}

interface CalculationResult {
  success: boolean;
  subtotal: number;
  discount_amount: number;
  support_cost: number;
  total_monthly_cost: number;
  total_yearly_cost: number;
  services: ServiceEstimate[];
  pricing_date: string;
  errors?: string[];
}

export async function POST(request: NextRequest): Promise<NextResponse<CalculationResult>> {
  const client = await calculatorPool.connect();
  
  try {
    const body: TotalCalculationRequest = await request.json();
    
    // Calculate subtotal from all services
    const subtotal = body.estimates.reduce((sum, est) => sum + est.monthly_cost, 0);
    
    // Apply discount if specified
    const discountPercent = body.discount_percent || 0;
    const discountAmount = subtotal * (discountPercent / 100);
    
    // Calculate support plan cost
    let supportCost = 0;
    if (body.support_plan) {
      const supportRates: Record<string, number> = {
        basic: 0,           // Free
        standard: 29,       // $29/month base
        enhanced: 500,      // $500/month base or 3% of spend
        premium: 15000      // $15,000/month base or 4% of spend
      };
      
      const baseRate = supportRates[body.support_plan] || 0;
      
      if (body.support_plan === 'enhanced') {
        supportCost = Math.max(baseRate, subtotal * 0.03);
      } else if (body.support_plan === 'premium') {
        supportCost = Math.max(baseRate, subtotal * 0.04);
      } else {
        supportCost = baseRate;
      }
    }
    
    const totalMonthlyCost = subtotal - discountAmount + supportCost;
    const totalYearlyCost = totalMonthlyCost * 12;
    
    // Get latest pricing date
    const lastSync = await client.query(
      `SELECT MAX(last_synced_at) as latest FROM pricing_metadata`
    );
    
    return NextResponse.json({
      success: true,
      subtotal: Math.round(subtotal * 100) / 100,
      discount_amount: Math.round(discountAmount * 100) / 100,
      support_cost: Math.round(supportCost * 100) / 100,
      total_monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
      total_yearly_cost: Math.round(totalYearlyCost * 100) / 100,
      services: body.estimates,
      pricing_date: lastSync.rows[0]?.latest?.toISOString() || new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('Total calculation error:', error);
    return NextResponse.json({
      success: false,
      subtotal: 0,
      discount_amount: 0,
      support_cost: 0,
      total_monthly_cost: 0,
      total_yearly_cost: 0,
      services: [],
      pricing_date: new Date().toISOString(),
      errors: [error.message]
    }, { status: 400 });
  } finally {
    client.release();
  }
}
