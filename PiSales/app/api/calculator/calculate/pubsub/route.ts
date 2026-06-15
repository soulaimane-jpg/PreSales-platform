import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface PubSubCalculationRequest {
  published_data_gib_daily: number;
  message_delivery_type: 'basic' | 'bigquery';
  topic_retention_days: number;
  number_of_subscriptions: number;
  retained_ack_subscriptions: number;
  retention_window_days: number;
  snapshots_per_month: number;
  snapshot_retention_days: number;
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
    const body: PubSubCalculationRequest = await request.json();
    const breakdown: CostBreakdown[] = [];
    let totalMonthlyCost = 0;
    
    // Get message delivery pricing from database based on delivery type
    const deliveryType = body.message_delivery_type === 'bigquery' 
      ? 'message_delivery_bigquery' 
      : 'message_delivery_basic';
    
    const deliveryPricing = await client.query(
      `SELECT price, unit FROM pubsub_pricing 
       WHERE operation_type = $1 AND region = 'global'`,
      [deliveryType]
    );
    
    // Calculate monthly data volume (daily * 30 days)
    const monthlyDataGib = body.published_data_gib_daily * 30;
    
    // 1. Message Delivery Cost
    // Each subscription receives a copy of the published data
    const numSubscriptions = body.number_of_subscriptions ?? 0;
    
    if (deliveryPricing.rows.length > 0 && monthlyDataGib > 0) {
      const pricePerTib = Number.parseFloat(deliveryPricing.rows[0].price);
      
      // Total delivered data = published data × number of subscriptions
      const totalDeliveredGib = monthlyDataGib * numSubscriptions;
      
      // First 10 GiB free per month
      const freeGib = 10;
      const billableGib = Math.max(0, totalDeliveredGib - freeGib);
      const billableTib = billableGib / 1024;
      
      const cost = pricePerTib * billableTib;
      
      breakdown.push({
        label: body.message_delivery_type === 'bigquery' ? 'BigQuery Subscriptions' : 'Message Delivery',
        quantity: totalDeliveredGib,
        unit: 'GiB/month',
        unit_price: pricePerTib / 1024, // Price per GiB
        subtotal: cost,
        details: numSubscriptions > 1
          ? `${monthlyDataGib.toFixed(2)} GiB × ${numSubscriptions} subscriptions = ${totalDeliveredGib.toFixed(2)} GiB, ${freeGib} GiB free, ${billableGib.toFixed(2)} GiB billed`
          : billableGib < totalDeliveredGib 
            ? `${freeGib} GiB free tier applied, ${billableGib.toFixed(2)} GiB billed`
            : `${totalDeliveredGib.toFixed(2)} GiB @ $${(pricePerTib / 1024).toFixed(4)}/GiB`
      });
      
      totalMonthlyCost += cost;
    }
    
    // 2. Topic Message Storage (retained messages)
    if (body.topic_retention_days > 0) {
      // Get topic storage pricing from database
      const storagePricing = await client.query(
        `SELECT price, unit FROM pubsub_pricing 
         WHERE operation_type = 'topic_storage' AND region = 'global'`
      );
      
      if (storagePricing.rows.length > 0) {
        const pricePerGibMonth = Number.parseFloat(storagePricing.rows[0].price);
        // Estimate storage: daily data * retention days
        const avgStorageGib = body.published_data_gib_daily * body.topic_retention_days;
        const cost = pricePerGibMonth * avgStorageGib;
        
        breakdown.push({
          label: 'Topic Message Storage',
          quantity: avgStorageGib,
          unit: 'GiB',
          unit_price: pricePerGibMonth,
          subtotal: cost,
          details: `${body.topic_retention_days} days retention`
        });
        
        totalMonthlyCost += cost;
      }
    }
    
    // 3. Subscription Message Storage (retained acknowledged messages)
    if (body.retained_ack_subscriptions > 0 && body.retention_window_days > 0) {
      const storagePricing = await client.query(
        `SELECT price, unit FROM pubsub_pricing 
         WHERE operation_type = 'subscription_storage' AND region = 'global'`
      );
      
      if (storagePricing.rows.length > 0) {
        const pricePerGibMonth = Number.parseFloat(storagePricing.rows[0].price);
        // Estimate: daily data * retention days * number of subscriptions
        const avgStorageGib = body.published_data_gib_daily * body.retention_window_days * body.retained_ack_subscriptions;
        const cost = pricePerGibMonth * avgStorageGib;
        
        breakdown.push({
          label: 'Retained Acknowledged Messages',
          quantity: avgStorageGib,
          unit: 'GiB',
          unit_price: pricePerGibMonth,
          subtotal: cost,
          details: `${body.retained_ack_subscriptions} subscriptions × ${body.retention_window_days} days`
        });
        
        totalMonthlyCost += cost;
      }
    }
    
    // 4. Snapshot Storage
    if (body.snapshots_per_month > 0 && body.snapshot_retention_days > 0) {
      const snapshotPricing = await client.query(
        `SELECT price, unit FROM pubsub_pricing 
         WHERE operation_type = 'snapshot_storage' AND region = 'global'`
      );
      
      if (snapshotPricing.rows.length > 0) {
        const pricePerGibMonth = Number.parseFloat(snapshotPricing.rows[0].price);
        // Estimate snapshot size based on daily data
        const avgSnapshotGib = body.published_data_gib_daily * body.snapshot_retention_days * body.snapshots_per_month;
        const cost = pricePerGibMonth * avgSnapshotGib;
        
        breakdown.push({
          label: 'Snapshot Storage',
          quantity: avgSnapshotGib,
          unit: 'GiB',
          unit_price: pricePerGibMonth,
          subtotal: cost,
          details: `${body.snapshots_per_month} snapshots × ${body.snapshot_retention_days} days retention`
        });
        
        totalMonthlyCost += cost;
      }
    }
    
    // Get pricing date from database
    const lastSync = await client.query(
      `SELECT last_synced_at FROM pricing_metadata WHERE service_name = 'pubsub'`
    );
    
    return NextResponse.json({
      success: true,
      monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
      breakdown,
      pricing_date: lastSync.rows[0]?.last_synced_at?.toISOString() || new Date().toISOString()
    });
    
  } catch (error: unknown) {
    console.error('Pub/Sub calculation error:', error);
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
