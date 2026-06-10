"use client";

import React, { useState, useEffect, useCallback } from 'react';
import {
  BaseCalculator,
  FormSection,
  FormRow,
  SelectInput,
  NumberInput,
  ToggleInput,
  useCalculator,
  usePricingData
} from './BaseCalculator';

interface BigQueryPricingData {
  storage_pricing: Array<{ storage_type: string; price_per_gib_month: number }>;
  editions_pricing: Array<{ edition: string; commitment: string; price_per_slot_hour: number }>;
  query_pricing: Array<{ region: string; price_per_tib: number }>;
  streaming_pricing: Array<{ operation_type: string; price_per_gib: number }>;
  ml_pricing: Array<{ model_type: string; price_per_tib: number }>;
  bi_engine_pricing: Array<{ region: string; price_per_gib_hour: number }>;
}

interface BigQueryCalculatorProps {
  onCalculate?: (cost: number) => void;
}

const REGIONS = [
  { value: 'us-central1', label: 'Iowa (us-central1)' },
  { value: 'us-east1', label: 'South Carolina (us-east1)' },
  { value: 'us', label: 'US (multi-region)' },
  { value: 'eu', label: 'EU (multi-region)' },
  { value: 'europe-west1', label: 'Belgium (europe-west1)' },
  { value: 'asia-northeast1', label: 'Tokyo (asia-northeast1)' },
];

const EDITIONS = [
  { value: 'standard', label: 'Standard Edition' },
  { value: 'enterprise', label: 'Enterprise Edition' },
  { value: 'enterprise_plus', label: 'Enterprise Plus Edition' },
];

const COMMITMENTS = [
  { value: 'none', label: 'Pay as you go' },
  { value: '1_year', label: '1 Year Commitment' },
  { value: '3_year', label: '3 Year Commitment' },
];

export const BigQueryCalculator: React.FC<BigQueryCalculatorProps> = ({ onCalculate }) => {
  // Service type
  const [serviceType, setServiceType] = useState<'editions' | 'on_demand'>('editions');
  const [region, setRegion] = useState('us-central1');

  // Editions config
  const [edition, setEdition] = useState('enterprise');
  const [commitment, setCommitment] = useState('none');
  const [baselineSlots, setBaselineSlots] = useState(100);
  const [autoscaleEnabled, setAutoscaleEnabled] = useState(false);
  const [autoscaleMaxSlots, setAutoscaleMaxSlots] = useState(200);

  // On-demand config
  const [queryDataTib, setQueryDataTib] = useState(1);

  // Storage config
  const [activeLogicalStorage, setActiveLogicalStorage] = useState(100);
  const [longTermLogicalStorage, setLongTermLogicalStorage] = useState(0);
  const [activePhysicalStorage, setActivePhysicalStorage] = useState(0);
  const [longTermPhysicalStorage, setLongTermPhysicalStorage] = useState(0);

  // Streaming config
  const [streamingInserts, setStreamingInserts] = useState(0);

  // BI Engine config
  const [biEngineEnabled, setBiEngineEnabled] = useState(false);
  const [biEngineMemory, setBiEngineMemory] = useState(1);

  // Fetch pricing data
  const { data: pricingData, loading: pricingLoading } = usePricingData<BigQueryPricingData>('bigquery', region);

  // Calculator hook
  const { result, isCalculating, calculate } = useCalculator('bigquery');

  // Calculate on config change
  const doCalculate = useCallback(async () => {
    const config = {
      service_type: serviceType,
      region,
      edition: serviceType === 'editions' ? edition : undefined,
      commitment: serviceType === 'editions' ? commitment : undefined,
      baseline_slots: serviceType === 'editions' ? baselineSlots : undefined,
      autoscale_max_slots: serviceType === 'editions' && autoscaleEnabled ? autoscaleMaxSlots : undefined,
      query_data_processed_tib: serviceType === 'on_demand' ? queryDataTib : undefined,
      active_logical_storage_gib: activeLogicalStorage,
      long_term_logical_storage_gib: longTermLogicalStorage,
      active_physical_storage_gib: activePhysicalStorage,
      long_term_physical_storage_gib: longTermPhysicalStorage,
      streaming_inserts_gib: streamingInserts,
      bi_engine_memory_gib: biEngineEnabled ? biEngineMemory : undefined,
    };

    const result = await calculate(config);
    if (result.success && onCalculate) {
      onCalculate(result.monthly_cost);
    }
  }, [
    serviceType, region, edition, commitment, baselineSlots, autoscaleEnabled,
    autoscaleMaxSlots, queryDataTib, activeLogicalStorage, longTermLogicalStorage,
    activePhysicalStorage, longTermPhysicalStorage, streamingInserts,
    biEngineEnabled, biEngineMemory, calculate, onCalculate
  ]);

  // Auto-calculate on changes
  useEffect(() => {
    const timer = setTimeout(() => {
      doCalculate();
    }, 500);
    return () => clearTimeout(timer);
  }, [doCalculate]);

  return (
    <BaseCalculator
      title="BigQuery"
      service="bigquery"
      result={result}
      isLoading={isCalculating || pricingLoading}
    >
      {/* Service Type Selection */}
      <FormSection title="Pricing Model">
        <FormRow label="Service Type">
          <SelectInput
            value={serviceType}
            onChange={(v) => setServiceType(v as 'editions' | 'on_demand')}
            options={[
              { value: 'editions', label: 'BigQuery Editions (Slot-based)' },
              { value: 'on_demand', label: 'On-Demand (Per-query)' },
            ]}
          />
        </FormRow>
        <FormRow label="Region">
          <SelectInput
            value={region}
            onChange={setRegion}
            options={REGIONS}
          />
        </FormRow>
      </FormSection>

      {/* Editions Configuration */}
      {serviceType === 'editions' && (
        <FormSection title="Editions Configuration">
          <FormRow label="Edition">
            <SelectInput
              value={edition}
              onChange={setEdition}
              options={EDITIONS}
            />
          </FormRow>
          <FormRow label="Commitment">
            <SelectInput
              value={commitment}
              onChange={setCommitment}
              options={COMMITMENTS}
            />
          </FormRow>
          <FormRow label="Baseline Slots" hint="Minimum reserved capacity">
            <NumberInput
              value={baselineSlots}
              onChange={setBaselineSlots}
              min={0}
              max={10000}
              step={100}
              unit="slots"
            />
          </FormRow>
          <FormRow label="Autoscaling">
            <ToggleInput
              value={autoscaleEnabled}
              onChange={setAutoscaleEnabled}
              label="Enable autoscaling"
            />
          </FormRow>
          {autoscaleEnabled && (
            <FormRow label="Max Autoscale Slots">
              <NumberInput
                value={autoscaleMaxSlots}
                onChange={setAutoscaleMaxSlots}
                min={baselineSlots}
                max={10000}
                step={100}
                unit="slots"
              />
            </FormRow>
          )}
        </FormSection>
      )}

      {/* On-Demand Configuration */}
      {serviceType === 'on_demand' && (
        <FormSection title="Query Processing">
          <FormRow label="Data Processed" hint="First 1 TiB/month free">
            <NumberInput
              value={queryDataTib}
              onChange={setQueryDataTib}
              min={0}
              step={0.1}
              unit="TiB/month"
            />
          </FormRow>
        </FormSection>
      )}

      {/* Storage Configuration */}
      <FormSection title="Storage">
        <FormRow label="Active Logical Storage" hint="First 10 GiB free">
          <NumberInput
            value={activeLogicalStorage}
            onChange={setActiveLogicalStorage}
            min={0}
            unit="GiB"
          />
        </FormRow>
        <FormRow label="Long-term Logical Storage" hint="Data >90 days old">
          <NumberInput
            value={longTermLogicalStorage}
            onChange={setLongTermLogicalStorage}
            min={0}
            unit="GiB"
          />
        </FormRow>
        <FormRow label="Active Physical Storage" hint="Compressed storage">
          <NumberInput
            value={activePhysicalStorage}
            onChange={setActivePhysicalStorage}
            min={0}
            unit="GiB"
          />
        </FormRow>
        <FormRow label="Long-term Physical Storage">
          <NumberInput
            value={longTermPhysicalStorage}
            onChange={setLongTermPhysicalStorage}
            min={0}
            unit="GiB"
          />
        </FormRow>
      </FormSection>

      {/* Streaming */}
      <FormSection title="Streaming">
        <FormRow label="Streaming Inserts">
          <NumberInput
            value={streamingInserts}
            onChange={setStreamingInserts}
            min={0}
            unit="GiB/month"
          />
        </FormRow>
      </FormSection>

      {/* BI Engine */}
      <FormSection title="BI Engine (Optional)">
        <FormRow label="Enable BI Engine">
          <ToggleInput
            value={biEngineEnabled}
            onChange={setBiEngineEnabled}
            label="In-memory analysis acceleration"
          />
        </FormRow>
        {biEngineEnabled && (
          <FormRow label="Memory Capacity">
            <NumberInput
              value={biEngineMemory}
              onChange={setBiEngineMemory}
              min={1}
              max={250}
              unit="GiB"
            />
          </FormRow>
        )}
      </FormSection>
    </BaseCalculator>
  );
};

export default BigQueryCalculator;
