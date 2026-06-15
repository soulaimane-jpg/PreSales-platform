import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface CloudSQLCalculationRequest {
  database_engine: 'mysql' | 'postgresql' | 'sqlserver';
  tier: string;
  region: string;
  instance_count: number;
  high_availability: boolean;
  storage_type: 'ssd' | 'hdd';
  storage_size_gb: number;
  backup_size_gb?: number;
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
    const body: CloudSQLCalculationRequest = await request.json();
    const breakdown: CostBreakdown[] = [];
    let totalMonthlyCost = 0;
    const hoursPerMonth = body.hours_per_month || 730;
    
    // 1. Calculate Instance Cost
    const instancePricing = await client.query(
      `SELECT price_per_hour, ha_multiplier, vcpus, memory_gb 
       FROM cloudsql_instance_pricing 
       WHERE database_engine = $1 AND tier = $2 AND region = $3`,
      [body.database_engine, body.tier, body.region]
    );
    
    if (instancePricing.rows.length > 0) {
      const pricing = instancePricing.rows[0];
      let hourlyPrice = Number.parseFloat(pricing.price_per_hour);
      
      // Apply HA multiplier if enabled
      if (body.high_availability) {
        hourlyPrice *= Number.parseFloat(pricing.ha_multiplier || 2);
      }
      
      const instanceCost = hourlyPrice * hoursPerMonth * body.instance_count;
      
      breakdown.push({
        label: `${body.database_engine.toUpperCase()} Instance (${body.tier})`,
        quantity: body.instance_count,
        unit: 'instance',
        unit_price: hourlyPrice * hoursPerMonth,
        subtotal: instanceCost,
        details: `${pricing.vcpus} vCPUs, ${pricing.memory_gb} GB RAM${body.high_availability ? ', HA enabled' : ''}`
      });
      
      totalMonthlyCost += instanceCost;
    }
    
    // 2. Calculate Storage Cost
    const storagePricing = await client.query(
      `SELECT price_per_gb_month FROM cloudsql_storage_pricing 
       WHERE database_engine = $1 AND storage_type = $2 AND region = $3`,
      [body.database_engine, body.storage_type, body.region]
    );
    
    if (storagePricing.rows.length > 0) {
      const price = Number.parseFloat(storagePricing.rows[0].price_per_gb_month);
      let storageCost = price * body.storage_size_gb * body.instance_count;
      
      // HA doubles storage cost
      if (body.high_availability) {
        storageCost *= 2;
      }
      
      const storageBreakdown: CostBreakdown = {
        label: `${body.storage_type.toUpperCase()} Storage`,
        quantity: body.storage_size_gb * body.instance_count * (body.high_availability ? 2 : 1),
        unit: 'GB',
        unit_price: price,
        subtotal: storageCost
      };
      if (body.high_availability) {
        storageBreakdown.details = 'Doubled for HA';
      }
      breakdown.push(storageBreakdown);
      
      totalMonthlyCost += storageCost;
    }
    
    // 3. Calculate Backup Cost (if specified)
    if (body.backup_size_gb && body.backup_size_gb > 0) {
      // Backup pricing is typically similar to storage pricing
      const backupPrice = 0.08; // Default backup price per GB
      const backupCost = backupPrice * body.backup_size_gb;
      
      breakdown.push({
        label: 'Automated Backups',
        quantity: body.backup_size_gb,
        unit: 'GB',
        unit_price: backupPrice,
        subtotal: backupCost,
        details: 'Point-in-time recovery enabled'
      });
      
      totalMonthlyCost += backupCost;
    }
    
    // Get pricing date
    const lastSync = await client.query(
      `SELECT last_synced_at FROM pricing_metadata WHERE service_name = 'cloud_sql'`
    );
    
    return NextResponse.json({
      success: true,
      monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
      breakdown,
      pricing_date: lastSync.rows[0]?.last_synced_at?.toISOString() || new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('Cloud SQL calculation error:', error);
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
