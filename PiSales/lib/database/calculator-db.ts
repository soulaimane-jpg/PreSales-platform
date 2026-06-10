/**
 * Calculator Database - DISABLED
 * Calculator service has been removed. This stub prevents import errors.
 */

import { PoolClient } from 'pg';

// Calculator service removed - pool is null
const calculatorPool = null;

export { calculatorPool };

// Helper function - throws error since calculator DB is removed
export async function getCalculatorClient(): Promise<PoolClient> {
  throw new Error('Calculator service has been removed');
}

// Transaction helper - throws error since calculator DB is removed
export async function withCalculatorTransaction<T>(
  _callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  throw new Error('Calculator service has been removed');
}

// Export default pool (null)
export default calculatorPool;
