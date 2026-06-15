#!/usr/bin/env python3
"""
Cloud Armor Pricing Sync Script
Fetches pricing from Google Cloud Billing API and populates database.

Usage:
    python scripts/sync-cloud-armor-pricing.py [credentials_path]

Requirements:
    pip install google-cloud-billing psycopg2-binary
"""

import os
import psycopg2
from datetime import datetime
from google.cloud import billing_v1
from google.oauth2 import service_account
from decimal import Decimal

# Database config - connects to calculator database
DB_PASSWORD = os.getenv('POSTGRES_PASSWORD')
if not DB_PASSWORD:
    raise SystemExit('POSTGRES_PASSWORD environment variable is required')
DB_CONFIG = {
    'dbname': os.getenv('CALCULATOR_DB', 'calculator'),
    'user': os.getenv('POSTGRES_USER', 'postgres'),
    'password': DB_PASSWORD,
    'host': os.getenv('CALCULATOR_DB_HOST', 'calculator-db'),
    'port': os.getenv('CALCULATOR_DB_PORT', '5432')
}

# Cloud Armor SKUs - we'll search all services to find them
# These are the target SKU IDs we're looking for
TARGET_SKU_IDS = set([
    '1A87-DEB9-C4BE', '4B13-E64F-4A2B', 'A321-89BD-F5BC',  # Standard Global
    '928E-CF60-E186', '26E3-0501-E08C', '15EF-FD49-BC8F',  # Standard Regional
    '8463-DF87-CC7B', 'F256-F90D-E68C', '0D04-28BC-8D89',  # Enterprise Enrollment/Resources
    'D2B2-F2DB-3E57', '8752-CBF8-6222', 'EE98-AADA-1E97',  # Enterprise Data Processing (LB, CDN)
    'F4BD-959B-5BC5', '968F-098B-0E0E',  # Enterprise Data Processing (Media CDN, Network DDoS)
])

# SKU ID mappings for Cloud Armor
STANDARD_SKUS = {
    # Global Load Balancers
    '1A87-DEB9-C4BE': {'component': 'request_global', 'scope': 'global', 'unit': 'per_million_requests'},
    '4B13-E64F-4A2B': {'component': 'policy_global', 'scope': 'global', 'unit': 'per_policy'},
    'A321-89BD-F5BC': {'component': 'rule_global', 'scope': 'global', 'unit': 'per_rule'},
    # Regional Load Balancers
    '928E-CF60-E186': {'component': 'request_regional', 'scope': 'regional', 'unit': 'per_million_requests'},
    '26E3-0501-E08C': {'component': 'policy_regional', 'scope': 'regional', 'unit': 'per_policy'},
    '15EF-FD49-BC8F': {'component': 'rule_regional', 'scope': 'regional', 'unit': 'per_rule'},
}

ENTERPRISE_SKUS = {
    # Pay-as-you-go - Enrollment & Protected Resources
    '8463-DF87-CC7B': {'component': 'enrollment', 'pricing_model': 'paygo', 'scope': 'global', 'unit': 'per_month', 'included_resources': 2},
    'F256-F90D-E68C': {'component': 'protected_resource', 'pricing_model': 'paygo', 'scope': 'global', 'unit': 'per_resource'},
    '0D04-28BC-8D89': {'component': 'protected_resource_regional', 'pricing_model': 'paygo', 'scope': 'regional', 'unit': 'per_resource'},
    # Pay-as-you-go - Data Processing Fees
    'D2B2-F2DB-3E57': {'component': 'data_processing_lb', 'pricing_model': 'paygo', 'scope': 'global', 'unit': 'per_gib'},
    '8752-CBF8-6222': {'component': 'data_processing_lb_regional', 'pricing_model': 'paygo', 'scope': 'regional', 'unit': 'per_gib'},
    'EE98-AADA-1E97': {'component': 'data_processing_cdn', 'pricing_model': 'paygo', 'scope': 'global', 'unit': 'per_gib'},
    'F4BD-959B-5BC5': {'component': 'data_processing_media_cdn', 'pricing_model': 'paygo', 'scope': 'global', 'unit': 'per_gib'},
    '968F-098B-0E0E': {'component': 'data_processing_network_ddos', 'pricing_model': 'paygo', 'scope': 'global', 'unit': 'per_gib'},
}

# Annual SKUs are handled separately via description matching in _handle_annual_sku
ANNUAL_KEYWORDS = {
    'enrollment': ['annual', 'enrollment'],
    'protected_resource': ['annual', 'protected'],
    'data_processing_lb': ['annual', 'data', 'load balancer'],
    'data_processing_cdn': ['annual', 'data', 'cdn'],
    'data_processing_network_ddos': ['annual', 'data', 'network', 'ddos'],
}


class CloudArmorPricingSync:
    def __init__(self, credentials_path: str = None):
        if credentials_path and os.path.exists(credentials_path):
            self.credentials = service_account.Credentials.from_service_account_file(
                credentials_path,
                scopes=['https://www.googleapis.com/auth/cloud-billing.readonly']
            )
            self.client = billing_v1.CloudCatalogClient(credentials=self.credentials)
        else:
            # Use default credentials
            self.client = billing_v1.CloudCatalogClient()
        
        self.conn = psycopg2.connect(**DB_CONFIG)
        self.cursor = self.conn.cursor()
        
    def extract_price_from_sku(self, sku) -> dict:
        """Extract pricing info from a SKU object"""
        if not sku.pricing_info:
            return None
            
        pricing = sku.pricing_info[0]
        if not pricing.pricing_expression.tiered_rates:
            return None
            
        # Get first tier rate (base price)
        rate = pricing.pricing_expression.tiered_rates[0]
        unit_price = float(rate.unit_price.units) + (float(rate.unit_price.nanos) / 1e9)
        
        return {
            'sku_id': sku.sku_id,
            'description': sku.description,
            'unit_price': Decimal(str(unit_price)),
            'usage_unit': pricing.pricing_expression.usage_unit,
            'display_quantity': pricing.pricing_expression.display_quantity
        }
    
    def sync_all(self):
        """Main sync method - searches all services for Cloud Armor SKUs"""
        print(f"[{datetime.now()}] Starting Cloud Armor pricing sync...")
        
        # Log sync start
        self.cursor.execute("""
            INSERT INTO cloud_armor_sync_log (sync_started_at, status)
            VALUES (%s, 'running') RETURNING id
        """, (datetime.now(),))
        sync_id = self.cursor.fetchone()[0]
        self.conn.commit()
        
        try:
            records_updated = 0
            
            # List all services and search for Cloud Armor SKUs
            print("  Searching services for Cloud Armor SKUs...")
            for service in self.client.list_services():
                service_name = service.name
                display_name = service.display_name.lower()
                
                # Look for networking-related services that might have Cloud Armor
                if 'network' in display_name or 'armor' in display_name or 'security' in display_name:
                    print(f"  Checking service: {service.display_name}")
                    
                    try:
                        request = billing_v1.ListSkusRequest(parent=service_name)
                        for sku in self.client.list_skus(request=request):
                            # Only process SKUs we're looking for
                            if sku.sku_id not in TARGET_SKU_IDS:
                                # Also check description for cloud armor
                                if 'cloud armor' not in sku.description.lower():
                                    continue
                            
                            price_info = self.extract_price_from_sku(sku)
                            if not price_info:
                                continue
                            
                            sku_id = sku.sku_id
                            
                            # Check if this is a Standard tier SKU
                            if sku_id in STANDARD_SKUS:
                                sku_config = STANDARD_SKUS[sku_id]
                                self._upsert_standard(sku_id, sku_config, price_info)
                                records_updated += 1
                                print(f"    [Standard] {sku_config['component']}: ${price_info['unit_price']}")
                            
                            # Check if this is an Enterprise tier SKU
                            elif sku_id in ENTERPRISE_SKUS:
                                sku_config = ENTERPRISE_SKUS[sku_id]
                                self._upsert_enterprise(sku_id, sku_config, price_info)
                                records_updated += 1
                                print(f"    [Enterprise] {sku_config['component']}: ${price_info['unit_price']}")
                            
                            # Also check by description for Annual SKUs
                            else:
                                desc = sku.description.lower()
                                if 'cloud armor' in desc and 'annual' in desc:
                                    self._handle_annual_sku(sku_id, desc, price_info)
                                    records_updated += 1
                                    print(f"    [Annual] {sku.description[:50]}: ${price_info['unit_price']}")
                    except Exception as e:
                        print(f"    Error checking service: {e}")
                        continue
            
            # Update sync log
            self.cursor.execute("""
                UPDATE cloud_armor_sync_log 
                SET sync_completed_at = %s, records_updated = %s, status = 'completed'
                WHERE id = %s
            """, (datetime.now(), records_updated, sync_id))
            self.conn.commit()
            
            print(f"[{datetime.now()}] Sync completed. {records_updated} records updated.")
            
        except Exception as e:
            self.cursor.execute("""
                UPDATE cloud_armor_sync_log 
                SET sync_completed_at = %s, status = 'failed', error_message = %s
                WHERE id = %s
            """, (datetime.now(), str(e), sync_id))
            self.conn.commit()
            raise
    
    def _upsert_standard(self, sku_id: str, sku_config: dict, price_info: dict):
        """Insert or update Standard tier pricing"""
        unit_price = price_info['unit_price']
        
        # Cloud Billing API returns per-request pricing, convert to per-million for request SKUs
        if 'request' in sku_config['component']:
            unit_price = unit_price * 1000000  # Convert to per million requests
        
        self.cursor.execute("""
            INSERT INTO cloud_armor_standard_pricing 
                (sku_id, component, scope, unit_price, unit, description, updated_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (sku_id) DO UPDATE SET
                unit_price = EXCLUDED.unit_price,
                description = EXCLUDED.description,
                updated_at = EXCLUDED.updated_at
        """, (
            sku_id,
            sku_config['component'],
            sku_config['scope'],
            unit_price,
            sku_config['unit'],
            price_info['description'],
            datetime.now()
        ))
        self.conn.commit()
    
    def _upsert_enterprise(self, sku_id: str, sku_config: dict, price_info: dict):
        """Insert or update Enterprise tier pricing"""
        included_resources = sku_config.get('included_resources', 0)
        self.cursor.execute("""
            INSERT INTO cloud_armor_enterprise_pricing 
                (sku_id, component, pricing_model, scope, unit_price, unit, description, included_resources, updated_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (sku_id) DO UPDATE SET
                unit_price = EXCLUDED.unit_price,
                description = EXCLUDED.description,
                updated_at = EXCLUDED.updated_at
        """, (
            sku_id,
            sku_config['component'],
            sku_config['pricing_model'],
            sku_config['scope'],
            price_info['unit_price'],
            sku_config['unit'],
            price_info['description'],
            included_resources,
            datetime.now()
        ))
        self.conn.commit()
    
    def _handle_annual_sku(self, sku_id: str, description: str, price_info: dict):
        """Handle Annual commitment SKUs"""
        desc_lower = description.lower()
        
        # Determine component based on description
        component = None
        included_resources = 0
        
        if 'enrollment' in desc_lower or ('annual' in desc_lower and 'protected' not in desc_lower and 'data' not in desc_lower):
            component = 'enrollment'
            included_resources = 100  # Annual includes 100 resources
        elif 'protected' in desc_lower:
            component = 'protected_resource'
        elif 'data' in desc_lower or 'processing' in desc_lower:
            if 'load balancer' in desc_lower or 'lb' in desc_lower:
                component = 'data_processing_lb'
            elif 'cdn' in desc_lower:
                component = 'data_processing_cdn'
            elif 'ddos' in desc_lower or 'network' in desc_lower:
                component = 'data_processing_network_ddos'
            else:
                component = 'data_processing_lb'  # Default to LB for generic data processing
        
        if not component:
            return  # Skip if we can't determine component
        
        self.cursor.execute("""
            INSERT INTO cloud_armor_enterprise_pricing 
                (sku_id, component, pricing_model, scope, unit_price, unit, description, included_resources, updated_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (sku_id) DO UPDATE SET
                unit_price = EXCLUDED.unit_price,
                description = EXCLUDED.description,
                included_resources = EXCLUDED.included_resources,
                updated_at = EXCLUDED.updated_at
        """, (
            sku_id,
            component,
            'annual',
            'global',
            price_info['unit_price'],
            'per_month',
            price_info['description'],
            included_resources,
            datetime.now()
        ))
        self.conn.commit()
        
    def close(self):
        self.cursor.close()
        self.conn.close()


if __name__ == '__main__':
    import sys
    
    creds_path = sys.argv[1] if len(sys.argv) > 1 else 'mistio-account.json'
    
    print(f"Using credentials: {creds_path}")
    print(f"Database: {DB_CONFIG['host']}:{DB_CONFIG['port']}/{DB_CONFIG['dbname']}")
    
    sync = CloudArmorPricingSync(creds_path)
    try:
        sync.sync_all()
    finally:
        sync.close()
