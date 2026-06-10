"use client";

import React from 'react';
import MultiServiceCalculator from '@/components/Calculator/MultiServiceCalculator';

export default function CalculatorPage() {
  return (
    <div className="h-[calc(100vh-120px)] p-6">
      <div className="h-full bg-white rounded-2xl shadow-lg overflow-hidden">
        <MultiServiceCalculator />
      </div>
    </div>
  );
}
