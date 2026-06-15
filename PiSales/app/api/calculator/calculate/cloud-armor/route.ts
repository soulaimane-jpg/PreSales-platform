import { NextRequest, NextResponse } from 'next/server';
import { calculatorPool } from '@/lib/database/calculator-db';

interface CloudArmorCalculationRequest {
  // Tier selection: 'standard' or 'enterprise'
  tier: 'standard' | 'enterprise';
  
  // Enterprise pricing model: 'paygo' or 'annual'
  pricing_model?: 'paygo' | 'annual';
  
  // Standard tier inputs (from UI Image 3)
  requests_global_millions: number;      // Number of requests (globally-scoped) in millions
  requests_regional_millions: number;    // Number of requests (regionally-scoped) in millions
  num_policies: number;                  // Number of security policies
  num_rules: number;                     // Number of rules
  
  // Enterprise tier inputs (from UI Images 1 & 2)
  num_protected_resources: number;       // Number of protected resources (first 2 included in enrollment)
  cloud_load_balancing_gib: number;      // Cloud Load Balancing data in GiB
  cloud_cdn_gib: number;                 // Cloud CDN & Media CDN data in GiB
  network_load_balancer_gib: number;     // Network Load Balancer/Instance data in GiB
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
    const body: CloudArmorCalculationRequest = await request.json();
    const breakdown: CostBreakdown[] = [];
    let totalMonthlyCost = 0;

    if (body.tier === 'standard') {
      // === STANDARD TIER CALCULATION ===
      // Charges: policies + rules + requests (global and regional separately)
      
      // Global Requests
      if (body.requests_global_millions > 0) {
        const globalRequestPricing = await calculatorPool.query(
          'SELECT unit_price FROM cloud_armor_standard_pricing WHERE component = $1',
          ['request_global']
        );
        if (globalRequestPricing.rows.length > 0) {
          const price = Number.parseFloat(globalRequestPricing.rows[0].unit_price);
          const cost = price * body.requests_global_millions;
          breakdown.push({
            label: 'Requests (Globally-scoped)',
            quantity: body.requests_global_millions,
            unit: 'million requests',
            unit_price: price,
            subtotal: cost,
            details: 'Global load balancer requests'
          });
          totalMonthlyCost += cost;
        }
      }

      // Regional Requests
      if (body.requests_regional_millions > 0) {
        const regionalRequestPricing = await calculatorPool.query(
          'SELECT unit_price FROM cloud_armor_standard_pricing WHERE component = $1',
          ['request_regional']
        );
        if (regionalRequestPricing.rows.length > 0) {
          const price = Number.parseFloat(regionalRequestPricing.rows[0].unit_price);
          const cost = price * body.requests_regional_millions;
          breakdown.push({
            label: 'Requests (Regionally-scoped)',
            quantity: body.requests_regional_millions,
            unit: 'million requests',
            unit_price: price,
            subtotal: cost,
            details: 'Regional load balancer requests'
          });
          totalMonthlyCost += cost;
        }
      }

      // Security Policies (using global pricing - regional policies charged same)
      if (body.num_policies > 0) {
        const policyPricing = await calculatorPool.query(
          'SELECT unit_price FROM cloud_armor_standard_pricing WHERE component = $1',
          ['policy_global']
        );
        if (policyPricing.rows.length > 0) {
          const price = Number.parseFloat(policyPricing.rows[0].unit_price);
          const cost = price * body.num_policies;
          breakdown.push({
            label: 'Security Policies',
            quantity: body.num_policies,
            unit: 'policy',
            unit_price: price,
            subtotal: cost,
            details: `$${price.toFixed(2)}/policy/month`
          });
          totalMonthlyCost += cost;
        }
      }

      // Security Rules
      if (body.num_rules > 0) {
        const rulePricing = await calculatorPool.query(
          'SELECT unit_price FROM cloud_armor_standard_pricing WHERE component = $1',
          ['rule_global']
        );
        if (rulePricing.rows.length > 0) {
          const price = Number.parseFloat(rulePricing.rows[0].unit_price);
          const cost = price * body.num_rules;
          breakdown.push({
            label: 'Security Rules',
            quantity: body.num_rules,
            unit: 'rule',
            unit_price: price,
            subtotal: cost,
            details: `$${price.toFixed(2)}/rule/month`
          });
          totalMonthlyCost += cost;
        }
      }

    } else {
      // === ENTERPRISE TIER CALCULATION ===
      // Base fee (includes first 2 protected resources) + additional resources + data processing
      const pricingModel = body.pricing_model || 'paygo';
      
      // Enrollment fee (base subscription)
      const enrollmentPricing = await calculatorPool.query(
        'SELECT unit_price, included_resources FROM cloud_armor_enterprise_pricing WHERE component = $1 AND pricing_model = $2',
        ['enrollment', pricingModel]
      );
      if (enrollmentPricing.rows.length > 0) {
        const price = Number.parseFloat(enrollmentPricing.rows[0].unit_price);
        const includedResources = Number.parseInt(enrollmentPricing.rows[0].included_resources) || 2;
        breakdown.push({
          label: 'Cloud Armor Enterprise Enrollment',
          quantity: 1,
          unit: 'subscription',
          unit_price: price,
          subtotal: price,
          details: `${pricingModel === 'paygo' ? 'Pay-as-you-go' : 'Annual'} - includes ${includedResources} protected resources`
        });
        totalMonthlyCost += price;

        // Additional protected resources (beyond included)
        const additionalResources = Math.max(0, body.num_protected_resources - includedResources);
        if (additionalResources > 0) {
          const resourcePricing = await calculatorPool.query(
            'SELECT unit_price FROM cloud_armor_enterprise_pricing WHERE component = $1 AND pricing_model = $2',
            ['protected_resource', pricingModel]
          );
          if (resourcePricing.rows.length > 0) {
            const resourcePrice = Number.parseFloat(resourcePricing.rows[0].unit_price);
            const resourceCost = resourcePrice * additionalResources;
            breakdown.push({
              label: 'Additional Protected Resources',
              quantity: additionalResources,
              unit: 'resource',
              unit_price: resourcePrice,
              subtotal: resourceCost,
              details: `Beyond ${includedResources} included resources`
            });
            totalMonthlyCost += resourceCost;
          }
        }
      }

      // Data Processing - Cloud Load Balancing
      if (body.cloud_load_balancing_gib > 0) {
        const lbPricing = await calculatorPool.query(
          'SELECT unit_price FROM cloud_armor_enterprise_pricing WHERE component = $1 AND pricing_model = $2',
          ['data_processing_lb', pricingModel]
        );
        if (lbPricing.rows.length > 0) {
          const price = Number.parseFloat(lbPricing.rows[0].unit_price);
          const cost = price * body.cloud_load_balancing_gib;
          breakdown.push({
            label: 'Data Processing - Cloud Load Balancing',
            quantity: body.cloud_load_balancing_gib,
            unit: 'GiB',
            unit_price: price,
            subtotal: cost,
            details: 'Global load balancer traffic'
          });
          totalMonthlyCost += cost;
        }
      }

      // Data Processing - Cloud CDN & Media CDN
      if (body.cloud_cdn_gib > 0) {
        const cdnPricing = await calculatorPool.query(
          'SELECT unit_price FROM cloud_armor_enterprise_pricing WHERE component = $1 AND pricing_model = $2',
          ['data_processing_cdn', pricingModel]
        );
        if (cdnPricing.rows.length > 0) {
          const price = Number.parseFloat(cdnPricing.rows[0].unit_price);
          const cost = price * body.cloud_cdn_gib;
          breakdown.push({
            label: 'Data Processing - Cloud CDN & Media CDN',
            quantity: body.cloud_cdn_gib,
            unit: 'GiB',
            unit_price: price,
            subtotal: cost,
            details: 'CDN traffic processing'
          });
          totalMonthlyCost += cost;
        }
      }

      // Data Processing - Network Load Balancer/Instance (Network DDoS)
      if (body.network_load_balancer_gib > 0) {
        const networkPricing = await calculatorPool.query(
          'SELECT unit_price FROM cloud_armor_enterprise_pricing WHERE component = $1 AND pricing_model = $2',
          ['data_processing_network_ddos', pricingModel]
        );
        if (networkPricing.rows.length > 0) {
          const price = Number.parseFloat(networkPricing.rows[0].unit_price);
          const cost = price * body.network_load_balancer_gib;
          breakdown.push({
            label: 'Data Processing - Network Load Balancer/Instance',
            quantity: body.network_load_balancer_gib,
            unit: 'GiB',
            unit_price: price,
            subtotal: cost,
            details: 'Network DDoS protection traffic'
          });
          totalMonthlyCost += cost;
        }
      }
    }

    // Get pricing date
    const lastSync = await calculatorPool.query(
      'SELECT sync_completed_at FROM cloud_armor_sync_log WHERE status = $1 ORDER BY sync_completed_at DESC LIMIT 1',
      ['completed']
    );

    return NextResponse.json({
      success: true,
      tier: body.tier,
      pricing_model: body.tier === 'enterprise' ? (body.pricing_model || 'paygo') : null,
      monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
      breakdown,
      pricing_date: lastSync.rows[0]?.sync_completed_at || new Date().toISOString()
    });

  } catch (error: any) {
    console.error('Cloud Armor calculation error:', error);
    return NextResponse.json({
      success: false,
      monthly_cost: 0,
      breakdown: [],
      error: error.message
    }, { status: 400 });
  }
}
