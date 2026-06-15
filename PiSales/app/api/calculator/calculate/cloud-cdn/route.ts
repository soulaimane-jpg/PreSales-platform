import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const calculatorPool = new Pool({
  connectionString: process.env.CALCULATOR_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/calculator'
});

interface CloudCDNCalculationRequest {
  cache_egress_asia_pacific_gib: number;
  cache_egress_china_gib: number;
  cache_egress_europe_gib: number;
  cache_egress_north_america_gib: number;
  cache_egress_oceania_gib: number;
  cache_egress_south_america_gib: number;
  cache_egress_other_gib: number;
  cache_fill_na_europe_gib: number;
  cache_fill_asia_oceania_gib: number;
  cache_fill_inter_region_gib: number;
  cache_lookup_requests_million: number;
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
  breakdown: CostBreakdown[];
  pricing_date: string;
  errors?: string[];
}

interface CDNPricing {
  cache_egress: Record<string, number>;
  cache_fill: Record<string, number>;
  cache_lookup: number;
}

export async function POST(request: NextRequest): Promise<NextResponse<CalculationResult>> {
  const client = await calculatorPool.connect();
  
  try {
    const body: CloudCDNCalculationRequest = await request.json();
    const breakdown: CostBreakdown[] = [];
    let totalMonthlyCost = 0;

    // Get pricing from database
    const cdnPricing = await client.query(
      `SELECT region, cache_egress_price_per_gb, cache_fill_price_per_gb, cache_lookup_price_per_10k 
       FROM cloud_cdn_pricing`
    );
    
    if (cdnPricing.rows.length === 0) {
      return NextResponse.json({
        success: false,
        monthly_cost: 0,
        breakdown: [],
        pricing_date: new Date().toISOString(),
        errors: ['No Cloud CDN pricing found in database. Please run database initialization.']
      }, { status: 400 });
    }
    
    // Build pricing structure from database
    const pricing: CDNPricing = {
      cache_egress: {},
      cache_fill: {},
      cache_lookup: 0.0075
    };
    
    cdnPricing.rows.forEach((row: { region: string; cache_egress_price_per_gb: string; cache_fill_price_per_gb: string; cache_lookup_price_per_10k: string }) => {
      const region = row.region.toLowerCase();
      pricing.cache_egress[region] = Number.parseFloat(row.cache_egress_price_per_gb);
      if (row.cache_fill_price_per_gb) {
        pricing.cache_fill[region] = Number.parseFloat(row.cache_fill_price_per_gb);
      }
      if (row.cache_lookup_price_per_10k) {
        pricing.cache_lookup = Number.parseFloat(row.cache_lookup_price_per_10k);
      }
    });

    // Helper to get price with fallback
    const getEgressPrice = (region: string): number => pricing.cache_egress[region] ?? 0;
    const getFillPrice = (region: string): number => pricing.cache_fill[region] ?? 0;

    // 1. Cache Egress - Asia Pacific
    if (body.cache_egress_asia_pacific_gib > 0) {
      const price = getEgressPrice('asia_pacific');
      const cost = body.cache_egress_asia_pacific_gib * price;
      breakdown.push({
        label: 'Cache Egress - Asia Pacific',
        quantity: body.cache_egress_asia_pacific_gib,
        unit: 'GiB',
        unit_price: price,
        subtotal: cost,
      });
      totalMonthlyCost += cost;
    }

    // 2. Cache Egress - China
    if (body.cache_egress_china_gib > 0) {
      const price = getEgressPrice('china');
      const cost = body.cache_egress_china_gib * price;
      breakdown.push({
        label: 'Cache Egress - China',
        quantity: body.cache_egress_china_gib,
        unit: 'GiB',
        unit_price: price,
        subtotal: cost,
      });
      totalMonthlyCost += cost;
    }

    // 3. Cache Egress - Europe
    if (body.cache_egress_europe_gib > 0) {
      const price = getEgressPrice('europe');
      const cost = body.cache_egress_europe_gib * price;
      breakdown.push({
        label: 'Cache Egress - Europe',
        quantity: body.cache_egress_europe_gib,
        unit: 'GiB',
        unit_price: price,
        subtotal: cost,
      });
      totalMonthlyCost += cost;
    }

    // 4. Cache Egress - North America
    if (body.cache_egress_north_america_gib > 0) {
      const price = getEgressPrice('north_america');
      const cost = body.cache_egress_north_america_gib * price;
      breakdown.push({
        label: 'Cache Egress - North America',
        quantity: body.cache_egress_north_america_gib,
        unit: 'GiB',
        unit_price: price,
        subtotal: cost,
      });
      totalMonthlyCost += cost;
    }

    // 5. Cache Egress - Oceania
    if (body.cache_egress_oceania_gib > 0) {
      const price = getEgressPrice('oceania');
      const cost = body.cache_egress_oceania_gib * price;
      breakdown.push({
        label: 'Cache Egress - Oceania',
        quantity: body.cache_egress_oceania_gib,
        unit: 'GiB',
        unit_price: price,
        subtotal: cost,
      });
      totalMonthlyCost += cost;
    }

    // 6. Cache Egress - South America
    if (body.cache_egress_south_america_gib > 0) {
      const price = getEgressPrice('south_america');
      const cost = body.cache_egress_south_america_gib * price;
      breakdown.push({
        label: 'Cache Egress - South America',
        quantity: body.cache_egress_south_america_gib,
        unit: 'GiB',
        unit_price: price,
        subtotal: cost,
      });
      totalMonthlyCost += cost;
    }

    // 7. Cache Egress - Other Destinations
    if (body.cache_egress_other_gib > 0) {
      const price = getEgressPrice('other');
      const cost = body.cache_egress_other_gib * price;
      breakdown.push({
        label: 'Cache Egress - Other Destinations',
        quantity: body.cache_egress_other_gib,
        unit: 'GiB',
        unit_price: price,
        subtotal: cost,
      });
      totalMonthlyCost += cost;
    }

    // 8. Cache Fill - North America/Europe
    if (body.cache_fill_na_europe_gib > 0) {
      const price = getFillPrice('north_america') || getFillPrice('europe') || 0.01;
      const cost = body.cache_fill_na_europe_gib * price;
      breakdown.push({
        label: 'Cache Fill - North America/Europe',
        quantity: body.cache_fill_na_europe_gib,
        unit: 'GiB',
        unit_price: price,
        subtotal: cost,
      });
      totalMonthlyCost += cost;
    }

    // 9. Cache Fill - Asia Pacific/Oceania
    if (body.cache_fill_asia_oceania_gib > 0) {
      const price = getFillPrice('asia_pacific') || getFillPrice('oceania') || 0.02;
      const cost = body.cache_fill_asia_oceania_gib * price;
      breakdown.push({
        label: 'Cache Fill - Asia Pacific/Oceania',
        quantity: body.cache_fill_asia_oceania_gib,
        unit: 'GiB',
        unit_price: price,
        subtotal: cost,
      });
      totalMonthlyCost += cost;
    }

    // 10. Cache Fill - Inter-region
    if (body.cache_fill_inter_region_gib > 0) {
      const price = getFillPrice('other') || 0.04;
      const cost = body.cache_fill_inter_region_gib * price;
      breakdown.push({
        label: 'Cache Fill - Inter-region',
        quantity: body.cache_fill_inter_region_gib,
        unit: 'GiB',
        unit_price: price,
        subtotal: cost,
      });
      totalMonthlyCost += cost;
    }

    // 11. Cache Lookup Requests
    if (body.cache_lookup_requests_million > 0) {
      // Convert million requests to 10k request units
      const requestsIn10k = body.cache_lookup_requests_million * 100;
      const cost = requestsIn10k * pricing.cache_lookup;
      breakdown.push({
        label: 'Cache Lookup Requests',
        quantity: body.cache_lookup_requests_million,
        unit: 'Million requests',
        unit_price: pricing.cache_lookup * 100, // Price per million
        subtotal: cost,
      });
      totalMonthlyCost += cost;
    }

    // Get pricing date from database
    let pricingDate = new Date().toISOString();
    try {
      const lastSync = await client.query(
        `SELECT last_synced_at FROM pricing_metadata WHERE service_name = 'cloud_cdn'`
      );
      if (lastSync.rows[0]?.last_synced_at) {
        pricingDate = lastSync.rows[0].last_synced_at.toISOString();
      }
    } catch {
      // Use current date if query fails
    }

    return NextResponse.json({
      success: true,
      monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
      breakdown,
      pricing_date: pricingDate
    });

  } catch (error: unknown) {
    console.error('Cloud CDN calculation error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({
      success: false,
      monthly_cost: 0,
      breakdown: [],
      pricing_date: new Date().toISOString(),
      errors: [errorMessage]
    }, { status: 400 });
  } finally {
    client.release();
  }
}
