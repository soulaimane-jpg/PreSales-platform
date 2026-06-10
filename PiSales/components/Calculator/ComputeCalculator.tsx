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

interface VMType {
  machine_type: string;
  machine_family: string;
  vcpus: number;
  memory_gb: number;
  price_per_hour: number;
  spot_price_per_hour?: number;
}

interface GPUType {
  gpu_type: string;
  gpu_memory?: string;
  price_per_hour: number;
}

interface DiskType {
  disk_type: string;
  price_per_gb_month: number;
}

interface ComputePricingData {
  vm_types: VMType[];
  gpu_types: GPUType[];
  disk_types: DiskType[];
  os_types: Array<{ os_type: string; os_version: string }>;
  custom_pricing: Array<{ machine_family: string; vcpu_price_per_hour: number; memory_price_per_gb_hour: number }>;
}

interface ComputeCalculatorProps {
  onCalculate?: (cost: number) => void;
}

const REGIONS = [
  { value: 'us-central1', label: 'Iowa (us-central1)' },
  { value: 'us-east1', label: 'South Carolina (us-east1)' },
  { value: 'us-west1', label: 'Oregon (us-west1)' },
  { value: 'europe-west1', label: 'Belgium (europe-west1)' },
  { value: 'europe-west2', label: 'London (europe-west2)' },
  { value: 'asia-east1', label: 'Taiwan (asia-east1)' },
  { value: 'asia-northeast1', label: 'Tokyo (asia-northeast1)' },
];

const MACHINE_FAMILIES = [
  { value: 'e2', label: 'E2 - Cost-optimized' },
  { value: 'n2', label: 'N2 - Balanced' },
  { value: 'n2d', label: 'N2D - AMD EPYC' },
  { value: 'c2', label: 'C2 - Compute-optimized' },
  { value: 'c3', label: 'C3 - Compute-optimized (latest)' },
  { value: 'm2', label: 'M2 - Memory-optimized' },
  { value: 'a2', label: 'A2 - Accelerator-optimized' },
];

const DISK_TYPES = [
  { value: 'pd-standard', label: 'Standard Persistent Disk' },
  { value: 'pd-balanced', label: 'Balanced Persistent Disk' },
  { value: 'pd-ssd', label: 'SSD Persistent Disk' },
  { value: 'pd-extreme', label: 'Extreme Persistent Disk' },
];

const OS_TYPES = [
  { value: 'linux', label: 'Free: Debian, Ubuntu, CentOS' },
  { value: 'windows', label: 'Windows Server' },
  { value: 'rhel', label: 'Red Hat Enterprise Linux' },
  { value: 'sles', label: 'SUSE Linux Enterprise' },
];

export const ComputeCalculator: React.FC<ComputeCalculatorProps> = ({ onCalculate }) => {
  // Configuration state
  const [region, setRegion] = useState('us-central1');
  const [machineFamily, setMachineFamily] = useState('e2');
  const [machineType, setMachineType] = useState('e2-medium');
  const [instanceCount, setInstanceCount] = useState(1);
  const [provisioningModel, setProvisioningModel] = useState<'on-demand' | 'spot'>('on-demand');
  const [committedUse, setCommittedUse] = useState<'none' | '1-year' | '3-year'>('none');
  const [bootDiskType, setBootDiskType] = useState('pd-balanced');
  const [bootDiskSize, setBootDiskSize] = useState(10);
  const [osType, setOsType] = useState('linux');
  const [gpuEnabled, setGpuEnabled] = useState(false);
  const [gpuType, setGpuType] = useState('NVIDIA_T4');
  const [gpuCount, setGpuCount] = useState(1);
  const [hoursPerMonth, setHoursPerMonth] = useState(730);

  // Fetch pricing data
  const { data: pricingData, loading: pricingLoading } = usePricingData<ComputePricingData>('compute', region);
  
  // Calculator hook
  const { result, isCalculating, calculate } = useCalculator('compute');

  // Get available machine types for selected family
  const availableMachineTypes = pricingData?.vm_types
    .filter(vm => vm.machine_family === machineFamily)
    .map(vm => ({ value: vm.machine_type, label: `${vm.machine_type} (${vm.vcpus} vCPU, ${vm.memory_gb} GB)` })) || [];

  // Get available GPU types
  const availableGPUs = pricingData?.gpu_types
    .map(gpu => ({ value: gpu.gpu_type, label: `${gpu.gpu_type} ${gpu.gpu_memory ? `(${gpu.gpu_memory})` : ''}` })) || [];

  // Calculate on config change
  const doCalculate = useCallback(async () => {
    const config = {
      machine_type: machineType,
      machine_family: machineFamily,
      region,
      instance_count: instanceCount,
      provisioning_model: provisioningModel,
      committed_use: committedUse,
      boot_disk_type: bootDiskType,
      boot_disk_size_gb: bootDiskSize,
      os_type: osType,
      gpu_enabled: gpuEnabled,
      gpu_type: gpuEnabled ? gpuType : undefined,
      gpu_count: gpuEnabled ? gpuCount : undefined,
      hours_per_month: hoursPerMonth
    };

    const result = await calculate(config);
    if (result.success && onCalculate) {
      onCalculate(result.monthly_cost);
    }
  }, [
    machineType, machineFamily, region, instanceCount, provisioningModel,
    committedUse, bootDiskType, bootDiskSize, osType, gpuEnabled, gpuType,
    gpuCount, hoursPerMonth, calculate, onCalculate
  ]);

  // Auto-calculate on changes
  useEffect(() => {
    const timer = setTimeout(() => {
      doCalculate();
    }, 500);
    return () => clearTimeout(timer);
  }, [doCalculate]);

  // Update machine type when family changes
  useEffect(() => {
    if (availableMachineTypes.length > 0 && !availableMachineTypes.find(mt => mt.value === machineType)) {
      const firstType = availableMachineTypes[0];
      if (firstType) {
        setMachineType(firstType.value);
      }
    }
  }, [machineFamily, availableMachineTypes, machineType]);

  return (
    <BaseCalculator
      title="Compute Engine"
      service="compute"
      result={result}
      isLoading={isCalculating || pricingLoading}
    >
      {/* Region Selection */}
      <FormSection title="Location">
        <FormRow label="Region">
          <SelectInput
            value={region}
            onChange={setRegion}
            options={REGIONS}
          />
        </FormRow>
      </FormSection>

      {/* Machine Configuration */}
      <FormSection title="Machine Configuration">
        <FormRow label="Machine Family">
          <SelectInput
            value={machineFamily}
            onChange={setMachineFamily}
            options={MACHINE_FAMILIES}
          />
        </FormRow>
        <FormRow label="Machine Type">
          <SelectInput
            value={machineType}
            onChange={setMachineType}
            options={availableMachineTypes.length > 0 ? availableMachineTypes : [
              { value: 'e2-micro', label: 'e2-micro (2 vCPU, 1 GB)' },
              { value: 'e2-small', label: 'e2-small (2 vCPU, 2 GB)' },
              { value: 'e2-medium', label: 'e2-medium (2 vCPU, 4 GB)' },
              { value: 'e2-standard-2', label: 'e2-standard-2 (2 vCPU, 8 GB)' },
              { value: 'e2-standard-4', label: 'e2-standard-4 (4 vCPU, 16 GB)' },
              { value: 'e2-standard-8', label: 'e2-standard-8 (8 vCPU, 32 GB)' },
            ]}
          />
        </FormRow>
        <FormRow label="Number of Instances">
          <NumberInput
            value={instanceCount}
            onChange={setInstanceCount}
            min={1}
            max={1000}
          />
        </FormRow>
      </FormSection>

      {/* Provisioning Model */}
      <FormSection title="Provisioning Model">
        <FormRow label="Pricing Model">
          <SelectInput
            value={provisioningModel}
            onChange={(v) => setProvisioningModel(v as 'on-demand' | 'spot')}
            options={[
              { value: 'on-demand', label: 'On-Demand (Regular)' },
              { value: 'spot', label: 'Spot (Up to 91% discount)' },
            ]}
          />
        </FormRow>
        {provisioningModel === 'on-demand' && (
          <FormRow label="Committed Use Discount">
            <SelectInput
              value={committedUse}
              onChange={(v) => setCommittedUse(v as 'none' | '1-year' | '3-year')}
              options={[
                { value: 'none', label: 'None (Pay as you go)' },
                { value: '1-year', label: '1 Year Commitment (~37% discount)' },
                { value: '3-year', label: '3 Year Commitment (~55% discount)' },
              ]}
            />
          </FormRow>
        )}
      </FormSection>

      {/* Boot Disk */}
      <FormSection title="Boot Disk">
        <FormRow label="Disk Type">
          <SelectInput
            value={bootDiskType}
            onChange={setBootDiskType}
            options={DISK_TYPES}
          />
        </FormRow>
        <FormRow label="Disk Size">
          <NumberInput
            value={bootDiskSize}
            onChange={setBootDiskSize}
            min={10}
            max={65536}
            unit="GB"
          />
        </FormRow>
      </FormSection>

      {/* Operating System */}
      <FormSection title="Operating System">
        <FormRow label="OS Type">
          <SelectInput
            value={osType}
            onChange={setOsType}
            options={OS_TYPES}
          />
        </FormRow>
      </FormSection>

      {/* GPU Configuration */}
      <FormSection title="GPU (Optional)">
        <FormRow label="Add GPUs">
          <ToggleInput
            value={gpuEnabled}
            onChange={setGpuEnabled}
            label="Enable GPU acceleration"
          />
        </FormRow>
        {gpuEnabled && (
          <>
            <FormRow label="GPU Type">
              <SelectInput
                value={gpuType}
                onChange={setGpuType}
                options={availableGPUs.length > 0 ? availableGPUs : [
                  { value: 'NVIDIA_T4', label: 'NVIDIA T4 (16 GB)' },
                  { value: 'NVIDIA_L4', label: 'NVIDIA L4 (24 GB)' },
                  { value: 'NVIDIA_A100', label: 'NVIDIA A100 (40 GB)' },
                  { value: 'NVIDIA_A100_80GB', label: 'NVIDIA A100 (80 GB)' },
                  { value: 'NVIDIA_H100', label: 'NVIDIA H100 (80 GB)' },
                ]}
              />
            </FormRow>
            <FormRow label="GPU Count">
              <NumberInput
                value={gpuCount}
                onChange={setGpuCount}
                min={1}
                max={8}
              />
            </FormRow>
          </>
        )}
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

export default ComputeCalculator;
