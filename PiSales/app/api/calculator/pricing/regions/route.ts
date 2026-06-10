import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL
});

// GET /api/calculator/pricing/regions
// Returns all GCP regions for frontend dropdowns
export async function GET(request: NextRequest) {
  const client = await calculatorPool.connect();
  
  try {
    const { searchParams } = new URL(request.url);
    const continent = searchParams.get('continent');
    const locationType = searchParams.get('location_type');
    
    // Get all regions
    const regionsQuery = continent
      ? `SELECT * FROM gcp_regions WHERE continent = $1 ORDER BY region_code`
      : `SELECT * FROM gcp_regions ORDER BY continent, region_code`;
    const regions = await client.query(regionsQuery, continent ? [continent] : []);
    
    // Filter by location type if specified
    let filteredRegions = regions.rows;
    if (locationType) {
      filteredRegions = filteredRegions.filter(
        (row: { location_type: string }) => row.location_type === locationType
      );
    }
    
    return NextResponse.json({
      success: true,
      data: {
        regions: filteredRegions
      }
    });
    
  } catch (error: any) {
    console.error('Error fetching regions:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  } finally {
    client.release();
  }
}
