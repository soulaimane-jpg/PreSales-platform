"use client";

import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, DollarSign, TrendingUp, AlertCircle, Info } from 'lucide-react';

// Monthly cost estimates for GCP services (in USD)
const SERVICE_COSTS: Record<string, { min: number; max: number; unit: string; notes: string }> = {
  // Compute
  cloud_run: { min: 0, max: 100, unit: '/month', notes: 'Pay per request, scales to zero' },
  cloud_functions: { min: 0, max: 50, unit: '/month', notes: 'First 2M invocations free' },
  compute_engine: { min: 25, max: 500, unit: '/month', notes: 'Depends on instance type' },
  gke: { min: 75, max: 800, unit: '/month', notes: 'Cluster + node costs' },
  app_engine: { min: 0, max: 200, unit: '/month', notes: 'Standard env scales to zero' },
  
  // Storage
  cloud_storage: { min: 2, max: 50, unit: '/month', notes: '$0.02/GB standard storage' },
  persistent_disk: { min: 5, max: 100, unit: '/month', notes: 'SSD: $0.17/GB/month' },
  filestore: { min: 200, max: 1000, unit: '/month', notes: 'Minimum 1TB capacity' },
  
  // Database
  cloud_sql: { min: 10, max: 500, unit: '/month', notes: 'From db-f1-micro at $7/mo' },
  cloud_spanner: { min: 90, max: 2000, unit: '/month', notes: 'Enterprise-grade, $0.90/node/hr' },
  firestore: { min: 0, max: 100, unit: '/month', notes: 'Free tier generous' },
  bigtable: { min: 500, max: 3000, unit: '/month', notes: 'Minimum 1 node required' },
  memorystore: { min: 35, max: 300, unit: '/month', notes: 'Redis: from 1GB at $0.049/GB/hr' },
  alloydb: { min: 200, max: 1500, unit: '/month', notes: 'PostgreSQL compatible' },
  
  // Networking
  cloud_load_balancing: { min: 20, max: 100, unit: '/month', notes: '$0.025/hr + data processed' },
  cloud_cdn: { min: 5, max: 200, unit: '/month', notes: 'Cache egress: $0.02-0.08/GB' },
  cloud_dns: { min: 0.5, max: 10, unit: '/month', notes: '$0.20/zone + $0.40/M queries' },
  cloud_nat: { min: 35, max: 150, unit: '/month', notes: '$0.045/hr + data processed' },
  cloud_vpn: { min: 40, max: 200, unit: '/month', notes: '$0.05/hr per tunnel' },
  cloud_armor: { min: 5, max: 100, unit: '/month', notes: '$5/policy + $0.75/M requests' },
  apigee: { min: 300, max: 5000, unit: '/month', notes: 'Enterprise API management' },
  
  // Data Analytics
  bigquery: { min: 0, max: 500, unit: '/month', notes: 'First 1TB queries free' },
  dataflow: { min: 50, max: 1000, unit: '/month', notes: 'Worker time based' },
  dataproc: { min: 30, max: 500, unit: '/month', notes: 'Managed Spark/Hadoop' },
  pubsub: { min: 0, max: 100, unit: '/month', notes: 'First 10GB free' },
  cloud_composer: { min: 300, max: 1500, unit: '/month', notes: 'Managed Airflow' },
  looker: { min: 3000, max: 10000, unit: '/month', notes: 'Enterprise BI platform' },
  data_fusion: { min: 500, max: 2000, unit: '/month', notes: 'ETL platform' },
  
  // AI/ML
  vertex_ai: { min: 50, max: 2000, unit: '/month', notes: 'Training + prediction costs' },
  automl: { min: 100, max: 3000, unit: '/month', notes: 'Depends on training hours' },
  dialogflow: { min: 0, max: 500, unit: '/month', notes: 'Free tier available' },
  vision_api: { min: 0, max: 200, unit: '/month', notes: 'First 1K units free' },
  
  // Security
  secret_manager: { min: 0, max: 20, unit: '/month', notes: '$0.06/version + access' },
  key_management_service: { min: 0, max: 50, unit: '/month', notes: '$0.06/key version' },
  cloud_kms: { min: 0, max: 50, unit: '/month', notes: '$0.06/key version' },
  identity_and_access_management: { min: 0, max: 0, unit: '/month', notes: 'Free with GCP' },
  security_command_center: { min: 0, max: 500, unit: '/month', notes: 'Premium tier extra' },
  
  // Operations
  cloud_monitoring: { min: 0, max: 200, unit: '/month', notes: 'First 150MB free' },
  cloud_logging: { min: 0, max: 100, unit: '/month', notes: 'First 50GB free' },
  cloud_trace: { min: 0, max: 50, unit: '/month', notes: 'First 2.5M spans free' },
  error_reporting: { min: 0, max: 0, unit: '/month', notes: 'Free service' },
  
  // Developer Tools
  cloud_build: { min: 0, max: 100, unit: '/month', notes: 'First 120 min/day free' },
  artifact_registry: { min: 0, max: 50, unit: '/month', notes: '$0.10/GB storage' },
  cloud_source_repositories: { min: 0, max: 10, unit: '/month', notes: 'First 5 users free' },
  
  // Integration
  cloud_tasks: { min: 0, max: 20, unit: '/month', notes: 'First 1M operations free' },
  cloud_scheduler: { min: 0, max: 10, unit: '/month', notes: 'First 3 jobs free' },
  workflows: { min: 0, max: 50, unit: '/month', notes: 'First 5K steps free' },
  eventarc: { min: 0, max: 20, unit: '/month', notes: 'Event routing service' },
};

// Default cost for unknown services
const DEFAULT_COST = { min: 10, max: 100, unit: '/month', notes: 'Estimate based on typical usage' };

interface CostEstimatorProps {
  services: string[];
  isOpen: boolean;
  onClose: () => void;
}

export default function CostEstimator({ services, isOpen, onClose }: CostEstimatorProps) {
  const costBreakdown = useMemo(() => {
    return services.map(service => {
      const cost = SERVICE_COSTS[service] || DEFAULT_COST;
      return {
        service,
        name: service.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
        ...cost,
      };
    });
  }, [services]);

  const totalMin = useMemo(() => costBreakdown.reduce((sum, c) => sum + c.min, 0), [costBreakdown]);
  const totalMax = useMemo(() => costBreakdown.reduce((sum, c) => sum + c.max, 0), [costBreakdown]);
  const avgCost = (totalMin + totalMax) / 2;

  const getCostTier = () => {
    if (avgCost < 100) return { label: 'Low', color: 'text-green-600', bg: 'bg-green-100' };
    if (avgCost < 500) return { label: 'Medium', color: 'text-amber-600', bg: 'bg-amber-100' };
    if (avgCost < 2000) return { label: 'High', color: 'text-orange-600', bg: 'bg-orange-100' };
    return { label: 'Enterprise', color: 'text-red-600', bg: 'bg-red-100' };
  };

  const tier = getCostTier();

  // Sort by max cost descending
  const sortedBreakdown = [...costBreakdown].sort((a, b) => b.max - a.max);
  const topCostDrivers = sortedBreakdown.slice(0, 3);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="bg-white rounded-2xl shadow-2xl w-[600px] max-h-[80vh] overflow-hidden"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-gradient-to-r from-green-600 to-green-500">
              <div className="flex items-center gap-3">
                <DollarSign className="w-5 h-5 text-white" />
                <div>
                  <h2 className="text-lg font-bold text-white">Cost Estimator</h2>
                  <p className="text-sm text-green-100">Estimated monthly costs for your architecture</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Summary */}
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-slate-500">Estimated Monthly Cost</div>
                  <div className="text-3xl font-bold text-slate-800">
                    ${totalMin.toLocaleString()} - ${totalMax.toLocaleString()}
                  </div>
                </div>
                <div className="text-right">
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${tier.bg} ${tier.color}`}>
                    {tier.label} Cost
                  </span>
                  <div className="text-xs text-slate-500 mt-1">{services.length} services</div>
                </div>
              </div>

              {/* Top Cost Drivers */}
              {topCostDrivers.length > 0 && (
                <div className="mt-4 pt-4 border-t border-slate-200">
                  <div className="text-xs text-slate-500 mb-2 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" />
                    Top Cost Drivers
                  </div>
                  <div className="flex gap-2">
                    {topCostDrivers.map(item => (
                      <span
                        key={item.service}
                        className="px-2 py-1 bg-white rounded border border-slate-200 text-xs text-slate-600"
                      >
                        {item.name}: ${item.max}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Breakdown */}
            <div className="p-6 overflow-y-auto max-h-[calc(80vh-280px)]">
              {services.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <DollarSign className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                  <p>Add services to see cost estimates</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {sortedBreakdown.map(item => (
                    <div
                      key={item.service}
                      className="flex items-center justify-between p-3 bg-slate-50 rounded-lg"
                    >
                      <div className="flex-1">
                        <div className="font-medium text-slate-800 text-sm">{item.name}</div>
                        <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                          <Info className="w-3 h-3" />
                          {item.notes}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold text-slate-800">
                          ${item.min} - ${item.max}
                        </div>
                        <div className="text-xs text-slate-400">{item.unit}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3 bg-amber-50 border-t border-amber-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-amber-700">
                  These are rough estimates based on typical usage patterns. Actual costs may vary significantly 
                  based on traffic, data volume, and configuration. Use the GCP Pricing Calculator for accurate estimates.
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
