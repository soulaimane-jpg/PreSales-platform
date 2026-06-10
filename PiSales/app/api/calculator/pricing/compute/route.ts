import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL
});

// GET /api/calculator/pricing/compute
// Returns all Compute Engine pricing data for frontend dropdowns
export async function GET(request: NextRequest) {
  const client = await calculatorPool.connect();
  
  try {
    const { searchParams } = new URL(request.url);
    const region = searchParams.get('region');
    
    // Get VM pricing
    const vmQuery = region 
      ? `SELECT * FROM compute_vm_pricing WHERE region = $1 ORDER BY machine_family, machine_type`
      : `SELECT * FROM compute_vm_pricing ORDER BY machine_family, machine_type`;
    
    const vmPricing = await client.query(vmQuery, region ? [region] : []);
    
    // Get GPU pricing
    const gpuQuery = region
      ? `SELECT * FROM compute_gpu_pricing WHERE region = $1 ORDER BY gpu_type`
      : `SELECT * FROM compute_gpu_pricing ORDER BY gpu_type`;
    
    const gpuPricing = await client.query(gpuQuery, region ? [region] : []);
    
    // Get disk pricing
    const diskQuery = region
      ? `SELECT * FROM compute_disk_pricing WHERE region = $1 ORDER BY disk_type`
      : `SELECT * FROM compute_disk_pricing ORDER BY disk_type`;
    
    const diskPricing = await client.query(diskQuery, region ? [region] : []);
    
    // Get OS pricing (not region-specific)
    const osPricing = await client.query(
      `SELECT * FROM compute_os_pricing ORDER BY os_type, os_version`
    );
    
    // Get custom machine pricing
    const customQuery = region
      ? `SELECT * FROM compute_custom_pricing WHERE region = $1 ORDER BY machine_family`
      : `SELECT * FROM compute_custom_pricing ORDER BY machine_family`;
    
    const customPricing = await client.query(customQuery, region ? [region] : []);
    
    return NextResponse.json({
      success: true,
      data: {
        vm_types: vmPricing.rows,
        gpu_types: gpuPricing.rows,
        disk_types: diskPricing.rows,
        os_types: osPricing.rows,
        custom_pricing: customPricing.rows
      }
    });
    
  } catch (error: any) {
    console.error('Error fetching compute pricing:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  } finally {
    client.release();
  }
}
