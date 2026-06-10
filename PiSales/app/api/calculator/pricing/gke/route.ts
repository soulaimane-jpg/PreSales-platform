import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL
});

// GET /api/calculator/pricing/gke
// Returns all GKE pricing data for frontend
export async function GET(request: NextRequest) {
  const client = await calculatorPool.connect();
  
  try {
    const { searchParams } = new URL(request.url);
    const region = searchParams.get('region');
    const clusterType = searchParams.get('cluster_type');
    
    // Get management pricing
    const mgmtQuery = region
      ? `SELECT * FROM gke_management_pricing WHERE region = $1 ORDER BY cluster_type, tier`
      : `SELECT * FROM gke_management_pricing ORDER BY cluster_type, tier, region`;
    const mgmtPricing = await client.query(mgmtQuery, region ? [region] : []);
    
    // Get autopilot pricing
    const autopilotQuery = region
      ? `SELECT * FROM gke_autopilot_pricing WHERE region = $1 ORDER BY compute_class`
      : `SELECT * FROM gke_autopilot_pricing ORDER BY compute_class, region`;
    const autopilotPricing = await client.query(autopilotQuery, region ? [region] : []);
    
    // Filter by cluster type if specified
    let filteredMgmt = mgmtPricing.rows;
    if (clusterType) {
      filteredMgmt = filteredMgmt.filter(
        (row: { cluster_type: string }) => row.cluster_type === clusterType
      );
    }
    
    return NextResponse.json({
      success: true,
      data: {
        management_pricing: filteredMgmt,
        autopilot_pricing: autopilotPricing.rows
      }
    });
    
  } catch (error: any) {
    console.error('Error fetching GKE pricing:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  } finally {
    client.release();
  }
}
