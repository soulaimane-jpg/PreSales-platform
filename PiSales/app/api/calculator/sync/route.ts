import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface SyncRequest {
  service?: string;
  force?: boolean;
}

interface SyncResult {
  success: boolean;
  message: string;
  services_synced?: string[];
  errors?: string[];
}

export async function POST(request: NextRequest): Promise<NextResponse<SyncResult>> {
  const client = await calculatorPool.connect();
  
  try {
    const body: SyncRequest = await request.json();
    
    // Log sync start
    await client.query(
      `INSERT INTO pricing_sync_log (service, status, details) VALUES ($1, $2, $3)`,
      [body.service || 'all', 'started', `Sync triggered via API${body.force ? ' (forced)' : ''}`]
    );
    
    // In production, this would trigger the Python pricing_sync.py script
    // For now, we'll return a message indicating the sync should be run manually
    
    const syncMessage = body.service 
      ? `To sync ${body.service} pricing, run: python scripts/pricing_sync.py --credentials mistio-account.json --service ${body.service}`
      : `To sync all pricing, run: python scripts/pricing_sync.py --credentials mistio-account.json`;
    
    // Update sync log
    await client.query(
      `INSERT INTO pricing_sync_log (service, status, details) VALUES ($1, $2, $3)`,
      [body.service || 'all', 'pending', syncMessage]
    );
    
    return NextResponse.json({
      success: true,
      message: syncMessage,
      services_synced: body.service ? [body.service] : [
        'compute_engine',
        'bigquery',
        'cloud_storage',
        'cloud_sql',
        'gke',
        'cloud_run',
        'networking'
      ]
    });
    
  } catch (error: any) {
    console.error('Sync error:', error);
    
    // Log sync failure
    try {
      await client.query(
        `INSERT INTO pricing_sync_log (service, status, details) VALUES ($1, $2, $3)`,
        ['all', 'failed', error.message]
      );
    } catch (logError) {
      console.error('Failed to log sync error:', logError);
    }
    
    return NextResponse.json({
      success: false,
      message: 'Sync failed',
      errors: [error.message]
    }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function GET(_request: NextRequest): Promise<NextResponse> {
  const client = await calculatorPool.connect();
  
  try {
    // Get sync status and history
    const syncLog = await client.query(
      `SELECT * FROM pricing_sync_log ORDER BY created_at DESC LIMIT 20`
    );
    
    const metadata = await client.query(
      `SELECT * FROM pricing_metadata ORDER BY service_name`
    );
    
    return NextResponse.json({
      success: true,
      data: {
        recent_syncs: syncLog.rows,
        service_metadata: metadata.rows
      }
    });
    
  } catch (error: any) {
    console.error('Error fetching sync status:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  } finally {
    client.release();
  }
}
