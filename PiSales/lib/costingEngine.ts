/**
 * Intelligent Real-Time Costing Engine
 * 
 * Maps canvas service nodes to GCP pricing, provides confidence-based
 * spec inference, and calculates monthly costs.
 * 
 * Extensible for AWS and Azure later.
 */

// ============================================
// TYPES
// ============================================

export type CloudProvider = 'gcp' | 'aws' | 'azure';

export type SpecFieldType = 'select' | 'number' | 'toggle';

export interface SpecFieldOption {
  value: string;
  label: string;
}

export interface SpecField {
  key: string;
  label: string;
  type: SpecFieldType;
  options?: SpecFieldOption[];
  defaultValue: string | number | boolean;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  required: boolean;
  description?: string;
}

export interface ServiceSpecDefinition {
  gcpServiceId: string;
  category: string;
  fields: SpecField[];
  /** Static monthly base cost (floor) — some services have minimum charges */
  baseCost?: number;
}

export interface InferredSpec {
  key: string;
  value: string | number | boolean;
  confidence: number; // 0-1
  reason: string;
}

export interface ServiceSpecs {
  nodeId: string;
  serviceName: string;
  serviceKey: string;
  provider: CloudProvider;
  iconPath?: string | undefined;
  /** User-provided or canvas-derived specs */
  knownSpecs: Record<string, string | number | boolean>;
  /** Diana-inferred specs with confidence */
  inferredSpecs: InferredSpec[];
  /** Fields still requiring user input */
  missingFields: SpecField[];
  /** All fields definition for this service */
  allFields: SpecField[];
  /** Whether Diana designed this (has context) */
  dianaDesigned: boolean;
}

export interface CostLineItem {
  label: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
  details?: string | undefined;
}

export interface ServiceCostResult {
  nodeId: string;
  serviceName: string;
  serviceKey: string;
  monthlyCost: number;
  breakdown: CostLineItem[];
  specs: Record<string, string | number | boolean>;
}

export interface ArchitectureCostResult {
  services: ServiceCostResult[];
  totalMonthlyCost: number;
  provider: CloudProvider;
  calculatedAt: string;
}

// ============================================
// CONFIDENCE THRESHOLD
// ============================================

export const CONFIDENCE_THRESHOLD = 0.75;

// ============================================
// WORKLOAD PROFILE
// Usage-driven spec values must scale with the stated user base.
// Heuristics (documented, conservative industry rules of thumb):
//   - API requests/user/month: ~150
//   - Peak factor over average QPS: 4x
//   - Avg response payload: ~50 KB; CDN offloads ~70% of egress
//   - Per-instance capacity: ~100 QPS (VM), ~250 QPS (GKE node)
// ============================================

export interface WorkloadProfile {
  id: string;
  label: string;
  monthlyActiveUsers: number;
  environment: 'production' | 'development';
}

export const WORKLOAD_PRESETS: WorkloadProfile[] = [
  { id: 'prototype', label: 'Prototype · 10k MAU', monthlyActiveUsers: 10_000, environment: 'development' },
  { id: 'startup', label: 'Startup · 100k MAU', monthlyActiveUsers: 100_000, environment: 'production' },
  { id: 'growth', label: 'Growth · 1M MAU', monthlyActiveUsers: 1_000_000, environment: 'production' },
  { id: 'enterprise', label: 'Enterprise · 10M MAU', monthlyActiveUsers: 10_000_000, environment: 'production' },
];

const REQUESTS_PER_USER_PER_MONTH = 150;
const PEAK_FACTOR = 4;
const AVG_RESPONSE_KB = 50;

interface WorkloadDerivation {
  value: string | number | boolean;
  confidence: number;
  reason: string;
}

/**
 * Derive a usage-driven spec value from the workload profile.
 * Returns null when the field is not usage-driven (caller falls back to defaults).
 */
export function deriveWorkloadValue(
  specKey: string,
  fieldKey: string,
  workload: WorkloadProfile,
): WorkloadDerivation | null {
  const mau = workload.monthlyActiveUsers;
  const requestsPerMonth = mau * REQUESTS_PER_USER_PER_MONTH;
  const requestsMillions = requestsPerMonth / 1_000_000;
  const avgQps = requestsPerMonth / (730 * 3600);
  const peakQps = avgQps * PEAK_FACTOR;
  const totalEgressGb = (requestsPerMonth * AVG_RESPONSE_KB) / 1_000_000;
  const isProd = workload.environment === 'production';
  const why = (what: string) => `${what} scaled from ${workload.label} workload profile`;
  const round = (n: number, min = 1) => Math.max(min, Math.round(n));

  switch (fieldKey) {
    case 'requests_per_month': // Cloud Run (millions)
    case 'invocations_per_month': // Cloud Functions (millions)
      return { value: Math.max(0.1, Math.round(requestsMillions * 10) / 10), confidence: 0.8, reason: why('Request volume') };
    case 'requests_millions': // Load balancer
    case 'http_requests_millions': // CDN
    case 'queries_millions':
      return { value: round(requestsMillions), confidence: 0.8, reason: why('Request volume') };
    case 'cache_egress_gb':
      return { value: round(totalEgressGb * 0.7), confidence: 0.75, reason: why('CDN egress (~70% offload)') };
    case 'cache_fill_gb':
      return { value: round(totalEgressGb * 0.1), confidence: 0.7, reason: why('Cache fill (~10% of egress)') };
    case 'egress_gb':
      return { value: round(totalEgressGb * 0.3), confidence: 0.7, reason: why('Origin egress (~30% after CDN)') };
    case 'instance_count':
      return { value: Math.min(100, round(peakQps / 100, isProd ? 2 : 1)), confidence: 0.75, reason: why('Instances for peak QPS (~100 QPS/instance)') };
    case 'node_count':
      if (specKey === 'gke') {
        return { value: Math.min(100, round(peakQps / 250, isProd ? 3 : 1)), confidence: 0.75, reason: why('GKE nodes for peak QPS (~250 QPS/node, prod min 3)') };
      }
      return null;
    case 'min_instances':
      return { value: isProd ? 1 : 0, confidence: 0.8, reason: isProd ? 'Min 1 warm instance for production latency' : 'Scale-to-zero acceptable for development' };
    case 'storage_gb':
    case 'stored_data_gb':
      return { value: round(mau * 0.02, 10), confidence: 0.6, reason: why('Storage (~20 MB/user)') };
    case 'reads_per_day': // thousands
      return { value: round((mau * 10) / 30 / 1000), confidence: 0.6, reason: why('Document reads (~10/user/day avg)') };
    case 'writes_per_day':
      return { value: round((mau * 2) / 30 / 1000), confidence: 0.6, reason: why('Document writes (~2/user/day avg)') };
    case 'query_tb_per_month':
      return { value: Math.max(0.1, Math.round((mau / 1_000_000) * 2 * 10) / 10), confidence: 0.55, reason: why('Analytics scan volume (~2 TB per 1M users)') };
    case 'message_volume_gb':
      return { value: round((requestsPerMonth * 2) / 1_000_000, 1), confidence: 0.55, reason: why('Event volume (~2 KB/request)') };
    case 'data_processed_gb':
      return { value: round(totalEgressGb), confidence: 0.55, reason: why('Processed data volume') };
    case 'high_availability':
      return { value: isProd, confidence: 0.85, reason: isProd ? 'HA enabled: production workloads require failover replicas' : 'HA disabled for development environment' };
    default:
      return null;
  }
}

// ============================================
// GCP REGIONS
// ============================================

export const GCP_REGIONS: SpecFieldOption[] = [
  { value: 'us-central1', label: 'Iowa (us-central1)' },
  { value: 'us-east1', label: 'South Carolina (us-east1)' },
  { value: 'us-east4', label: 'N. Virginia (us-east4)' },
  { value: 'us-west1', label: 'Oregon (us-west1)' },
  { value: 'us-west2', label: 'Los Angeles (us-west2)' },
  { value: 'europe-west1', label: 'Belgium (europe-west1)' },
  { value: 'europe-west2', label: 'London (europe-west2)' },
  { value: 'europe-west3', label: 'Frankfurt (europe-west3)' },
  { value: 'europe-west4', label: 'Netherlands (europe-west4)' },
  { value: 'asia-east1', label: 'Taiwan (asia-east1)' },
  { value: 'asia-southeast1', label: 'Singapore (asia-southeast1)' },
  { value: 'asia-northeast1', label: 'Tokyo (asia-northeast1)' },
  { value: 'australia-southeast1', label: 'Sydney (australia-southeast1)' },
  { value: 'me-west1', label: 'Tel Aviv (me-west1)' },
  { value: 'me-central1', label: 'Doha (me-central1)' },
];

// ============================================
// GCP SERVICE SPEC DEFINITIONS
// ============================================

const regionField: SpecField = {
  key: 'region',
  label: 'Region',
  type: 'select',
  options: GCP_REGIONS,
  defaultValue: 'us-central1',
  required: true,
};

export const GCP_SERVICE_SPECS: Record<string, ServiceSpecDefinition> = {
  // ─── Compute ───
  compute_engine: {
    gcpServiceId: 'compute_engine',
    category: 'Compute',
    fields: [
      regionField,
      { key: 'machine_type', label: 'Machine Type', type: 'select', options: [
        { value: 'e2-micro', label: 'e2-micro (2 vCPU, 1 GB)' },
        { value: 'e2-small', label: 'e2-small (2 vCPU, 2 GB)' },
        { value: 'e2-medium', label: 'e2-medium (2 vCPU, 4 GB)' },
        { value: 'e2-standard-2', label: 'e2-standard-2 (2 vCPU, 8 GB)' },
        { value: 'e2-standard-4', label: 'e2-standard-4 (4 vCPU, 16 GB)' },
        { value: 'e2-standard-8', label: 'e2-standard-8 (8 vCPU, 32 GB)' },
        { value: 'n2-standard-2', label: 'n2-standard-2 (2 vCPU, 8 GB)' },
        { value: 'n2-standard-4', label: 'n2-standard-4 (4 vCPU, 16 GB)' },
        { value: 'n2-standard-8', label: 'n2-standard-8 (8 vCPU, 32 GB)' },
        { value: 'n2-standard-16', label: 'n2-standard-16 (16 vCPU, 64 GB)' },
        { value: 'c2-standard-4', label: 'c2-standard-4 (4 vCPU, 16 GB)' },
        { value: 'c2-standard-8', label: 'c2-standard-8 (8 vCPU, 32 GB)' },
      ], defaultValue: 'e2-medium', required: true },
      { key: 'instance_count', label: 'Number of Instances', type: 'number', defaultValue: 1, min: 1, max: 100, step: 1, required: true },
      { key: 'hours_per_month', label: 'Hours per Month', type: 'number', defaultValue: 730, min: 1, max: 730, step: 1, required: false, description: '730 = 24/7' },
      { key: 'boot_disk_size_gb', label: 'Boot Disk Size (GB)', type: 'number', defaultValue: 10, min: 10, max: 2048, step: 10, required: false },
      { key: 'committed_use', label: 'Committed Use Discount', type: 'select', options: [
        { value: 'none', label: 'On-Demand (no discount)' },
        { value: '1-year', label: '1-Year Commitment (~37% off)' },
        { value: '3-year', label: '3-Year Commitment (~55% off)' },
      ], defaultValue: 'none', required: false },
    ],
  },
  gke: {
    gcpServiceId: 'gke',
    category: 'Compute',
    fields: [
      regionField,
      { key: 'node_count', label: 'Number of Nodes', type: 'number', defaultValue: 3, min: 1, max: 100, step: 1, required: true },
      { key: 'machine_type', label: 'Node Machine Type', type: 'select', options: [
        { value: 'e2-medium', label: 'e2-medium (2 vCPU, 4 GB)' },
        { value: 'e2-standard-2', label: 'e2-standard-2 (2 vCPU, 8 GB)' },
        { value: 'e2-standard-4', label: 'e2-standard-4 (4 vCPU, 16 GB)' },
        { value: 'e2-standard-8', label: 'e2-standard-8 (8 vCPU, 32 GB)' },
        { value: 'n2-standard-4', label: 'n2-standard-4 (4 vCPU, 16 GB)' },
        { value: 'n2-standard-8', label: 'n2-standard-8 (8 vCPU, 32 GB)' },
      ], defaultValue: 'e2-standard-2', required: true },
      { key: 'autopilot', label: 'Autopilot Mode', type: 'toggle', defaultValue: false, required: false, description: 'GKE manages nodes automatically' },
    ],
    baseCost: 73, // GKE cluster management fee
  },
  cloud_run: {
    gcpServiceId: 'cloud_run',
    category: 'Compute',
    fields: [
      regionField,
      { key: 'requests_per_month', label: 'Requests per Month (millions)', type: 'number', defaultValue: 1, min: 0, max: 1000, step: 0.1, required: true },
      { key: 'avg_request_duration_ms', label: 'Avg Request Duration (ms)', type: 'number', defaultValue: 200, min: 10, max: 10000, step: 10, required: true },
      { key: 'vcpu', label: 'vCPU per Instance', type: 'select', options: [
        { value: '1', label: '1 vCPU' },
        { value: '2', label: '2 vCPU' },
        { value: '4', label: '4 vCPU' },
      ], defaultValue: '1', required: true },
      { key: 'memory_gb', label: 'Memory (GB)', type: 'number', defaultValue: 0.5, min: 0.128, max: 32, step: 0.128, required: true },
      { key: 'min_instances', label: 'Min Instances', type: 'number', defaultValue: 0, min: 0, max: 10, step: 1, required: false },
    ],
  },
  cloud_functions: {
    gcpServiceId: 'cloud_functions',
    category: 'Compute',
    fields: [
      regionField,
      { key: 'invocations_per_month', label: 'Invocations per Month (millions)', type: 'number', defaultValue: 1, min: 0, max: 1000, step: 0.1, required: true },
      { key: 'avg_execution_ms', label: 'Avg Execution Time (ms)', type: 'number', defaultValue: 200, min: 100, max: 540000, step: 100, required: true },
      { key: 'memory_mb', label: 'Memory (MB)', type: 'select', options: [
        { value: '128', label: '128 MB' },
        { value: '256', label: '256 MB' },
        { value: '512', label: '512 MB' },
        { value: '1024', label: '1 GB' },
        { value: '2048', label: '2 GB' },
      ], defaultValue: '256', required: true },
    ],
  },
  app_engine: {
    gcpServiceId: 'app_engine',
    category: 'Compute',
    fields: [
      regionField,
      { key: 'environment', label: 'Environment', type: 'select', options: [
        { value: 'standard', label: 'Standard' },
        { value: 'flexible', label: 'Flexible' },
      ], defaultValue: 'standard', required: true },
      { key: 'instance_class', label: 'Instance Class', type: 'select', options: [
        { value: 'F1', label: 'F1 (128 MB, 600 MHz)' },
        { value: 'F2', label: 'F2 (256 MB, 1.2 GHz)' },
        { value: 'F4', label: 'F4 (512 MB, 2.4 GHz)' },
        { value: 'F4_1G', label: 'F4_1G (1 GB, 2.4 GHz)' },
      ], defaultValue: 'F1', required: true },
      { key: 'instance_hours_per_day', label: 'Instance Hours/Day', type: 'number', defaultValue: 8, min: 0, max: 24, step: 1, required: true },
    ],
  },

  // ─── Storage ───
  cloud_storage: {
    gcpServiceId: 'cloud_storage',
    category: 'Storage',
    fields: [
      regionField,
      { key: 'storage_class', label: 'Storage Class', type: 'select', options: [
        { value: 'standard', label: 'Standard' },
        { value: 'nearline', label: 'Nearline (30-day min)' },
        { value: 'coldline', label: 'Coldline (90-day min)' },
        { value: 'archive', label: 'Archive (365-day min)' },
      ], defaultValue: 'standard', required: true },
      { key: 'storage_gb', label: 'Storage Size (GB)', type: 'number', defaultValue: 100, min: 1, max: 100000, step: 10, required: true },
      { key: 'egress_gb', label: 'Monthly Egress (GB)', type: 'number', defaultValue: 10, min: 0, max: 100000, step: 10, required: false },
    ],
  },
  persistent_disk: {
    gcpServiceId: 'persistent_disk',
    category: 'Storage',
    fields: [
      regionField,
      { key: 'disk_type', label: 'Disk Type', type: 'select', options: [
        { value: 'pd-standard', label: 'Standard (HDD)' },
        { value: 'pd-balanced', label: 'Balanced (SSD)' },
        { value: 'pd-ssd', label: 'SSD' },
        { value: 'pd-extreme', label: 'Extreme (SSD)' },
      ], defaultValue: 'pd-balanced', required: true },
      { key: 'size_gb', label: 'Disk Size (GB)', type: 'number', defaultValue: 100, min: 10, max: 65536, step: 10, required: true },
    ],
  },
  filestore: {
    gcpServiceId: 'filestore',
    category: 'Storage',
    fields: [
      regionField,
      { key: 'tier', label: 'Tier', type: 'select', options: [
        { value: 'basic-hdd', label: 'Basic HDD (1-63.9 TB)' },
        { value: 'basic-ssd', label: 'Basic SSD (2.5-63.9 TB)' },
        { value: 'enterprise', label: 'Enterprise (1-10 TB)' },
      ], defaultValue: 'basic-hdd', required: true },
      { key: 'capacity_tb', label: 'Capacity (TB)', type: 'number', defaultValue: 1, min: 1, max: 64, step: 0.5, required: true },
    ],
  },

  // ─── Database ───
  cloud_sql: {
    gcpServiceId: 'cloud_sql',
    category: 'Database',
    fields: [
      regionField,
      { key: 'database_engine', label: 'Database Engine', type: 'select', options: [
        { value: 'mysql', label: 'MySQL' },
        { value: 'postgresql', label: 'PostgreSQL' },
        { value: 'sqlserver', label: 'SQL Server' },
      ], defaultValue: 'postgresql', required: true },
      { key: 'tier', label: 'Machine Tier', type: 'select', options: [
        { value: 'db-f1-micro', label: 'db-f1-micro (shared, 0.6 GB)' },
        { value: 'db-g1-small', label: 'db-g1-small (shared, 1.7 GB)' },
        { value: 'db-custom-1-3840', label: '1 vCPU, 3.75 GB' },
        { value: 'db-custom-2-7680', label: '2 vCPU, 7.5 GB' },
        { value: 'db-custom-4-15360', label: '4 vCPU, 15 GB' },
        { value: 'db-custom-8-30720', label: '8 vCPU, 30 GB' },
        { value: 'db-custom-16-61440', label: '16 vCPU, 60 GB' },
      ], defaultValue: 'db-custom-2-7680', required: true },
      { key: 'high_availability', label: 'High Availability', type: 'toggle', defaultValue: false, required: false, description: 'Doubles cost for failover replica' },
      { key: 'storage_gb', label: 'Storage (GB)', type: 'number', defaultValue: 100, min: 10, max: 65536, step: 10, required: true },
      { key: 'storage_type', label: 'Storage Type', type: 'select', options: [
        { value: 'ssd', label: 'SSD' },
        { value: 'hdd', label: 'HDD' },
      ], defaultValue: 'ssd', required: true },
    ],
  },
  cloud_spanner: {
    gcpServiceId: 'cloud_spanner',
    category: 'Database',
    fields: [
      regionField,
      { key: 'node_count', label: 'Nodes', type: 'number', defaultValue: 1, min: 1, max: 100, step: 1, required: true },
      { key: 'storage_gb', label: 'Storage (GB)', type: 'number', defaultValue: 100, min: 0, max: 100000, step: 100, required: true },
    ],
  },
  firestore: {
    gcpServiceId: 'firestore',
    category: 'Database',
    fields: [
      regionField,
      { key: 'stored_data_gb', label: 'Stored Data (GB)', type: 'number', defaultValue: 1, min: 0, max: 10000, step: 1, required: true },
      { key: 'reads_per_day', label: 'Document Reads/Day (thousands)', type: 'number', defaultValue: 100, min: 0, max: 100000, step: 10, required: true },
      { key: 'writes_per_day', label: 'Document Writes/Day (thousands)', type: 'number', defaultValue: 20, min: 0, max: 100000, step: 10, required: true },
    ],
  },
  bigtable: {
    gcpServiceId: 'bigtable',
    category: 'Database',
    fields: [
      regionField,
      { key: 'node_count', label: 'Nodes', type: 'number', defaultValue: 1, min: 1, max: 100, step: 1, required: true },
      { key: 'storage_type', label: 'Storage Type', type: 'select', options: [
        { value: 'ssd', label: 'SSD' },
        { value: 'hdd', label: 'HDD' },
      ], defaultValue: 'ssd', required: true },
      { key: 'storage_gb', label: 'Storage (GB)', type: 'number', defaultValue: 100, min: 0, max: 100000, step: 100, required: true },
    ],
  },
  memorystore: {
    gcpServiceId: 'memorystore',
    category: 'Database',
    fields: [
      regionField,
      { key: 'engine', label: 'Engine', type: 'select', options: [
        { value: 'redis', label: 'Redis' },
        { value: 'memcached', label: 'Memcached' },
      ], defaultValue: 'redis', required: true },
      { key: 'capacity_gb', label: 'Capacity (GB)', type: 'number', defaultValue: 1, min: 1, max: 300, step: 1, required: true },
      { key: 'high_availability', label: 'High Availability', type: 'toggle', defaultValue: false, required: false },
    ],
  },
  alloydb: {
    gcpServiceId: 'alloydb',
    category: 'Database',
    fields: [
      regionField,
      { key: 'vcpus', label: 'vCPUs', type: 'select', options: [
        { value: '2', label: '2 vCPUs' },
        { value: '4', label: '4 vCPUs' },
        { value: '8', label: '8 vCPUs' },
        { value: '16', label: '16 vCPUs' },
      ], defaultValue: '2', required: true },
      { key: 'storage_gb', label: 'Storage (GB)', type: 'number', defaultValue: 100, min: 10, max: 65536, step: 10, required: true },
    ],
  },

  // ─── Analytics ───
  bigquery: {
    gcpServiceId: 'bigquery',
    category: 'Analytics',
    fields: [
      regionField,
      { key: 'pricing_model', label: 'Pricing Model', type: 'select', options: [
        { value: 'on-demand', label: 'On-Demand ($6.25/TB queried)' },
        { value: 'flat-rate', label: 'Flat-Rate (100 slots)' },
      ], defaultValue: 'on-demand', required: true },
      { key: 'query_tb_per_month', label: 'Data Queried (TB/month)', type: 'number', defaultValue: 1, min: 0, max: 10000, step: 0.1, required: true },
      { key: 'storage_gb', label: 'Active Storage (GB)', type: 'number', defaultValue: 100, min: 0, max: 1000000, step: 100, required: true },
    ],
  },
  dataflow: {
    gcpServiceId: 'dataflow',
    category: 'Analytics',
    fields: [
      regionField,
      { key: 'workers', label: 'Workers', type: 'number', defaultValue: 2, min: 1, max: 100, step: 1, required: true },
      { key: 'hours_per_month', label: 'Hours per Month', type: 'number', defaultValue: 730, min: 1, max: 730, step: 1, required: true },
    ],
  },
  dataproc: {
    gcpServiceId: 'dataproc',
    category: 'Analytics',
    fields: [
      regionField,
      { key: 'worker_count', label: 'Worker Nodes', type: 'number', defaultValue: 2, min: 2, max: 100, step: 1, required: true },
      { key: 'machine_type', label: 'Worker Machine Type', type: 'select', options: [
        { value: 'n2-standard-4', label: 'n2-standard-4 (4 vCPU, 16 GB)' },
        { value: 'n2-standard-8', label: 'n2-standard-8 (8 vCPU, 32 GB)' },
      ], defaultValue: 'n2-standard-4', required: true },
      { key: 'hours_per_month', label: 'Hours per Month', type: 'number', defaultValue: 200, min: 1, max: 730, step: 1, required: true },
    ],
  },
  pubsub: {
    gcpServiceId: 'pubsub',
    category: 'Analytics',
    fields: [
      regionField,
      { key: 'message_volume_gb', label: 'Message Volume (GB/month)', type: 'number', defaultValue: 10, min: 0, max: 100000, step: 1, required: true },
      { key: 'subscriptions', label: 'Subscriptions', type: 'number', defaultValue: 3, min: 1, max: 100, step: 1, required: false },
    ],
  },
  cloud_composer: {
    gcpServiceId: 'cloud_composer',
    category: 'Analytics',
    fields: [
      regionField,
      { key: 'environment_size', label: 'Environment Size', type: 'select', options: [
        { value: 'small', label: 'Small' },
        { value: 'medium', label: 'Medium' },
        { value: 'large', label: 'Large' },
      ], defaultValue: 'small', required: true },
    ],
  },

  // ─── Networking ───
  cloud_load_balancing: {
    gcpServiceId: 'cloud_load_balancing',
    category: 'Networking',
    fields: [
      regionField,
      { key: 'type', label: 'Load Balancer Type', type: 'select', options: [
        { value: 'http', label: 'HTTP(S) / Global' },
        { value: 'tcp', label: 'TCP/UDP / Regional' },
        { value: 'internal', label: 'Internal' },
      ], defaultValue: 'http', required: true },
      { key: 'rules', label: 'Forwarding Rules', type: 'number', defaultValue: 1, min: 1, max: 50, step: 1, required: true },
      { key: 'data_processed_gb', label: 'Data Processed (GB/month)', type: 'number', defaultValue: 100, min: 0, max: 100000, step: 10, required: true },
    ],
  },
  cloud_cdn: {
    gcpServiceId: 'cloud_cdn',
    category: 'Networking',
    fields: [
      regionField,
      { key: 'cache_egress_gb', label: 'Cache Egress (GB/month)', type: 'number', defaultValue: 100, min: 0, max: 100000, step: 10, required: true },
      { key: 'cache_fill_gb', label: 'Cache Fill (GB/month)', type: 'number', defaultValue: 10, min: 0, max: 100000, step: 10, required: false },
      { key: 'http_requests_millions', label: 'HTTP Requests (millions)', type: 'number', defaultValue: 10, min: 0, max: 100000, step: 1, required: false },
    ],
  },
  cloud_armor: {
    gcpServiceId: 'cloud_armor',
    category: 'Networking',
    fields: [
      { key: 'policies', label: 'Security Policies', type: 'number', defaultValue: 1, min: 1, max: 100, step: 1, required: true },
      { key: 'rules', label: 'Rules per Policy', type: 'number', defaultValue: 5, min: 1, max: 200, step: 1, required: true },
      { key: 'requests_millions', label: 'Requests (millions/month)', type: 'number', defaultValue: 10, min: 0, max: 100000, step: 1, required: true },
    ],
  },
  cloud_vpn: {
    gcpServiceId: 'cloud_vpn',
    category: 'Networking',
    fields: [
      regionField,
      { key: 'tunnels', label: 'VPN Tunnels', type: 'number', defaultValue: 2, min: 1, max: 50, step: 1, required: true },
      { key: 'egress_gb', label: 'Data Egress (GB/month)', type: 'number', defaultValue: 100, min: 0, max: 100000, step: 10, required: true },
    ],
  },
  cloud_nat: {
    gcpServiceId: 'cloud_nat',
    category: 'Networking',
    fields: [
      regionField,
      { key: 'nat_gateways', label: 'NAT Gateways', type: 'number', defaultValue: 1, min: 1, max: 10, step: 1, required: true },
      { key: 'data_processed_gb', label: 'Data Processed (GB/month)', type: 'number', defaultValue: 100, min: 0, max: 100000, step: 10, required: true },
    ],
  },
  cloud_dns: {
    gcpServiceId: 'cloud_dns',
    category: 'Networking',
    fields: [
      { key: 'managed_zones', label: 'Managed Zones', type: 'number', defaultValue: 1, min: 1, max: 100, step: 1, required: true },
      { key: 'queries_millions', label: 'DNS Queries (millions/month)', type: 'number', defaultValue: 1, min: 0, max: 10000, step: 0.1, required: true },
    ],
  },
  cloud_interconnect: {
    gcpServiceId: 'cloud_interconnect',
    category: 'Networking',
    fields: [
      regionField,
      { key: 'capacity', label: 'Capacity', type: 'select', options: [
        { value: '10gbps', label: '10 Gbps' },
        { value: '100gbps', label: '100 Gbps' },
      ], defaultValue: '10gbps', required: true },
      { key: 'egress_gb', label: 'Egress (GB/month)', type: 'number', defaultValue: 1000, min: 0, max: 1000000, step: 100, required: true },
    ],
  },
  apigee: {
    gcpServiceId: 'apigee',
    category: 'Networking',
    fields: [
      regionField,
      { key: 'tier', label: 'Tier', type: 'select', options: [
        { value: 'evaluation', label: 'Evaluation' },
        { value: 'standard', label: 'Standard' },
        { value: 'enterprise', label: 'Enterprise' },
      ], defaultValue: 'standard', required: true },
      { key: 'api_calls_millions', label: 'API Calls (millions/month)', type: 'number', defaultValue: 10, min: 0, max: 100000, step: 1, required: true },
    ],
  },

  // ─── AI/ML ───
  vertex_ai: {
    gcpServiceId: 'vertex_ai',
    category: 'AI/ML',
    fields: [
      regionField,
      { key: 'training_hours', label: 'Training Hours/Month', type: 'number', defaultValue: 10, min: 0, max: 10000, step: 1, required: true },
      { key: 'prediction_count', label: 'Predictions (thousands/month)', type: 'number', defaultValue: 100, min: 0, max: 1000000, step: 10, required: true },
      { key: 'accelerator', label: 'Accelerator', type: 'select', options: [
        { value: 'none', label: 'CPU only' },
        { value: 'nvidia-t4', label: 'NVIDIA T4' },
        { value: 'nvidia-a100', label: 'NVIDIA A100' },
      ], defaultValue: 'none', required: false },
    ],
  },
  document_ai: {
    gcpServiceId: 'document_ai',
    category: 'AI/ML',
    fields: [
      regionField,
      { key: 'pages_per_month', label: 'Pages Processed/Month', type: 'number', defaultValue: 1000, min: 0, max: 10000000, step: 100, required: true },
      { key: 'processor_type', label: 'Processor Type', type: 'select', options: [
        { value: 'general', label: 'General Processor' },
        { value: 'specialized', label: 'Specialized Processor' },
      ], defaultValue: 'general', required: true },
    ],
  },

  // ─── Security ───
  secret_manager: {
    gcpServiceId: 'secret_manager',
    category: 'Security',
    fields: [
      { key: 'active_versions', label: 'Active Secret Versions', type: 'number', defaultValue: 10, min: 1, max: 10000, step: 1, required: true },
      { key: 'access_operations', label: 'Access Operations/Month', type: 'number', defaultValue: 10000, min: 0, max: 10000000, step: 1000, required: true },
    ],
  },
  cloud_kms: {
    gcpServiceId: 'cloud_kms',
    category: 'Security',
    fields: [
      { key: 'key_versions', label: 'Active Key Versions', type: 'number', defaultValue: 5, min: 1, max: 10000, step: 1, required: true },
      { key: 'crypto_operations', label: 'Crypto Operations/Month', type: 'number', defaultValue: 10000, min: 0, max: 100000000, step: 1000, required: true },
    ],
  },
  identity_and_access_management: {
    gcpServiceId: 'iam',
    category: 'Security',
    fields: [],
    baseCost: 0,
  },

  // ─── Monitoring / DevOps ───
  cloud_monitoring: {
    gcpServiceId: 'cloud_monitoring',
    category: 'Monitoring',
    fields: [
      { key: 'monitored_resources', label: 'Monitored Resources', type: 'number', defaultValue: 10, min: 1, max: 10000, step: 1, required: true },
      { key: 'metrics_volume_mib', label: 'Custom Metrics (MiB/month)', type: 'number', defaultValue: 150, min: 0, max: 100000, step: 10, required: false, description: 'First 150 MiB/month free' },
    ],
  },
  cloud_logging: {
    gcpServiceId: 'cloud_logging',
    category: 'Monitoring',
    fields: [
      { key: 'ingestion_gb', label: 'Log Ingestion (GB/month)', type: 'number', defaultValue: 50, min: 0, max: 100000, step: 10, required: true, description: 'First 50 GB/month free' },
      { key: 'storage_gb', label: 'Log Storage (GB)', type: 'number', defaultValue: 0, min: 0, max: 100000, step: 10, required: false },
    ],
  },
  cloud_build: {
    gcpServiceId: 'cloud_build',
    category: 'DevOps',
    fields: [
      { key: 'build_minutes_per_day', label: 'Build Minutes/Day', type: 'number', defaultValue: 120, min: 0, max: 1440, step: 10, required: true, description: 'First 120 min/day free' },
    ],
  },
  artifact_registry: {
    gcpServiceId: 'artifact_registry',
    category: 'DevOps',
    fields: [
      regionField,
      { key: 'storage_gb', label: 'Storage (GB)', type: 'number', defaultValue: 10, min: 0, max: 10000, step: 1, required: true },
    ],
  },
};

// ============================================
// ALIAS MAP: maps canvas serviceKeys → spec definition keys
// ============================================

const SERVICE_KEY_ALIASES: Record<string, string> = {
  'gce': 'compute_engine',
  'kubernetes_engine': 'gke',
  'google_kubernetes_engine': 'gke',
  'gke_cluster': 'gke',
  'cloudsql': 'cloud_sql',
  'cloud_sql_mysql': 'cloud_sql',
  'cloud_sql_postgres': 'cloud_sql',
  'cloud_sql_postgresql': 'cloud_sql',
  'cloud_sql_sqlserver': 'cloud_sql',
  'gcs': 'cloud_storage',
  'pub_sub': 'pubsub',
  'cloud_pubsub': 'pubsub',
  'load_balancer': 'cloud_load_balancing',
  'load_balancing': 'cloud_load_balancing',
  'cloud_load_balancer': 'cloud_load_balancing',
  'spanner': 'cloud_spanner',
  'kms': 'cloud_kms',
  'key_management_service': 'cloud_kms',
  'iam': 'identity_and_access_management',
  'cloud_iam': 'identity_and_access_management',
  'vertexai': 'vertex_ai',
  'cloud_filestore': 'filestore',
  'cloud_memorystore': 'memorystore',
  'cloud_bigtable': 'bigtable',
  'cloud_dataproc': 'dataproc',
  'cloud_dataflow': 'dataflow',
  'cloud_trace': 'cloud_monitoring',
  'error_reporting': 'cloud_monitoring',
  'cloud_scheduler': 'cloud_functions',
  'cloud_tasks': 'cloud_functions',
  'eventarc': 'pubsub',
  'workflows': 'cloud_functions',
};

export function resolveServiceSpecKey(serviceKey: string): string | null {
  const lower = serviceKey.toLowerCase();
  if (GCP_SERVICE_SPECS[lower]) return lower;
  if (SERVICE_KEY_ALIASES[lower]) return SERVICE_KEY_ALIASES[lower] ?? null;
  // Try stripping numeric suffixes (e.g. compute_engine_1 → compute_engine)
  const base = lower.replace(/_\d+$/, '');
  if (GCP_SERVICE_SPECS[base]) return base;
  if (SERVICE_KEY_ALIASES[base]) return SERVICE_KEY_ALIASES[base] ?? null;
  return null;
}

// ============================================
// GCP PRICING TABLE (simplified, realistic monthly rates)
// ============================================

const GCP_HOURLY_PRICES: Record<string, number> = {
  'e2-micro': 0.00838, 'e2-small': 0.01675, 'e2-medium': 0.03351,
  'e2-standard-2': 0.06701, 'e2-standard-4': 0.13402, 'e2-standard-8': 0.26805,
  'n2-standard-2': 0.09710, 'n2-standard-4': 0.19420, 'n2-standard-8': 0.38840, 'n2-standard-16': 0.77680,
  'c2-standard-4': 0.20990, 'c2-standard-8': 0.41980,
};

const CUD_DISCOUNTS: Record<string, number> = {
  'none': 1.0,
  '1-year': 0.63,
  '3-year': 0.45,
};

const STORAGE_CLASS_PRICES: Record<string, number> = {
  'standard': 0.020, 'nearline': 0.010, 'coldline': 0.004, 'archive': 0.0012,
};

const PD_TYPE_PRICES: Record<string, number> = {
  'pd-standard': 0.040, 'pd-balanced': 0.100, 'pd-ssd': 0.170, 'pd-extreme': 0.125,
};

// ============================================
// COST CALCULATION ENGINE
// ============================================

export function calculateServiceCost(
  specKey: string,
  specs: Record<string, string | number | boolean>,
): { monthlyCost: number; breakdown: CostLineItem[] } {
  const def = GCP_SERVICE_SPECS[specKey];
  if (!def) return { monthlyCost: 0, breakdown: [] };

  const breakdown: CostLineItem[] = [];
  let total = def.baseCost || 0;

  if (def.baseCost && def.baseCost > 0) {
    breakdown.push({ label: 'Base/Management Fee', quantity: 1, unit: 'month', unitPrice: def.baseCost, subtotal: def.baseCost });
  }

  const num = (k: string, fallback: number) => {
    const v = specs[k]; return typeof v === 'number' ? v : (typeof v === 'string' ? Number.parseFloat(v) || fallback : fallback);
  };
  const str = (k: string, fallback: string) => {
    const v = specs[k]; return typeof v === 'string' ? v : String(v ?? fallback);
  };
  const bool = (k: string) => specs[k] === true || specs[k] === 'true';

  switch (specKey) {
    case 'compute_engine': {
      const mt = str('machine_type', 'e2-medium');
      const hourly = GCP_HOURLY_PRICES[mt] || 0.03351;
      const count = num('instance_count', 1);
      const hours = num('hours_per_month', 730);
      const cud = CUD_DISCOUNTS[str('committed_use', 'none')] || 1.0;
      const computeCost = hourly * hours * count * cud;
      breakdown.push({ label: `${mt} Instance`, quantity: count, unit: 'instance', unitPrice: hourly * hours * cud, subtotal: computeCost, details: `${hours}h/mo` + (cud < 1 ? `, CUD ${Math.round((1-cud)*100)}% off` : '') });
      total += computeCost;
      const diskSize = num('boot_disk_size_gb', 10);
      const diskCost = diskSize * 0.100 * count; // pd-balanced
      breakdown.push({ label: 'Boot Disk (Balanced)', quantity: diskSize * count, unit: 'GB', unitPrice: 0.100, subtotal: diskCost });
      total += diskCost;
      break;
    }
    case 'gke': {
      const nodeCount = num('node_count', 3);
      const mt = str('machine_type', 'e2-standard-2');
      const hourly = GCP_HOURLY_PRICES[mt] || 0.06701;
      const nodeCost = hourly * 730 * nodeCount;
      breakdown.push({ label: `GKE Nodes (${mt})`, quantity: nodeCount, unit: 'node', unitPrice: hourly * 730, subtotal: nodeCost });
      total += nodeCost;
      break;
    }
    case 'cloud_run': {
      const reqM = num('requests_per_month', 1);
      const dur = num('avg_request_duration_ms', 200);
      const vcpu = num('vcpu', 1);
      const mem = num('memory_gb', 0.5);
      const minInst = num('min_instances', 0);
      // CPU: $0.00002400 per vCPU-second
      const cpuSeconds = reqM * 1_000_000 * (dur / 1000) * vcpu;
      const cpuCost = Math.max(0, cpuSeconds - 180000) * 0.000024; // 180k free
      breakdown.push({ label: 'CPU', quantity: Math.round(cpuSeconds), unit: 'vCPU-sec', unitPrice: 0.000024, subtotal: cpuCost });
      // Memory: $0.00000250 per GiB-second
      const memSeconds = reqM * 1_000_000 * (dur / 1000) * mem;
      const memCost = Math.max(0, memSeconds - 360000) * 0.0000025;
      breakdown.push({ label: 'Memory', quantity: Math.round(memSeconds), unit: 'GiB-sec', unitPrice: 0.0000025, subtotal: memCost });
      // Requests: $0.40 per million
      const reqCost = Math.max(0, reqM - 2) * 0.40;
      breakdown.push({ label: 'Requests', quantity: reqM, unit: 'million', unitPrice: 0.40, subtotal: reqCost, details: 'First 2M free' });
      // Min instances idle cost
      const idleCost = minInst * vcpu * 730 * 3600 * 0.000024 * 0.1; // 10% of active
      if (minInst > 0) breakdown.push({ label: 'Min Instances (idle)', quantity: minInst, unit: 'instance', unitPrice: idleCost / Math.max(minInst, 1), subtotal: idleCost });
      total += cpuCost + memCost + reqCost + idleCost;
      break;
    }
    case 'cloud_functions': {
      const invM = num('invocations_per_month', 1);
      const execMs = num('avg_execution_ms', 200);
      const memMb = num('memory_mb', 256);
      const ghzSec = invM * 1_000_000 * (execMs / 1000) * (memMb / 1024);
      const computeCost = Math.max(0, ghzSec - 400000) * 0.0000025;
      breakdown.push({ label: 'Compute', quantity: Math.round(ghzSec), unit: 'GHz-sec', unitPrice: 0.0000025, subtotal: computeCost, details: 'First 400K free' });
      const invCost = Math.max(0, invM - 2) * 0.40;
      breakdown.push({ label: 'Invocations', quantity: invM, unit: 'million', unitPrice: 0.40, subtotal: invCost, details: 'First 2M free' });
      total += computeCost + invCost;
      break;
    }
    case 'app_engine': {
      const instanceClass = str('instance_class', 'F1');
      const hoursPerDay = num('instance_hours_per_day', 8);
      const classRates: Record<string, number> = { 'F1': 0.05, 'F2': 0.10, 'F4': 0.20, 'F4_1G': 0.30 };
      const rate = classRates[instanceClass] || 0.05;
      const monthlyCost = rate * hoursPerDay * 30;
      breakdown.push({ label: `App Engine (${instanceClass})`, quantity: hoursPerDay * 30, unit: 'hours', unitPrice: rate, subtotal: monthlyCost });
      total += monthlyCost;
      break;
    }
    case 'cloud_storage': {
      const storClass = str('storage_class', 'standard');
      const storGb = num('storage_gb', 100);
      const egressGb = num('egress_gb', 10);
      const pricePerGb = STORAGE_CLASS_PRICES[storClass] || 0.020;
      const storCost = storGb * pricePerGb;
      breakdown.push({ label: `Storage (${storClass})`, quantity: storGb, unit: 'GB', unitPrice: pricePerGb, subtotal: storCost });
      const egressCost = Math.max(0, egressGb - 1) * 0.12; // $0.12/GB after 1GB free
      if (egressGb > 0) breakdown.push({ label: 'Egress', quantity: egressGb, unit: 'GB', unitPrice: 0.12, subtotal: egressCost, details: 'First 1 GB free' });
      total += storCost + egressCost;
      break;
    }
    case 'persistent_disk': {
      const diskType = str('disk_type', 'pd-balanced');
      const sizeGb = num('size_gb', 100);
      const pricePerGb = PD_TYPE_PRICES[diskType] || 0.100;
      const cost = sizeGb * pricePerGb;
      breakdown.push({ label: `Persistent Disk (${diskType})`, quantity: sizeGb, unit: 'GB', unitPrice: pricePerGb, subtotal: cost });
      total += cost;
      break;
    }
    case 'filestore': {
      const tier = str('tier', 'basic-hdd');
      const capTb = num('capacity_tb', 1);
      const pricePerTb: Record<string, number> = { 'basic-hdd': 204, 'basic-ssd': 460, 'enterprise': 510 };
      const cost = capTb * (pricePerTb[tier] || 204);
      breakdown.push({ label: `Filestore (${tier})`, quantity: capTb, unit: 'TB', unitPrice: pricePerTb[tier] || 204, subtotal: cost });
      total += cost;
      break;
    }
    case 'cloud_sql': {
      const tierStr = str('tier', 'db-custom-2-7680');
      const ha = bool('high_availability');
      const storGb = num('storage_gb', 100);
      const storType = str('storage_type', 'ssd');
      const tierPrices: Record<string, number> = {
        'db-f1-micro': 0.0105, 'db-g1-small': 0.0255,
        'db-custom-1-3840': 0.0500, 'db-custom-2-7680': 0.1005,
        'db-custom-4-15360': 0.2010, 'db-custom-8-30720': 0.4020,
        'db-custom-16-61440': 0.8040,
      };
      const hourly = tierPrices[tierStr] || 0.1005;
      const haMult = ha ? 2 : 1;
      const instanceCost = hourly * 730 * haMult;
      breakdown.push({ label: `Cloud SQL (${tierStr})`, quantity: 1, unit: 'instance', unitPrice: instanceCost, subtotal: instanceCost, details: ha ? 'HA enabled (2x)' : undefined });
      const storPrice = storType === 'ssd' ? 0.170 : 0.090;
      const storCost = storGb * storPrice * haMult;
      breakdown.push({ label: `Storage (${storType.toUpperCase()})`, quantity: storGb * haMult, unit: 'GB', unitPrice: storPrice, subtotal: storCost });
      total += instanceCost + storCost;
      break;
    }
    case 'cloud_spanner': {
      const nodes = num('node_count', 1);
      const storGb = num('storage_gb', 100);
      const nodeCost = nodes * 0.90 * 730;
      breakdown.push({ label: 'Spanner Nodes', quantity: nodes, unit: 'node', unitPrice: 0.90 * 730, subtotal: nodeCost });
      const storCost = storGb * 0.30;
      breakdown.push({ label: 'Storage', quantity: storGb, unit: 'GB', unitPrice: 0.30, subtotal: storCost });
      total += nodeCost + storCost;
      break;
    }
    case 'firestore': {
      const dataGb = num('stored_data_gb', 1);
      const readsK = num('reads_per_day', 100);
      const writesK = num('writes_per_day', 20);
      const storCost = dataGb * 0.18;
      breakdown.push({ label: 'Storage', quantity: dataGb, unit: 'GB', unitPrice: 0.18, subtotal: storCost });
      const readCost = Math.max(0, readsK * 30 - 50000) / 100000 * 0.06 * 100000;
      breakdown.push({ label: 'Reads', quantity: readsK * 30, unit: 'K ops', unitPrice: 0.06, subtotal: readCost / 1000, details: '50K/day free' });
      const writeCost = Math.max(0, writesK * 30 - 20000) / 100000 * 0.18 * 100000;
      breakdown.push({ label: 'Writes', quantity: writesK * 30, unit: 'K ops', unitPrice: 0.18, subtotal: writeCost / 1000, details: '20K/day free' });
      total += storCost + readCost / 1000 + writeCost / 1000;
      break;
    }
    case 'bigtable': {
      const nodes = num('node_count', 1);
      const storType = str('storage_type', 'ssd');
      const storGb = num('storage_gb', 100);
      const nodeCost = nodes * 0.65 * 730;
      breakdown.push({ label: 'Bigtable Nodes', quantity: nodes, unit: 'node', unitPrice: 0.65 * 730, subtotal: nodeCost });
      const storPrice = storType === 'ssd' ? 0.17 : 0.026;
      const storCost = storGb * storPrice;
      breakdown.push({ label: `Storage (${storType.toUpperCase()})`, quantity: storGb, unit: 'GB', unitPrice: storPrice, subtotal: storCost });
      total += nodeCost + storCost;
      break;
    }
    case 'memorystore': {
      const capGb = num('capacity_gb', 1);
      const ha = bool('high_availability');
      const pricePer = 0.049; // Redis basic
      const cost = capGb * pricePer * 730 * (ha ? 2 : 1);
      breakdown.push({ label: 'Memorystore (Redis)', quantity: capGb, unit: 'GB', unitPrice: pricePer * 730, subtotal: cost, details: ha ? 'HA enabled' : undefined });
      total += cost;
      break;
    }
    case 'alloydb': {
      const vcpus = num('vcpus', 2);
      const storGb = num('storage_gb', 100);
      const computeCost = vcpus * 0.1386 * 730;
      breakdown.push({ label: 'AlloyDB Compute', quantity: vcpus, unit: 'vCPU', unitPrice: 0.1386 * 730, subtotal: computeCost });
      const storCost = storGb * 0.0006 * 730;
      breakdown.push({ label: 'Storage', quantity: storGb, unit: 'GB', unitPrice: 0.0006 * 730, subtotal: storCost });
      total += computeCost + storCost;
      break;
    }
    case 'bigquery': {
      const model = str('pricing_model', 'on-demand');
      const queryTb = num('query_tb_per_month', 1);
      const storGb = num('storage_gb', 100);
      if (model === 'on-demand') {
        const queryCost = Math.max(0, queryTb - 1) * 6.25; // first 1TB free
        breakdown.push({ label: 'Query (on-demand)', quantity: queryTb, unit: 'TB', unitPrice: 6.25, subtotal: queryCost, details: 'First 1 TB/mo free' });
        total += queryCost;
      } else {
        const flatCost = 2000; // 100 slots
        breakdown.push({ label: 'Flat-Rate (100 slots)', quantity: 1, unit: 'month', unitPrice: flatCost, subtotal: flatCost });
        total += flatCost;
      }
      const activeStorGb = Math.max(0, storGb - 10); // first 10GB free
      const storCost = activeStorGb * 0.020;
      breakdown.push({ label: 'Active Storage', quantity: storGb, unit: 'GB', unitPrice: 0.020, subtotal: storCost, details: 'First 10 GB free' });
      total += storCost;
      break;
    }
    case 'dataflow': {
      const workers = num('workers', 2);
      const hours = num('hours_per_month', 730);
      const cost = workers * 0.056 * hours; // worker vCPU cost
      breakdown.push({ label: 'Dataflow Workers', quantity: workers, unit: 'worker', unitPrice: 0.056 * hours, subtotal: cost });
      total += cost;
      break;
    }
    case 'dataproc': {
      const workers = num('worker_count', 2);
      const mt = str('machine_type', 'n2-standard-4');
      const hours = num('hours_per_month', 200);
      const hourly = GCP_HOURLY_PRICES[mt] || 0.19420;
      const dpPremium = 0.01; // Dataproc premium per vCPU-hour
      const vmCost = workers * hourly * hours;
      const premCost = workers * 4 * dpPremium * hours; // 4 vCPU assumption
      breakdown.push({ label: `Worker VMs (${mt})`, quantity: workers, unit: 'worker', unitPrice: hourly * hours, subtotal: vmCost });
      breakdown.push({ label: 'Dataproc Premium', quantity: workers * 4, unit: 'vCPU', unitPrice: dpPremium * hours, subtotal: premCost });
      total += vmCost + premCost;
      break;
    }
    case 'pubsub': {
      const volGb = num('message_volume_gb', 10);
      const cost = Math.max(0, volGb - 10) * 0.040; // first 10GB free
      breakdown.push({ label: 'Message Delivery', quantity: volGb, unit: 'GB', unitPrice: 0.040, subtotal: cost, details: 'First 10 GB/mo free' });
      total += cost;
      break;
    }
    case 'cloud_composer': {
      const size = str('environment_size', 'small');
      const prices: Record<string, number> = { 'small': 350, 'medium': 700, 'large': 1400 };
      const cost = prices[size] || 350;
      breakdown.push({ label: `Cloud Composer (${size})`, quantity: 1, unit: 'env', unitPrice: cost, subtotal: cost });
      total += cost;
      break;
    }
    case 'cloud_load_balancing': {
      const rules = num('rules', 1);
      const dataGb = num('data_processed_gb', 100);
      const ruleCost = rules * 0.025 * 730;
      const dataCost = dataGb * 0.008;
      breakdown.push({ label: 'Forwarding Rules', quantity: rules, unit: 'rule', unitPrice: 0.025 * 730, subtotal: ruleCost });
      breakdown.push({ label: 'Data Processed', quantity: dataGb, unit: 'GB', unitPrice: 0.008, subtotal: dataCost });
      total += ruleCost + dataCost;
      break;
    }
    case 'cloud_cdn': {
      const cacheGb = num('cache_egress_gb', 100);
      const fillGb = num('cache_fill_gb', 10);
      const reqM = num('http_requests_millions', 10);
      const egressCost = cacheGb * 0.02;
      const fillCost = fillGb * 0.01;
      const reqCost = reqM * 0.01;
      breakdown.push({ label: 'Cache Egress', quantity: cacheGb, unit: 'GB', unitPrice: 0.02, subtotal: egressCost });
      breakdown.push({ label: 'Cache Fill', quantity: fillGb, unit: 'GB', unitPrice: 0.01, subtotal: fillCost });
      breakdown.push({ label: 'HTTP Requests', quantity: reqM, unit: 'million', unitPrice: 0.01, subtotal: reqCost });
      total += egressCost + fillCost + reqCost;
      break;
    }
    case 'cloud_armor': {
      const policies = num('policies', 1);
      const rules = num('rules', 5);
      const reqM = num('requests_millions', 10);
      const polCost = policies * 5;
      const ruleCost = rules * policies * 1;
      const reqCost = reqM * 0.75;
      breakdown.push({ label: 'Security Policies', quantity: policies, unit: 'policy', unitPrice: 5, subtotal: polCost });
      breakdown.push({ label: 'Rules', quantity: rules * policies, unit: 'rule', unitPrice: 1, subtotal: ruleCost });
      breakdown.push({ label: 'Evaluated Requests', quantity: reqM, unit: 'million', unitPrice: 0.75, subtotal: reqCost });
      total += polCost + ruleCost + reqCost;
      break;
    }
    case 'cloud_vpn': {
      const tunnels = num('tunnels', 2);
      const egressGb = num('egress_gb', 100);
      const tunnelCost = tunnels * 0.050 * 730;
      const egressCost = egressGb * 0.12;
      breakdown.push({ label: 'VPN Tunnels', quantity: tunnels, unit: 'tunnel', unitPrice: 0.050 * 730, subtotal: tunnelCost });
      breakdown.push({ label: 'Egress', quantity: egressGb, unit: 'GB', unitPrice: 0.12, subtotal: egressCost });
      total += tunnelCost + egressCost;
      break;
    }
    case 'cloud_nat': {
      const gateways = num('nat_gateways', 1);
      const dataGb = num('data_processed_gb', 100);
      const gwCost = gateways * 0.045 * 730;
      const dataCost = dataGb * 0.045;
      breakdown.push({ label: 'NAT Gateway', quantity: gateways, unit: 'gateway', unitPrice: 0.045 * 730, subtotal: gwCost });
      breakdown.push({ label: 'Data Processed', quantity: dataGb, unit: 'GB', unitPrice: 0.045, subtotal: dataCost });
      total += gwCost + dataCost;
      break;
    }
    case 'cloud_dns': {
      const zones = num('managed_zones', 1);
      const queryM = num('queries_millions', 1);
      const zoneCost = zones * 0.20;
      const queryCost = queryM * 0.40;
      breakdown.push({ label: 'Managed Zones', quantity: zones, unit: 'zone', unitPrice: 0.20, subtotal: zoneCost });
      breakdown.push({ label: 'Queries', quantity: queryM, unit: 'million', unitPrice: 0.40, subtotal: queryCost });
      total += zoneCost + queryCost;
      break;
    }
    case 'cloud_interconnect': {
      const cap = str('capacity', '10gbps');
      const egressGb = num('egress_gb', 1000);
      const portCost = cap === '100gbps' ? 17500 : 1700;
      const egressCost = egressGb * 0.02;
      breakdown.push({ label: `Interconnect (${cap})`, quantity: 1, unit: 'port', unitPrice: portCost, subtotal: portCost });
      breakdown.push({ label: 'Egress', quantity: egressGb, unit: 'GB', unitPrice: 0.02, subtotal: egressCost });
      total += portCost + egressCost;
      break;
    }
    case 'apigee': {
      const tier = str('tier', 'standard');
      const prices: Record<string, number> = { 'evaluation': 0, 'standard': 500, 'enterprise': 3000 };
      const cost = prices[tier] || 500;
      breakdown.push({ label: `Apigee (${tier})`, quantity: 1, unit: 'month', unitPrice: cost, subtotal: cost });
      total += cost;
      break;
    }
    case 'vertex_ai': {
      const trainHours = num('training_hours', 10);
      const predK = num('prediction_count', 100);
      const accel = str('accelerator', 'none');
      const trainRate = accel === 'nvidia-a100' ? 3.40 : accel === 'nvidia-t4' ? 0.35 : 0.07;
      const trainCost = trainHours * trainRate;
      const predCost = predK * 0.0056;
      breakdown.push({ label: 'Training', quantity: trainHours, unit: 'hours', unitPrice: trainRate, subtotal: trainCost });
      breakdown.push({ label: 'Predictions', quantity: predK, unit: 'K requests', unitPrice: 0.0056, subtotal: predCost });
      total += trainCost + predCost;
      break;
    }
    case 'document_ai': {
      const pages = num('pages_per_month', 1000);
      const pType = str('processor_type', 'general');
      const rate = pType === 'specialized' ? 0.06 : 0.01;
      const freeTier = 1000;
      const cost = Math.max(0, pages - freeTier) * rate;
      breakdown.push({ label: `Document AI (${pType})`, quantity: pages, unit: 'pages', unitPrice: rate, subtotal: cost, details: `First ${freeTier} free` });
      total += cost;
      break;
    }
    case 'secret_manager': {
      const versions = num('active_versions', 10);
      const ops = num('access_operations', 10000);
      const versionCost = versions * 0.06;
      const opCost = Math.max(0, ops - 10000) * 0.000003; // first 10K free
      breakdown.push({ label: 'Secret Versions', quantity: versions, unit: 'version', unitPrice: 0.06, subtotal: versionCost });
      breakdown.push({ label: 'Access Operations', quantity: ops, unit: 'ops', unitPrice: 0.000003, subtotal: opCost });
      total += versionCost + opCost;
      break;
    }
    case 'cloud_kms': {
      const keys = num('key_versions', 5);
      const ops = num('crypto_operations', 10000);
      const keyCost = keys * 0.06;
      const opCost = ops * 0.000003;
      breakdown.push({ label: 'Key Versions', quantity: keys, unit: 'version', unitPrice: 0.06, subtotal: keyCost });
      breakdown.push({ label: 'Crypto Operations', quantity: ops, unit: 'ops', unitPrice: 0.000003, subtotal: opCost });
      total += keyCost + opCost;
      break;
    }
    case 'identity_and_access_management': {
      breakdown.push({ label: 'IAM (Free)', quantity: 1, unit: 'service', unitPrice: 0, subtotal: 0 });
      break;
    }
    case 'cloud_monitoring': {
      const metrics = num('metrics_volume_mib', 150);
      const cost = Math.max(0, metrics - 150) * 0.2580;
      breakdown.push({ label: 'Cloud Monitoring', quantity: metrics, unit: 'MiB', unitPrice: 0.2580, subtotal: cost, details: 'First 150 MiB free' });
      total += cost;
      break;
    }
    case 'cloud_logging': {
      const ingest = num('ingestion_gb', 50);
      const cost = Math.max(0, ingest - 50) * 0.50;
      breakdown.push({ label: 'Log Ingestion', quantity: ingest, unit: 'GB', unitPrice: 0.50, subtotal: cost, details: 'First 50 GB free' });
      total += cost;
      break;
    }
    case 'cloud_build': {
      const mins = num('build_minutes_per_day', 120);
      const cost = Math.max(0, mins - 120) * 0.003 * 30;
      breakdown.push({ label: 'Cloud Build', quantity: mins, unit: 'min/day', unitPrice: 0.003, subtotal: cost, details: 'First 120 min/day free' });
      total += cost;
      break;
    }
    case 'artifact_registry': {
      const storGb = num('storage_gb', 10);
      const cost = storGb * 0.10;
      breakdown.push({ label: 'Artifact Registry', quantity: storGb, unit: 'GB', unitPrice: 0.10, subtotal: cost });
      total += cost;
      break;
    }
    default:
      break;
  }

  return { monthlyCost: Math.round(total * 100) / 100, breakdown };
}

// ============================================
// CONFIDENCE-BASED SPEC INFERENCE
// ============================================

export function inferSpecs(
  specKey: string,
  _serviceKey: string,
  _serviceName: string,
  knownSpecs: Record<string, string | number | boolean>,
  dianaDesigned: boolean,
  workload?: WorkloadProfile | null,
): InferredSpec[] {
  const def = GCP_SERVICE_SPECS[specKey];
  if (!def) return [];

  const inferred: InferredSpec[] = [];

  for (const field of def.fields) {
    if (knownSpecs[field.key] !== undefined) continue; // already known

    let value: string | number | boolean = field.defaultValue;
    let confidence = 0.3; // base confidence for defaults
    let reason = 'Using default value';

    // Workload-derived usage values take precedence: they scale with the
    // stated user base instead of using toy form defaults.
    const derived = workload ? deriveWorkloadValue(specKey, field.key, workload) : null;
    if (derived) {
      // Clamp numeric derivations to the field's allowed range.
      let dv = derived.value;
      if (typeof dv === 'number') {
        if (field.min !== undefined) dv = Math.max(field.min, dv);
        if (field.max !== undefined) dv = Math.min(field.max, dv);
      }
      inferred.push({ key: field.key, value: dv, confidence: derived.confidence, reason: derived.reason });
      continue;
    }

    // Region inference
    if (field.key === 'region') {
      // If any other service already has a region, use that (high confidence)
      value = 'us-central1';
      confidence = 0.85;
      reason = 'Default US region (most cost-effective)';
      if (dianaDesigned) {
        confidence = 0.92;
        reason = 'Diana default: us-central1 (optimal cost)';
      }
    }
    // Instance count / node count defaults
    else if (['instance_count', 'node_count', 'worker_count'].includes(field.key)) {
      if (dianaDesigned) {
        // Diana likely intended the default
        confidence = 0.80;
        reason = 'Diana-inferred from architecture context';
      } else {
        confidence = 0.5;
        reason = 'Standard default for new deployments';
      }
    }
    // Machine type inference
    else if (field.key === 'machine_type') {
      if (dianaDesigned) {
        confidence = 0.78;
        reason = 'Diana-recommended machine type';
      } else {
        confidence = 0.55;
        reason = 'Standard machine type for typical workloads';
      }
    }
    // Hours per month (usually 24/7)
    else if (field.key === 'hours_per_month') {
      value = 730;
      confidence = 0.90;
      reason = '24/7 operation (standard)';
    }
    // Storage defaults
    else if (field.key.includes('storage') && field.type === 'number') {
      if (dianaDesigned) {
        confidence = 0.65;
        reason = 'Diana-estimated storage requirement';
      } else {
        confidence = 0.40;
        reason = 'Typical starting storage allocation';
      }
    }
    // HA toggle
    else if (field.key === 'high_availability') {
      value = false;
      confidence = 0.70;
      reason = 'HA disabled by default (cost optimization)';
    }
    // Everything else: use field default with low confidence.
    // Be honest: a form default is not an inference, even for Diana designs.
    else {
      if (dianaDesigned) {
        confidence = Math.min(confidence + 0.15, 0.55);
        reason = 'Default value — review for your workload';
      }
    }

    inferred.push({ key: field.key, value, confidence, reason });
  }

  return inferred;
}

// ============================================
// ARCHITECTURE ANALYZER
// ============================================

export interface CanvasNode {
  id: string;
  data: {
    label: string;
    serviceKey?: string;
    provider?: string;
    category?: string;
    iconPath?: string;
    configuration?: Record<string, unknown>;
    config?: Record<string, unknown>;
    cost?: number | null;
    costStatus?: string;
    [key: string]: unknown;
  };
}

export function analyzeArchitecture(
  nodes: CanvasNode[],
  dianaDesigned: boolean,
  workload?: WorkloadProfile | null,
): ServiceSpecs[] {
  const serviceNodes = nodes.filter(
    (n) => n.data.serviceKey && n.data.provider !== 'external'
  );

  return serviceNodes.map((node) => {
    const rawKey = node.data.serviceKey || '';
    const specKey = resolveServiceSpecKey(rawKey);
    const def = specKey ? GCP_SERVICE_SPECS[specKey] : null;
    const allFields = def?.fields || [];

    // Extract known specs from node configuration
    const existingConfig = (node.data.configuration || node.data.config || {}) as Record<string, unknown>;
    const knownSpecs: Record<string, string | number | boolean> = {};

    for (const field of allFields) {
      const val = existingConfig[field.key];
      if (val !== undefined && val !== null && val !== '') {
        knownSpecs[field.key] = val as string | number | boolean;
      }
    }

    // Infer missing specs
    const inferred = specKey
      ? inferSpecs(specKey, rawKey, node.data.label, knownSpecs, dianaDesigned, workload)
      : [];

    // Determine missing fields (low confidence or not inferred)
    const missingFields = allFields.filter((f) => {
      if (knownSpecs[f.key] !== undefined) return false;
      const inf = inferred.find((i) => i.key === f.key);
      if (!inf) return f.required;
      return inf.confidence < CONFIDENCE_THRESHOLD;
    });

    return {
      nodeId: node.id,
      serviceName: node.data.label,
      serviceKey: rawKey,
      provider: (node.data.provider as CloudProvider) || 'gcp',
      iconPath: node.data.iconPath,
      knownSpecs,
      inferredSpecs: inferred,
      missingFields,
      allFields,
      dianaDesigned,
    };
  });
}

// ============================================
// FULL ARCHITECTURE COST CALCULATION
// ============================================

export function calculateArchitectureCost(
  serviceSpecsList: ServiceSpecs[],
): ArchitectureCostResult {
  const results: ServiceCostResult[] = [];
  let totalCost = 0;

  for (const svc of serviceSpecsList) {
    const specKey = resolveServiceSpecKey(svc.serviceKey);
    if (!specKey) {
      // Unknown service — estimate based on category
      results.push({
        nodeId: svc.nodeId,
        serviceName: svc.serviceName,
        serviceKey: svc.serviceKey,
        monthlyCost: 0,
        breakdown: [{ label: `${svc.serviceName} (no pricing data)`, quantity: 1, unit: 'service', unitPrice: 0, subtotal: 0, details: 'Configure manually' }],
        specs: svc.knownSpecs,
      });
      continue;
    }

    // Merge known + auto-filled inferred specs
    const mergedSpecs: Record<string, string | number | boolean> = { ...svc.knownSpecs };
    for (const inf of svc.inferredSpecs) {
      if (mergedSpecs[inf.key] === undefined) {
        mergedSpecs[inf.key] = inf.value;
      }
    }

    const { monthlyCost, breakdown } = calculateServiceCost(specKey, mergedSpecs);
    totalCost += monthlyCost;

    results.push({
      nodeId: svc.nodeId,
      serviceName: svc.serviceName,
      serviceKey: svc.serviceKey,
      monthlyCost,
      breakdown,
      specs: mergedSpecs,
    });
  }

  return {
    services: results,
    totalMonthlyCost: Math.round(totalCost * 100) / 100,
    provider: 'gcp',
    calculatedAt: new Date().toISOString(),
  };
}
