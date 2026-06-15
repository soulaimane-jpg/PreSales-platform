import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface BigQueryCalculationRequest {
  service_type: 'editions' | 'on_demand';
  region: string;
  
  // Editions-specific
  edition?: 'standard' | 'enterprise' | 'enterprise_plus';
  commitment?: 'none' | '1_year' | '3_year';
  baseline_slots?: number;
  autoscale_max_slots?: number;
  
  // On-demand specific
  query_data_processed_tib?: number;
  
  // Storage (common)
  active_logical_storage_gib?: number;
  long_term_logical_storage_gib?: number;
  active_physical_storage_gib?: number;
  long_term_physical_storage_gib?: number;
  
  // Streaming
  streaming_inserts_gib?: number;
  streaming_reads_gib?: number;
  
  // BI Engine
  bi_engine_memory_gib?: number;
  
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
    const body: BigQueryCalculationRequest = await request.json();
    const breakdown: CostBreakdown[] = [];
    let totalMonthlyCost = 0;
    const hoursPerMonth = body.hours_per_month || 730;
    
    // 1. Calculate Compute Cost
    if (body.service_type === 'editions' && body.edition && body.baseline_slots) {
      // Get editions pricing
      const editionsPricing = await client.query(
        `SELECT price_per_slot_hour FROM bigquery_editions_pricing 
         WHERE edition = $1 AND commitment = $2 AND region = $3`,
        [body.edition, body.commitment || 'none', body.region]
      );
      
      if (editionsPricing.rows.length > 0) {
        const slotPrice = Number.parseFloat(editionsPricing.rows[0].price_per_slot_hour);
        const slotCost = slotPrice * body.baseline_slots * hoursPerMonth;
        
        breakdown.push({
          label: `${body.edition} Edition Baseline Slots`,
          quantity: body.baseline_slots,
          unit: 'slots',
          unit_price: slotPrice * hoursPerMonth,
          subtotal: slotCost,
          details: `${body.commitment || 'Pay-as-you-go'} commitment @ $${slotPrice}/slot/hour`
        });
        
        totalMonthlyCost += slotCost;
      }
      
      // Autoscale slots (if configured)
      if (body.autoscale_max_slots && body.autoscale_max_slots > body.baseline_slots) {
        // Autoscale uses pay-as-you-go pricing
        const autoscalePricing = await client.query(
          `SELECT price_per_slot_hour FROM bigquery_editions_pricing 
           WHERE edition = $1 AND commitment = 'none' AND region = $2`,
          [body.edition, body.region]
        );
        
        if (autoscalePricing.rows.length > 0) {
          const autoscalePrice = Number.parseFloat(autoscalePricing.rows[0].price_per_slot_hour);
          // Estimate 30% utilization of autoscale capacity
          const estimatedAutoscaleSlots = (body.autoscale_max_slots - body.baseline_slots) * 0.3;
          const autoscaleCost = autoscalePrice * estimatedAutoscaleSlots * hoursPerMonth;
          
          breakdown.push({
            label: `${body.edition} Edition Autoscale (estimated)`,
            quantity: estimatedAutoscaleSlots,
            unit: 'slots',
            unit_price: autoscalePrice * hoursPerMonth,
            subtotal: autoscaleCost,
            details: `Up to ${body.autoscale_max_slots - body.baseline_slots} additional slots @ $${autoscalePrice}/slot/hour`
          });
          
          totalMonthlyCost += autoscaleCost;
        }
      }
    } else if (body.service_type === 'on_demand' && body.query_data_processed_tib) {
      // On-demand query pricing
      const queryPricing = await client.query(
        `SELECT price_per_tib FROM bigquery_query_pricing 
         WHERE region = $1`,
        [body.region]
      );
      
      if (queryPricing.rows.length > 0) {
        const pricePerTib = Number.parseFloat(queryPricing.rows[0].price_per_tib);
        // First 1 TiB free per month
        const billableTib = Math.max(0, body.query_data_processed_tib - 1);
        const queryCost = pricePerTib * billableTib;
        
        breakdown.push({
          label: 'On-Demand Query Processing',
          quantity: body.query_data_processed_tib,
          unit: 'TiB',
          unit_price: pricePerTib,
          subtotal: queryCost,
          details: `First 1 TiB free, then $${pricePerTib}/TiB`
        });
        
        totalMonthlyCost += queryCost;
      }
    }
    
    // 2. Calculate Storage Costs
    const storageTypes = [
      { key: 'active_logical_storage_gib', type: 'active_logical', label: 'Active Logical Storage' },
      { key: 'long_term_logical_storage_gib', type: 'long_term_logical', label: 'Long-term Logical Storage' },
      { key: 'active_physical_storage_gib', type: 'active_physical', label: 'Active Physical Storage' },
      { key: 'long_term_physical_storage_gib', type: 'long_term_physical', label: 'Long-term Physical Storage' }
    ];
    
    for (const storage of storageTypes) {
      const amount = body[storage.key as keyof BigQueryCalculationRequest] as number;
      if (amount && amount > 0) {
        const storagePricing = await client.query(
          `SELECT price_per_gib_month FROM bigquery_storage_pricing 
           WHERE storage_type = $1 AND region = $2`,
          [storage.type, body.region]
        );
        
        if (storagePricing.rows.length > 0) {
          const price = Number.parseFloat(storagePricing.rows[0].price_per_gib_month);
          // First 10 GiB free
          const billableGib = Math.max(0, amount - 10);
          const cost = price * billableGib;
          
          breakdown.push({
            label: storage.label,
            quantity: amount,
            unit: 'GiB',
            unit_price: price,
            subtotal: cost,
            details: `First 10 GiB free`
          });
          
          totalMonthlyCost += cost;
        }
      }
    }
    
    // 3. Calculate Streaming Costs
    if (body.streaming_inserts_gib && body.streaming_inserts_gib > 0) {
      const streamingPricing = await client.query(
        `SELECT price_per_gib FROM bigquery_streaming_pricing 
         WHERE operation_type = 'streaming_inserts' AND region = $1`,
        [body.region]
      );
      
      if (streamingPricing.rows.length > 0) {
        const price = Number.parseFloat(streamingPricing.rows[0].price_per_gib);
        const cost = price * body.streaming_inserts_gib;
        
        breakdown.push({
          label: 'Streaming Inserts',
          quantity: body.streaming_inserts_gib,
          unit: 'GiB',
          unit_price: price,
          subtotal: cost
        });
        
        totalMonthlyCost += cost;
      }
    }
    
    // 4. Calculate BI Engine Cost
    if (body.bi_engine_memory_gib && body.bi_engine_memory_gib > 0) {
      const biEnginePricing = await client.query(
        `SELECT price_per_gib_hour FROM bigquery_bi_engine_pricing 
         WHERE region = $1`,
        [body.region]
      );
      
      if (biEnginePricing.rows.length > 0) {
        const price = Number.parseFloat(biEnginePricing.rows[0].price_per_gib_hour);
        const cost = price * body.bi_engine_memory_gib * hoursPerMonth;
        
        breakdown.push({
          label: 'BI Engine Memory',
          quantity: body.bi_engine_memory_gib,
          unit: 'GiB',
          unit_price: price * hoursPerMonth,
          subtotal: cost,
          details: `$${price}/GiB/hour × ${hoursPerMonth} hours`
        });
        
        totalMonthlyCost += cost;
      }
    }
    
    // Get pricing date
    const lastSync = await client.query(
      `SELECT last_synced_at FROM pricing_metadata WHERE service_name = 'bigquery'`
    );
    
    return NextResponse.json({
      success: true,
      monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
      breakdown,
      pricing_date: lastSync.rows[0]?.last_synced_at?.toISOString() || new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('BigQuery calculation error:', error);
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
