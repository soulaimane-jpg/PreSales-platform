import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface ComputeCalculationRequest {
  machine_type: string;
  machine_family?: string;
  custom_vcpus?: number;
  custom_memory_gb?: number;
  region: string;
  instance_count: number;
  provisioning_model: 'on-demand' | 'spot' | 'preemptible';
  committed_use: 'none' | '1-year' | '3-year';
  boot_disk_type: string;
  boot_disk_size_gb: number;
  os_type: string;
  os_image?: string;
  gpu_enabled: boolean;
  gpu_type?: string;
  gpu_count?: number;
  hours_per_month: number;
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
  hourly_cost: number;
  breakdown: CostBreakdown[];
  pricing_date: string;
  errors?: string[];
}

export async function POST(request: NextRequest): Promise<NextResponse<CalculationResult>> {
  const client = await calculatorPool.connect();
  
  try {
    const body: ComputeCalculationRequest = await request.json();
    const breakdown: CostBreakdown[] = [];
    let totalMonthlyCost = 0;
    
    // 1. Calculate VM Cost
    let vmHourlyCost = 0;
    
    if (body.machine_type === 'custom') {
      // Custom machine type - use per-vCPU and per-GB-memory rates
      const customPricing = await client.query(
        `SELECT vcpu_price_per_hour, memory_price_per_gb_hour 
         FROM compute_custom_pricing 
         WHERE machine_family = $1 AND region = $2`,
        [body.machine_family, body.region]
      );
      
      if (customPricing.rows.length === 0) {
        throw new Error(`No pricing found for custom ${body.machine_family} in ${body.region}`);
      }
      
      const { vcpu_price_per_hour, memory_price_per_gb_hour } = customPricing.rows[0];
      const vcpuCost = body.custom_vcpus! * Number.parseFloat(vcpu_price_per_hour);
      const memoryCost = body.custom_memory_gb! * Number.parseFloat(memory_price_per_gb_hour);
      vmHourlyCost = vcpuCost + memoryCost;
      
      breakdown.push({
        label: 'Custom vCPUs',
        quantity: body.custom_vcpus!,
        unit: 'vCPU',
        unit_price: Number.parseFloat(vcpu_price_per_hour),
        subtotal: vcpuCost * body.hours_per_month * body.instance_count,
        details: `${body.custom_vcpus} vCPUs @ $${vcpu_price_per_hour}/hour`
      });
      
      breakdown.push({
        label: 'Custom Memory',
        quantity: body.custom_memory_gb!,
        unit: 'GB',
        unit_price: Number.parseFloat(memory_price_per_gb_hour),
        subtotal: memoryCost * body.hours_per_month * body.instance_count,
        details: `${body.custom_memory_gb} GB @ $${memory_price_per_gb_hour}/GB/hour`
      });
    } else {
      // Preset machine type
      const vmPricing = await client.query(
        `SELECT price_per_hour, spot_price_per_hour, sud_discount, 
                cud_1yr_discount, cud_3yr_discount, vcpus, memory_gb
         FROM compute_vm_pricing 
         WHERE machine_type = $1 AND region = $2`,
        [body.machine_type, body.region]
      );
      
      if (vmPricing.rows.length === 0) {
        throw new Error(`No pricing found for ${body.machine_type} in ${body.region}`);
      }
      
      const pricing = vmPricing.rows[0];
      
      // Apply pricing model
      if (body.provisioning_model === 'spot') {
        vmHourlyCost = Number.parseFloat(pricing.spot_price_per_hour || pricing.price_per_hour * 0.3);
      } else if (body.committed_use === '1-year') {
        vmHourlyCost = Number.parseFloat(pricing.price_per_hour) * (1 - Number.parseFloat(pricing.cud_1yr_discount || 0.37));
      } else if (body.committed_use === '3-year') {
        vmHourlyCost = Number.parseFloat(pricing.price_per_hour) * (1 - Number.parseFloat(pricing.cud_3yr_discount || 0.55));
      } else {
        // On-demand with SUD
        vmHourlyCost = Number.parseFloat(pricing.price_per_hour) * (1 - Number.parseFloat(pricing.sud_discount || 0.20));
      }
      
      const vmMonthlyCost = vmHourlyCost * body.hours_per_month * body.instance_count;
      
      breakdown.push({
        label: `${body.machine_type} Instance`,
        quantity: body.instance_count,
        unit: 'instance',
        unit_price: vmHourlyCost * body.hours_per_month,
        subtotal: vmMonthlyCost,
        details: `${pricing.vcpus} vCPUs, ${pricing.memory_gb} GB RAM, ${body.provisioning_model}`
      });
      
      totalMonthlyCost += vmMonthlyCost;
    }
    
    // 2. Calculate Boot Disk Cost
    const diskPricing = await client.query(
      `SELECT price_per_gb_month FROM compute_disk_pricing 
       WHERE disk_type = $1 AND region = $2`,
      [body.boot_disk_type, body.region]
    );
    
    if (diskPricing.rows.length > 0) {
      const diskCost = Number.parseFloat(diskPricing.rows[0].price_per_gb_month) * 
                       body.boot_disk_size_gb * body.instance_count;
      
      breakdown.push({
        label: `${body.boot_disk_type} Boot Disk`,
        quantity: body.boot_disk_size_gb * body.instance_count,
        unit: 'GB',
        unit_price: Number.parseFloat(diskPricing.rows[0].price_per_gb_month),
        subtotal: diskCost,
        details: `${body.boot_disk_size_gb} GB x ${body.instance_count} instances`
      });
      
      totalMonthlyCost += diskCost;
    }
    
    // 3. Calculate OS License Cost (if applicable)
    if (body.os_type !== 'linux' || body.os_image?.includes('rhel') || 
        body.os_image?.includes('sles') || body.os_image?.includes('windows')) {
      
      const osPricing = await client.query(
        `SELECT * FROM compute_os_pricing WHERE os_type = $1`,
        [body.os_type]
      );
      
      if (osPricing.rows.length > 0) {
        const os = osPricing.rows[0];
        let osHourlyCost = 0;
        
        if (os.pricing_model === 'per_core') {
          osHourlyCost = Number.parseFloat(os.price_per_core_hour || 0) * 
                         (body.custom_vcpus || 2);
        }
        
        const osMonthlyCost = osHourlyCost * body.hours_per_month * body.instance_count;
        
        if (osMonthlyCost > 0) {
          breakdown.push({
            label: `${body.os_type} License`,
            quantity: body.instance_count,
            unit: 'license',
            unit_price: osHourlyCost * body.hours_per_month,
            subtotal: osMonthlyCost,
            details: `Premium OS licensing cost`
          });
          
          totalMonthlyCost += osMonthlyCost;
        }
      }
    }
    
    // 4. Calculate GPU Cost (if enabled)
    if (body.gpu_enabled && body.gpu_type && body.gpu_count) {
      const gpuPricing = await client.query(
        `SELECT price_per_hour, spot_price_per_hour, gpu_memory 
         FROM compute_gpu_pricing 
         WHERE gpu_type = $1 AND region = $2`,
        [body.gpu_type, body.region]
      );
      
      if (gpuPricing.rows.length > 0) {
        const gpuHourlyCost = body.provisioning_model === 'spot' 
          ? Number.parseFloat(gpuPricing.rows[0].spot_price_per_hour || gpuPricing.rows[0].price_per_hour * 0.3)
          : Number.parseFloat(gpuPricing.rows[0].price_per_hour);
          
        const gpuMonthlyCost = gpuHourlyCost * body.gpu_count * 
                              body.hours_per_month * body.instance_count;
        
        breakdown.push({
          label: `${body.gpu_type} GPU`,
          quantity: body.gpu_count * body.instance_count,
          unit: 'GPU',
          unit_price: gpuHourlyCost * body.hours_per_month,
          subtotal: gpuMonthlyCost,
          details: `${gpuPricing.rows[0].gpu_memory || 'N/A'} memory per GPU`
        });
        
        totalMonthlyCost += gpuMonthlyCost;
      }
    }
    
    // Add custom VM cost to total if applicable
    if (body.machine_type === 'custom') {
      totalMonthlyCost += vmHourlyCost * body.hours_per_month * body.instance_count;
    }
    
    // Get pricing date
    const lastSync = await client.query(
      `SELECT last_synced_at FROM pricing_metadata WHERE service_name = 'compute_engine'`
    );
    
    return NextResponse.json({
      success: true,
      monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
      hourly_cost: Math.round((totalMonthlyCost / body.hours_per_month) * 1000000) / 1000000,
      breakdown,
      pricing_date: lastSync.rows[0]?.last_synced_at?.toISOString() || new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('Compute calculation error:', error);
    return NextResponse.json({
      success: false,
      monthly_cost: 0,
      hourly_cost: 0,
      breakdown: [],
      pricing_date: new Date().toISOString(),
      errors: [error.message]
    }, { status: 400 });
  } finally {
    client.release();
  }
}
