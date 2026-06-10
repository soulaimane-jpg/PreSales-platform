import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL
});

export async function GET(_request: NextRequest) {
  const client = await calculatorPool.connect();
  
  try {
    // Get last sync status for each service
    const syncStatus = await client.query(`
      SELECT DISTINCT ON (service) 
        service,
        status,
        details,
        synced_at,
        created_at
      FROM pricing_sync_log
      ORDER BY service, synced_at DESC
    `);
    
    // Get total pricing entries count for each table
    const counts = await client.query(`
      SELECT 
        (SELECT COUNT(*) FROM compute_vm_pricing) as compute_vm,
        (SELECT COUNT(*) FROM compute_gpu_pricing) as compute_gpu,
        (SELECT COUNT(*) FROM compute_disk_pricing) as compute_disk,
        (SELECT COUNT(*) FROM compute_custom_pricing) as compute_custom,
        (SELECT COUNT(*) FROM bigquery_storage_pricing) as bigquery_storage,
        (SELECT COUNT(*) FROM bigquery_editions_pricing) as bigquery_editions,
        (SELECT COUNT(*) FROM bigquery_query_pricing) as bigquery_query,
        (SELECT COUNT(*) FROM cloud_storage_pricing) as cloud_storage,
        (SELECT COUNT(*) FROM cloud_storage_operations_pricing) as cloud_storage_ops,
        (SELECT COUNT(*) FROM cloud_armor_pricing) as cloud_armor,
        (SELECT COUNT(*) FROM cloudsql_instance_pricing) as cloudsql_instance,
        (SELECT COUNT(*) FROM cloudsql_storage_pricing) as cloudsql_storage,
        (SELECT COUNT(*) FROM gke_management_pricing) as gke_management,
        (SELECT COUNT(*) FROM gke_autopilot_pricing) as gke_autopilot,
        (SELECT COUNT(*) FROM cloudrun_pricing) as cloudrun,
        (SELECT COUNT(*) FROM gcp_regions) as regions
    `);
    
    // Get pricing metadata
    const metadata = await client.query(`
      SELECT service_name, last_synced_at, sku_count, sync_duration_seconds
      FROM pricing_metadata
      ORDER BY service_name
    `);
    
    // Calculate overall health
    const lastSyncTime = syncStatus.rows.length > 0 
      ? new Date(Math.max(...syncStatus.rows.map(r => new Date(r.synced_at).getTime())))
      : null;
    
    const hoursSinceLastSync = lastSyncTime 
      ? (Date.now() - lastSyncTime.getTime()) / (1000 * 60 * 60)
      : null;
    
    const isHealthy = hoursSinceLastSync !== null && hoursSinceLastSync < 48;
    
    return NextResponse.json({
      success: true,
      database_healthy: true,
      pricing_healthy: isHealthy,
      hours_since_last_sync: hoursSinceLastSync ? Math.round(hoursSinceLastSync * 10) / 10 : null,
      last_sync_time: lastSyncTime?.toISOString() || null,
      sync_history: syncStatus.rows,
      pricing_counts: counts.rows[0],
      service_metadata: metadata.rows
    });
    
  } catch (error: any) {
    console.error('Error fetching sync status:', error);
    return NextResponse.json({
      success: false,
      error: error.message,
      database_healthy: false,
      pricing_healthy: false
    }, { status: 500 });
  } finally {
    client.release();
  }
}
