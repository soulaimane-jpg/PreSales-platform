"use client";

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Calculator, 
  Sparkles, 
  ChevronDown,
  ChevronUp,
  Loader2,
  X,
  Trash2
} from 'lucide-react';
import { useCalculationSync, SKURecommendation, CalculationResult } from '@/hooks/useCalculationSync';

// Service-specific form configurations
const SERVICE_FORMS: Record<string, { fields: Array<{ key: string; label: string; type: string; options?: string[]; unit?: string; default?: any }> }> = {
  'cloud-storage': {
    fields: [
      { key: 'storage_class', label: 'Storage Class', type: 'select', options: ['Standard', 'Nearline', 'Coldline', 'Archive'], default: 'Standard' },
      { key: 'capacity_gb', label: 'Capacity', type: 'number', unit: 'GB', default: 100 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-central1', 'us-east1', 'us-west1', 'europe-west1', 'asia-east1'], default: 'us-central1' },
      { key: 'egress_gb', label: 'Monthly Egress', type: 'number', unit: 'GB', default: 10 },
    ]
  },
  'compute-engine': {
    fields: [
      { key: 'machine_type', label: 'Machine Type', type: 'select', options: ['e2-micro', 'e2-small', 'e2-medium', 'n2-standard-2', 'n2-standard-4', 'n2-standard-8'], default: 'e2-medium' },
      { key: 'instances', label: 'Number of Instances', type: 'number', default: 1 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-central1', 'us-east1', 'us-west1', 'europe-west1', 'asia-east1'], default: 'us-central1' },
      { key: 'hours_per_month', label: 'Hours per Month', type: 'number', default: 730 },
      { key: 'disk_gb', label: 'Disk Size', type: 'number', unit: 'GB', default: 100 },
    ]
  },
  'bigquery': {
    fields: [
      { key: 'storage_gb', label: 'Active Storage', type: 'number', unit: 'GB', default: 100 },
      { key: 'queries_tb', label: 'Monthly Queries', type: 'number', unit: 'TB', default: 1 },
      { key: 'region', label: 'Region', type: 'select', options: ['us', 'eu', 'asia-northeast1'], default: 'us' },
    ]
  },
  'cloud-sql': {
    fields: [
      { key: 'database_type', label: 'Database Type', type: 'select', options: ['MySQL', 'PostgreSQL', 'SQL Server'], default: 'PostgreSQL' },
      { key: 'tier', label: 'Machine Tier', type: 'select', options: ['db-f1-micro', 'db-g1-small', 'db-n1-standard-1', 'db-n1-standard-2', 'db-n1-standard-4'], default: 'db-n1-standard-1' },
      { key: 'storage_gb', label: 'Storage', type: 'number', unit: 'GB', default: 100 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-central1', 'us-east1', 'europe-west1'], default: 'us-central1' },
      { key: 'ha', label: 'High Availability', type: 'checkbox', default: false },
    ]
  },
  'gke': {
    fields: [
      { key: 'node_count', label: 'Number of Nodes', type: 'number', default: 3 },
      { key: 'machine_type', label: 'Node Machine Type', type: 'select', options: ['e2-medium', 'e2-standard-2', 'e2-standard-4', 'n2-standard-2', 'n2-standard-4'], default: 'e2-standard-2' },
      { key: 'region', label: 'Region', type: 'select', options: ['us-central1', 'us-east1', 'europe-west1'], default: 'us-central1' },
      { key: 'autopilot', label: 'Autopilot Mode', type: 'checkbox', default: false },
    ]
  },
  'cloud-run': {
    fields: [
      { key: 'requests_per_month', label: 'Requests per Month', type: 'number', default: 1000000 },
      { key: 'cpu_seconds', label: 'CPU Seconds per Request', type: 'number', default: 0.5 },
      { key: 'memory_gb', label: 'Memory per Instance', type: 'number', unit: 'GB', default: 0.5 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-central1', 'us-east1', 'europe-west1'], default: 'us-central1' },
    ]
  },
  'pub-sub': {
    fields: [
      { key: 'messages_per_month', label: 'Messages per Month', type: 'number', default: 1000000 },
      { key: 'message_size_kb', label: 'Avg Message Size', type: 'number', unit: 'KB', default: 1 },
      { key: 'subscriptions', label: 'Number of Subscriptions', type: 'number', default: 1 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-central1', 'us-east1', 'europe-west1', 'asia-east1'], default: 'us-central1' },
    ]
  },
  'pubsub': {
    fields: [
      { key: 'messages_per_month', label: 'Messages per Month', type: 'number', default: 1000000 },
      { key: 'message_size_kb', label: 'Avg Message Size', type: 'number', unit: 'KB', default: 1 },
      { key: 'subscriptions', label: 'Number of Subscriptions', type: 'number', default: 1 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-central1', 'us-east1', 'europe-west1', 'asia-east1'], default: 'us-central1' },
    ]
  },
  'cloud-pubsub': {
    fields: [
      { key: 'messages_per_month', label: 'Messages per Month', type: 'number', default: 1000000 },
      { key: 'message_size_kb', label: 'Avg Message Size', type: 'number', unit: 'KB', default: 1 },
      { key: 'subscriptions', label: 'Number of Subscriptions', type: 'number', default: 1 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-central1', 'us-east1', 'europe-west1', 'asia-east1'], default: 'us-central1' },
    ]
  },
  // AWS Services
  'ec2': {
    fields: [
      { key: 'instance_type', label: 'Instance Type', type: 'select', options: ['t3.micro', 't3.small', 't3.medium', 't3.large', 'm5.large', 'm5.xlarge', 'c5.large', 'c5.xlarge'], default: 't3.medium' },
      { key: 'instances', label: 'Number of Instances', type: 'number', default: 1 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1', 'ap-southeast-1'], default: 'us-east-1' },
      { key: 'hours_per_month', label: 'Hours per Month', type: 'number', default: 730 },
      { key: 'ebs_gb', label: 'EBS Storage', type: 'number', unit: 'GB', default: 100 },
    ]
  },
  'aws-ec2': {
    fields: [
      { key: 'instance_type', label: 'Instance Type', type: 'select', options: ['t3.micro', 't3.small', 't3.medium', 't3.large', 'm5.large', 'm5.xlarge', 'c5.large', 'c5.xlarge'], default: 't3.medium' },
      { key: 'instances', label: 'Number of Instances', type: 'number', default: 1 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1', 'ap-southeast-1'], default: 'us-east-1' },
      { key: 'hours_per_month', label: 'Hours per Month', type: 'number', default: 730 },
      { key: 'ebs_gb', label: 'EBS Storage', type: 'number', unit: 'GB', default: 100 },
    ]
  },
  's3': {
    fields: [
      { key: 'storage_class', label: 'Storage Class', type: 'select', options: ['Standard', 'Intelligent-Tiering', 'Standard-IA', 'Glacier', 'Glacier Deep Archive'], default: 'Standard' },
      { key: 'capacity_gb', label: 'Capacity', type: 'number', unit: 'GB', default: 100 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1', 'ap-southeast-1'], default: 'us-east-1' },
      { key: 'requests', label: 'Monthly Requests (thousands)', type: 'number', default: 100 },
      { key: 'egress_gb', label: 'Monthly Egress', type: 'number', unit: 'GB', default: 10 },
    ]
  },
  'aws-s3': {
    fields: [
      { key: 'storage_class', label: 'Storage Class', type: 'select', options: ['Standard', 'Intelligent-Tiering', 'Standard-IA', 'Glacier', 'Glacier Deep Archive'], default: 'Standard' },
      { key: 'capacity_gb', label: 'Capacity', type: 'number', unit: 'GB', default: 100 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1', 'ap-southeast-1'], default: 'us-east-1' },
      { key: 'requests', label: 'Monthly Requests (thousands)', type: 'number', default: 100 },
      { key: 'egress_gb', label: 'Monthly Egress', type: 'number', unit: 'GB', default: 10 },
    ]
  },
  'rds': {
    fields: [
      { key: 'engine', label: 'Database Engine', type: 'select', options: ['MySQL', 'PostgreSQL', 'MariaDB', 'Oracle', 'SQL Server'], default: 'PostgreSQL' },
      { key: 'instance_type', label: 'Instance Type', type: 'select', options: ['db.t3.micro', 'db.t3.small', 'db.t3.medium', 'db.m5.large', 'db.r5.large'], default: 'db.t3.medium' },
      { key: 'storage_gb', label: 'Storage', type: 'number', unit: 'GB', default: 100 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1'], default: 'us-east-1' },
      { key: 'multi_az', label: 'Multi-AZ Deployment', type: 'checkbox', default: false },
    ]
  },
  'aws-rds': {
    fields: [
      { key: 'engine', label: 'Database Engine', type: 'select', options: ['MySQL', 'PostgreSQL', 'MariaDB', 'Oracle', 'SQL Server'], default: 'PostgreSQL' },
      { key: 'instance_type', label: 'Instance Type', type: 'select', options: ['db.t3.micro', 'db.t3.small', 'db.t3.medium', 'db.m5.large', 'db.r5.large'], default: 'db.t3.medium' },
      { key: 'storage_gb', label: 'Storage', type: 'number', unit: 'GB', default: 100 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1'], default: 'us-east-1' },
      { key: 'multi_az', label: 'Multi-AZ Deployment', type: 'checkbox', default: false },
    ]
  },
  'lambda': {
    fields: [
      { key: 'requests_per_month', label: 'Requests per Month', type: 'number', default: 1000000 },
      { key: 'avg_duration_ms', label: 'Avg Duration', type: 'number', unit: 'ms', default: 200 },
      { key: 'memory_mb', label: 'Memory', type: 'number', unit: 'MB', default: 128 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1'], default: 'us-east-1' },
    ]
  },
  'aws-lambda': {
    fields: [
      { key: 'requests_per_month', label: 'Requests per Month', type: 'number', default: 1000000 },
      { key: 'avg_duration_ms', label: 'Avg Duration', type: 'number', unit: 'ms', default: 200 },
      { key: 'memory_mb', label: 'Memory', type: 'number', unit: 'MB', default: 128 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1'], default: 'us-east-1' },
    ]
  },
  'eks': {
    fields: [
      { key: 'node_count', label: 'Number of Nodes', type: 'number', default: 3 },
      { key: 'instance_type', label: 'Node Instance Type', type: 'select', options: ['t3.medium', 't3.large', 'm5.large', 'm5.xlarge'], default: 't3.large' },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1'], default: 'us-east-1' },
    ]
  },
  'aws-eks': {
    fields: [
      { key: 'node_count', label: 'Number of Nodes', type: 'number', default: 3 },
      { key: 'instance_type', label: 'Node Instance Type', type: 'select', options: ['t3.medium', 't3.large', 'm5.large', 'm5.xlarge'], default: 't3.large' },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1'], default: 'us-east-1' },
    ]
  },
  'sqs': {
    fields: [
      { key: 'requests_per_month', label: 'Requests per Month', type: 'number', default: 1000000 },
      { key: 'message_size_kb', label: 'Avg Message Size', type: 'number', unit: 'KB', default: 1 },
      { key: 'queue_type', label: 'Queue Type', type: 'select', options: ['Standard', 'FIFO'], default: 'Standard' },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1'], default: 'us-east-1' },
    ]
  },
  'aws-sqs': {
    fields: [
      { key: 'requests_per_month', label: 'Requests per Month', type: 'number', default: 1000000 },
      { key: 'message_size_kb', label: 'Avg Message Size', type: 'number', unit: 'KB', default: 1 },
      { key: 'queue_type', label: 'Queue Type', type: 'select', options: ['Standard', 'FIFO'], default: 'Standard' },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1'], default: 'us-east-1' },
    ]
  },
  'sns': {
    fields: [
      { key: 'requests_per_month', label: 'Publish Requests per Month', type: 'number', default: 1000000 },
      { key: 'http_deliveries', label: 'HTTP/S Deliveries per Month', type: 'number', default: 1000000 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1'], default: 'us-east-1' },
    ]
  },
  'dynamodb': {
    fields: [
      { key: 'read_capacity', label: 'Read Capacity Units', type: 'number', default: 5 },
      { key: 'write_capacity', label: 'Write Capacity Units', type: 'number', default: 5 },
      { key: 'storage_gb', label: 'Storage', type: 'number', unit: 'GB', default: 25 },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-2', 'eu-west-1'], default: 'us-east-1' },
    ]
  },
  // Azure Services
  'azure-vm': {
    fields: [
      { key: 'vm_size', label: 'VM Size', type: 'select', options: ['Standard_B1s', 'Standard_B2s', 'Standard_D2s_v3', 'Standard_D4s_v3', 'Standard_E2s_v3'], default: 'Standard_D2s_v3' },
      { key: 'instances', label: 'Number of VMs', type: 'number', default: 1 },
      { key: 'region', label: 'Region', type: 'select', options: ['eastus', 'westus2', 'westeurope', 'southeastasia'], default: 'eastus' },
      { key: 'hours_per_month', label: 'Hours per Month', type: 'number', default: 730 },
      { key: 'disk_gb', label: 'Managed Disk', type: 'number', unit: 'GB', default: 128 },
    ]
  },
  'virtual-machines': {
    fields: [
      { key: 'vm_size', label: 'VM Size', type: 'select', options: ['Standard_B1s', 'Standard_B2s', 'Standard_D2s_v3', 'Standard_D4s_v3', 'Standard_E2s_v3'], default: 'Standard_D2s_v3' },
      { key: 'instances', label: 'Number of VMs', type: 'number', default: 1 },
      { key: 'region', label: 'Region', type: 'select', options: ['eastus', 'westus2', 'westeurope', 'southeastasia'], default: 'eastus' },
      { key: 'hours_per_month', label: 'Hours per Month', type: 'number', default: 730 },
      { key: 'disk_gb', label: 'Managed Disk', type: 'number', unit: 'GB', default: 128 },
    ]
  },
  'azure-blob': {
    fields: [
      { key: 'access_tier', label: 'Access Tier', type: 'select', options: ['Hot', 'Cool', 'Archive'], default: 'Hot' },
      { key: 'capacity_gb', label: 'Capacity', type: 'number', unit: 'GB', default: 100 },
      { key: 'region', label: 'Region', type: 'select', options: ['eastus', 'westus2', 'westeurope', 'southeastasia'], default: 'eastus' },
      { key: 'transactions', label: 'Monthly Transactions (thousands)', type: 'number', default: 100 },
      { key: 'egress_gb', label: 'Monthly Egress', type: 'number', unit: 'GB', default: 10 },
    ]
  },
  'blob-storage': {
    fields: [
      { key: 'access_tier', label: 'Access Tier', type: 'select', options: ['Hot', 'Cool', 'Archive'], default: 'Hot' },
      { key: 'capacity_gb', label: 'Capacity', type: 'number', unit: 'GB', default: 100 },
      { key: 'region', label: 'Region', type: 'select', options: ['eastus', 'westus2', 'westeurope', 'southeastasia'], default: 'eastus' },
      { key: 'transactions', label: 'Monthly Transactions (thousands)', type: 'number', default: 100 },
      { key: 'egress_gb', label: 'Monthly Egress', type: 'number', unit: 'GB', default: 10 },
    ]
  },
  'azure-sql': {
    fields: [
      { key: 'tier', label: 'Service Tier', type: 'select', options: ['Basic', 'Standard S0', 'Standard S1', 'Standard S2', 'Premium P1'], default: 'Standard S1' },
      { key: 'storage_gb', label: 'Storage', type: 'number', unit: 'GB', default: 100 },
      { key: 'region', label: 'Region', type: 'select', options: ['eastus', 'westus2', 'westeurope'], default: 'eastus' },
      { key: 'geo_redundant', label: 'Geo-Redundant Backup', type: 'checkbox', default: false },
    ]
  },
  'sql-database': {
    fields: [
      { key: 'tier', label: 'Service Tier', type: 'select', options: ['Basic', 'Standard S0', 'Standard S1', 'Standard S2', 'Premium P1'], default: 'Standard S1' },
      { key: 'storage_gb', label: 'Storage', type: 'number', unit: 'GB', default: 100 },
      { key: 'region', label: 'Region', type: 'select', options: ['eastus', 'westus2', 'westeurope'], default: 'eastus' },
      { key: 'geo_redundant', label: 'Geo-Redundant Backup', type: 'checkbox', default: false },
    ]
  },
  'azure-functions': {
    fields: [
      { key: 'executions_per_month', label: 'Executions per Month', type: 'number', default: 1000000 },
      { key: 'avg_duration_ms', label: 'Avg Duration', type: 'number', unit: 'ms', default: 200 },
      { key: 'memory_mb', label: 'Memory', type: 'number', unit: 'MB', default: 128 },
      { key: 'region', label: 'Region', type: 'select', options: ['eastus', 'westus2', 'westeurope'], default: 'eastus' },
    ]
  },
  'aks': {
    fields: [
      { key: 'node_count', label: 'Number of Nodes', type: 'number', default: 3 },
      { key: 'vm_size', label: 'Node VM Size', type: 'select', options: ['Standard_B2s', 'Standard_D2s_v3', 'Standard_D4s_v3'], default: 'Standard_D2s_v3' },
      { key: 'region', label: 'Region', type: 'select', options: ['eastus', 'westus2', 'westeurope'], default: 'eastus' },
    ]
  },
  'azure-aks': {
    fields: [
      { key: 'node_count', label: 'Number of Nodes', type: 'number', default: 3 },
      { key: 'vm_size', label: 'Node VM Size', type: 'select', options: ['Standard_B2s', 'Standard_D2s_v3', 'Standard_D4s_v3'], default: 'Standard_D2s_v3' },
      { key: 'region', label: 'Region', type: 'select', options: ['eastus', 'westus2', 'westeurope'], default: 'eastus' },
    ]
  },
  'service-bus': {
    fields: [
      { key: 'tier', label: 'Tier', type: 'select', options: ['Basic', 'Standard', 'Premium'], default: 'Standard' },
      { key: 'messages_per_month', label: 'Messages per Month', type: 'number', default: 1000000 },
      { key: 'region', label: 'Region', type: 'select', options: ['eastus', 'westus2', 'westeurope'], default: 'eastus' },
    ]
  },
  'cosmos-db': {
    fields: [
      { key: 'request_units', label: 'Request Units (RU/s)', type: 'number', default: 400 },
      { key: 'storage_gb', label: 'Storage', type: 'number', unit: 'GB', default: 25 },
      { key: 'region', label: 'Region', type: 'select', options: ['eastus', 'westus2', 'westeurope'], default: 'eastus' },
      { key: 'multi_region', label: 'Multi-Region Writes', type: 'checkbox', default: false },
    ]
  },
};

const DEFAULT_FORM = {
  fields: [
    { key: 'quantity', label: 'Quantity', type: 'number', default: 1 },
    { key: 'region', label: 'Region', type: 'select', options: ['us-central1', 'us-east1', 'europe-west1'], default: 'us-central1' },
  ]
};

// Cloud provider definitions
type CloudProvider = 'gcp' | 'aws' | 'azure';

const CLOUD_PROVIDERS: { id: CloudProvider; name: string; color: string; bgColor: string; services: string[] }[] = [
  { 
    id: 'gcp', 
    name: 'Google Cloud', 
    color: 'text-blue-600', 
    bgColor: 'bg-blue-50',
    services: ['cloud-storage', 'compute-engine', 'bigquery', 'cloud-sql', 'gke', 'cloud-run', 'pub-sub', 'pubsub', 'cloud-pubsub', 'cloud-functions']
  },
  { 
    id: 'aws', 
    name: 'AWS', 
    color: 'text-orange-600', 
    bgColor: 'bg-orange-50',
    services: ['ec2', 'aws-ec2', 's3', 'aws-s3', 'rds', 'aws-rds', 'lambda', 'aws-lambda', 'eks', 'aws-eks', 'sqs', 'aws-sqs', 'sns', 'dynamodb']
  },
  { 
    id: 'azure', 
    name: 'Azure', 
    color: 'text-sky-600', 
    bgColor: 'bg-sky-50',
    services: ['azure-vm', 'virtual-machines', 'azure-blob', 'blob-storage', 'azure-sql', 'sql-database', 'azure-functions', 'aks', 'azure-aks', 'service-bus', 'cosmos-db']
  },
];

// Helper to get provider from service
const getProviderFromService = (service: string): CloudProvider => {
  for (const provider of CLOUD_PROVIDERS) {
    if (provider.services.includes(service.toLowerCase())) {
      return provider.id;
    }
  }
  return 'gcp'; // Default to GCP
};

// Individual service calculator state
interface ServiceCalculatorState {
  id: string;
  recommendation: SKURecommendation;
  formValues: Record<string, any>;
  result: CalculationResult | null;
  isCalculating: boolean;
  isCollapsed: boolean;
  provider: CloudProvider;
}

interface MultiServiceCalculatorProps {
  onClose?: () => void;
}

export default function MultiServiceCalculator({ onClose }: MultiServiceCalculatorProps) {
  const {
    dianaRecommendations,
    setIsCalculating: setGlobalCalculating,
  } = useCalculationSync();
  
  // Track all service calculators
  const [serviceCalculators, setServiceCalculators] = useState<ServiceCalculatorState[]>([]);
  const [processedRecommendationIds, setProcessedRecommendationIds] = useState<Set<string>>(new Set());
  const [activeProvider, setActiveProvider] = useState<CloudProvider>('gcp');

  // When new recommendation comes in, add it as a new calculator (don't replace)
  useEffect(() => {
    if (dianaRecommendations.length > 0) {
      const primary = dianaRecommendations[0];
      if (primary && !processedRecommendationIds.has(primary.id)) {
        // Determine provider from service
        const provider = getProviderFromService(primary.service);
        
        // Auto-switch to the provider tab
        setActiveProvider(provider);
        
        // Collapse all existing calculators
        setServiceCalculators(prev => prev.map(calc => ({ ...calc, isCollapsed: true })));
        
        // Add new calculator with provider
        const newCalculator: ServiceCalculatorState = {
          id: primary.id,
          recommendation: primary,
          formValues: primary.inputs || {},
          result: null,
          isCalculating: false,
          isCollapsed: false,
          provider,
        };
        
        setServiceCalculators(prev => [...prev, newCalculator]);
        setProcessedRecommendationIds(prev => new Set([...prev, primary.id]));
      }
    }
  }, [dianaRecommendations, processedRecommendationIds]);
  
  // Filter calculators by active provider
  const filteredCalculators = serviceCalculators.filter(calc => calc.provider === activeProvider);
  
  // Get counts per provider
  const providerCounts = CLOUD_PROVIDERS.map(p => ({
    ...p,
    count: serviceCalculators.filter(c => c.provider === p.id).length,
    calculatedCount: serviceCalculators.filter(c => c.provider === p.id && c.result !== null).length,
  }));

  // Get form configuration for a service
  const getFormConfig = (service: string) => {
    return SERVICE_FORMS[service] || DEFAULT_FORM;
  };

  // Handle field change for a specific calculator
  const handleFieldChange = (calcId: string, fieldKey: string, value: any) => {
    setServiceCalculators(prev => prev.map(calc => {
      if (calc.id === calcId) {
        return { ...calc, formValues: { ...calc.formValues, [fieldKey]: value } };
      }
      return calc;
    }));
  };

  // Toggle collapse state
  const toggleCollapse = (calcId: string) => {
    setServiceCalculators(prev => prev.map(calc => {
      if (calc.id === calcId) {
        return { ...calc, isCollapsed: !calc.isCollapsed };
      }
      return calc;
    }));
  };

  // Remove a calculator
  const removeCalculator = (calcId: string) => {
    setServiceCalculators(prev => prev.filter(calc => calc.id !== calcId));
    setProcessedRecommendationIds(prev => {
      const newSet = new Set(prev);
      newSet.delete(calcId);
      return newSet;
    });
  };

  // Calculate costs for a specific calculator
  const handleCalculate = async (calcId: string) => {
    const calc = serviceCalculators.find(c => c.id === calcId);
    if (!calc) return;
    
    setServiceCalculators(prev => prev.map(c => 
      c.id === calcId ? { ...c, isCalculating: true } : c
    ));
    setGlobalCalculating(true);
    
    try {
      const response = await fetch('/api/calculator/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service: calc.recommendation.service,
          sku: calc.recommendation.sku,
          ...calc.formValues
        })
      });
      
      let result: CalculationResult;
      if (response.ok) {
        result = await response.json();
      } else {
        // Mock calculation for demo
        result = {
          total: Math.round((calc.formValues.capacity_gb || calc.formValues.instances || 1) * 10 * 100) / 100,
          breakdown: [
            { 
              service: calc.recommendation.skuDetails.name, 
              cost: Math.round((calc.formValues.capacity_gb || calc.formValues.instances || 1) * 10 * 100) / 100, 
              unit: 'units', 
              quantity: calc.formValues.capacity_gb || calc.formValues.instances || 1 
            },
          ],
          currency: 'USD',
          period: 'monthly',
          timestamp: new Date().toISOString(),
          serviceId: calcId,
          serviceName: calc.recommendation.skuDetails.name,
        };
      }
      
      setServiceCalculators(prev => prev.map(c => 
        c.id === calcId ? { ...c, result, isCalculating: false } : c
      ));
    } catch (error) {
      console.error('Calculation error:', error);
      // Mock result on error
      const mockResult: CalculationResult = {
        total: Math.round((calc.formValues.capacity_gb || calc.formValues.instances || 1) * 10 * 100) / 100,
        breakdown: [
          { 
            service: calc.recommendation.skuDetails.name, 
            cost: Math.round((calc.formValues.capacity_gb || calc.formValues.instances || 1) * 10 * 100) / 100, 
            unit: 'units', 
            quantity: 1 
          },
        ],
        currency: 'USD',
        period: 'monthly',
        timestamp: new Date().toISOString(),
        serviceId: calcId,
        serviceName: calc.recommendation.skuDetails.name,
      };
      setServiceCalculators(prev => prev.map(c => 
        c.id === calcId ? { ...c, result: mockResult, isCalculating: false } : c
      ));
    } finally {
      setGlobalCalculating(false);
    }
  };

  // Calculate total cost
  const totalCost = serviceCalculators.reduce((sum, calc) => sum + (calc.result?.total || 0), 0);
  const calculatedCount = serviceCalculators.filter(c => c.result !== null).length;

  // Empty state
  if (serviceCalculators.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-slate-50 p-8">
        <div className="text-center max-w-sm">
          <Calculator className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-700 mb-2">Calculator Ready</h3>
          <p className="text-sm text-slate-500">
            Ask Diana for a cost calculation to get started. Try something like:
          </p>
          <div className="mt-4 space-y-2">
            <p className="text-sm text-purple-600 italic">"Calculate compute engine costs"</p>
            <p className="text-sm text-purple-600 italic">"How much for cloud storage?"</p>
            <p className="text-sm text-purple-600 italic">"Estimate pub/sub pricing"</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-gradient-to-r from-blue-50 to-purple-50 flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
            <Calculator className="w-4 h-4 text-white" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-800">Cloud Calculator</h2>
            <div className="flex items-center gap-1 text-xs text-purple-600">
              <Sparkles className="w-3 h-3" />
              <span>Guided by Diana</span>
            </div>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Cloud Provider Tabs */}
      <div className="flex border-b border-slate-200 bg-slate-50 flex-shrink-0">
        {providerCounts.map((provider) => (
          <button
            key={provider.id}
            onClick={() => setActiveProvider(provider.id)}
            className={`flex-1 px-4 py-3 text-sm font-medium transition-all relative ${
              activeProvider === provider.id
                ? `${provider.color} ${provider.bgColor} border-b-2 border-current`
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center justify-center gap-2">
              <span>{provider.name}</span>
              {provider.count > 0 && (
                <span className={`px-1.5 py-0.5 rounded-full text-xs ${
                  activeProvider === provider.id 
                    ? 'bg-white/50' 
                    : 'bg-slate-200'
                }`}>
                  {provider.count}
                </span>
              )}
            </div>
          </button>
        ))}
      </div>

      {/* Service Calculators - Scrollable (filtered by provider) */}
      <div className="flex-1 overflow-y-auto">
        {filteredCalculators.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <p className="text-slate-500 text-sm">
              No {CLOUD_PROVIDERS.find(p => p.id === activeProvider)?.name} services added yet.
            </p>
            <p className="text-slate-400 text-xs mt-1">
              Ask Diana to calculate a {CLOUD_PROVIDERS.find(p => p.id === activeProvider)?.name} service.
            </p>
          </div>
        ) : (
          filteredCalculators.map((calc, index) => {
            const formConfig = getFormConfig(calc.recommendation.service);
            const providerInfo = CLOUD_PROVIDERS.find(p => p.id === calc.provider);
            
            return (
              <div key={calc.id} className="border-b border-slate-200">
                {/* Collapsible Header */}
                <button
                  onClick={() => toggleCollapse(calc.id)}
                  className={`w-full px-4 py-3 flex items-center justify-between transition-colors ${
                    calc.isCollapsed 
                      ? 'bg-slate-50 hover:bg-slate-100' 
                      : `bg-gradient-to-r ${providerInfo?.bgColor || 'from-blue-50'} to-white`
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`w-6 h-6 rounded-full text-white text-xs font-bold flex items-center justify-center ${
                      calc.provider === 'gcp' ? 'bg-blue-600' : 
                      calc.provider === 'aws' ? 'bg-orange-500' : 'bg-sky-500'
                    }`}>
                      {index + 1}
                    </span>
                    <div className="text-left">
                      <p className="text-sm font-medium text-slate-800">{calc.recommendation.skuDetails.name}</p>
                      {calc.result && (
                        <p className="text-xs text-green-600 font-semibold">
                          ${calc.result.total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/month
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {calc.result && (
                    <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full">
                      Calculated
                    </span>
                  )}
                  <button
                    onClick={(e) => { e.stopPropagation(); removeCalculator(calc.id); }}
                    className="p-1 rounded hover:bg-red-100 text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  {calc.isCollapsed ? (
                    <ChevronDown className="w-5 h-5 text-slate-400" />
                  ) : (
                    <ChevronUp className="w-5 h-5 text-slate-400" />
                  )}
                </div>
              </button>

              {/* Expandable Content */}
              <AnimatePresence>
                {!calc.isCollapsed && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="px-4 py-4 space-y-4 bg-white">
                      {/* Diana's reasoning */}
                      <div className="p-2 bg-purple-50 rounded-lg border border-purple-100">
                        <p className="text-xs text-purple-700">
                          <span className="font-medium">Diana's reasoning:</span> {calc.recommendation.reasoning}
                        </p>
                      </div>

                      {/* Form Fields */}
                      {formConfig.fields.map((field) => (
                        <div key={field.key} className="space-y-1">
                          <label className="text-sm font-medium text-slate-700">{field.label}</label>
                          
                          {field.type === 'select' ? (
                            <select
                              value={calc.formValues[field.key] ?? field.default}
                              onChange={(e) => handleFieldChange(calc.id, field.key, e.target.value)}
                              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            >
                              {field.options?.map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : field.type === 'checkbox' ? (
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={calc.formValues[field.key] ?? field.default}
                                onChange={(e) => handleFieldChange(calc.id, field.key, e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              />
                              <span className="text-sm text-slate-600">Enable</span>
                            </label>
                          ) : (
                            <div className="relative">
                              <input
                                type="number"
                                value={calc.formValues[field.key] ?? field.default}
                                onChange={(e) => handleFieldChange(calc.id, field.key, Number.parseFloat(e.target.value) || 0)}
                                className={`w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${field.unit ? 'pr-12' : ''}`}
                              />
                              {field.unit && (
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                                  {field.unit}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ))}

                      {/* Calculate Button */}
                      <button
                        onClick={() => handleCalculate(calc.id)}
                        disabled={calc.isCalculating}
                        className="w-full py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-medium hover:from-blue-700 hover:to-purple-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {calc.isCalculating ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Calculating...
                          </>
                        ) : (
                          <>
                            <Calculator className="w-4 h-4" />
                            {calc.result ? 'Recalculate' : 'Calculate Cost'}
                          </>
                        )}
                      </button>

                      {/* Result */}
                      {calc.result && (
                        <div className="p-4 bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl border border-green-200">
                          <div className="flex items-center justify-between mb-3">
                            <p className="text-xs text-slate-500 uppercase tracking-wide">Estimated Monthly Cost</p>
                            <p className="text-2xl font-bold text-slate-800">
                              ${calc.result.total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </p>
                          </div>
                          <div className="space-y-1">
                            {calc.result.breakdown.map((item, idx) => (
                              <div key={idx} className="flex items-center justify-between text-sm">
                                <span className="text-slate-600">{item.service}</span>
                                <span className="font-medium text-slate-800">
                                  ${item.cost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
          })
        )}
      </div>

      {/* Total Cost Footer - Always visible */}
      {calculatedCount > 0 && (
        <div className="flex-shrink-0 border-t-2 border-blue-200 bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-blue-100 uppercase tracking-wide">Total Estimate</p>
              <p className="text-sm text-blue-100">{calculatedCount} service{calculatedCount > 1 ? 's' : ''} calculated</p>
            </div>
            <div className="text-right">
              <p className="text-3xl font-bold text-white">
                ${totalCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-sm text-blue-100">/month</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
