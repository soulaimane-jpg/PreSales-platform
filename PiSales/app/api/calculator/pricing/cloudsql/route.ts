import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL
});

// GET /api/calculator/pricing/cloudsql
// Returns all Cloud SQL pricing data for frontend
export async function GET(request: NextRequest) {
  const client = await calculatorPool.connect();
  
  try {
    const { searchParams } = new URL(request.url);
    const region = searchParams.get('region');
    const databaseEngine = searchParams.get('database_engine');
    
    // Get instance pricing
    const instanceQuery = region
      ? `SELECT * FROM cloudsql_instance_pricing WHERE region = $1 ORDER BY database_engine, tier`
      : `SELECT * FROM cloudsql_instance_pricing ORDER BY database_engine, tier, region`;
    const instancePricing = await client.query(instanceQuery, region ? [region] : []);
    
    // Get storage pricing
    const storageQuery = region
      ? `SELECT * FROM cloudsql_storage_pricing WHERE region = $1 ORDER BY database_engine, storage_type`
      : `SELECT * FROM cloudsql_storage_pricing ORDER BY database_engine, storage_type, region`;
    const storagePricing = await client.query(storageQuery, region ? [region] : []);
    
    // Filter by database engine if specified
    let filteredInstances = instancePricing.rows;
    let filteredStorage = storagePricing.rows;
    
    if (databaseEngine) {
      filteredInstances = filteredInstances.filter(
        (row: { database_engine: string }) => row.database_engine === databaseEngine
      );
      filteredStorage = filteredStorage.filter(
        (row: { database_engine: string }) => row.database_engine === databaseEngine
      );
    }
    
    return NextResponse.json({
      success: true,
      data: {
        instance_pricing: filteredInstances,
        storage_pricing: filteredStorage
      }
    });
    
  } catch (error: any) {
    console.error('Error fetching Cloud SQL pricing:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  } finally {
    client.release();
  }
}
