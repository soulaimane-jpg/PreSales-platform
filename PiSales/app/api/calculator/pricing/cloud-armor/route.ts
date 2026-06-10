import { NextRequest, NextResponse } from 'next/server';
import { calculatorPool } from '@/lib/database/calculator-db';

// GET /api/calculator/pricing/cloud-armor
// Returns all Cloud Armor pricing data from database
export async function GET(_request: NextRequest) {
  try {
    // Fetch pricing from both tables
    const [standard, enterprise, lastSync] = await Promise.all([
      calculatorPool.query('SELECT * FROM cloud_armor_standard_pricing ORDER BY scope, component'),
      calculatorPool.query('SELECT * FROM cloud_armor_enterprise_pricing ORDER BY pricing_model, component'),
      calculatorPool.query('SELECT sync_completed_at FROM cloud_armor_sync_log WHERE status = $1 ORDER BY sync_completed_at DESC LIMIT 1', ['completed'])
    ]);

    // Organize standard pricing by scope
    const standardPricing = {
      global: {
        requests: standard.rows.find((r: any) => r.component === 'request_global'),
        policies: standard.rows.find((r: any) => r.component === 'policy_global'),
        rules: standard.rows.find((r: any) => r.component === 'rule_global'),
      },
      regional: {
        requests: standard.rows.find((r: any) => r.component === 'request_regional'),
        policies: standard.rows.find((r: any) => r.component === 'policy_regional'),
        rules: standard.rows.find((r: any) => r.component === 'rule_regional'),
      }
    };

    // Organize enterprise pricing by model
    const enterprisePricing = {
      paygo: {
        enrollment: enterprise.rows.find((r: any) => r.component === 'enrollment' && r.pricing_model === 'paygo'),
        protected_resource: enterprise.rows.find((r: any) => r.component === 'protected_resource' && r.pricing_model === 'paygo'),
        protected_resource_regional: enterprise.rows.find((r: any) => r.component === 'protected_resource_regional' && r.pricing_model === 'paygo'),
        data_processing_lb: enterprise.rows.find((r: any) => r.component === 'data_processing_lb' && r.pricing_model === 'paygo'),
        data_processing_cdn: enterprise.rows.find((r: any) => r.component === 'data_processing_cdn' && r.pricing_model === 'paygo'),
        data_processing_network_ddos: enterprise.rows.find((r: any) => r.component === 'data_processing_network_ddos' && r.pricing_model === 'paygo'),
      },
      annual: {
        enrollment: enterprise.rows.find((r: any) => r.component === 'enrollment' && r.pricing_model === 'annual'),
        protected_resource: enterprise.rows.find((r: any) => r.component === 'protected_resource' && r.pricing_model === 'annual'),
        data_processing_lb: enterprise.rows.find((r: any) => r.component === 'data_processing_lb' && r.pricing_model === 'annual'),
        data_processing_cdn: enterprise.rows.find((r: any) => r.component === 'data_processing_cdn' && r.pricing_model === 'annual'),
        data_processing_network_ddos: enterprise.rows.find((r: any) => r.component === 'data_processing_network_ddos' && r.pricing_model === 'annual'),
      }
    };

    return NextResponse.json({
      success: true,
      data: {
        standard: standardPricing,
        enterprise: enterprisePricing,
        raw: {
          standard: standard.rows,
          enterprise: enterprise.rows
        }
      },
      pricing_date: lastSync.rows[0]?.sync_completed_at || null
    });

  } catch (error: any) {
    console.error('Error fetching Cloud Armor pricing:', error);
    
    // If tables don't exist, return empty with helpful message
    if (error.code === '42P01') {
      return NextResponse.json({
        success: false,
        error: 'Pricing tables not initialized. Run: psql -f postgres-init/03-cloud-armor-pricing.sql',
        data: null
      }, { status: 500 });
    }
    
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}
