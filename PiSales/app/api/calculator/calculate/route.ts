import { NextRequest, NextResponse } from 'next/server';

interface CalculateRequest {
  service: string;
  sku: string;
  [key: string]: any;
}

interface CalculationBreakdown {
  service: string;
  cost: number;
  unit: string;
  quantity: number;
  description?: string;
}

interface CalculationResult {
  total: number;
  breakdown: CalculationBreakdown[];
  currency: string;
  period: 'monthly' | 'yearly' | 'hourly';
  timestamp: string;
}

// Helper to safely get pricing
function getPrice(service: string, key: string, defaultValue: number = 0): number {
  return PRICING[service]?.[key] ?? defaultValue;
}

// Pricing data (simplified - in production, fetch from GCP pricing API)
const PRICING: Record<string, Record<string, number>> = {
  'cloud-storage': {
    'standard': 0.020,      // per GB/month
    'nearline': 0.010,      // per GB/month
    'coldline': 0.004,      // per GB/month
    'archive': 0.0012,      // per GB/month
    'egress': 0.12,         // per GB (first 1TB)
    'class_a_ops': 0.05,    // per 10,000 operations
    'class_b_ops': 0.004,   // per 10,000 operations
  },
  'compute-engine': {
    'e2-micro': 0.0084,     // per hour
    'e2-small': 0.0168,     // per hour
    'e2-medium': 0.0336,    // per hour
    'e2-standard-2': 0.0672,// per hour
    'n2-standard-2': 0.0971,// per hour
    'n2-standard-4': 0.1942,// per hour
    'n2-standard-8': 0.3884,// per hour
    'disk_ssd': 0.170,      // per GB/month
    'disk_hdd': 0.040,      // per GB/month
  },
  'bigquery': {
    'storage_active': 0.020,  // per GB/month
    'storage_long': 0.010,    // per GB/month (after 90 days)
    'query_ondemand': 5.00,   // per TB scanned
    'slot_hour': 0.04,        // per slot-hour (flat rate)
  },
  'cloud-sql': {
    'db-f1-micro': 0.0150,    // per hour
    'db-g1-small': 0.0500,    // per hour
    'db-n1-standard-1': 0.0965, // per hour
    'db-n1-standard-2': 0.1930, // per hour
    'db-n1-standard-4': 0.3860, // per hour
    'storage_ssd': 0.170,     // per GB/month
    'ha_multiplier': 2.0,     // HA doubles the cost
  },
  'gke': {
    'cluster_fee': 0.10,      // per hour per cluster
    'autopilot_cpu': 0.0445,  // per vCPU-hour
    'autopilot_memory': 0.0049, // per GB-hour
  },
  'cloud-run': {
    'cpu': 0.00002400,        // per vCPU-second
    'memory': 0.00000250,     // per GB-second
    'requests': 0.40,         // per million requests
  }
};

export async function POST(request: NextRequest) {
  try {
    const body: CalculateRequest = await request.json();
    const { service } = body;

    if (!service) {
      return NextResponse.json(
        { error: 'Service type is required' },
        { status: 400 }
      );
    }

    const breakdown: CalculationBreakdown[] = [];
    let total = 0;

    switch (service) {
      case 'cloud-storage': {
        const storageClass = (body.storage_class || 'Standard').toLowerCase();
        const capacityGb = body.capacity_gb || 100;
        const egressGb = body.egress_gb || 0;
        
        // Storage cost
        const storageRate = getPrice('cloud-storage', storageClass, 0.020);
        const storageCost = capacityGb * storageRate;
        breakdown.push({
          service: `Cloud Storage - ${body.storage_class || 'Standard'}`,
          cost: Math.round(storageCost * 100) / 100,
          unit: 'GB',
          quantity: capacityGb,
          description: `$${storageRate}/GB/month`
        });
        total += storageCost;

        // Egress cost
        if (egressGb > 0) {
          const egressCost = egressGb * getPrice('cloud-storage', 'egress', 0.12);
          breakdown.push({
            service: 'Network Egress',
            cost: Math.round(egressCost * 100) / 100,
            unit: 'GB',
            quantity: egressGb,
            description: '$0.12/GB (first 1TB)'
          });
          total += egressCost;
        }
        break;
      }

      case 'compute-engine': {
        const machineType = body.machine_type || 'e2-medium';
        const instances = body.instances || 1;
        const hoursPerMonth = body.hours_per_month || 730;
        const diskGb = body.disk_gb || 100;

        // Compute cost
        const hourlyRate = getPrice('compute-engine', machineType, 0.0336);
        const computeCost = instances * hoursPerMonth * hourlyRate;
        breakdown.push({
          service: `Compute Engine - ${machineType}`,
          cost: Math.round(computeCost * 100) / 100,
          unit: 'hours',
          quantity: instances * hoursPerMonth,
          description: `${instances} instance(s) × ${hoursPerMonth} hours × $${hourlyRate}/hour`
        });
        total += computeCost;

        // Disk cost
        const diskCost = diskGb * instances * getPrice('compute-engine', 'disk_ssd', 0.170);
        breakdown.push({
          service: 'Persistent Disk (SSD)',
          cost: Math.round(diskCost * 100) / 100,
          unit: 'GB',
          quantity: diskGb * instances,
          description: '$0.17/GB/month'
        });
        total += diskCost;
        break;
      }

      case 'bigquery': {
        const storageGb = body.storage_gb || 100;
        const queriesTb = body.queries_tb || 1;

        // Storage cost
        const storageCost = storageGb * getPrice('bigquery', 'storage_active', 0.020);
        breakdown.push({
          service: 'BigQuery Storage',
          cost: Math.round(storageCost * 100) / 100,
          unit: 'GB',
          quantity: storageGb,
          description: '$0.02/GB/month (active)'
        });
        total += storageCost;

        // Query cost
        const queryCost = queriesTb * getPrice('bigquery', 'query_ondemand', 5.0);
        breakdown.push({
          service: 'BigQuery Queries',
          cost: Math.round(queryCost * 100) / 100,
          unit: 'TB',
          quantity: queriesTb,
          description: '$5.00/TB scanned (on-demand)'
        });
        total += queryCost;
        break;
      }

      case 'cloud-sql': {
        const tier = body.tier || 'db-n1-standard-1';
        const storageGb = body.storage_gb || 100;
        const ha = body.ha || false;
        const hoursPerMonth = 730;

        // Instance cost
        const hourlyRate = getPrice('cloud-sql', tier, 0.0965);
        let instanceCost = hoursPerMonth * hourlyRate;
        if (ha) {
          instanceCost *= getPrice('cloud-sql', 'ha_multiplier', 2.0);
        }
        breakdown.push({
          service: `Cloud SQL - ${tier}${ha ? ' (HA)' : ''}`,
          cost: Math.round(instanceCost * 100) / 100,
          unit: 'hours',
          quantity: hoursPerMonth,
          description: `$${hourlyRate}/hour${ha ? ' × 2 (HA)' : ''}`
        });
        total += instanceCost;

        // Storage cost
        const storageCost = storageGb * getPrice('cloud-sql', 'storage_ssd', 0.170);
        breakdown.push({
          service: 'Cloud SQL Storage',
          cost: Math.round(storageCost * 100) / 100,
          unit: 'GB',
          quantity: storageGb,
          description: '$0.17/GB/month (SSD)'
        });
        total += storageCost;
        break;
      }

      case 'gke': {
        const nodeCount = body.node_count || 3;
        const machineType = body.machine_type || 'e2-standard-2';
        const autopilot = body.autopilot || false;
        const hoursPerMonth = 730;

        // Cluster management fee
        const clusterFee = hoursPerMonth * getPrice('gke', 'cluster_fee', 0.10);
        breakdown.push({
          service: 'GKE Cluster Management',
          cost: Math.round(clusterFee * 100) / 100,
          unit: 'hours',
          quantity: hoursPerMonth,
          description: '$0.10/hour per cluster'
        });
        total += clusterFee;

        if (!autopilot) {
          // Node costs (using compute engine pricing)
          const hourlyRate = getPrice('compute-engine', machineType, 0.0672);
          const nodeCost = nodeCount * hoursPerMonth * hourlyRate;
          breakdown.push({
            service: `GKE Nodes - ${machineType}`,
            cost: Math.round(nodeCost * 100) / 100,
            unit: 'node-hours',
            quantity: nodeCount * hoursPerMonth,
            description: `${nodeCount} nodes × $${hourlyRate}/hour`
          });
          total += nodeCost;
        }
        break;
      }

      case 'cloud-run': {
        const requestsPerMonth = body.requests_per_month || 1000000;
        const cpuSeconds = body.cpu_seconds || 0.5;
        const memoryGb = body.memory_gb || 0.5;

        // Request cost
        const requestCost = (requestsPerMonth / 1000000) * getPrice('cloud-run', 'requests', 0.40);
        breakdown.push({
          service: 'Cloud Run Requests',
          cost: Math.round(requestCost * 100) / 100,
          unit: 'million',
          quantity: requestsPerMonth / 1000000,
          description: '$0.40 per million requests'
        });
        total += requestCost;

        // CPU cost
        const totalCpuSeconds = requestsPerMonth * cpuSeconds;
        const cpuCost = totalCpuSeconds * getPrice('cloud-run', 'cpu', 0.000024);
        breakdown.push({
          service: 'Cloud Run CPU',
          cost: Math.round(cpuCost * 100) / 100,
          unit: 'vCPU-seconds',
          quantity: totalCpuSeconds,
          description: `${cpuSeconds}s per request`
        });
        total += cpuCost;

        // Memory cost
        const totalMemoryGbSeconds = requestsPerMonth * cpuSeconds * memoryGb;
        const memoryCost = totalMemoryGbSeconds * getPrice('cloud-run', 'memory', 0.0000025);
        breakdown.push({
          service: 'Cloud Run Memory',
          cost: Math.round(memoryCost * 100) / 100,
          unit: 'GB-seconds',
          quantity: totalMemoryGbSeconds,
          description: `${memoryGb}GB per instance`
        });
        total += memoryCost;
        break;
      }

      default: {
        // Never fabricate a price for an unsupported service — an honest
        // error is cheaper than a wrong number in a customer proposal.
        return NextResponse.json(
          {
            error: `No pricing model for service '${service}'`,
            supported_services: ['cloud-storage', 'compute-engine', 'bigquery', 'cloud-sql', 'gke', 'cloud-run'],
          },
          { status: 422 }
        );
      }
    }

    const result: CalculationResult = {
      total: Math.round(total * 100) / 100,
      breakdown,
      currency: 'USD',
      period: 'monthly',
      timestamp: new Date().toISOString()
    };

    return NextResponse.json(result);

  } catch (error) {
    console.error('Calculation error:', error);
    return NextResponse.json(
      { error: 'Failed to calculate costs' },
      { status: 500 }
    );
  }
}
