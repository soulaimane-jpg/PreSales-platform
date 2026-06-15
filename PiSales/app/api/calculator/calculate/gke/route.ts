import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface GKECalculationRequest {
  cluster_type: 'autopilot' | 'standard';
  tier: 'free' | 'standard' | 'enterprise';
  region: string;
  cluster_count: number;
  
  // Autopilot-specific
  compute_class?: string;
  vcpu_hours?: number;
  memory_gib_hours?: number;
  
  // Standard-specific (uses Compute Engine pricing)
  node_count?: number;
  machine_type?: string;
  
  hours_per_month?: number;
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
    const body: GKECalculationRequest = await request.json();
    const breakdown: CostBreakdown[] = [];
    let totalMonthlyCost = 0;
    const hoursPerMonth = body.hours_per_month || 730;
    
    // 1. Calculate Cluster Management Fee
    const mgmtPricing = await client.query(
      `SELECT price_per_hour FROM gke_management_pricing 
       WHERE cluster_type = $1 AND tier = $2 AND region = $3`,
      [body.cluster_type, body.tier, body.region]
    );
    
    if (mgmtPricing.rows.length > 0) {
      const hourlyPrice = Number.parseFloat(mgmtPricing.rows[0].price_per_hour);
      const mgmtCost = hourlyPrice * hoursPerMonth * body.cluster_count;
      
      if (hourlyPrice > 0) {
        breakdown.push({
          label: `GKE ${body.cluster_type} Cluster Management (${body.tier})`,
          quantity: body.cluster_count,
          unit: 'cluster',
          unit_price: hourlyPrice * hoursPerMonth,
          subtotal: mgmtCost,
          details: `$${hourlyPrice}/hour per cluster`
        });
        
        totalMonthlyCost += mgmtCost;
      } else {
        breakdown.push({
          label: `GKE ${body.cluster_type} Cluster Management (${body.tier})`,
          quantity: body.cluster_count,
          unit: 'cluster',
          unit_price: 0,
          subtotal: 0,
          details: 'Free tier - no management fee'
        });
      }
    }
    
    // 2. Calculate Autopilot Compute Cost
    if (body.cluster_type === 'autopilot' && body.compute_class) {
      const autopilotPricing = await client.query(
        `SELECT vcpu_price_per_hour, memory_price_per_gb_hour, ephemeral_storage_price 
         FROM gke_autopilot_pricing 
         WHERE compute_class = $1 AND region = $2`,
        [body.compute_class, body.region]
      );
      
      if (autopilotPricing.rows.length > 0) {
        const pricing = autopilotPricing.rows[0];
        
        // vCPU cost
        if (body.vcpu_hours && body.vcpu_hours > 0) {
          const vcpuPrice = Number.parseFloat(pricing.vcpu_price_per_hour);
          const vcpuCost = vcpuPrice * body.vcpu_hours;
          
          breakdown.push({
            label: `Autopilot vCPU (${body.compute_class})`,
            quantity: body.vcpu_hours,
            unit: 'vCPU-hours',
            unit_price: vcpuPrice,
            subtotal: vcpuCost,
            details: `$${vcpuPrice}/vCPU-hour`
          });
          
          totalMonthlyCost += vcpuCost;
        }
        
        // Memory cost
        if (body.memory_gib_hours && body.memory_gib_hours > 0) {
          const memPrice = Number.parseFloat(pricing.memory_price_per_gb_hour);
          const memCost = memPrice * body.memory_gib_hours;
          
          breakdown.push({
            label: `Autopilot Memory (${body.compute_class})`,
            quantity: body.memory_gib_hours,
            unit: 'GiB-hours',
            unit_price: memPrice,
            subtotal: memCost,
            details: `$${memPrice}/GiB-hour`
          });
          
          totalMonthlyCost += memCost;
        }
      }
    }
    
    // 3. For Standard clusters, compute cost comes from Compute Engine
    // This would typically be calculated separately via the compute calculator
    if (body.cluster_type === 'standard' && body.node_count && body.machine_type) {
      breakdown.push({
        label: 'Node Compute Cost',
        quantity: body.node_count,
        unit: 'nodes',
        unit_price: 0,
        subtotal: 0,
        details: `${body.machine_type} - Calculate via Compute Engine pricing`
      });
    }
    
    // Get pricing date
    const lastSync = await client.query(
      `SELECT last_synced_at FROM pricing_metadata WHERE service_name = 'gke'`
    );
    
    return NextResponse.json({
      success: true,
      monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
      breakdown,
      pricing_date: lastSync.rows[0]?.last_synced_at?.toISOString() || new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('GKE calculation error:', error);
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
