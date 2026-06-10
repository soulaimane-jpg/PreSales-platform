import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL
});

// GET /api/calculator/pricing/storage
// Returns all Cloud Storage pricing data for frontend
export async function GET(request: NextRequest) {
  const client = await calculatorPool.connect();
  
  try {
    const { searchParams } = new URL(request.url);
    const region = searchParams.get('region');
    const storageClass = searchParams.get('storage_class');
    
    // Get storage pricing
    const storageQuery = region
      ? `SELECT * FROM cloud_storage_pricing WHERE region = $1 ORDER BY storage_class, location_type`
      : `SELECT * FROM cloud_storage_pricing ORDER BY storage_class, location_type, region`;
    const storagePricing = await client.query(storageQuery, region ? [region] : []);
    
    // Get operations pricing (not region-specific)
    const opsQuery = storageClass
      ? `SELECT * FROM cloud_storage_operations_pricing WHERE storage_class = $1 ORDER BY operation_type`
      : `SELECT * FROM cloud_storage_operations_pricing ORDER BY storage_class, operation_type`;
    const opsPricing = await client.query(opsQuery, storageClass ? [storageClass] : []);
    
    // Get transfer/egress pricing
    const transferQuery = region
      ? `SELECT * FROM cloud_storage_transfer_pricing WHERE region = $1 ORDER BY destination`
      : `SELECT * FROM cloud_storage_transfer_pricing ORDER BY destination, region`;
    const transferPricing = await client.query(transferQuery, region ? [region] : []);
    
    return NextResponse.json({
      success: true,
      data: {
        storage_pricing: storagePricing.rows,
        operations_pricing: opsPricing.rows,
        transfer_pricing: transferPricing.rows
      }
    });
    
  } catch (error: any) {
    console.error('Error fetching Cloud Storage pricing:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  } finally {
    client.release();
  }
}
