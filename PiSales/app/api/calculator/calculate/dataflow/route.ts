import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface DataflowCalculationRequest {
  service_type: 'classic' | 'prime';
  region: string;
  job_type: 'streaming' | 'batch' | 'flexrs';
  // Classic
  enable_streaming_engine: boolean;
  job_run_hours: number;
  number_of_worker_nodes: number;
  vcpus: number;
  memory_gib: number;
  storage_type: 'hdd' | 'ssd';
  storage_amount_gb: number;
  add_gpus: boolean;
  gpu_model: string;
  number_of_gpus: number;
  streaming_engine_compute_units: number;
  streaming_engine_data_processed_gib: number;
  // Prime
  number_of_compute_units: number;
  job_hours_per_month: number;
  prime_storage_amount_gb: number;
  prime_storage_type: 'hdd' | 'ssd';
  // Commitment
  commitment: 'none' | '1_year' | '3_year';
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

interface ClassicPricing {
  vcpu_per_hour: number;
  memory_per_gb_hour: number;
  hdd_per_gb_hour: number;
  ssd_per_gb_hour: number;
  streaming_engine_per_vcpu_hour: number;
  streaming_engine_data_per_gib: number;
  gpu_t4_per_hour: number;
  gpu_v100_per_hour: number;
  gpu_p100_per_hour: number;
  gpu_a100_per_hour: number;
}

interface PrimePricing {
  compute_unit_per_hour: number;
  hdd_per_gb_hour: number;
  ssd_per_gb_hour: number;
}

const COMMITMENT_DISCOUNTS: Record<string, number> = {
  none: 1.0,
  '1_year': 0.80, // 20% discount
  '3_year': 0.57, // 43% discount
};

export async function POST(request: NextRequest): Promise<NextResponse<CalculationResult>> {
  const client = await calculatorPool.connect();
  
  try {
    const body: DataflowCalculationRequest = await request.json();
    const breakdown: CostBreakdown[] = [];
    let totalMonthlyCost = 0;

    const commitmentDiscount = COMMITMENT_DISCOUNTS[body.commitment] || 1.0;

    if (body.service_type === 'classic') {
      // Get pricing from database
      const classicPricing = await client.query(
        `SELECT vcpu_price_per_hour, memory_price_per_gb_hour, storage_price_per_gb_hour, 
                streaming_engine_price_per_hour, gpu_price_per_hour
         FROM dataflow_classic_pricing 
         WHERE region = $1 AND job_type = $2`,
        [body.region, body.job_type === 'flexrs' ? 'batch' : body.job_type]
      );
      
      if (classicPricing.rows.length === 0) {
        return NextResponse.json({
          success: false,
          monthly_cost: 0,
          breakdown: [],
          pricing_date: new Date().toISOString(),
          errors: [`No Dataflow Classic pricing found for region: ${body.region}, job type: ${body.job_type}. Please run database initialization.`]
        }, { status: 400 });
      }
      
      const row = classicPricing.rows[0];
      const pricing: ClassicPricing = {
        vcpu_per_hour: Number.parseFloat(row.vcpu_price_per_hour),
        memory_per_gb_hour: Number.parseFloat(row.memory_price_per_gb_hour),
        hdd_per_gb_hour: Number.parseFloat(row.storage_price_per_gb_hour),
        ssd_per_gb_hour: Number.parseFloat(row.storage_price_per_gb_hour) * 5.5, // SSD is ~5.5x HDD
        streaming_engine_per_vcpu_hour: row.streaming_engine_price_per_hour ? Number.parseFloat(row.streaming_engine_price_per_hour) : 0.018,
        streaming_engine_data_per_gib: 0.0011,
        gpu_t4_per_hour: row.gpu_price_per_hour ? Number.parseFloat(row.gpu_price_per_hour) : 0.35,
        gpu_v100_per_hour: 2.48,
        gpu_p100_per_hour: 1.46,
        gpu_a100_per_hour: 3.67,
      };

      const jobHours = body.job_run_hours || 730;
      const workers = body.number_of_worker_nodes || 1;

      // 1. vCPU cost
      const vcpuCost = pricing.vcpu_per_hour * body.vcpus * workers * jobHours * commitmentDiscount;
      breakdown.push({
        label: 'Worker vCPUs',
        quantity: body.vcpus * workers * jobHours,
        unit: 'vCPU-hours',
        unit_price: pricing.vcpu_per_hour * commitmentDiscount,
        subtotal: vcpuCost,
        details: `${workers} worker(s) × ${body.vcpus} vCPUs × ${jobHours} hours`
      });
      totalMonthlyCost += vcpuCost;

      // 2. Memory cost
      const memoryCost = pricing.memory_per_gb_hour * body.memory_gib * workers * jobHours * commitmentDiscount;
      breakdown.push({
        label: 'Worker Memory',
        quantity: body.memory_gib * workers * jobHours,
        unit: 'GB-hours',
        unit_price: pricing.memory_per_gb_hour * commitmentDiscount,
        subtotal: memoryCost,
        details: `${workers} worker(s) × ${body.memory_gib} GB × ${jobHours} hours`
      });
      totalMonthlyCost += memoryCost;

      // 3. Storage cost
      if (body.storage_amount_gb > 0) {
        const storagePrice = body.storage_type === 'ssd' ? pricing.ssd_per_gb_hour : pricing.hdd_per_gb_hour;
        const storageCost = storagePrice * body.storage_amount_gb * workers * jobHours;
        breakdown.push({
          label: `Worker Storage (${body.storage_type.toUpperCase()})`,
          quantity: body.storage_amount_gb * workers * jobHours,
          unit: 'GB-hours',
          unit_price: storagePrice,
          subtotal: storageCost,
          details: `${workers} worker(s) × ${body.storage_amount_gb} GB × ${jobHours} hours`
        });
        totalMonthlyCost += storageCost;
      }

      // 4. Streaming Engine cost (if enabled)
      if (body.enable_streaming_engine && body.job_type === 'streaming') {
        // Streaming Engine Compute Units
        if (body.streaming_engine_compute_units > 0) {
          const seCost = pricing.streaming_engine_per_vcpu_hour * body.streaming_engine_compute_units * jobHours;
          breakdown.push({
            label: 'Streaming Engine Compute Units',
            quantity: body.streaming_engine_compute_units * jobHours,
            unit: 'unit-hours',
            unit_price: pricing.streaming_engine_per_vcpu_hour,
            subtotal: seCost,
            details: `${body.streaming_engine_compute_units} units × ${jobHours} hours`
          });
          totalMonthlyCost += seCost;
        }

        // Streaming Engine Data Processed
        if (body.streaming_engine_data_processed_gib > 0) {
          const dataProcessedCost = pricing.streaming_engine_data_per_gib * body.streaming_engine_data_processed_gib;
          breakdown.push({
            label: 'Streaming Engine Data Processed',
            quantity: body.streaming_engine_data_processed_gib,
            unit: 'GiB',
            unit_price: pricing.streaming_engine_data_per_gib,
            subtotal: dataProcessedCost,
          });
          totalMonthlyCost += dataProcessedCost;
        }
      }

      // 5. GPU cost (if enabled)
      if (body.add_gpus && body.number_of_gpus > 0) {
        let gpuPrice = pricing.gpu_t4_per_hour;
        let gpuName = 'NVIDIA Tesla T4';
        
        switch (body.gpu_model) {
          case 'nvidia-tesla-v100':
            gpuPrice = pricing.gpu_v100_per_hour;
            gpuName = 'NVIDIA Tesla V100';
            break;
          case 'nvidia-tesla-p100':
            gpuPrice = pricing.gpu_p100_per_hour;
            gpuName = 'NVIDIA Tesla P100';
            break;
          case 'nvidia-tesla-a100':
            gpuPrice = pricing.gpu_a100_per_hour;
            gpuName = 'NVIDIA Tesla A100';
            break;
        }

        const gpuCost = gpuPrice * body.number_of_gpus * workers * jobHours;
        breakdown.push({
          label: `GPUs (${gpuName})`,
          quantity: body.number_of_gpus * workers * jobHours,
          unit: 'GPU-hours',
          unit_price: gpuPrice,
          subtotal: gpuCost,
          details: `${workers} worker(s) × ${body.number_of_gpus} GPU(s) × ${jobHours} hours`
        });
        totalMonthlyCost += gpuCost;
      }

    } else {
      // Get Dataflow Prime pricing from database
      const primePricingResult = await client.query(
        `SELECT compute_unit_price_per_hour, storage_price_per_gb_hour
         FROM dataflow_prime_pricing 
         WHERE region = $1 AND job_type = $2`,
        [body.region, body.job_type === 'flexrs' ? 'batch' : body.job_type]
      );
      
      if (primePricingResult.rows.length === 0) {
        return NextResponse.json({
          success: false,
          monthly_cost: 0,
          breakdown: [],
          pricing_date: new Date().toISOString(),
          errors: [`No Dataflow Prime pricing found for region: ${body.region}, job type: ${body.job_type}. Please run database initialization.`]
        }, { status: 400 });
      }
      
      const primeRow = primePricingResult.rows[0];
      const pricing: PrimePricing = {
        compute_unit_per_hour: Number.parseFloat(primeRow.compute_unit_price_per_hour),
        hdd_per_gb_hour: Number.parseFloat(primeRow.storage_price_per_gb_hour),
        ssd_per_gb_hour: Number.parseFloat(primeRow.storage_price_per_gb_hour) * 5.5, // SSD is ~5.5x HDD
      };

      const jobHours = body.job_hours_per_month || 30;

      // 1. Compute Units cost
      const computeUnitCost = pricing.compute_unit_per_hour * body.number_of_compute_units * jobHours * commitmentDiscount;
      breakdown.push({
        label: 'Compute Units',
        quantity: body.number_of_compute_units * jobHours,
        unit: 'DCU-hours',
        unit_price: pricing.compute_unit_per_hour * commitmentDiscount,
        subtotal: computeUnitCost,
        details: `${body.number_of_compute_units} DCUs × ${jobHours} hours`
      });
      totalMonthlyCost += computeUnitCost;

      // 2. Storage cost
      if (body.prime_storage_amount_gb > 0) {
        const storagePrice = body.prime_storage_type === 'ssd' ? pricing.ssd_per_gb_hour : pricing.hdd_per_gb_hour;
        const storageCost = storagePrice * body.prime_storage_amount_gb * jobHours;
        breakdown.push({
          label: `Storage (${body.prime_storage_type.toUpperCase()})`,
          quantity: body.prime_storage_amount_gb * jobHours,
          unit: 'GB-hours',
          unit_price: storagePrice,
          subtotal: storageCost,
          details: `${body.prime_storage_amount_gb} GB × ${jobHours} hours`
        });
        totalMonthlyCost += storageCost;
      }
    }

    // Get pricing date from database
    let pricingDate = new Date().toISOString();
    try {
      const lastSync = await client.query(
        `SELECT last_synced_at FROM pricing_metadata WHERE service_name = 'dataflow'`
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
    console.error('Dataflow calculation error:', error);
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
