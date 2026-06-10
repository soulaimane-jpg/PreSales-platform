"use client";

import React, { useState, useEffect, useCallback } from 'react';
import {
  BaseCalculator,
  FormSection,
  FormRow,
  SelectInput,
  NumberInput,
  ToggleInput,
  useCalculator
} from './BaseCalculator';

interface CloudSQLCalculatorProps {
  onCalculate?: (cost: number) => void;
}

const REGIONS = [
  { value: 'us-central1', label: 'Iowa (us-central1)' },
  { value: 'us-east1', label: 'South Carolina (us-east1)' },
  { value: 'us-west1', label: 'Oregon (us-west1)' },
  { value: 'europe-west1', label: 'Belgium (europe-west1)' },
  { value: 'asia-northeast1', label: 'Tokyo (asia-northeast1)' },
];

const DATABASE_ENGINES = [
  { value: 'mysql', label: 'MySQL' },
  { value: 'postgresql', label: 'PostgreSQL' },
  { value: 'sqlserver', label: 'SQL Server' },
];

const INSTANCE_TIERS = [
  { value: 'db-f1-micro', label: 'db-f1-micro (Shared, 0.6 GB)' },
  { value: 'db-g1-small', label: 'db-g1-small (Shared, 1.7 GB)' },
  { value: 'db-custom-1-3840', label: 'db-custom-1-3840 (1 vCPU, 3.75 GB)' },
  { value: 'db-custom-2-7680', label: 'db-custom-2-7680 (2 vCPU, 7.5 GB)' },
  { value: 'db-custom-4-15360', label: 'db-custom-4-15360 (4 vCPU, 15 GB)' },
  { value: 'db-custom-8-30720', label: 'db-custom-8-30720 (8 vCPU, 30 GB)' },
  { value: 'db-custom-16-61440', label: 'db-custom-16-61440 (16 vCPU, 60 GB)' },
  { value: 'db-custom-32-122880', label: 'db-custom-32-122880 (32 vCPU, 120 GB)' },
];

const STORAGE_TYPES = [
  { value: 'ssd', label: 'SSD (Recommended)' },
  { value: 'hdd', label: 'HDD' },
];

export const CloudSQLCalculator: React.FC<CloudSQLCalculatorProps> = ({ onCalculate }) => {
  // Configuration state
  const [databaseEngine, setDatabaseEngine] = useState('postgresql');
  const [region, setRegion] = useState('us-central1');
  const [tier, setTier] = useState('db-custom-2-7680');
  const [instanceCount, setInstanceCount] = useState(1);
  const [highAvailability, setHighAvailability] = useState(false);
  const [storageType, setStorageType] = useState('ssd');
  const [storageSize, setStorageSize] = useState(100);
  const [backupSize, setBackupSize] = useState(0);
  const [hoursPerMonth, setHoursPerMonth] = useState(730);

  // Calculator hook
  const { result, isCalculating, calculate } = useCalculator('cloudsql');

  // Calculate on config change
  const doCalculate = useCallback(async () => {
    const config = {
      database_engine: databaseEngine,
      tier,
      region,
      instance_count: instanceCount,
      high_availability: highAvailability,
      storage_type: storageType,
      storage_size_gb: storageSize,
      backup_size_gb: backupSize,
      hours_per_month: hoursPerMonth,
    };

    const result = await calculate(config);
    if (result.success && onCalculate) {
      onCalculate(result.monthly_cost);
    }
  }, [
    databaseEngine, tier, region, instanceCount, highAvailability,
    storageType, storageSize, backupSize, hoursPerMonth, calculate, onCalculate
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
      title="Cloud SQL"
      service="cloudsql"
      result={result}
      isLoading={isCalculating}
    >
      {/* Database Engine */}
      <FormSection title="Database">
        <FormRow label="Database Engine">
          <SelectInput
            value={databaseEngine}
            onChange={setDatabaseEngine}
            options={DATABASE_ENGINES}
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

      {/* Instance Configuration */}
      <FormSection title="Instance Configuration">
        <FormRow label="Instance Tier">
          <SelectInput
            value={tier}
            onChange={setTier}
            options={INSTANCE_TIERS}
          />
        </FormRow>
        <FormRow label="Number of Instances">
          <NumberInput
            value={instanceCount}
            onChange={setInstanceCount}
            min={1}
            max={10}
          />
        </FormRow>
        <FormRow label="High Availability">
          <ToggleInput
            value={highAvailability}
            onChange={setHighAvailability}
            label="Enable HA (2x cost for failover replica)"
          />
        </FormRow>
      </FormSection>

      {/* Storage */}
      <FormSection title="Storage">
        <FormRow label="Storage Type">
          <SelectInput
            value={storageType}
            onChange={setStorageType}
            options={STORAGE_TYPES}
          />
        </FormRow>
        <FormRow label="Storage Size">
          <NumberInput
            value={storageSize}
            onChange={setStorageSize}
            min={10}
            max={65536}
            unit="GB"
          />
        </FormRow>
      </FormSection>

      {/* Backups */}
      <FormSection title="Backups">
        <FormRow label="Backup Storage" hint="Point-in-time recovery">
          <NumberInput
            value={backupSize}
            onChange={setBackupSize}
            min={0}
            unit="GB"
          />
        </FormRow>
      </FormSection>

      {/* Usage */}
      <FormSection title="Usage">
        <FormRow label="Hours per Month" hint="730 = 24/7">
          <NumberInput
            value={hoursPerMonth}
            onChange={setHoursPerMonth}
            min={1}
            max={730}
            unit="hours"
          />
        </FormRow>
      </FormSection>
    </BaseCalculator>
  );
};

export default CloudSQLCalculator;
