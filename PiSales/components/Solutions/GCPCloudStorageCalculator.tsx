"use client";
import { useState, useEffect, useCallback } from "react";
import { Info } from "lucide-react";

interface GCPCloudStorageCalculatorProps {
  onCalculate: (cost: number) => void;
}

interface StorageConfig {
  locationType: "Region" | "Multi-region" | "Dual-region (predefined)" | "Dual-region (configurable)";
  region: string;
  multiRegionLocation: string;
  dualRegionPredefined: string;
  dualRegionLocation1: string;
  dualRegionLocation2: string;
  storageClass: "Standard" | "Nearline" | "Coldline" | "Archive";
  storageSize: number;
  monthlyDataWritten: number;
  monthlyDataRead: number;
  dataRetrievalAmount: number;
  classAOperationsMillions: number;
  classBOperationsMillions: number;
  replicationType: "default" | "turbo";
  dataTransferGib: number;
  sourceRegion: string;
  destinationRegion: string;
  advancedSettings: boolean;
}

const GCPCloudStorageCalculator = ({ onCalculate }: GCPCloudStorageCalculatorProps) => {
  const [config, setConfig] = useState<StorageConfig>({
    locationType: "Region",
    region: "us-central1",
    multiRegionLocation: "us",
    dualRegionPredefined: "asia1",
    dualRegionLocation1: "us-central1",
    dualRegionLocation2: "us-east4",
    storageClass: "Standard",
    storageSize: 5000,
    monthlyDataWritten: 0,
    monthlyDataRead: 0,
    dataRetrievalAmount: 0,
    classAOperationsMillions: 0,
    classBOperationsMillions: 0,
    replicationType: "default",
    dataTransferGib: 0,
    sourceRegion: "north-america",
    destinationRegion: "north-america",
    advancedSettings: false,
  });

  const [loading, setLoading] = useState(true);

  const gcpRegions = [
    // North America
    { value: "northamerica-northeast1", label: "Montréal (northamerica-northeast1)" },
    { value: "northamerica-northeast2", label: "Toronto (northamerica-northeast2)" },
    { value: "northamerica-south1", label: "Querétaro (northamerica-south1)" },
    { value: "us-central1", label: "Iowa (us-central1)" },
    { value: "us-east1", label: "South Carolina (us-east1)" },
    { value: "us-east4", label: "Northern Virginia (us-east4)" },
    { value: "us-east5", label: "Columbus (us-east5)" },
    { value: "us-east7", label: "Alabama (us-east7)" },
    { value: "us-south1", label: "Dallas (us-south1)" },
    { value: "us-west1", label: "Oregon (us-west1)" },
    { value: "us-west2", label: "Los Angeles (us-west2)" },
    { value: "us-west3", label: "Salt Lake City (us-west3)" },
    { value: "us-west4", label: "Las Vegas (us-west4)" },
    { value: "us-west8", label: "Phoenix (us-west8)" },
    // South America
    { value: "southamerica-east1", label: "São Paulo (southamerica-east1)" },
    { value: "southamerica-west1", label: "Santiago (southamerica-west1)" },
    // Europe
    { value: "europe-central2", label: "Warsaw (europe-central2)" },
    { value: "europe-north1", label: "Finland (europe-north1)" },
    { value: "europe-north2", label: "Stockholm (europe-north2)" },
    { value: "europe-southwest1", label: "Madrid (europe-southwest1)" },
    { value: "europe-west1", label: "Belgium (europe-west1)" },
    { value: "europe-west2", label: "London (europe-west2)" },
    { value: "europe-west3", label: "Frankfurt (europe-west3)" },
    { value: "europe-west4", label: "Netherlands (europe-west4)" },
    { value: "europe-west6", label: "Zürich (europe-west6)" },
    { value: "europe-west8", label: "Milan (europe-west8)" },
    { value: "europe-west9", label: "Paris (europe-west9)" },
    { value: "europe-west10", label: "Berlin (europe-west10)" },
    { value: "europe-west12", label: "Turin (europe-west12)" },
    // Asia Pacific
    { value: "asia-east1", label: "Taiwan (asia-east1)" },
    { value: "asia-east2", label: "Hong Kong (asia-east2)" },
    { value: "asia-northeast1", label: "Tokyo (asia-northeast1)" },
    { value: "asia-northeast2", label: "Osaka (asia-northeast2)" },
    { value: "asia-northeast3", label: "Seoul (asia-northeast3)" },
    { value: "asia-south1", label: "Mumbai (asia-south1)" },
    { value: "asia-south2", label: "Delhi (asia-south2)" },
    { value: "asia-southeast1", label: "Singapore (asia-southeast1)" },
    { value: "asia-southeast2", label: "Jakarta (asia-southeast2)" },
    { value: "asia-southeast3", label: "Bangkok (asia-southeast3)" },
    // Middle East
    { value: "me-central1", label: "Doha (me-central1)" },
    { value: "me-central2", label: "Dammam (me-central2)" },
    { value: "me-west1", label: "Tel Aviv (me-west1)" },
    // Australia
    { value: "australia-southeast1", label: "Sydney (australia-southeast1)" },
    { value: "australia-southeast2", label: "Melbourne (australia-southeast2)" },
    // Africa
    { value: "africa-south1", label: "Johannesburg (africa-south1)" },
  ];

  const multiRegionLocations = [
    { value: "us", label: "United States (us)" },
    { value: "eu", label: "European Union (eu)" },
    { value: "asia", label: "Asia (asia)" },
  ];

  const dualRegionPredefinedLocations = [
    { value: "asia1", label: "Tokyo and Osaka (asia1)" },
    { value: "nam4", label: "Iowa and South Carolina (nam4)" },
    { value: "eur4", label: "Finland and Netherlands (eur4)" },
    { value: "eur5", label: "Belgium + London (eur5)" },
    { value: "eur7", label: "London + Frankfurt (eur7)" },
    { value: "eur8", label: "Frankfurt + Zürich (eur8)" },
  ];

  const transferRegions = [
    { value: "north-america", label: "North America" },
    { value: "europe", label: "Europe" },
    { value: "asia-(standard)", label: "Asia (Standard)" },
    { value: "indonesia", label: "Indonesia" },
    { value: "oceania", label: "Oceania" },
    { value: "middle-east-(standard)", label: "Middle East (Standard)" },
    { value: "middle-east-(saudi)", label: "Middle East (Saudi)" },
    { value: "latin-america", label: "Latin America" },
    { value: "africa", label: "Africa" },
    { value: "china-(mainland)", label: "China (Mainland)" },
  ];

  const storageClasses = [
    { value: "Standard", label: "Standard Storage" },
    { value: "Nearline", label: "Nearline Storage" },
    { value: "Coldline", label: "Coldline Storage" },
    { value: "Archive", label: "Archive Storage" },
  ];

  const calculateCost = useCallback(async () => {
    setLoading(true);
    try {
      // Determine the correct region based on location type
      const getRegion = () => {
        switch (config.locationType) {
          case 'Multi-region': return config.multiRegionLocation;
          case 'Dual-region (predefined)': return config.dualRegionPredefined;
          case 'Dual-region (configurable)': return `${config.dualRegionLocation1}+${config.dualRegionLocation2}`;
          default: return config.region;
        }
      };
      
      const response = await fetch('/api/calculator/calculate/cloud-storage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location_type: config.locationType,
          region: getRegion(),
          storage_class: config.storageClass,
          storage_size_gib: config.storageSize,
          monthly_data_written_gib: config.monthlyDataWritten,
          monthly_data_read_gib: config.monthlyDataRead,
          data_retrieval_gib: config.dataRetrievalAmount,
          class_a_operations_millions: config.classAOperationsMillions,
          class_b_operations_millions: config.classBOperationsMillions,
          replication_type: config.replicationType,
          data_transfer_gib: config.dataTransferGib,
          source_region: config.sourceRegion,
          destination_region: config.destinationRegion,
        }),
      });

      const data = await response.json();
      onCalculate(data.success ? data.monthly_cost : 0);
    } catch (err) {
      console.error('Cloud Storage calculation error:', err);
      onCalculate(0);
    } finally {
      setLoading(false);
    }
  }, [config, onCalculate]);

  useEffect(() => {
    const debounce = setTimeout(() => {
      calculateCost();
    }, 300);
    return () => clearTimeout(debounce);
  }, [calculateCost]);

  const NumberInput = ({ label, value, onChange, unit, tooltip }: { 
    label: string; value: number; onChange: (v: number) => void; unit: string; tooltip?: string 
  }) => (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium text-gray-700">{label}</label>
        {tooltip && <Info className="w-4 h-4 text-gray-400" />}
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={() => onChange(Math.max(0, value - 1))}
          className="w-10 h-10 rounded-lg bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 font-bold"
        >-</button>
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(Math.max(0, Number.parseInt(e.target.value) || 0))}
          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-center focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
        />
        <button
          onClick={() => onChange(value + 1)}
          className="w-10 h-10 rounded-lg bg-blue-500 hover:bg-blue-600 flex items-center justify-center text-white font-bold"
        >+</button>
        <span className="text-gray-500 w-12">{unit}</span>
      </div>
    </div>
  );

  const showDataWritten = config.locationType !== "Region";
  const showDataRead = config.locationType === "Multi-region";
  const showReplicationType = config.locationType.includes("Dual-region");

  return (
    <div className="space-y-6">
      {/* Advanced Settings Toggle */}
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-gray-700">Advanced settings</span>
        <button
          onClick={() => setConfig(prev => ({ ...prev, advancedSettings: !prev.advancedSettings }))}
          className={`relative w-12 h-6 rounded-full transition-colors ${config.advancedSettings ? 'bg-blue-500' : 'bg-gray-300'}`}
        >
          <span className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${config.advancedSettings ? 'left-7' : 'left-1'}`} />
        </button>
      </div>

      {/* Location Type */}
      <div className="border border-gray-200 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <label className="text-sm font-medium text-gray-700">Location type*</label>
          <Info className="w-4 h-4 text-gray-400" />
        </div>
        <select
          value={config.locationType}
          onChange={(e) => setConfig(prev => ({ ...prev, locationType: e.target.value as StorageConfig["locationType"] }))}
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
        >
          <option value="Region">Region</option>
          <option value="Multi-region">Multi-region</option>
          <option value="Dual-region (predefined)">Dual-region (predefined)</option>
          <option value="Dual-region (configurable)">Dual-region (configurable)</option>
        </select>
      </div>

      {/* Location - depends on type */}
      {config.locationType === "Region" && (
        <div className="border border-gray-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <label className="text-sm font-medium text-gray-700">Location*</label>
            <Info className="w-4 h-4 text-gray-400" />
          </div>
          <select
            value={config.region}
            onChange={(e) => setConfig(prev => ({ ...prev, region: e.target.value }))}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
          >
            {gcpRegions.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </div>
      )}

      {config.locationType === "Multi-region" && (
        <div className="border border-gray-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <label className="text-sm font-medium text-gray-700">Location*</label>
            <Info className="w-4 h-4 text-gray-400" />
          </div>
          <select
            value={config.multiRegionLocation}
            onChange={(e) => setConfig(prev => ({ ...prev, multiRegionLocation: e.target.value }))}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
          >
            {multiRegionLocations.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </div>
      )}

      {config.locationType === "Dual-region (predefined)" && (
        <div className="border border-gray-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <label className="text-sm font-medium text-gray-700">Location*</label>
            <Info className="w-4 h-4 text-gray-400" />
          </div>
          <select
            value={config.dualRegionPredefined}
            onChange={(e) => setConfig(prev => ({ ...prev, dualRegionPredefined: e.target.value }))}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
          >
            {dualRegionPredefinedLocations.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </div>
      )}

      {config.locationType === "Dual-region (configurable)" && (
        <>
          <div className="border border-gray-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <label className="text-sm font-medium text-gray-700">Location 1*</label>
              <Info className="w-4 h-4 text-gray-400" />
            </div>
            <select
              value={config.dualRegionLocation1}
              onChange={(e) => setConfig(prev => ({ ...prev, dualRegionLocation1: e.target.value }))}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
            >
              {gcpRegions.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div className="border border-gray-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <label className="text-sm font-medium text-gray-700">Location 2</label>
            </div>
            <select
              value={config.dualRegionLocation2}
              onChange={(e) => setConfig(prev => ({ ...prev, dualRegionLocation2: e.target.value }))}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
            >
              {gcpRegions.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
        </>
      )}

      {/* Storage Class */}
      <div className="border border-gray-200 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <label className="text-sm font-medium text-gray-700">Storage class*</label>
          <Info className="w-4 h-4 text-gray-400" />
        </div>
        <select
          value={config.storageClass}
          onChange={(e) => setConfig(prev => ({ ...prev, storageClass: e.target.value as StorageConfig["storageClass"] }))}
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
        >
          {storageClasses.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </div>

      {/* Total Storage */}
      <NumberInput
        label="Total amount of storage*"
        value={config.storageSize}
        onChange={(v) => setConfig(prev => ({ ...prev, storageSize: v }))}
        unit="GiB"
        tooltip="Total storage capacity"
      />

      {/* Data Retrieval Amount - for Nearline, Coldline, Archive storage classes */}
      {config.storageClass !== "Standard" && (
        <NumberInput
          label="Data retrieval amount"
          value={config.dataRetrievalAmount}
          onChange={(v) => setConfig(prev => ({ ...prev, dataRetrievalAmount: v }))}
          unit="GiB"
          tooltip="Amount of data retrieved from cold storage per month"
        />
      )}

      {/* Monthly Data Written - for Multi/Dual region */}
      {showDataWritten && (
        <NumberInput
          label="Monthly data written"
          value={config.monthlyDataWritten}
          onChange={(v) => setConfig(prev => ({ ...prev, monthlyDataWritten: v }))}
          unit="GiB"
        />
      )}

      {/* Monthly Data Read - for Multi-region */}
      {showDataRead && (
        <NumberInput
          label="Monthly data read within Google Cloud"
          value={config.monthlyDataRead}
          onChange={(v) => setConfig(prev => ({ ...prev, monthlyDataRead: v }))}
          unit="GiB"
        />
      )}

      {/* Advanced Settings Fields - Class A/B Operations only */}
      {config.advancedSettings && (
        <>
          {/* Class A Operations */}
          <NumberInput
            label='"Class A" operations per month (million)'
            value={config.classAOperationsMillions}
            onChange={(v) => setConfig(prev => ({ ...prev, classAOperationsMillions: v }))}
            unit=""
            tooltip="Insert, update, list operations"
          />

          {/* Class B Operations */}
          <NumberInput
            label='"Class B" operations per month (million)'
            value={config.classBOperationsMillions}
            onChange={(v) => setConfig(prev => ({ ...prev, classBOperationsMillions: v }))}
            unit=""
            tooltip="Get, read operations"
          />
        </>
      )}

      {/* Data Transfer - Always visible */}
      <NumberInput
        label="Data Transfer within Google Cloud"
        value={config.dataTransferGib}
        onChange={(v) => setConfig(prev => ({ ...prev, dataTransferGib: v }))}
        unit="GiB"
        tooltip="Data transfer between regions"
      />

      {/* Source Region */}
      <div className="border border-gray-200 rounded-xl p-5">
        <label className="text-sm font-medium text-gray-700 mb-4 block">Source region</label>
        <select
          value={config.sourceRegion}
          onChange={(e) => setConfig(prev => ({ ...prev, sourceRegion: e.target.value }))}
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
        >
          {transferRegions.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>

      {/* Destination Region */}
      <div className="border border-gray-200 rounded-xl p-5">
        <label className="text-sm font-medium text-gray-700 mb-4 block">Destination region</label>
        <select
          value={config.destinationRegion}
          onChange={(e) => setConfig(prev => ({ ...prev, destinationRegion: e.target.value }))}
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
        >
          {transferRegions.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>

      {/* Replication Type - for Dual-region */}
      {showReplicationType && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700">Replication type</label>
            <Info className="w-4 h-4 text-gray-400" />
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setConfig(prev => ({ ...prev, replicationType: "default" }))}
              className={`flex-1 py-3 px-4 rounded-lg border-2 font-medium transition-all ${
                config.replicationType === "default"
                  ? "border-blue-500 bg-blue-50 text-blue-700"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              Default replication
            </button>
            <button
              onClick={() => setConfig(prev => ({ ...prev, replicationType: "turbo" }))}
              className={`flex-1 py-3 px-4 rounded-lg border-2 font-medium transition-all ${
                config.replicationType === "turbo"
                  ? "border-blue-500 bg-blue-50 text-blue-700"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              Turbo replication
            </button>
          </div>
        </div>
      )}

      {/* Loading indicator */}
      {loading && (
        <div className="text-center text-gray-500 text-sm">Calculating...</div>
      )}
    </div>
  );
};

export default GCPCloudStorageCalculator;
