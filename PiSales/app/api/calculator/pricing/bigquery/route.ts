import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL
});

// GET /api/calculator/pricing/bigquery
// Returns all BigQuery pricing data for frontend
export async function GET(request: NextRequest) {
  const client = await calculatorPool.connect();
  
  try {
    const { searchParams } = new URL(request.url);
    const region = searchParams.get('region');
    
    // Get storage pricing
    const storageQuery = region
      ? `SELECT * FROM bigquery_storage_pricing WHERE region = $1 ORDER BY storage_type`
      : `SELECT * FROM bigquery_storage_pricing ORDER BY storage_type, region`;
    const storagePricing = await client.query(storageQuery, region ? [region] : []);
    
    // Get editions pricing
    const editionsQuery = region
      ? `SELECT * FROM bigquery_editions_pricing WHERE region = $1 ORDER BY edition, commitment`
      : `SELECT * FROM bigquery_editions_pricing ORDER BY edition, commitment, region`;
    const editionsPricing = await client.query(editionsQuery, region ? [region] : []);
    
    // Get query pricing (on-demand)
    const queryQuery = region
      ? `SELECT * FROM bigquery_query_pricing WHERE region = $1`
      : `SELECT * FROM bigquery_query_pricing ORDER BY region`;
    const queryPricing = await client.query(queryQuery, region ? [region] : []);
    
    // Get streaming pricing
    const streamingQuery = region
      ? `SELECT * FROM bigquery_streaming_pricing WHERE region = $1 ORDER BY operation_type`
      : `SELECT * FROM bigquery_streaming_pricing ORDER BY operation_type, region`;
    const streamingPricing = await client.query(streamingQuery, region ? [region] : []);
    
    // Get ML pricing (not region-specific typically)
    const mlPricing = await client.query(
      `SELECT * FROM bigquery_ml_pricing ORDER BY model_type`
    );
    
    // Get BI Engine pricing
    const biEngineQuery = region
      ? `SELECT * FROM bigquery_bi_engine_pricing WHERE region = $1`
      : `SELECT * FROM bigquery_bi_engine_pricing ORDER BY region`;
    const biEnginePricing = await client.query(biEngineQuery, region ? [region] : []);
    
    return NextResponse.json({
      success: true,
      data: {
        storage_pricing: storagePricing.rows,
        editions_pricing: editionsPricing.rows,
        query_pricing: queryPricing.rows,
        streaming_pricing: streamingPricing.rows,
        ml_pricing: mlPricing.rows,
        bi_engine_pricing: biEnginePricing.rows
      }
    });
    
  } catch (error: any) {
    console.error('Error fetching BigQuery pricing:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  } finally {
    client.release();
  }
}
