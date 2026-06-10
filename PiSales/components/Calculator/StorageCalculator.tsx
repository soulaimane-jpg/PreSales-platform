"use client";

import React, { useState, useEffect, useCallback } from 'react';
import {
  BaseCalculator,
  FormSection,
  FormRow,
  SelectInput,
  NumberInput,
  useCalculator
} from './BaseCalculator';

interface StorageCalculatorProps {
  onCalculate?: (cost: number) => void;
}

const REGIONS = [
  { value: 'us-central1', label: 'Iowa (us-central1)' },
  { value: 'us-east1', label: 'South Carolina (us-east1)' },
  { value: 'us', label: 'US (multi-region)' },
  { value: 'eu', label: 'EU (multi-region)' },
  { value: 'asia', label: 'Asia (multi-region)' },
  { value: 'europe-west1', label: 'Belgium (europe-west1)' },
];

const STORAGE_CLASSES = [
  { value: 'standard', label: 'Standard - Frequently accessed data' },
  { value: 'nearline', label: 'Nearline - Access < 1x/month' },
  { value: 'coldline', label: 'Coldline - Access < 1x/quarter' },
  { value: 'archive', label: 'Archive - Access < 1x/year' },
];

const LOCATION_TYPES = [
  { value: 'region', label: 'Region - Single location' },
  { value: 'dual-region', label: 'Dual-region - Two locations' },
  { value: 'multi-region', label: 'Multi-region - Multiple locations' },
];

const EGRESS_DESTINATIONS = [
  { value: 'same_region', label: 'Same Region (Free)' },
  { value: 'different_region', label: 'Different GCP Region' },
  { value: 'internet_americas', label: 'Internet - Americas' },
  { value: 'internet_europe', label: 'Internet - Europe' },
  { value: 'internet_asia', label: 'Internet - Asia Pacific' },
];

export const StorageCalculator: React.FC<StorageCalculatorProps> = ({ onCalculate }) => {
  // Configuration state
  const [region, setRegion] = useState('us-central1');
  const [storageClass, setStorageClass] = useState('standard');
  const [locationType, setLocationType] = useState('region');
  const [storageSize, setStorageSize] = useState(100);
  const [classAOps, setClassAOps] = useState(0);
  const [classBOps, setClassBOps] = useState(0);
  const [egressDestination, setEgressDestination] = useState('same_region');
  const [egressSize, setEgressSize] = useState(0);

  // Calculator hook
  const { result, isCalculating, calculate } = useCalculator('storage');

  // Calculate on config change
  const doCalculate = useCallback(async () => {
    const config = {
      region,
      storage_class: storageClass,
      location_type: locationType,
      storage_size_gib: storageSize,
      class_a_operations_millions: classAOps,
      class_b_operations_millions: classBOps,
      egress_destination: egressDestination !== 'same_region' ? egressDestination : undefined,
      egress_size_gib: egressDestination !== 'same_region' ? egressSize : undefined,
    };

    const result = await calculate(config);
    if (result.success && onCalculate) {
      onCalculate(result.monthly_cost);
    }
  }, [
    region, storageClass, locationType, storageSize, classAOps, classBOps,
    egressDestination, egressSize, calculate, onCalculate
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
      title="Cloud Storage"
      service="storage"
      result={result}
      isLoading={isCalculating}
    >
      {/* Location */}
      <FormSection title="Location">
        <FormRow label="Region">
          <SelectInput
            value={region}
            onChange={setRegion}
            options={REGIONS}
          />
        </FormRow>
        <FormRow label="Location Type">
          <SelectInput
            value={locationType}
            onChange={setLocationType}
            options={LOCATION_TYPES}
          />
        </FormRow>
      </FormSection>

      {/* Storage Configuration */}
      <FormSection title="Storage">
        <FormRow label="Storage Class">
          <SelectInput
            value={storageClass}
            onChange={setStorageClass}
            options={STORAGE_CLASSES}
          />
        </FormRow>
        <FormRow label="Storage Size">
          <NumberInput
            value={storageSize}
            onChange={setStorageSize}
            min={0}
            unit="GiB"
          />
        </FormRow>
      </FormSection>

      {/* Operations */}
      <FormSection title="Operations">
        <FormRow label="Class A Operations" hint="Create, list, metadata">
          <NumberInput
            value={classAOps}
            onChange={setClassAOps}
            min={0}
            step={0.1}
            unit="million/month"
          />
        </FormRow>
        <FormRow label="Class B Operations" hint="Get, read">
          <NumberInput
            value={classBOps}
            onChange={setClassBOps}
            min={0}
            step={0.1}
            unit="million/month"
          />
        </FormRow>
      </FormSection>

      {/* Data Transfer */}
      <FormSection title="Data Transfer (Egress)">
        <FormRow label="Destination">
          <SelectInput
            value={egressDestination}
            onChange={setEgressDestination}
            options={EGRESS_DESTINATIONS}
          />
        </FormRow>
        {egressDestination !== 'same_region' && (
          <FormRow label="Egress Size">
            <NumberInput
              value={egressSize}
              onChange={setEgressSize}
              min={0}
              unit="GiB/month"
            />
          </FormRow>
        )}
      </FormSection>
    </BaseCalculator>
  );
};

export default StorageCalculator;
