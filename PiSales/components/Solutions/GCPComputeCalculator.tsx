"use client";

import React, { useState } from 'react';

interface GCPComputeConfig {
  name: string;
  region: string;
  zone: string;
  machineFamily: 'general' | 'compute' | 'memory' | 'storage' | 'gpu';
  series: string;
  configurationType: 'preset' | 'custom';
  machineType: string;
  cpuPlatform: string;
  vCPUsRatio: string;
  visibleCores: number;
  limitCPUFreq: boolean;
  bootDiskType: string;
  bootDiskSize: number;
  snapshotSchedule: string;
  licenseType: string;
  image: string;
  osType: string;
  gpuEnabled: boolean;
  gpuType: string;
  gpuCount: number;
}

interface MachineSeries {
  name: string;
  description: string;
  vCPUs: string;
  memory: string;
  cpuPlatform: string;
}

interface PresetMachine {
  name: string;
  vCPUs: number;
  memory: string;
  price: number;
}

const GCPComputeCalculator: React.FC<{ onCalculate: (cost: number) => void }> = ({ onCalculate }) => {
  const [gcpConfig, setGcpConfig] = useState<GCPComputeConfig>({
    name: 'instance-1',
    region: 'us-central1',
    zone: 'us-central1-a',
    machineFamily: 'general',
    series: 'N4',
    configurationType: 'preset',
    machineType: 'n4-standard-2',
    cpuPlatform: 'Automatic',
    vCPUsRatio: '1:1',
    visibleCores: 2,
    limitCPUFreq: false,
    bootDiskType: 'pd-balanced',
    bootDiskSize: 10,
    snapshotSchedule: 'None',
    licenseType: 'Free',
    image: 'Debian GNU/Linux 12 (bookworm)',
    osType: 'linux',
    gpuEnabled: false,
    gpuType: 'NVIDIA_H200_141GB',
    gpuCount: 1,
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Operating System / Image Options
  const operatingSystems = {
    linux: [
      { name: 'Debian GNU/Linux 12 (bookworm)', price: 0, category: 'Free' },
      { name: 'Debian GNU/Linux 11 (bullseye)', price: 0, category: 'Free' },
      { name: 'Ubuntu 24.04 LTS', price: 0, category: 'Free' },
      { name: 'Ubuntu 22.04 LTS', price: 0, category: 'Free' },
      { name: 'Ubuntu 20.04 LTS', price: 0, category: 'Free' },
      { name: 'Ubuntu Pro 24.04 LTS', pricePerCore: 0.0025, category: 'Premium' },
      { name: 'Ubuntu Pro 22.04 LTS', pricePerCore: 0.0025, category: 'Premium' },
      { name: 'Ubuntu Pro 20.04 LTS', pricePerCore: 0.0025, category: 'Premium' },
      { name: 'CentOS Stream 9', price: 0, category: 'Free' },
      { name: 'CentOS Stream 8', price: 0, category: 'Free' },
      { name: 'Rocky Linux 9', price: 0, category: 'Free' },
      { name: 'Rocky Linux 8', price: 0, category: 'Free' },
      { name: 'Red Hat Enterprise Linux 9', pricePerCore: 0.0144, pricePerCore9to127: 0.0108, pricePerCore128plus: 0.0096, category: 'Premium' },
      { name: 'Red Hat Enterprise Linux 8', pricePerCore: 0.0144, pricePerCore9to127: 0.0108, pricePerCore128plus: 0.0096, category: 'Premium' },
      { name: 'Red Hat Enterprise Linux 7 (ELS)', pricePerCore: 0.0084, pricePerCore9to127: 0.0060, pricePerCore128plus: 0.0050, category: 'Premium' },
      { name: 'RHEL for SAP with HA and Update Services', pricePerCore: 0.0225, pricePerCore9to127: 0.01625, pricePerCore128plus: 0.01500, category: 'Premium' },
      { name: 'SUSE Linux Enterprise Server 15', pricePerCore: 0.02, priceFor5plus: 0.11, category: 'Premium' },
      { name: 'SUSE Linux Enterprise Server 12', pricePerCore: 0.02, priceFor5plus: 0.11, category: 'Premium' },
      { name: 'SLES for SAP 15', pricePerCore: 0.17, priceFor5plus: 0.37, category: 'Premium' },
      { name: 'SLES for SAP 12', pricePerCore: 0.17, priceFor5plus: 0.37, category: 'Premium' },
      { name: 'Fedora CoreOS', price: 0, category: 'Free' },
      { name: 'Container-Optimized OS', price: 0, category: 'Free' },
    ],
    windows: [
      { name: 'Windows Server 2022 Datacenter', pricePerCore: 0.04, category: 'Premium' },
      { name: 'Windows Server 2019 Datacenter', pricePerCore: 0.04, category: 'Premium' },
      { name: 'Windows Server 2016 Datacenter', pricePerCore: 0.04, category: 'Premium' },
      { name: 'Windows Server 2022 Datacenter (Server Core)', pricePerCore: 0.04, category: 'Premium' },
      { name: 'Windows Server 2019 Datacenter (Server Core)', pricePerCore: 0.04, category: 'Premium' },
      { name: 'SQL Server 2022 Standard on Windows Server 2022', pricePerCore: 0.399, category: 'Premium' },
      { name: 'SQL Server 2022 Enterprise on Windows Server 2022', pricePerCore: 1.595, category: 'Premium' },
      { name: 'SQL Server 2022 Web on Windows Server 2022', pricePerCore: 0.011, category: 'Premium' },
      { name: 'SQL Server 2019 Standard on Windows Server 2019', pricePerCore: 0.399, category: 'Premium' },
      { name: 'SQL Server 2019 Enterprise on Windows Server 2019', pricePerCore: 1.595, category: 'Premium' },
      { name: 'SQL Server 2017 Standard on Windows Server 2016', pricePerCore: 0.399, category: 'Premium' },
      { name: 'SQL Server 2017 Enterprise on Windows Server 2016', pricePerCore: 1.595, category: 'Premium' },
    ],
  };

  // GPU Types and Pricing
  const gpuTypes = [
    { name: 'NVIDIA H200 141GB', value: 'NVIDIA_H200_141GB', pricePerHour: 10.22, memory: '141 GB HBM3e', availability: 'Limited regions' },
    { name: 'NVIDIA H100 80GB', value: 'NVIDIA_H100_80GB', pricePerHour: 8.14, memory: '80 GB HBM3', availability: 'Most regions' },
    { name: 'NVIDIA H100 Mega 80GB', value: 'NVIDIA_H100_MEGA_80GB', pricePerHour: 8.14, memory: '80 GB HBM3', availability: 'Limited regions' },
    { name: 'NVIDIA A100 80GB', value: 'NVIDIA_A100_80GB', pricePerHour: 3.67, memory: '80 GB HBM2e', availability: 'Most regions' },
    { name: 'NVIDIA A100 40GB', value: 'NVIDIA_A100_40GB', pricePerHour: 2.48, memory: '40 GB HBM2', availability: 'Most regions' },
    { name: 'NVIDIA L4', value: 'NVIDIA_L4', pricePerHour: 0.91, memory: '24 GB GDDR6', availability: 'Most regions' },
    { name: 'NVIDIA T4', value: 'NVIDIA_T4', pricePerHour: 0.35, memory: '16 GB GDDR6', availability: 'All regions' },
    { name: 'NVIDIA V100', value: 'NVIDIA_V100', pricePerHour: 2.48, memory: '16 GB HBM2', availability: 'All regions' },
    { name: 'NVIDIA P100', value: 'NVIDIA_P100', pricePerHour: 1.46, memory: '16 GB HBM2', availability: 'All regions' },
    { name: 'NVIDIA P4', value: 'NVIDIA_P4', pricePerHour: 0.60, memory: '8 GB GDDR5', availability: 'All regions' },
  ];

  // Machine Series Data
  const machineSeries: Record<string, Record<string, MachineSeries>> = {
    general: {
      'C4': {
        name: 'C4',
        description: 'Ultra high performance for compute-intensive workloads',
        vCPUs: '2-192',
        memory: '4-384 GB',
        cpuPlatform: '5th Gen Intel Xeon (Emerald Rapids)',
      },
      'C4A': {
        name: 'C4A',
        description: 'High performance for compute-intensive workloads',
        vCPUs: '2-192',
        memory: '4-384 GB',
        cpuPlatform: '4th Gen AMD EPYC (Genoa)',
      },
      'C4D': {
        name: 'C4D',
        description: 'High performance with local SSD',
        vCPUs: '2-192',
        memory: '4-384 GB',
        cpuPlatform: '4th Gen AMD EPYC (Genoa)',
      },
      'N4': {
        name: 'N4',
        description: 'Best price-performance for general workloads',
        vCPUs: '2-80',
        memory: '4-320 GB',
        cpuPlatform: '5th Gen Intel Xeon (Emerald Rapids)',
      },
      'C3': {
        name: 'C3',
        description: 'High performance for compute-intensive workloads',
        vCPUs: '2-176',
        memory: '4-352 GB',
        cpuPlatform: '4th Gen Intel Xeon (Sapphire Rapids)',
      },
      'C3D': {
        name: 'C3D',
        description: 'High performance with local SSD',
        vCPUs: '2-360',
        memory: '4-1440 GB',
        cpuPlatform: '4th Gen AMD EPYC (Genoa)',
      },
      'E2': {
        name: 'E2',
        description: 'Cost-optimized for day-to-day computing',
        vCPUs: '2-32',
        memory: '0.5-128 GB',
        cpuPlatform: 'Intel or AMD',
      },
      'N2': {
        name: 'N2',
        description: 'Balanced price/performance for general workloads',
        vCPUs: '2-128',
        memory: '4-512 GB',
        cpuPlatform: '3rd Gen Intel Xeon (Ice Lake)',
      },
      'N2D': {
        name: 'N2D',
        description: 'Balanced price/performance with AMD',
        vCPUs: '2-224',
        memory: '4-896 GB',
        cpuPlatform: '2nd Gen AMD EPYC (Rome)',
      },
      'T2A': {
        name: 'T2A',
        description: 'Scale-out workloads on Arm',
        vCPUs: '1-48',
        memory: '4-192 GB',
        cpuPlatform: 'Ampere Altra',
      },
      'T2D': {
        name: 'T2D',
        description: 'Scale-out workloads with AMD',
        vCPUs: '1-60',
        memory: '4-240 GB',
        cpuPlatform: '3rd Gen AMD EPYC (Milan)',
      },
      'N1': {
        name: 'N1',
        description: 'Prior generation general-purpose',
        vCPUs: '1-96',
        memory: '0.9-624 GB',
        cpuPlatform: 'Intel Xeon (various)',
      },
    },
    compute: {
      'H4D': {
        name: 'H4D',
        description: 'Highest performance per core',
        vCPUs: '2-176',
        memory: '4-352 GB',
        cpuPlatform: '4th Gen Intel Xeon (Sapphire Rapids)',
      },
      'H3': {
        name: 'H3',
        description: 'High performance computing',
        vCPUs: '88',
        memory: '352 GB',
        cpuPlatform: '4th Gen Intel Xeon (Sapphire Rapids)',
      },
      'C2': {
        name: 'C2',
        description: 'Ultra high performance for compute-intensive',
        vCPUs: '4-60',
        memory: '16-240 GB',
        cpuPlatform: '3rd Gen Intel Xeon (Cascade Lake)',
      },
      'C2D': {
        name: 'C2D',
        description: 'Ultra high performance with AMD',
        vCPUs: '2-112',
        memory: '4-448 GB',
        cpuPlatform: '3rd Gen AMD EPYC (Milan)',
      },
    },
    memory: {
      'M4': {
        name: 'M4',
        description: 'Ultra high memory for in-memory databases',
        vCPUs: '32-416',
        memory: '512-5888 GB',
        cpuPlatform: '5th Gen Intel Xeon (Emerald Rapids)',
      },
      'X4': {
        name: 'X4',
        description: 'Mega-memory for SAP HANA and in-memory databases',
        vCPUs: '2-448',
        memory: '16-12288 GB',
        cpuPlatform: '4th Gen Intel Xeon (Sapphire Rapids)',
      },
      'M3': {
        name: 'M3',
        description: 'Ultra high memory for in-memory databases',
        vCPUs: '32-128',
        memory: '512-1952 GB',
        cpuPlatform: '4th Gen Intel Xeon (Sapphire Rapids)',
      },
      'M2': {
        name: 'M2',
        description: 'Ultra high memory for in-memory databases',
        vCPUs: '2-416',
        memory: '16-11776 GB',
        cpuPlatform: '3rd Gen Intel Xeon (Cascade Lake)',
      },
      'M1': {
        name: 'M1',
        description: 'Ultra high memory for SAP HANA',
        vCPUs: '40-160',
        memory: '961-3844 GB',
        cpuPlatform: '1st Gen Intel Xeon (Skylake)',
      },
    },
    storage: {
      'Z3': {
        name: 'Z3',
        description: 'Highest performance with local SSD',
        vCPUs: '2-176',
        memory: '4-1408 GB',
        cpuPlatform: '4th Gen Intel Xeon (Sapphire Rapids)',
      },
    },
    gpu: {},
  };

  // Preset Machines Data
  const presetMachines: Record<string, Record<string, PresetMachine[]>> = {
    'N4': {
      'Shared-core': [
        { name: 'n4-highcpu-2', vCPUs: 2, memory: '2 GB', price: 24.82 },
        { name: 'n4-highcpu-4', vCPUs: 4, memory: '4 GB', price: 49.64 },
      ],
      'Standard': [
        { name: 'n4-standard-2', vCPUs: 2, memory: '8 GB', price: 71.30 },
        { name: 'n4-standard-4', vCPUs: 4, memory: '16 GB', price: 142.60 },
        { name: 'n4-standard-8', vCPUs: 8, memory: '32 GB', price: 285.20 },
        { name: 'n4-standard-16', vCPUs: 16, memory: '64 GB', price: 570.40 },
        { name: 'n4-standard-32', vCPUs: 32, memory: '128 GB', price: 1140.80 },
        { name: 'n4-standard-48', vCPUs: 48, memory: '192 GB', price: 1711.20 },
        { name: 'n4-standard-64', vCPUs: 64, memory: '256 GB', price: 2281.60 },
        { name: 'n4-standard-80', vCPUs: 80, memory: '320 GB', price: 2852.00 },
      ],
      'High memory': [
        { name: 'n4-highmem-2', vCPUs: 2, memory: '16 GB', price: 95.76 },
        { name: 'n4-highmem-4', vCPUs: 4, memory: '32 GB', price: 191.52 },
        { name: 'n4-highmem-8', vCPUs: 8, memory: '64 GB', price: 383.04 },
        { name: 'n4-highmem-16', vCPUs: 16, memory: '128 GB', price: 766.08 },
        { name: 'n4-highmem-32', vCPUs: 32, memory: '256 GB', price: 1532.16 },
        { name: 'n4-highmem-48', vCPUs: 48, memory: '384 GB', price: 2298.24 },
        { name: 'n4-highmem-64', vCPUs: 64, memory: '512 GB', price: 3064.32 },
        { name: 'n4-highmem-80', vCPUs: 80, memory: '640 GB', price: 3830.40 },
      ],
      'High CPU': [
        { name: 'n4-highcpu-2', vCPUs: 2, memory: '2 GB', price: 46.84 },
        { name: 'n4-highcpu-4', vCPUs: 4, memory: '4 GB', price: 93.68 },
        { name: 'n4-highcpu-8', vCPUs: 8, memory: '8 GB', price: 187.36 },
        { name: 'n4-highcpu-16', vCPUs: 16, memory: '16 GB', price: 374.72 },
        { name: 'n4-highcpu-32', vCPUs: 32, memory: '32 GB', price: 749.44 },
        { name: 'n4-highcpu-48', vCPUs: 48, memory: '48 GB', price: 1124.16 },
        { name: 'n4-highcpu-64', vCPUs: 64, memory: '64 GB', price: 1498.88 },
        { name: 'n4-highcpu-80', vCPUs: 80, memory: '80 GB', price: 1873.60 },
      ],
    },
    'C4': {
      'Standard': [
        { name: 'c4-standard-2', vCPUs: 2, memory: '8 GB', price: 82.12 },
        { name: 'c4-standard-4', vCPUs: 4, memory: '16 GB', price: 164.24 },
        { name: 'c4-standard-8', vCPUs: 8, memory: '32 GB', price: 328.48 },
        { name: 'c4-standard-16', vCPUs: 16, memory: '64 GB', price: 656.96 },
        { name: 'c4-standard-32', vCPUs: 32, memory: '128 GB', price: 1313.92 },
        { name: 'c4-standard-48', vCPUs: 48, memory: '192 GB', price: 1970.88 },
        { name: 'c4-standard-96', vCPUs: 96, memory: '384 GB', price: 3941.76 },
        { name: 'c4-standard-192', vCPUs: 192, memory: '768 GB', price: 7883.52 },
      ],
      'High memory': [
        { name: 'c4-highmem-2', vCPUs: 2, memory: '16 GB', price: 110.28 },
        { name: 'c4-highmem-4', vCPUs: 4, memory: '32 GB', price: 220.56 },
        { name: 'c4-highmem-8', vCPUs: 8, memory: '64 GB', price: 441.12 },
        { name: 'c4-highmem-16', vCPUs: 16, memory: '128 GB', price: 882.24 },
        { name: 'c4-highmem-32', vCPUs: 32, memory: '256 GB', price: 1764.48 },
        { name: 'c4-highmem-48', vCPUs: 48, memory: '384 GB', price: 2646.72 },
        { name: 'c4-highmem-96', vCPUs: 96, memory: '768 GB', price: 5293.44 },
        { name: 'c4-highmem-192', vCPUs: 192, memory: '1536 GB', price: 10586.88 },
      ],
      'High CPU': [
        { name: 'c4-highcpu-2', vCPUs: 2, memory: '2 GB', price: 53.96 },
        { name: 'c4-highcpu-4', vCPUs: 4, memory: '4 GB', price: 107.92 },
        { name: 'c4-highcpu-8', vCPUs: 8, memory: '8 GB', price: 215.84 },
        { name: 'c4-highcpu-16', vCPUs: 16, memory: '16 GB', price: 431.68 },
        { name: 'c4-highcpu-32', vCPUs: 32, memory: '32 GB', price: 863.36 },
        { name: 'c4-highcpu-48', vCPUs: 48, memory: '48 GB', price: 1295.04 },
        { name: 'c4-highcpu-96', vCPUs: 96, memory: '96 GB', price: 2590.08 },
        { name: 'c4-highcpu-192', vCPUs: 192, memory: '192 GB', price: 5180.16 },
      ],
    },
    'E2': {
      'Shared-core': [
        { name: 'e2-micro', vCPUs: 0.25, memory: '1 GB', price: 6.11 },
        { name: 'e2-small', vCPUs: 0.5, memory: '2 GB', price: 12.23 },
        { name: 'e2-medium', vCPUs: 1, memory: '4 GB', price: 24.45 },
      ],
      'Standard': [
        { name: 'e2-standard-2', vCPUs: 2, memory: '8 GB', price: 48.91 },
        { name: 'e2-standard-4', vCPUs: 4, memory: '16 GB', price: 97.82 },
        { name: 'e2-standard-8', vCPUs: 8, memory: '32 GB', price: 195.64 },
        { name: 'e2-standard-16', vCPUs: 16, memory: '64 GB', price: 391.28 },
        { name: 'e2-standard-32', vCPUs: 32, memory: '128 GB', price: 782.56 },
      ],
      'High memory': [
        { name: 'e2-highmem-2', vCPUs: 2, memory: '16 GB', price: 65.66 },
        { name: 'e2-highmem-4', vCPUs: 4, memory: '32 GB', price: 131.32 },
        { name: 'e2-highmem-8', vCPUs: 8, memory: '64 GB', price: 262.64 },
        { name: 'e2-highmem-16', vCPUs: 16, memory: '128 GB', price: 525.28 },
      ],
      'High CPU': [
        { name: 'e2-highcpu-2', vCPUs: 2, memory: '2 GB', price: 32.16 },
        { name: 'e2-highcpu-4', vCPUs: 4, memory: '4 GB', price: 64.32 },
        { name: 'e2-highcpu-8', vCPUs: 8, memory: '8 GB', price: 128.64 },
        { name: 'e2-highcpu-16', vCPUs: 16, memory: '16 GB', price: 257.28 },
        { name: 'e2-highcpu-32', vCPUs: 32, memory: '32 GB', price: 514.56 },
      ],
    },
  };

  const handleCalculate = () => {
    const selectedMachine = presetMachines[gcpConfig.series]?.[selectedCategory]?.find(
      m => m.name === gcpConfig.machineType
    );
    const cost = selectedMachine?.price || 25.46;
    onCalculate(cost);
  };

  const filteredMachines = () => {
    const seriesMachines = presetMachines[gcpConfig.series];
    if (!seriesMachines) return [];

    let machines: PresetMachine[] = [];
    
    if (selectedCategory === 'all') {
      Object.values(seriesMachines).forEach(categoryMachines => {
        machines = [...machines, ...categoryMachines];
      });
    } else {
      machines = seriesMachines[selectedCategory] || [];
    }

    if (searchTerm) {
      machines = machines.filter(m => 
        m.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    return machines;
  };

  const machineFamilies = [
    { id: 'general', label: 'General purpose', icon: '⚡' },
    { id: 'compute', label: 'Compute optimized', icon: '🚀' },
    { id: 'memory', label: 'Memory optimized', icon: '💾' },
    { id: 'storage', label: 'Storage optimized', icon: '💿' },
    { id: 'gpu', label: 'GPUs', icon: '🎮' },
  ];

  const currentSeries = machineSeries[gcpConfig.machineFamily] || {};
  const seriesKeys = Object.keys(currentSeries);

  return (
    <div className="space-y-6">
      {/* Machine Configuration Card */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="p-6 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-xl font-bold text-gray-900 dark:text-white">Machine Configuration</h3>
        </div>

        <div className="p-6 space-y-6">
          {/* Basic Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Instance Name
              </label>
              <input
                type="text"
                value={gcpConfig.name}
                onChange={(e) => setGcpConfig({ ...gcpConfig, name: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent dark:bg-gray-700 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Region
              </label>
              <select
                value={gcpConfig.region}
                onChange={(e) => setGcpConfig({ ...gcpConfig, region: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent dark:bg-gray-700 dark:text-white"
              >
                <optgroup label="Americas">
                  <option value="northamerica-northeast1">northamerica-northeast1 (Montréal)</option>
                  <option value="northamerica-northeast2">northamerica-northeast2 (Toronto)</option>
                  <option value="northamerica-south1">northamerica-south1 (Mexico)</option>
                  <option value="southamerica-east1">southamerica-east1 (São Paulo)</option>
                  <option value="southamerica-west1">southamerica-west1 (Santiago)</option>
                  <option value="us-central1">us-central1 (Iowa)</option>
                  <option value="us-east1">us-east1 (South Carolina)</option>
                  <option value="us-east4">us-east4 (Northern Virginia)</option>
                  <option value="us-east5">us-east5 (Columbus)</option>
                  <option value="us-south1">us-south1 (Dallas)</option>
                  <option value="us-west1">us-west1 (Oregon)</option>
                  <option value="us-west2">us-west2 (Los Angeles)</option>
                  <option value="us-west3">us-west3 (Salt Lake City)</option>
                  <option value="us-west4">us-west4 (Las Vegas)</option>
                </optgroup>
                <optgroup label="Europe">
                  <option value="europe-central2">europe-central2 (Warsaw)</option>
                  <option value="europe-north1">europe-north1 (Finland)</option>
                  <option value="europe-southwest1">europe-southwest1 (Madrid)</option>
                  <option value="europe-west1">europe-west1 (Belgium)</option>
                  <option value="europe-west2">europe-west2 (London)</option>
                  <option value="europe-west3">europe-west3 (Frankfurt)</option>
                  <option value="europe-west4">europe-west4 (Netherlands)</option>
                  <option value="europe-west6">europe-west6 (Zurich)</option>
                  <option value="europe-west8">europe-west8 (Milan)</option>
                  <option value="europe-west9">europe-west9 (Paris)</option>
                  <option value="europe-west10">europe-west10 (Berlin)</option>
                  <option value="europe-west12">europe-west12 (Turin)</option>
                  <option value="northeurope-west1">northeurope-west1 (Stockholm)</option>
                </optgroup>
                <optgroup label="Middle East">
                  <option value="me-central1">me-central1 (Doha)</option>
                  <option value="me-central2">me-central2 (Dammam)</option>
                  <option value="me-west1">me-west1 (Tel Aviv)</option>
                </optgroup>
                <optgroup label="Asia Pacific">
                  <option value="asia-east1">asia-east1 (Taiwan)</option>
                  <option value="asia-east2">asia-east2 (Hong Kong)</option>
                  <option value="asia-northeast1">asia-northeast1 (Tokyo)</option>
                  <option value="asia-northeast2">asia-northeast2 (Osaka)</option>
                  <option value="asia-northeast3">asia-northeast3 (Seoul)</option>
                  <option value="asia-south1">asia-south1 (Mumbai)</option>
                  <option value="asia-south2">asia-south2 (Delhi)</option>
                  <option value="asia-southeast1">asia-southeast1 (Singapore)</option>
                  <option value="asia-southeast2">asia-southeast2 (Jakarta)</option>
                  <option value="australia-southeast1">australia-southeast1 (Sydney)</option>
                  <option value="australia-southeast2">australia-southeast2 (Melbourne)</option>
                </optgroup>
                <optgroup label="Others">
                  <option value="africa-south1">africa-south1 (Johannesburg)</option>
                </optgroup>
              </select>
            </div>
          </div>

          {/* Machine Family Pills */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
              Machine Family
            </label>
            <div className="flex flex-wrap gap-2">
              {machineFamilies.map((family) => (
                <button
                  key={family.id}
                  onClick={() => setGcpConfig({ ...gcpConfig, machineFamily: family.id as any, series: Object.keys(machineSeries[family.id as keyof typeof machineSeries] || {})[0] || '' })}
                  className={`px-4 py-2 rounded-lg font-medium transition-all ${
                    gcpConfig.machineFamily === family.id
                      ? 'bg-[#1e2a4a] text-white'
                      : 'bg-[#f8f9fa] text-[#6b7a99] hover:bg-[#e5e7eb]'
                  }`}
                >
                  <span className="mr-2">{family.icon}</span>
                  {family.label}
                </button>
              ))}
            </div>
          </div>

          {/* Machine Series Cards */}
          {seriesKeys.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                Machine Series
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {seriesKeys.map((seriesKey) => {
                  const series = currentSeries[seriesKey];
                  if (!series) return null;
                  return (
                    <button
                      key={seriesKey}
                      onClick={() => setGcpConfig({ ...gcpConfig, series: seriesKey })}
                      className={`p-4 rounded-xl border-2 text-left transition-all ${
                        gcpConfig.series === seriesKey
                          ? 'border-[#1e2a4a] bg-[#f8f9fa]'
                          : 'border-[#e5e7eb] hover:border-[#1e2a4a]/30 bg-white'
                      }`}
                    >
                      <div className="font-bold text-lg text-[#1e2a4a] mb-1">
                        {series.name}
                      </div>
                      <div className="text-sm text-[#6b7a99] mb-2">
                        {series.description}
                      </div>
                      <div className="text-xs text-[#6b7a99] space-y-1">
                        <div>vCPUs: {series.vCPUs}</div>
                        <div>Memory: {series.memory}</div>
                        <div className="truncate">CPU: {series.cpuPlatform}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Configuration Type Toggle */}
          {presetMachines[gcpConfig.series] && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                Configuration Type
              </label>
              <div className="inline-flex rounded-lg border border-gray-300 dark:border-gray-600 p-1 bg-gray-50 dark:bg-gray-700">
                <button
                  onClick={() => setGcpConfig({ ...gcpConfig, configurationType: 'preset' })}
                  className={`px-6 py-2 rounded-md font-medium transition-all ${
                    gcpConfig.configurationType === 'preset'
                      ? 'bg-white text-[#1e2a4a] shadow-sm'
                      : 'text-[#6b7a99]'
                  }`}
                >
                  Preset
                </button>
                <button
                  onClick={() => setGcpConfig({ ...gcpConfig, configurationType: 'custom' })}
                  className={`px-6 py-2 rounded-md font-medium transition-all ${
                    gcpConfig.configurationType === 'custom'
                      ? 'bg-white text-[#1e2a4a] shadow-sm'
                      : 'text-[#6b7a99]'
                  }`}
                >
                  Custom
                </button>
              </div>
            </div>
          )}

          {/* Machine Type Selection */}
          {gcpConfig.configurationType === 'preset' && presetMachines[gcpConfig.series] && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                Machine Type
              </label>
              
              {/* Search and Filter */}
              <div className="mb-4 space-y-3">
                <input
                  type="text"
                  placeholder="Search machine types..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent dark:bg-gray-700 dark:text-white"
                />
                
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setSelectedCategory('all')}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                      selectedCategory === 'all'
                        ? 'bg-[#1e2a4a] text-white'
                        : 'bg-[#f8f9fa] text-[#6b7a99] hover:bg-[#e5e7eb]'
                    }`}
                  >
                    All
                  </button>
                  {Object.keys(presetMachines[gcpConfig.series] || {}).map((category) => (
                    <button
                      key={category}
                      onClick={() => setSelectedCategory(category)}
                      className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                        selectedCategory === category
                          ? 'bg-[#1e2a4a] text-white'
                          : 'bg-[#f8f9fa] text-[#6b7a99] hover:bg-[#e5e7eb]'
                      }`}
                    >
                      {category}
                    </button>
                  ))}
                </div>
              </div>

              {/* Machine List */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto">
                {filteredMachines().map((machine, index) => (
                  <button
                    key={`${machine.name}-${machine.price}-${index}`}
                    onClick={() => setGcpConfig({ ...gcpConfig, machineType: machine.name })}
                    className={`p-4 rounded-lg border-2 text-left transition-all ${
                      gcpConfig.machineType === machine.name
                        ? 'border-[#1e2a4a] bg-[#f8f9fa]'
                        : 'border-[#e5e7eb] hover:border-[#1e2a4a]/30 bg-white'
                    }`}
                  >
                    <div className="font-semibold text-[#1e2a4a] mb-1">
                      {machine.name}
                    </div>
                    <div className="text-sm text-[#6b7a99]">
                      {machine.vCPUs} vCPUs • {machine.memory}
                    </div>
                    <div className="text-sm font-medium text-[#1e2a4a] mt-2">
                      ${machine.price.toFixed(2)}/month
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Custom Configuration */}
          {gcpConfig.configurationType === 'custom' && (
            <div className="space-y-4 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Custom machine configuration coming soon. This will allow you to specify exact vCPU and memory requirements.
              </p>
            </div>
          )}

          {/* Boot Disk */}
          <div className="pt-6 border-t border-gray-200 dark:border-gray-700">
            <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Boot Disk</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Disk Type
                </label>
                <select
                  value={gcpConfig.bootDiskType}
                  onChange={(e) => setGcpConfig({ ...gcpConfig, bootDiskType: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent dark:bg-gray-700 dark:text-white"
                >
                  <option value="pd-standard">Standard persistent disk</option>
                  <option value="pd-balanced">Balanced persistent disk</option>
                  <option value="pd-ssd">SSD persistent disk</option>
                  <option value="pd-extreme">Extreme persistent disk</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Size (GB)
                </label>
                <input
                  type="number"
                  value={gcpConfig.bootDiskSize}
                  onChange={(e) => setGcpConfig({ ...gcpConfig, bootDiskSize: Number.parseInt(e.target.value) })}
                  min="10"
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent dark:bg-gray-700 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Operating System / Image */}
          <div className="pt-6 border-t border-gray-200 dark:border-gray-700">
            <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Operating System / Image</h4>
            
            {/* OS Type Selector */}
            <div className="mb-4">
              <div className="inline-flex rounded-lg border border-gray-300 dark:border-gray-600 p-1 bg-gray-50 dark:bg-gray-700">
                <button
                  onClick={() => setGcpConfig({ ...gcpConfig, osType: 'linux' })}
                  className={`px-6 py-2 rounded-md font-medium transition-all ${
                    gcpConfig.osType === 'linux'
                      ? 'bg-white dark:bg-gray-800 text-purple-600 shadow-sm'
                      : 'text-gray-600 dark:text-gray-400'
                  }`}
                >
                  🐧 Linux
                </button>
                <button
                  onClick={() => setGcpConfig({ ...gcpConfig, osType: 'windows' })}
                  className={`px-6 py-2 rounded-md font-medium transition-all ${
                    gcpConfig.osType === 'windows'
                      ? 'bg-white dark:bg-gray-800 text-purple-600 shadow-sm'
                      : 'text-gray-600 dark:text-gray-400'
                  }`}
                >
                  🪟 Windows
                </button>
              </div>
            </div>

            {/* Image Selector */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Select Image
              </label>
              <select
                value={gcpConfig.image}
                onChange={(e) => setGcpConfig({ ...gcpConfig, image: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent dark:bg-gray-700 dark:text-white"
              >
                <optgroup label="Free Images">
                  {operatingSystems[gcpConfig.osType as keyof typeof operatingSystems]
                    .filter(os => os.category === 'Free')
                    .map((os) => (
                      <option key={os.name} value={os.name}>
                        {os.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Premium Images (Additional Cost)">
                  {operatingSystems[gcpConfig.osType as keyof typeof operatingSystems]
                    .filter(os => os.category === 'Premium')
                    .map((os) => (
                      <option key={os.name} value={os.name}>
                        {os.name} {os.pricePerCore ? `(~$${os.pricePerCore}/core/hr)` : ''}
                      </option>
                    ))}
                </optgroup>
              </select>
              
              {/* Premium OS Notice */}
              {(() => {
                const selectedOS = operatingSystems[gcpConfig.osType as keyof typeof operatingSystems].find(
                  os => os.name === gcpConfig.image
                );
                return selectedOS?.category === 'Premium' ? (
                  <div className="mt-3 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                    <p className="text-sm text-amber-800 dark:text-amber-200">
                      ⚠️ This is a premium image with additional licensing costs that vary based on vCPU count.
                    </p>
                  </div>
                ) : null;
              })()}
            </div>
          </div>

          {/* GPU Configuration */}
          <div className="pt-6 border-t border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-lg font-semibold text-gray-900 dark:text-white">GPU Configuration</h4>
              <label className="flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={gcpConfig.gpuEnabled}
                  onChange={(e) => setGcpConfig({ ...gcpConfig, gpuEnabled: e.target.checked })}
                  className="w-5 h-5 text-purple-600 border-gray-300 rounded focus:ring-purple-500"
                />
                <span className="ml-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                  Add GPU
                </span>
              </label>
            </div>

            {gcpConfig.gpuEnabled && (
              <div className="space-y-4">
                {/* GPU Type Selector */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    GPU Type
                  </label>
                  <select
                    value={gcpConfig.gpuType}
                    onChange={(e) => setGcpConfig({ ...gcpConfig, gpuType: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent dark:bg-gray-700 dark:text-white"
                  >
                    {gpuTypes.map((gpu) => (
                      <option key={gpu.value} value={gpu.value}>
                        {gpu.name} - {gpu.memory} (${gpu.pricePerHour}/hr per GPU)
                      </option>
                    ))}
                  </select>
                </div>

                {/* GPU Count */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Number of GPUs: {gcpConfig.gpuCount}
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="8"
                    value={gcpConfig.gpuCount}
                    onChange={(e) => setGcpConfig({ ...gcpConfig, gpuCount: Number.parseInt(e.target.value) })}
                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
                  />
                  <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mt-1">
                    <span>1</span>
                    <span>2</span>
                    <span>4</span>
                    <span>8</span>
                  </div>
                </div>

                {/* GPU Info Card */}
                {(() => {
                  const selectedGPU = gpuTypes.find(gpu => gpu.value === gcpConfig.gpuType);
                  return selectedGPU ? (
                    <div className="p-4 bg-gradient-to-br from-purple-50 to-indigo-50 dark:from-purple-900/20 dark:to-indigo-900/20 rounded-lg border border-purple-200 dark:border-purple-800">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs text-gray-600 dark:text-gray-400 mb-1">Memory per GPU</p>
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">{selectedGPU.memory}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600 dark:text-gray-400 mb-1">Availability</p>
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">{selectedGPU.availability}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600 dark:text-gray-400 mb-1">Cost per GPU</p>
                          <p className="text-sm font-semibold text-purple-600 dark:text-purple-400">
                            ${selectedGPU.pricePerHour}/hour
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600 dark:text-gray-400 mb-1">Total GPU Cost</p>
                          <p className="text-sm font-semibold text-purple-600 dark:text-purple-400">
                            ${(selectedGPU.pricePerHour * gcpConfig.gpuCount * 730).toFixed(2)}/month
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : null;
                })()}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default GCPComputeCalculator;
