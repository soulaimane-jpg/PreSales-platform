import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface StorageCalculationRequest {
  region: string;
  storage_class: 'standard' | 'nearline' | 'coldline' | 'archive';
  location_type: 'region' | 'dual-region' | 'multi-region';
  storage_size_gib: number;
  class_a_operations_millions?: number;
  class_b_operations_millions?: number;
  data_transfer_gib?: number;
  source_region?: string;
  destination_region?: string;
  apply_free_tier?: boolean;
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

interface FreeTier {
  free_storage_gib: number;
  free_class_a_ops: number;
  free_class_b_ops: number;
  free_egress_gib: number;
}

export async function POST(request: NextRequest): Promise<NextResponse<CalculationResult>> {
  const client = await calculatorPool.connect();
  
  try {
    const body: StorageCalculationRequest = await request.json();
    const breakdown: CostBreakdown[] = [];
    let totalMonthlyCost = 0;
    
    // Query free tier from database
    const freeTierResult = await client.query(
      `SELECT free_storage_gib, free_class_a_ops, free_class_b_ops, free_egress_gib 
       FROM cloud_storage_free_tier 
       WHERE region = $1 AND storage_class = $2`,
      [body.region, body.storage_class]
    );
    
    const freeTier: FreeTier = freeTierResult.rows.length > 0 
      ? {
          free_storage_gib: Number.parseFloat(freeTierResult.rows[0].free_storage_gib) || 0,
          free_class_a_ops: Number.parseInt(freeTierResult.rows[0].free_class_a_ops) || 0,
          free_class_b_ops: Number.parseInt(freeTierResult.rows[0].free_class_b_ops) || 0,
          free_egress_gib: Number.parseFloat(freeTierResult.rows[0].free_egress_gib) || 0,
        }
      : { free_storage_gib: 0, free_class_a_ops: 0, free_class_b_ops: 0, free_egress_gib: 0 };
    
    const applyFreeTier = body.apply_free_tier !== false && freeTierResult.rows.length > 0;
    
    // 1. Calculate Storage Cost from database
    let storagePricing = await client.query(
      `SELECT price_per_gib_month FROM cloud_storage_pricing 
       WHERE storage_class = $1 AND location_type = $2 AND region = $3`,
      [body.storage_class, body.location_type, body.region]
    );
    
    if (storagePricing.rows.length === 0) {
      storagePricing = await client.query(
        `SELECT price_per_gib_month FROM cloud_storage_pricing 
         WHERE storage_class = $1 AND location_type = $2 AND region = 'global'`,
        [body.storage_class, body.location_type]
      );
    }
    
    if (storagePricing.rows.length > 0) {
      const price = Number.parseFloat(storagePricing.rows[0].price_per_gib_month);
      let billableStorage = body.storage_size_gib;
      let freeStorageApplied = 0;
      
      if (applyFreeTier) {
        freeStorageApplied = Math.min(billableStorage, freeTier.free_storage_gib);
        billableStorage = Math.max(0, billableStorage - freeTier.free_storage_gib);
      }
      
      const cost = price * billableStorage;
      
      breakdown.push({
        label: `${body.storage_class} Storage (${body.location_type})`,
        quantity: body.storage_size_gib,
        unit: 'GiB',
        unit_price: price,
        subtotal: cost,
        details: freeStorageApplied > 0 
          ? `${body.location_type} in ${body.region} (${freeStorageApplied} GiB free tier applied)`
          : `${body.location_type} in ${body.region}`
      });
      
      totalMonthlyCost += cost;
    }
    
    // 2. Calculate Class A Operations Cost from database
    if (body.class_a_operations_millions && body.class_a_operations_millions > 0) {
      const opsPricing = await client.query(
        `SELECT price_per_10k_ops FROM cloud_storage_operations_pricing 
         WHERE storage_class = $1 AND operation_type = 'class_a'`,
        [body.storage_class]
      );
      
      if (opsPricing.rows.length > 0) {
        const pricePer10k = Number.parseFloat(opsPricing.rows[0].price_per_10k_ops);
        const totalOps = body.class_a_operations_millions * 1_000_000;
        
        let billableOps = totalOps;
        let freeOpsApplied = 0;
        if (applyFreeTier) {
          freeOpsApplied = Math.min(billableOps, freeTier.free_class_a_ops);
          billableOps = Math.max(0, billableOps - freeTier.free_class_a_ops);
        }
        
        const cost = pricePer10k * (billableOps / 10_000);
        
        breakdown.push({
          label: 'Class A Operations',
          quantity: body.class_a_operations_millions,
          unit: 'million ops',
          unit_price: pricePer10k * 100,
          subtotal: cost,
          details: freeOpsApplied > 0
            ? `Create, list, metadata operations @ $${pricePer10k}/10k ops (${freeOpsApplied.toLocaleString()} free)`
            : `Create, list, metadata operations @ $${pricePer10k}/10k ops`
        });
        
        totalMonthlyCost += cost;
      }
    }
    
    // 3. Calculate Class B Operations Cost from database
    if (body.class_b_operations_millions && body.class_b_operations_millions > 0) {
      const opsPricing = await client.query(
        `SELECT price_per_10k_ops FROM cloud_storage_operations_pricing 
         WHERE storage_class = $1 AND operation_type = 'class_b'`,
        [body.storage_class]
      );
      
      if (opsPricing.rows.length > 0) {
        const pricePer10k = Number.parseFloat(opsPricing.rows[0].price_per_10k_ops);
        const totalOps = body.class_b_operations_millions * 1_000_000;
        
        let billableOps = totalOps;
        let freeOpsApplied = 0;
        if (applyFreeTier) {
          freeOpsApplied = Math.min(billableOps, freeTier.free_class_b_ops);
          billableOps = Math.max(0, billableOps - freeTier.free_class_b_ops);
        }
        
        const cost = pricePer10k * (billableOps / 10_000);
        
        breakdown.push({
          label: 'Class B Operations',
          quantity: body.class_b_operations_millions,
          unit: 'million ops',
          unit_price: pricePer10k * 100,
          subtotal: cost,
          details: freeOpsApplied > 0
            ? `Get, read operations @ $${pricePer10k}/10k ops (${freeOpsApplied.toLocaleString()} free)`
            : `Get, read operations @ $${pricePer10k}/10k ops`
        });
        
        totalMonthlyCost += cost;
      }
    }
    
    // 4. Calculate Data Transfer from database
    if (body.data_transfer_gib && body.data_transfer_gib > 0 && body.source_region && body.destination_region) {
      const sourceRegion = body.source_region;
      const destRegion = body.destination_region;
      
      const transferKey1 = `${sourceRegion}->${destRegion}`;
      const transferKey2 = `${destRegion}->${sourceRegion}`;
      
      const transferPricing = await client.query(
        `SELECT price_per_gib FROM cloud_storage_transfer_pricing 
         WHERE destination = $1 OR destination = $2
         LIMIT 1`,
        [transferKey1, transferKey2]
      );
      
      if (transferPricing.rows.length > 0) {
        const price = Number.parseFloat(transferPricing.rows[0].price_per_gib);
        
        // Note: Free tier (100 GB) only applies to egress to INTERNET, not to data transfer within GCP
        // Data transfer within Google Cloud is always charged at the full rate
        const billableTransfer = body.data_transfer_gib;
        const cost = price * billableTransfer;
        
        breakdown.push({
          label: `Data Transfer (${sourceRegion} → ${destRegion})`,
          quantity: body.data_transfer_gib,
          unit: 'GiB',
          unit_price: price,
          subtotal: cost,
          details: `Inter-region transfer @ $${price}/GiB`
        });
        
        totalMonthlyCost += cost;
      }
    }
    
    // Get pricing date from database
    const lastSync = await client.query(
      `SELECT last_synced_at FROM pricing_metadata WHERE service_name = 'cloud_storage'`
    );
    
    return NextResponse.json({
      success: true,
      monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
      breakdown,
      pricing_date: lastSync.rows[0]?.last_synced_at?.toISOString() || new Date().toISOString()
    });
    
  } catch (error: unknown) {
    console.error('Storage calculation error:', error);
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
