import { NextRequest, NextResponse } from 'next/server';
import { calculatorPool } from '@/lib/database/calculator-db';

interface StorageRequest {
  location_type: 'Region' | 'Multi-region' | 'Dual-region (predefined)' | 'Dual-region (configurable)';
  region?: string;
  storage_class: 'Standard' | 'Nearline' | 'Coldline' | 'Archive';
  storage_size_gib: number;
  monthly_data_written_gib?: number;
  monthly_data_read_gib?: number;
  data_retrieval_gib?: number;
  class_a_operations_millions?: number;
  class_b_operations_millions?: number;
  replication_type?: 'default' | 'turbo';
  data_transfer_gib?: number;
  source_region?: string;
  destination_region?: string;
}

interface CostBreakdown {
  label: string;
  quantity: number;
  unit: string;
  unit_price: number;
  subtotal: number;
  details?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body: StorageRequest = await request.json();
    
    let totalMonthlyCost = 0;
    const breakdown: CostBreakdown[] = [];

    // Map location type for database queries
    const dbLocationType = body.location_type.includes('Dual-region') ? 'Dual-region' : body.location_type;

    // Cloud Storage Always Free usage limits (shared across billing account)
    // Storage free tier: Only applies to eligible US regions: us-west1, us-central1, us-east1
    // Operations free tier: Applies to regional Standard storage only (not multi-region)
    const FREE_TIER_ELIGIBLE_REGIONS = ['us-west1', 'us-central1', 'us-east1'];
    const isStorageFreeTierEligible = body.location_type === 'Region' && 
      body.storage_class === 'Standard' &&
      FREE_TIER_ELIGIBLE_REGIONS.some(r => body.region?.toLowerCase().includes(r));
    
    // Operations free tier applies to Standard storage in regional locations only (not multi-region)
    const isOpsFreeTierEligible = body.storage_class === 'Standard' && body.location_type === 'Region';
    
    // Free tier limits (per billing account per month)
    const FREE_STORAGE_GB = isStorageFreeTierEligible ? 5 : 0;           // 5 GB-months (US regions only)
    const FREE_CLASS_A_OPS = isOpsFreeTierEligible ? 5000 : 0;           // 5,000 operations (all regions)
    const FREE_CLASS_B_OPS = isOpsFreeTierEligible ? 50000 : 0;          // 50,000 operations (all regions)
    // Data transfer: 100 GB/month free ONLY from North America (excludes Oceania destinations)
    const sourceIsNorthAmerica = ['north-america'].includes(body.source_region || '');
    const destExcludesFreeTier = ['oceania'].includes(body.destination_region || '');
    const FREE_EGRESS_GB = (sourceIsNorthAmerica && !destExcludesFreeTier) ? 100 : 0;

    // 1. Storage Capacity Cost - from database with region-specific pricing
    // First try to find exact region match, then fall back to location_type
    let capacityResult = await calculatorPool.query(
      `SELECT unit_price FROM cloud_storage_capacity_pricing 
       WHERE storage_class = $1 AND location_type ILIKE $2 AND region = $3
       ORDER BY updated_at DESC LIMIT 1`,
      [body.storage_class, `%${dbLocationType}%`, body.region || '']
    );
    
    // Fallback: if no region-specific pricing, get by location_type only
    if (capacityResult.rows.length === 0) {
      capacityResult = await calculatorPool.query(
        `SELECT unit_price FROM cloud_storage_capacity_pricing 
         WHERE storage_class = $1 AND location_type ILIKE $2
         ORDER BY updated_at DESC LIMIT 1`,
        [body.storage_class, `%${dbLocationType}%`]
      );
    }

    if (capacityResult.rows.length > 0) {
      const storagePricePerGib = Number.parseFloat(capacityResult.rows[0].unit_price);
      // Apply free tier: subtract 5 GB from billable amount (min 0)
      const billableStorageGib = Math.max(0, body.storage_size_gib - FREE_STORAGE_GB);
      const storageCost = billableStorageGib * storagePricePerGib;
      
      if (FREE_STORAGE_GB > 0 && body.storage_size_gib > 0) {
        const freeAmount = Math.min(FREE_STORAGE_GB, body.storage_size_gib);
        breakdown.push({
          label: `${body.storage_class} Storage - Free Tier`,
          quantity: freeAmount,
          unit: 'GiB',
          unit_price: 0,
          subtotal: 0,
          details: `Always Free: ${FREE_STORAGE_GB} GB/month in eligible US regions`
        });
      }
      
      if (billableStorageGib > 0) {
        breakdown.push({
          label: `${body.storage_class} Storage (${body.location_type})`,
          quantity: billableStorageGib,
          unit: 'GiB',
          unit_price: storagePricePerGib,
          subtotal: storageCost,
          details: `Billable storage after free tier`
        });
      }
      totalMonthlyCost += storageCost;
    }

    // 1b. Multi-region Data Written (Inter-region Replication Fee)
    // Only applies to Multi-region buckets - charged for replicating data across locations
    if (body.location_type === 'Multi-region' && body.monthly_data_written_gib && body.monthly_data_written_gib > 0) {
      // Try to get replication price from database (transfer_type = 'write')
      const replicationResult = await calculatorPool.query(
        `SELECT unit_price FROM cloud_storage_replication_pricing WHERE region = $1 AND transfer_type = 'write' ORDER BY updated_at DESC LIMIT 1`,
        [body.region]
      );
      
      // Fallback: $0.02/GiB for US and EU, $0.08/GiB for Asia
      let replicationPricePerGib = (body.region === 'us' || body.region === 'eu') ? 0.02 : 0.08;
      if (replicationResult.rows.length > 0) {
        replicationPricePerGib = Number.parseFloat(replicationResult.rows[0].unit_price);
      }
      
      const replicationCost = body.monthly_data_written_gib * replicationPricePerGib;
      breakdown.push({
        label: 'Multi-region Replication (Data Written)',
        quantity: body.monthly_data_written_gib,
        unit: 'GiB',
        unit_price: replicationPricePerGib,
        subtotal: replicationCost,
        details: 'Inter-region replication fee for multi-region bucket'
      });
      totalMonthlyCost += replicationCost;
    }

    // 1c. Multi-region Data Read Within Google Cloud
    // Charged when data is read from multi-region bucket by other GCP services
    if (body.location_type === 'Multi-region' && body.monthly_data_read_gib && body.monthly_data_read_gib > 0) {
      // Try to get read price from database (transfer_type = 'read')
      const readPriceResult = await calculatorPool.query(
        `SELECT unit_price FROM cloud_storage_replication_pricing WHERE region = $1 AND transfer_type = 'read' ORDER BY updated_at DESC LIMIT 1`,
        [body.region]
      );
      
      // Fallback: $0.02/GiB for US/EU, $0.08/GiB for Asia
      let readPricePerGib = (body.region === 'us' || body.region === 'eu') ? 0.02 : 0.08;
      if (readPriceResult.rows.length > 0) {
        readPricePerGib = Number.parseFloat(readPriceResult.rows[0].unit_price);
      }
      
      const readCost = body.monthly_data_read_gib * readPricePerGib;
      breakdown.push({
        label: 'Multi-region Data Read (Within GCP)',
        quantity: body.monthly_data_read_gib,
        unit: 'GiB',
        unit_price: readPricePerGib,
        subtotal: readCost,
        details: 'Network egress when GCP services read from multi-region bucket'
      });
      totalMonthlyCost += readCost;
    }

    // 2. Data Retrieval Cost (for non-Standard classes) - from database only
    if (body.storage_class !== 'Standard' && body.data_retrieval_gib && body.data_retrieval_gib > 0) {
      const retrievalResult = await calculatorPool.query(
        `SELECT unit_price FROM cloud_storage_retrieval_pricing WHERE storage_class = $1`,
        [body.storage_class]
      );

      if (retrievalResult.rows.length > 0) {
        const retrievalPrice = Number.parseFloat(retrievalResult.rows[0].unit_price);
        const retrievalCost = body.data_retrieval_gib * retrievalPrice;
        breakdown.push({
          label: `${body.storage_class} Data Retrieval`,
          quantity: body.data_retrieval_gib,
          unit: 'GiB',
          unit_price: retrievalPrice,
          subtotal: retrievalCost,
          details: 'Data retrieval from cold storage'
        });
        totalMonthlyCost += retrievalCost;
      }
    }

    // 3. Class A Operations Cost - from database only
    // Map location_type to match database values for operations pricing
    const opsLocationType = body.location_type === 'Multi-region' ? 'Multi-Region' : 'Regional';
    
    if (body.class_a_operations_millions && body.class_a_operations_millions > 0) {
      const opsAResult = await calculatorPool.query(
        `SELECT unit_price FROM cloud_storage_operations_pricing 
         WHERE operation_class = 'A' AND storage_class = $1 AND location_type = $2
         ORDER BY updated_at DESC LIMIT 1`,
        [body.storage_class, opsLocationType]
      );

      if (opsAResult.rows.length > 0) {
        // Operations pricing is per 1,000 operations, so per million = price * 1000
        const classAPrice = Number.parseFloat(opsAResult.rows[0].unit_price);
        const totalClassAOps = body.class_a_operations_millions * 1_000_000; // Convert to actual ops
        // Apply free tier: 5,000 free Class A operations
        const billableClassAOps = Math.max(0, totalClassAOps - FREE_CLASS_A_OPS);
        const classACost = (billableClassAOps / 1000) * classAPrice; // Price is per 1K ops
        
        if (FREE_CLASS_A_OPS > 0 && totalClassAOps > 0) {
          const freeOps = Math.min(FREE_CLASS_A_OPS, totalClassAOps);
          breakdown.push({
            label: 'Class A Operations - Free Tier',
            quantity: freeOps,
            unit: 'ops',
            unit_price: 0,
            subtotal: 0,
            details: `Always Free: ${FREE_CLASS_A_OPS.toLocaleString()} ops/month`
          });
        }
        
        if (billableClassAOps > 0) {
          breakdown.push({
            label: 'Class A Operations',
            quantity: billableClassAOps / 1_000_000,
            unit: 'million ops',
            unit_price: classAPrice * 1000,
            subtotal: classACost,
            details: 'Billable operations after free tier'
          });
        }
        totalMonthlyCost += classACost;
      }
    }

    // 4. Class B Operations Cost - from database only
    if (body.class_b_operations_millions && body.class_b_operations_millions > 0) {
      const opsBResult = await calculatorPool.query(
        `SELECT unit_price FROM cloud_storage_operations_pricing 
         WHERE operation_class = 'B' AND storage_class = $1 AND location_type = $2
         ORDER BY updated_at DESC LIMIT 1`,
        [body.storage_class, opsLocationType]
      );

      if (opsBResult.rows.length > 0) {
        const classBPrice = Number.parseFloat(opsBResult.rows[0].unit_price);
        const totalClassBOps = body.class_b_operations_millions * 1_000_000; // Convert to actual ops
        // Apply free tier: 50,000 free Class B operations
        const billableClassBOps = Math.max(0, totalClassBOps - FREE_CLASS_B_OPS);
        const classBCost = (billableClassBOps / 1000) * classBPrice; // Price is per 1K ops
        
        if (FREE_CLASS_B_OPS > 0 && totalClassBOps > 0) {
          const freeOps = Math.min(FREE_CLASS_B_OPS, totalClassBOps);
          breakdown.push({
            label: 'Class B Operations - Free Tier',
            quantity: freeOps,
            unit: 'ops',
            unit_price: 0,
            subtotal: 0,
            details: `Always Free: ${FREE_CLASS_B_OPS.toLocaleString()} ops/month`
          });
        }
        
        if (billableClassBOps > 0) {
          breakdown.push({
            label: 'Class B Operations',
            quantity: billableClassBOps / 1_000_000,
            unit: 'million ops',
            unit_price: classBPrice * 1000,
            subtotal: classBCost,
            details: 'Billable operations after free tier'
          });
        }
        totalMonthlyCost += classBCost;
      }
    }

    // 5. Data Transfer within Google Cloud (inter-region)
    // Note: Same GCP region transfers are free but UI uses continent-level dropdowns
    // So all transfers here are inter-region and should be charged
    if (body.data_transfer_gib && body.data_transfer_gib > 0) {
      const sourceReg = body.source_region || 'north-america';
      const destReg = body.destination_region || 'north-america';
      
      // Map frontend region values to database values
      const regionMap: Record<string, string> = {
        'north-america': 'North America',
        'europe': 'Europe',
        'asia': 'Asia',
        'asia-(standard)': 'Asia',
        'indonesia': 'Indonesia',
        'oceania': 'Oceania',
        'middle-east': 'Middle East',
        'middle-east-(standard)': 'Middle East',
        'middle-east-(saudi)': 'Middle East (Saudi)',
        'latin-america': 'Latin America',
        'africa': 'Africa',
        'china': 'China',
        'china-(mainland)': 'China'
      };
      const sourceRegion = regionMap[sourceReg] || sourceReg;
      const destRegion = regionMap[destReg] || destReg;
      
      // Free tier: 100 GB/month for data transfer within Google Cloud
      // Applies to all inter-region transfers
      const freeEgressAmount = FREE_EGRESS_GB;
      const billableEgressGib = Math.max(0, body.data_transfer_gib - freeEgressAmount);
      
      // Get pricing from database
      let egressResult = await calculatorPool.query(
        `SELECT unit_price FROM cloud_storage_egress_pricing 
         WHERE source_region ILIKE $1 AND destination_region ILIKE $2
         ORDER BY updated_at DESC LIMIT 1`,
        [`%${sourceRegion}%`, `%${destRegion}%`]
      );
      
      // Fallback: use default pricing if exact match not found
      let egressPrice = 0.02; // Default intra-continent price
      if (egressResult.rows.length > 0) {
        egressPrice = Number.parseFloat(egressResult.rows[0].unit_price);
      } else {
        // Fallback pricing based on GCP real SKU prices
        const priceMap: Record<string, Record<string, number>> = {
          'north-america': { 
            'north-america': 0.02, 'europe': 0.05, 'asia': 0.08, 'asia-(standard)': 0.08,
            'latin-america': 0.14, 'oceania': 0.10, 'africa': 0.11, 'indonesia': 0.10,
            'china': 0.23, 'china-(mainland)': 0.23, 'middle-east': 0.11, 'middle-east-(standard)': 0.11,
            'middle-east-(saudi)': 0.14
          },
          'europe': { 
            'europe': 0.02, 'north-america': 0.05, 'asia': 0.08, 'asia-(standard)': 0.08,
            'latin-america': 0.14, 'oceania': 0.10, 'africa': 0.11, 'indonesia': 0.10,
            'china': 0.23, 'china-(mainland)': 0.23, 'middle-east': 0.11, 'middle-east-(standard)': 0.11,
            'middle-east-(saudi)': 0.14
          },
          'asia': { 
            'asia': 0.08, 'asia-(standard)': 0.08, 'north-america': 0.08, 'europe': 0.08,
            'latin-america': 0.14, 'oceania': 0.10, 'africa': 0.11, 'indonesia': 0.10,
            'china': 0.23, 'china-(mainland)': 0.23, 'middle-east': 0.11, 'middle-east-(standard)': 0.11,
            'middle-east-(saudi)': 0.11
          },
          'indonesia': { 
            'indonesia': 0.01, 'asia': 0.10, 'asia-(standard)': 0.10, 'north-america': 0.10,
            'europe': 0.10, 'latin-america': 0.14, 'oceania': 0.08, 'africa': 0.14,
            'china': 0.23, 'china-(mainland)': 0.23, 'middle-east': 0.11, 'middle-east-(standard)': 0.11,
            'middle-east-(saudi)': 0.11
          },
          'middle-east': { 
            'middle-east': 0.08, 'middle-east-(standard)': 0.08, 'north-america': 0.11, 'europe': 0.11,
            'asia': 0.11, 'asia-(standard)': 0.11, 'latin-america': 0.14, 'oceania': 0.11,
            'africa': 0.11, 'indonesia': 0.11, 'china': 0.23, 'china-(mainland)': 0.23,
            'middle-east-(saudi)': 0.08
          },
          'middle-east-(saudi)': { 
            'middle-east-(saudi)': 0.01, 'north-america': 0.11, 'europe': 0.11,
            'asia': 0.11, 'asia-(standard)': 0.11, 'latin-america': 0.14, 'oceania': 0.11,
            'africa': 0.11, 'indonesia': 0.11, 'china': 0.23, 'china-(mainland)': 0.23,
            'middle-east': 0.08, 'middle-east-(standard)': 0.08
          },
          'latin-america': { 
            'latin-america': 0.14, 'north-america': 0.14, 'europe': 0.14,
            'asia': 0.14, 'asia-(standard)': 0.14, 'oceania': 0.14, 'africa': 0.14,
            'indonesia': 0.14, 'china': 0.23, 'china-(mainland)': 0.23,
            'middle-east': 0.14, 'middle-east-(standard)': 0.14, 'middle-east-(saudi)': 0.14
          },
          'oceania': { 
            'oceania': 0.08, 'north-america': 0.10, 'europe': 0.10,
            'asia': 0.10, 'asia-(standard)': 0.10, 'latin-america': 0.14, 'africa': 0.11,
            'indonesia': 0.08, 'china': 0.23, 'china-(mainland)': 0.23,
            'middle-east': 0.11, 'middle-east-(standard)': 0.11, 'middle-east-(saudi)': 0.11
          },
          'africa': { 
            'africa': 0.02, 'north-america': 0.11, 'europe': 0.11,
            'asia': 0.11, 'asia-(standard)': 0.11, 'latin-america': 0.14, 'oceania': 0.10,
            'indonesia': 0.14, 'china': 0.23, 'china-(mainland)': 0.23,
            'middle-east': 0.11, 'middle-east-(standard)': 0.11, 'middle-east-(saudi)': 0.14
          },
          'china': { 
            'china': 0.02, 'china-(mainland)': 0.02, 'north-america': 0.23, 'europe': 0.23,
            'asia': 0.23, 'asia-(standard)': 0.23, 'latin-america': 0.23, 'oceania': 0.23,
            'africa': 0.23, 'indonesia': 0.23, 'middle-east': 0.23, 'middle-east-(standard)': 0.23,
            'middle-east-(saudi)': 0.23
          },
        };
        egressPrice = priceMap[sourceReg]?.[destReg] ?? 0.08;
      }
      const egressCost = billableEgressGib * egressPrice;
      
      if (freeEgressAmount > 0 && body.data_transfer_gib > 0) {
        const freeAmount = Math.min(freeEgressAmount, body.data_transfer_gib);
        breakdown.push({
          label: 'Data Transfer - Free Tier',
          quantity: freeAmount,
          unit: 'GiB',
          unit_price: 0,
          subtotal: 0,
          details: `Always Free: 100 GB/month from North America to other regions`
        });
      }
      
      if (billableEgressGib > 0) {
        breakdown.push({
          label: 'Data Transfer (Inter-region)',
          quantity: billableEgressGib,
          unit: 'GiB',
          unit_price: egressPrice,
          subtotal: egressCost,
          details: `${sourceRegion} to ${destRegion}`
        });
      }
      totalMonthlyCost += egressCost;
    }

    // 6. Turbo Replication Premium (for Dual-region) - 15% premium
    if (body.location_type.includes('Dual-region') && body.replication_type === 'turbo') {
      const turboPremium = totalMonthlyCost * 0.15;
      breakdown.push({
        label: 'Turbo Replication Premium',
        quantity: 1,
        unit: 'subscription',
        unit_price: turboPremium,
        subtotal: turboPremium,
        details: '15% premium for turbo replication'
      });
      totalMonthlyCost += turboPremium;
    }

    return NextResponse.json({
      success: true,
      monthly_cost: totalMonthlyCost,
      breakdown: breakdown,
      currency: 'USD'
    });

  } catch (error) {
    console.error('Cloud Storage calculation error:', error);
    return NextResponse.json(
      { success: false, error: 'Calculation failed', monthly_cost: 0 },
      { status: 500 }
    );
  }
}
