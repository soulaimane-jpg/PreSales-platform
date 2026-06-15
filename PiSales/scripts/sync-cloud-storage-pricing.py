#!/usr/bin/env python3
"""
Cloud Storage Pricing Sync Script
Fetches pricing from Google Cloud Billing API and populates the calculator database.
"""

import os
import sys
import psycopg2
from datetime import datetime
from google.cloud import billing_v1
from google.oauth2 import service_account

# Database configuration
DB_PASSWORD = os.getenv('POSTGRES_PASSWORD')
if not DB_PASSWORD:
    raise SystemExit('POSTGRES_PASSWORD environment variable is required')
DB_CONFIG = {
    'dbname': os.getenv('POSTGRES_DB', 'calculator'),
    'user': os.getenv('POSTGRES_USER', 'postgres'),
    'password': DB_PASSWORD,
    'host': os.getenv('CALCULATOR_DB_HOST', 'calculator-db'),
    'port': os.getenv('CALCULATOR_DB_PORT', '5432')
}

# Cloud Storage SKU patterns - Real SKUs from GCP Cloud Billing API
# Regional Standard Storage SKUs
STORAGE_CAPACITY_SKUS = {
    # =====================================================
    # REGIONAL STANDARD STORAGE (Real SKU IDs)
    # =====================================================
    # North America
    'E5F0-6A5D-7BAD': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'us-central1'},
    'D18B-7798-B804': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'us-east1'},
    '5F7A-5173-CF5B': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'us-east4'},
    '6CE2-71AC-7154': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'us-east5'},
    '4782-EF99-E0AC': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'us-south1'},
    '458C-5197-299A': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'us-west1'},
    'A78B-6FCE-180E': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'us-west2'},
    '9E97-0C1B-D763': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'us-west3'},
    '06E1-A7C9-1117': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'us-west4'},
    'E466-8D73-08F4': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'northamerica-northeast1'},
    '2351-4D20-1EF6': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'northamerica-northeast2'},
    '390C-64F2-BB27': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'northamerica-south1'},
    # Europe
    'A703-5CB6-E0BF': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'europe-west1'},
    'BB55-3E5A-405C': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'europe-west2'},
    'F272-7933-F065': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'europe-west3'},
    '89D8-0CF9-9F2E': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'europe-west4'},
    '91B5-8ABC-06EC': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'europe-west6'},
    '967B-9AE8-BB04': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'europe-west8'},
    '5CEA-0E42-9E49': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'europe-west9'},
    '7F2E-E019-951F': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'europe-west10'},
    '109D-AA78-91BA': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'europe-central2'},
    '8A7F-592F-3FE7': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'europe-north1'},
    '5596-85FF-7F53': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'europe-southwest1'},
    # Asia Pacific
    '5204-D72D-2875': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'asia-east1'},
    '01C0-1EAA-23AD': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'asia-east2'},
    '1845-1496-2891': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'asia-northeast1'},
    '3A48-B586-F981': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'asia-northeast2'},
    '59CF-0E01-97FE': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'asia-northeast3'},
    '76BA-5CAD-4338': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'asia-southeast1'},
    'DB0A-37C5-4E19': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'asia-southeast2'},
    'E03E-6CCE-84FC': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'asia-southeast3'},
    '2717-BEFE-3773': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'asia-south1'},
    'B219-7161-A1AF': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'asia-south2'},
    # Australia
    'CF63-3CCD-F6EC': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'australia-southeast1'},
    '068D-BEA9-C4E7': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'australia-southeast2'},
    # South America
    '6B9B-6AB4-AC59': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'southamerica-east1'},
    '0ECF-CFC4-2B4C': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'southamerica-west1'},
    # Middle East
    '971F-0205-0219': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'me-central1'},
    '96DE-B911-9FF7': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'me-central2'},
    'EBB8-4CFD-EA34': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'me-west1'},
    # Africa
    '4EC6-27CA-3AA0': {'storage_class': 'Standard', 'location_type': 'Region', 'region': 'africa-south1'},
    # =====================================================
    # MULTI-REGION STORAGE (Real SKU IDs from GCP 2024/2025)
    # =====================================================
    # Standard Multi-region
    '5F3A-7AD0-9759': {'storage_class': 'Standard', 'location_type': 'Multi-region', 'region': 'us'},
    'EC40-8747-D6FF': {'storage_class': 'Standard', 'location_type': 'Multi-region', 'region': 'eu'},
    'E653-0A40-3B69': {'storage_class': 'Standard', 'location_type': 'Multi-region', 'region': 'asia'},
    # Nearline Multi-region
    '909A-3B6A-064C': {'storage_class': 'Nearline', 'location_type': 'Multi-region', 'region': 'us'},
    '4CF0-069A-15D9': {'storage_class': 'Nearline', 'location_type': 'Multi-region', 'region': 'eu'},
    'DEEA-BC30-584C': {'storage_class': 'Nearline', 'location_type': 'Multi-region', 'region': 'asia'},
    # Coldline Multi-region
    '90CD-3760-BC31': {'storage_class': 'Coldline', 'location_type': 'Multi-region', 'region': 'us'},
    '83B3-F178-99CB': {'storage_class': 'Coldline', 'location_type': 'Multi-region', 'region': 'eu'},
    '55F9-B67C-4D66': {'storage_class': 'Coldline', 'location_type': 'Multi-region', 'region': 'asia'},
    # Archive Multi-region
    '1EA2-2E06-552E': {'storage_class': 'Archive', 'location_type': 'Multi-region', 'region': 'us'},
    '5A75-E003-2CBF': {'storage_class': 'Archive', 'location_type': 'Multi-region', 'region': 'eu'},
    '4B5C-6444-A206': {'storage_class': 'Archive', 'location_type': 'Multi-region', 'region': 'asia'},
    # =====================================================
    # DUAL-REGION STORAGE (Real SKU IDs from GCP 2024/2025)
    # =====================================================
    # Standard Dual-region
    '420D-7730-6B64': {'storage_class': 'Standard', 'location_type': 'Dual-region', 'region': 'nam4'},
    'E67D-A4FA-4CF3': {'storage_class': 'Standard', 'location_type': 'Dual-region', 'region': 'eur4'},
    'CBAE-5A46-5152': {'storage_class': 'Standard', 'location_type': 'Dual-region', 'region': 'eur5'},
    '4E36-458A-0391': {'storage_class': 'Standard', 'location_type': 'Dual-region', 'region': 'eur7'},
    'B927-4638-CE0D': {'storage_class': 'Standard', 'location_type': 'Dual-region', 'region': 'eur8'},
    '233A-F5B5-11A9': {'storage_class': 'Standard', 'location_type': 'Dual-region', 'region': 'asia1'},
    # Nearline Dual-region
    '3E75-94D0-A39A': {'storage_class': 'Nearline', 'location_type': 'Dual-region', 'region': 'nam4'},
    '72AC-DCBB-8799': {'storage_class': 'Nearline', 'location_type': 'Dual-region', 'region': 'eur4'},
    '5467-3F51-D0D1': {'storage_class': 'Nearline', 'location_type': 'Dual-region', 'region': 'asia1'},
    # Coldline Dual-region
    'D695-04DF-5EB6': {'storage_class': 'Coldline', 'location_type': 'Dual-region', 'region': 'asia1'},
}

OPERATIONS_SKUS = {
    # Multi-Region / Dual-Region Standard Operations
    '9ADA-9AED-1B24': {'operation_class': 'A', 'storage_class': 'Standard', 'location_type': 'Multi-Region'},
    '8AE7-5BBD-8F38': {'operation_class': 'B', 'storage_class': 'Standard', 'location_type': 'Multi-Region'},
    
    # Regional Standard Operations
    '4DBF-185F-A415': {'operation_class': 'A', 'storage_class': 'Standard', 'location_type': 'Regional'},
    '7870-010B-2763': {'operation_class': 'B', 'storage_class': 'Standard', 'location_type': 'Regional'},
    
    # Regional Nearline Operations (Fixed IDs)
    '9559-D2EC-1D33': {'operation_class': 'A', 'storage_class': 'Nearline', 'location_type': 'Regional'},
    '36B5-7D3A-C3EE': {'operation_class': 'B', 'storage_class': 'Nearline', 'location_type': 'Regional'},
    
    # Regional Coldline Operations (Fixed IDs)
    '8C3E-BC32-E512': {'operation_class': 'A', 'storage_class': 'Coldline', 'location_type': 'Regional'},
    'B2C2-1D02-E27F': {'operation_class': 'B', 'storage_class': 'Coldline', 'location_type': 'Regional'},
    
    # Regional Archive Operations
    'F3A8-B939-4A19': {'operation_class': 'A', 'storage_class': 'Archive', 'location_type': 'Regional'},
    '1DBA-E3C9-B2A8': {'operation_class': 'B', 'storage_class': 'Archive', 'location_type': 'Regional'},
}

RETRIEVAL_SKUS = {
    '8D92-97F6-DDF3': {'storage_class': 'Nearline'},
    '7E46-991A-228F': {'storage_class': 'Coldline'},  # Coldline Data Retrieval
    '27A1-EBA4-49E8': {'storage_class': 'Archive'},
}

EARLY_DELETION_SKUS = {
    'D052-B817-4DB9': {'storage_class': 'Nearline', 'location_type': 'Multi-region', 'region': 'asia', 'min_retention_days': 30},
    '0945-13F4-6D65': {'storage_class': 'Archive', 'location_type': 'Multi-region', 'region': 'asia', 'min_retention_days': 365},
}

# Multi-region Replication SKUs (charged when writing to multi-region buckets)
# SKU: Network Data Transfer GCP Replication within [Region]
REPLICATION_SKUS = {
    # Data Written (Replication)
    'AED0-3315-7B11': {'region': 'us', 'type': 'write'},      # GCP Replication within Northern America - $0.02
    'CB83-3C2D-160D': {'region': 'eu', 'type': 'write'},      # GCP Replication within Europe - $0.02
    'CA61-E18A-B2D6': {'region': 'asia', 'type': 'write'},    # GCP Replication within Asia - $0.08
    # Data Read (Multi-region within)
    '3C8A-99C5-F47B': {'region': 'us', 'type': 'read'},       # GCP Multi-region within Northern America - $0.02
    'D46A-868A-BBF7': {'region': 'eu', 'type': 'read'},       # GCP Multi-region within Europe - $0.02
    '990F-BF38-8D3C': {'region': 'asia', 'type': 'read'},     # GCP Multi-region within Asia - $0.08
}

EGRESS_SKUS = {
    # ==========================================
    # 1. INTERNET EGRESS (Bucket to User / World)
    # ==========================================
    # Tier 1: 0-1 TB/month
    '15AE-8E35-C42B': {'source_region': 'North America', 'destination_region': 'Internet', 'tier': 'Tier 1'},
    '2A8D-245C-0E0B': {'source_region': 'Europe',        'destination_region': 'Internet', 'tier': 'Tier 1'},
    '6C5E-44C4-703A': {'source_region': 'Asia',          'destination_region': 'Internet', 'tier': 'Tier 1'},
    '8355-6804-0676': {'source_region': 'Latin America', 'destination_region': 'Internet', 'tier': 'Tier 1'},
    '2193-6874-D725': {'source_region': 'Oceania',       'destination_region': 'Internet', 'tier': 'Tier 1'},
    '2638-AADE-5E00':  {'source_region': 'Middle East',   'destination_region': 'Internet', 'tier': 'Tier 1'},
    '3D5B-79A8-65BA':  {'source_region': 'Indonesia',     'destination_region': 'Internet', 'tier': 'Tier 1'},
    'CBB7-ACBD-DC96':  {'source_region': 'Africa',        'destination_region': 'Internet', 'tier': 'Tier 1'},
    '9B53-6C38-AFBA':  {'source_region': 'China',         'destination_region': 'Internet', 'tier': 'Tier 1'}, 

    # ==========================================
    # 2. INTER-REGION EGRESS (Bucket to Bucket)
    # ==========================================

    # -----------------------------------------------------
    # SOURCE: NORTH AMERICA
    # -----------------------------------------------------
    'C8EA-1A86-3D28': {'source_region': 'North America', 'destination_region': 'North America'}, # ($0.02)
    'D011-1819-740D': {'source_region': 'North America', 'destination_region': 'Europe'},        # ($0.05)
    '2583-7659-D94A': {'source_region': 'North America', 'destination_region': 'Asia (Standard)'}, # ($0.08)
    '1AF9-9FEF-1B28': {'source_region': 'North America', 'destination_region': 'Latin America'}, # ($0.14)
    'D20D-E5FA-7E4B': {'source_region': 'North America', 'destination_region': 'Oceania'},       # ($0.10)
    'D741-6999-7951':   {'source_region': 'North America', 'destination_region': 'Africa'},        # ($0.11)
    
    # PREMIUM & SPLIT TARGETS
    'E287-3E3F-7213':   {'source_region': 'North America', 'destination_region': 'Indonesia'},     # ($0.10) - Higher than Asia
    '9B53-6C38-AFBA':   {'source_region': 'North America', 'destination_region': 'China (Mainland)'}, # ($0.23) - Internet Premium
    'A663-25BC-F576': {'source_region': 'North America', 'destination_region': 'Middle East (Standard)'}, # ($0.11)
    '12EA-010C-5A4C': {'source_region': 'North America', 'destination_region': 'Middle East (Saudi)'},    # ($0.14)


    # -----------------------------------------------------
    # SOURCE: EUROPE
    # -----------------------------------------------------
    '509A-7A2C-C3FE': {'source_region': 'Europe', 'destination_region': 'Europe'},        # ($0.02)
    '4EA8-4296-E5E2': {'source_region': 'Europe', 'destination_region': 'North America'}, # ($0.05)
    'D810-1D35-FC08': {'source_region': 'Europe', 'destination_region': 'Asia (Standard)'}, # ($0.08)
    '5370-BFC6-9E98': {'source_region': 'Europe', 'destination_region': 'Latin America'}, # ($0.14)
    '2474-F162-A13B': {'source_region': 'Europe', 'destination_region': 'Oceania'},       # ($0.10)
    '5874-2343-CE17':   {'source_region': 'Europe', 'destination_region': 'Africa'},        # ($0.11)

    # PREMIUM & SPLIT TARGETS
    '29E4-CE0E-3C79': {'source_region': 'Europe', 'destination_region': 'Indonesia'},     # ($0.10) - Higher than Asia
    '9B53-6C38-AFBA':   {'source_region': 'Europe', 'destination_region': 'China (Mainland)'}, # ($0.23)
    'E6BF-E5A4-C58A': {'source_region': 'Europe', 'destination_region': 'Middle East (Standard)'}, # ($0.11)
    'B70A-99A6-711A':   {'source_region': 'Europe', 'destination_region': 'Middle East (Saudi)'},    # ($0.14)


    # -----------------------------------------------------
    # SOURCE: ASIA (Standard: Tokyo, Singapore, Taiwan)
    # -----------------------------------------------------
    '394E-F9FB-7102': {'source_region': 'Asia', 'destination_region': 'Asia (Standard)'}, # ($0.08) - Intra-Asia
    '9DD2-181C-279A': {'source_region': 'Asia', 'destination_region': 'North America'},   # ($0.08)
    'D799-2DAD-49C7': {'source_region': 'Asia', 'destination_region': 'Europe'},          # ($0.08)
    'AS-LA-EGRESS':   {'source_region': 'Asia', 'destination_region': 'Latin America'},   # ($0.14)
    'C640-6F4D-BE02': {'source_region': 'Asia', 'destination_region': 'Oceania'},         # ($0.10)
    'AS-AF-EGRESS':   {'source_region': 'Asia', 'destination_region': 'Africa'},          # ($0.11)

    # PREMIUM & SPLIT TARGETS
    'EBFD-2498-8EA9': {'source_region': 'Asia', 'destination_region': 'Indonesia'},     # ($0.10)
    '9B53-6C38-AFBA':   {'source_region': 'Asia', 'destination_region': 'China (Mainland)'}, # ($0.23)
    '9854-3531-FCDE':   {'source_region': 'Asia', 'destination_region': 'Middle East (Standard)'}, # ($0.11)
    'B70A-99A6-711A':   {'source_region': 'Asia', 'destination_region': 'Middle East (Saudi)'},    # ($0.11)


    # -----------------------------------------------------
    # SOURCE: INDONESIA (Jakarta) - Premium Source
    # -----------------------------------------------------
    '1D79-5169-2E56':   {'source_region': 'Indonesia', 'destination_region': 'Indonesia'},       # ($0.01) - Intra-region
    '8021-454A-2BE3':   {'source_region': 'Indonesia', 'destination_region': 'Asia (Standard)'}, # ($0.10)
    '8021-454A-2BE3':   {'source_region': 'Indonesia', 'destination_region': 'North America'},   # ($0.10)
    '8021-454A-2BE3':   {'source_region': 'Indonesia', 'destination_region': 'Europe'},          # ($0.10)
    'EA6C-EF6E-7DF6':   {'source_region': 'Indonesia', 'destination_region': 'Latin America'},   # ($0.14)
    '741B-73F4-E67A':   {'source_region': 'Indonesia', 'destination_region': 'Oceania'},         # ($0.08)
    'EA6C-EF6E-7DF6': {'source_region': 'Indonesia', 'destination_region': 'Africa'},          # ($0.14)

    # PREMIUM & SPLIT TARGETS
    '9B53-6C38-AFBA':   {'source_region': 'Indonesia', 'destination_region': 'China (Mainland)'}, # ($0.23)
    'DF62-B2DA-6732':   {'source_region': 'Indonesia', 'destination_region': 'Middle East (Standard)'}, # ($0.11)
    'DF62-B2DA-6732':   {'source_region': 'Indonesia', 'destination_region': 'Middle East (Saudi)'},    # ($0.11)


    # -----------------------------------------------------
    # SOURCE: MIDDLE EAST (Standard: Doha, Tel Aviv)
    # -----------------------------------------------------
    '69E4-5D29-05D8': {'source_region': 'Middle East', 'destination_region': 'Middle East (Standard)'}, # ($0.08) - Intra-ME
    '51AF-129D-89F7': {'source_region': 'Middle East', 'destination_region': 'North America'},   # ($0.11)
    '5822-7788-C434': {'source_region': 'Middle East', 'destination_region': 'Europe'},          # ($0.11)
    '6492-9154-E221': {'source_region': 'Middle East', 'destination_region': 'Asia (Standard)'}, # ($0.11)
    'BB3A-575E-B8B9': {'source_region': 'Middle East', 'destination_region': 'Latin America'},   # ($0.14)
    '98B3-2C58-D030':   {'source_region': 'Middle East', 'destination_region': 'Oceania'},         # ($0.11)
    '2718-A5E1-01BB':   {'source_region': 'Middle East', 'destination_region': 'Africa'},          # ($0.11)

    # PREMIUM & SPLIT TARGETS
    '8021-454A-2BE3':   {'source_region': 'Middle East', 'destination_region': 'Indonesia'},        # ($0.11)
    '9B53-6C38-AFBA':   {'source_region': 'Middle East', 'destination_region': 'China (Mainland)'}, # ($0.23)
    'B70A-99A6-711A':   {'source_region': 'Middle East', 'destination_region': 'Middle East (Saudi)'}, # ($0.08) - Intra-ME


    # -----------------------------------------------------
    # SOURCE: MIDDLE EAST (Saudi Arabia - Dammam) - Premium Source
    # -----------------------------------------------------
    'SA-SA-EGRESS':   {'source_region': 'Middle East (Saudi)', 'destination_region': 'Middle East (Saudi)'}, # ($0.01) - Intra-region
    '51AF-129D-89F7':   {'source_region': 'Middle East (Saudi)', 'destination_region': 'North America'},   # ($0.11)
    '5822-7788-C434':   {'source_region': 'Middle East (Saudi)', 'destination_region': 'Europe'},          # ($0.11)
    '6492-9154-E221':   {'source_region': 'Middle East (Saudi)', 'destination_region': 'Asia (Standard)'}, # ($0.11)
    'BB3A-575E-B8B9':   {'source_region': 'Middle East (Saudi)', 'destination_region': 'Latin America'},   # ($0.14)
    '98B3-2C58-D030':   {'source_region': 'Middle East (Saudi)', 'destination_region': 'Oceania'},         # ($0.11)
    '2718-A5E1-01BB':   {'source_region': 'Middle East (Saudi)', 'destination_region': 'Africa'},          # ($0.11)

    # PREMIUM & SPLIT TARGETS
    '8021-454A-2BE3':   {'source_region': 'Middle East (Saudi)', 'destination_region': 'Indonesia'},        # ($0.11)
    '9B53-6C38-AFBA':   {'source_region': 'Middle East (Saudi)', 'destination_region': 'China (Mainland)'}, # ($0.23)
    'B70A-99A6-711A':   {'source_region': 'Middle East (Saudi)', 'destination_region': 'Middle East (Standard)'}, # ($0.08) - Intra-ME


    # -----------------------------------------------------
    # SOURCE: LATIN AMERICA
    # -----------------------------------------------------
    '4D19-85AE-3B4F': {'source_region': 'Latin America', 'destination_region': 'Latin America'}, # ($0.14) - LatAm is expensive
    'D63C-EDCA-4726':   {'source_region': 'Latin America', 'destination_region': 'North America'}, # ($0.14)
    '1EA7-1C33-8290': {'source_region': 'Latin America', 'destination_region': 'Europe'},        # ($0.14)
    '4A15-6077-BDEE': {'source_region': 'Latin America', 'destination_region': 'Asia (Standard)'}, # ($0.14)
    '000B-47CC-2924': {'source_region': 'Latin America', 'destination_region': 'Oceania'},       # ($0.14)
    '3C58-36BC-E0E5':   {'source_region': 'Latin America', 'destination_region': 'Africa'},        # ($0.14)

    # PREMIUM & SPLIT TARGETS
    '65E2-F351-D042': {'source_region': 'Latin America', 'destination_region': 'Indonesia'},     # ($0.14)
    '9B53-6C38-AFBA':   {'source_region': 'Latin America', 'destination_region': 'China (Mainland)'}, # ($0.23)
    '826E-7E07-1AC8':   {'source_region': 'Latin America', 'destination_region': 'Middle East (Standard)'}, # ($0.14)
    '826E-7E07-1AC8':   {'source_region': 'Latin America', 'destination_region': 'Middle East (Saudi)'},    # ($0.14)


    # -----------------------------------------------------
    # SOURCE: OCEANIA
    # -----------------------------------------------------
    'CD69-27C6-8703': {'source_region': 'Oceania', 'destination_region': 'Oceania'},       # ($0.08) - Intra-Oceania
    '7403-02B2-CD31': {'source_region': 'Oceania', 'destination_region': 'North America'}, # ($0.10)
    '34BB-F086-A5A4': {'source_region': 'Oceania', 'destination_region': 'Europe'},        # ($0.10)
    'C4DC-09EC-B2E6':   {'source_region': 'Oceania', 'destination_region': 'Asia (Standard)'}, # ($0.10)
    'A884-21BA-1AD3': {'source_region': 'Oceania', 'destination_region': 'Latin America'}, # ($0.14)
    '5F79-AE1B-1429':   {'source_region': 'Oceania', 'destination_region': 'Africa'},        # ($0.11)

    # PREMIUM & SPLIT TARGETS
    '4776-B57E-CFF6':   {'source_region': 'Oceania', 'destination_region': 'Indonesia'},     # ($0.08) - Slight Discount
    '9B53-6C38-AFBA':   {'source_region': 'Oceania', 'destination_region': 'China (Mainland)'}, # ($0.23)
    'BDC1-9D50-C4EC':   {'source_region': 'Oceania', 'destination_region': 'Middle East (Standard)'}, # ($0.11)
    'BDC1-9D50-C4EC':   {'source_region': 'Oceania', 'destination_region': 'Middle East (Saudi)'},    # ($0.11)
}

# All target SKU IDs
TARGET_SKU_IDS = set(
    list(STORAGE_CAPACITY_SKUS.keys()) + 
    list(OPERATIONS_SKUS.keys()) + 
    list(RETRIEVAL_SKUS.keys()) + 
    list(EARLY_DELETION_SKUS.keys()) + 
    list(EGRESS_SKUS.keys()) +
    list(REPLICATION_SKUS.keys())
)


class CloudStoragePricingSync:
    def __init__(self, credentials_path: str = None):
        if credentials_path and os.path.exists(credentials_path):
            self.credentials = service_account.Credentials.from_service_account_file(
                credentials_path,
                scopes=['https://www.googleapis.com/auth/cloud-billing.readonly']
            )
            self.client = billing_v1.CloudCatalogClient(credentials=self.credentials)
        else:
            self.client = None
            print("Warning: No credentials found, will use default pricing")
        
        self.conn = psycopg2.connect(**DB_CONFIG)
        self.cursor = self.conn.cursor()
    
    def _extract_price(self, sku) -> dict:
        """Extract price from SKU pricing info"""
        try:
            pricing_info = sku.pricing_info[0] if sku.pricing_info else None
            if not pricing_info:
                return {'unit_price': 0, 'description': sku.description}
            
            pricing_expression = pricing_info.pricing_expression
            if not pricing_expression.tiered_rates:
                return {'unit_price': 0, 'description': sku.description}
            
            # Get the paid tier (not the free tier)
            # First tier is often free (0 price), so get the last tier with actual pricing
            unit_price = 0
            for tier in pricing_expression.tiered_rates:
                tier_price = tier.unit_price.units + (tier.unit_price.nanos / 1e9)
                if tier_price > 0:
                    unit_price = tier_price
                    break
            
            # If no paid tier found, use the last tier
            if unit_price == 0 and pricing_expression.tiered_rates:
                tier = pricing_expression.tiered_rates[-1]
                unit_price = tier.unit_price.units + (tier.unit_price.nanos / 1e9)
            
            # For operations pricing, the API returns per-operation price
            # but we store per-1000 operations, so multiply by 1000
            # Check if this is an operations SKU by description
            desc_lower = sku.description.lower()
            if 'operations' in desc_lower or 'class a' in desc_lower or 'class b' in desc_lower:
                unit_price = unit_price * 1000  # Convert to per-1K ops
            
            return {
                'unit_price': unit_price,
                'description': sku.description
            }
        except Exception as e:
            print(f"  Error extracting price: {e}")
            return {'unit_price': 0, 'description': str(sku.description) if hasattr(sku, 'description') else ''}
    
    def sync_all(self):
        """Sync all Cloud Storage pricing from Cloud Billing API"""
        sync_id = self._start_sync_log()
        records_synced = 0
        
        try:
            if not self.client:
                print("No API client, using default pricing from SQL init")
                self._complete_sync_log(sync_id, 0)
                return 0
            
            print("Searching for Cloud Storage SKUs...")
            
            # List all services and find Cloud Storage
            services = self.client.list_services()
            
            for service in services:
                service_name = service.display_name.lower()
                if 'storage' not in service_name:
                    continue
                
                print(f"  Checking service: {service.display_name}")
                
                # List SKUs for this service
                try:
                    skus = self.client.list_skus(parent=service.name)
                    
                    for sku in skus:
                        sku_id = sku.sku_id
                        description = sku.description.lower()
                        
                        # Check if this is a target SKU or matches Cloud Storage patterns
                        if sku_id in TARGET_SKU_IDS or 'cloud storage' in description or 'gcs' in description:
                            price_info = self._extract_price(sku)
                            
                            if sku_id in STORAGE_CAPACITY_SKUS:
                                self._upsert_capacity(sku_id, STORAGE_CAPACITY_SKUS[sku_id], price_info)
                                print(f"    [Capacity] {STORAGE_CAPACITY_SKUS[sku_id]['storage_class']}: ${price_info['unit_price']}")
                                records_synced += 1
                            elif sku_id in OPERATIONS_SKUS:
                                self._upsert_operations(sku_id, OPERATIONS_SKUS[sku_id], price_info)
                                print(f"    [Operations] Class {OPERATIONS_SKUS[sku_id]['operation_class']}: ${price_info['unit_price']}")
                                records_synced += 1
                            elif sku_id in RETRIEVAL_SKUS:
                                self._upsert_retrieval(sku_id, RETRIEVAL_SKUS[sku_id], price_info)
                                print(f"    [Retrieval] {RETRIEVAL_SKUS[sku_id]['storage_class']}: ${price_info['unit_price']}")
                                records_synced += 1
                            elif sku_id in EARLY_DELETION_SKUS:
                                self._upsert_early_deletion(sku_id, EARLY_DELETION_SKUS[sku_id], price_info)
                                print(f"    [Early Delete] {EARLY_DELETION_SKUS[sku_id]['storage_class']}: ${price_info['unit_price']}")
                                records_synced += 1
                            elif sku_id in EGRESS_SKUS:
                                self._upsert_egress(sku_id, EGRESS_SKUS[sku_id], price_info)
                                print(f"    [Egress] {EGRESS_SKUS[sku_id]['source_region']} to {EGRESS_SKUS[sku_id]['destination_region']}: ${price_info['unit_price']}")
                                records_synced += 1
                            elif sku_id in REPLICATION_SKUS:
                                self._upsert_replication(sku_id, REPLICATION_SKUS[sku_id], price_info)
                                print(f"    [Replication] {REPLICATION_SKUS[sku_id]['region']}: ${price_info['unit_price']}")
                                records_synced += 1
                            else:
                                # Try to match by description pattern
                                self._handle_sku_by_description(sku_id, sku.description, price_info)
                                records_synced += 1
                                
                except Exception as e:
                    print(f"    Error listing SKUs: {e}")
                    self.conn.rollback()  # Rollback to clear aborted transaction state
                    continue
            
            self._complete_sync_log(sync_id, records_synced)
            print(f"[{datetime.now()}] Cloud Storage sync completed. {records_synced} records updated.")
            return records_synced
            
        except Exception as e:
            print(f"Sync failed: {e}")
            self.conn.rollback()  # Rollback aborted transaction before updating log
            self.cursor.execute("""
                UPDATE cloud_storage_sync_log 
                SET sync_completed_at = %s, status = 'failed', error_message = %s
                WHERE id = %s
            """, (datetime.now(), str(e), sync_id))
            self.conn.commit()
            raise
    
    def _start_sync_log(self) -> int:
        self.cursor.execute("""
            INSERT INTO cloud_storage_sync_log (sync_started_at, status)
            VALUES (%s, 'running') RETURNING id
        """, (datetime.now(),))
        sync_id = self.cursor.fetchone()[0]
        self.conn.commit()
        return sync_id
    
    def _complete_sync_log(self, sync_id: int, records: int):
        self.cursor.execute("""
            UPDATE cloud_storage_sync_log 
            SET sync_completed_at = %s, status = 'completed', records_synced = %s
            WHERE id = %s
        """, (datetime.now(), records, sync_id))
        self.conn.commit()
    
    def _upsert_capacity(self, sku_id: str, config: dict, price_info: dict):
        self.cursor.execute("""
            INSERT INTO cloud_storage_capacity_pricing 
                (sku_id, storage_class, location_type, region, unit_price, description, updated_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (sku_id) DO UPDATE SET
                unit_price = EXCLUDED.unit_price,
                description = EXCLUDED.description,
                updated_at = EXCLUDED.updated_at
        """, (
            sku_id, config['storage_class'], config['location_type'], 
            config.get('region', ''), price_info['unit_price'], 
            price_info['description'], datetime.now()
        ))
        self.conn.commit()
    
    def _upsert_operations(self, sku_id: str, config: dict, price_info: dict):
        self.cursor.execute("""
            INSERT INTO cloud_storage_operations_pricing 
                (sku_id, operation_class, storage_class, location_type, unit_price, description, updated_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (sku_id) DO UPDATE SET
                unit_price = EXCLUDED.unit_price,
                description = EXCLUDED.description,
                updated_at = EXCLUDED.updated_at
        """, (
            sku_id, config['operation_class'], config['storage_class'], 
            config['location_type'], price_info['unit_price'], 
            price_info['description'], datetime.now()
        ))
        self.conn.commit()
    
    def _upsert_retrieval(self, sku_id: str, config: dict, price_info: dict):
        self.cursor.execute("""
            INSERT INTO cloud_storage_retrieval_pricing 
                (sku_id, storage_class, unit_price, description, updated_at)
            VALUES (%s, %s, %s, %s, %s)
            ON CONFLICT (sku_id) DO UPDATE SET
                unit_price = EXCLUDED.unit_price,
                description = EXCLUDED.description,
                updated_at = EXCLUDED.updated_at
        """, (
            sku_id, config['storage_class'], price_info['unit_price'], 
            price_info['description'], datetime.now()
        ))
        self.conn.commit()
    
    def _upsert_early_deletion(self, sku_id: str, config: dict, price_info: dict):
        self.cursor.execute("""
            INSERT INTO cloud_storage_early_deletion_pricing 
                (sku_id, storage_class, location_type, region, min_retention_days, unit_price, description, updated_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (sku_id) DO UPDATE SET
                unit_price = EXCLUDED.unit_price,
                description = EXCLUDED.description,
                updated_at = EXCLUDED.updated_at
        """, (
            sku_id, config['storage_class'], config['location_type'], 
            config.get('region', ''), config['min_retention_days'],
            price_info['unit_price'], price_info['description'], datetime.now()
        ))
        self.conn.commit()
    
    def _upsert_egress(self, sku_id: str, config: dict, price_info: dict):
        self.cursor.execute("""
            INSERT INTO cloud_storage_egress_pricing 
                (sku_id, source_region, destination_region, unit_price, description, updated_at)
            VALUES (%s, %s, %s, %s, %s, %s)
            ON CONFLICT (sku_id) DO UPDATE SET
                unit_price = EXCLUDED.unit_price,
                description = EXCLUDED.description,
                updated_at = EXCLUDED.updated_at
        """, (
            sku_id, config['source_region'], config['destination_region'],
            price_info['unit_price'], price_info['description'], datetime.now()
        ))
        self.conn.commit()
    
    def _upsert_replication(self, sku_id: str, config: dict, price_info: dict):
        self.cursor.execute("""
            INSERT INTO cloud_storage_replication_pricing 
                (sku_id, region, transfer_type, unit_price, description, updated_at)
            VALUES (%s, %s, %s, %s, %s, %s)
            ON CONFLICT (sku_id) DO UPDATE SET
                unit_price = EXCLUDED.unit_price,
                description = EXCLUDED.description,
                updated_at = EXCLUDED.updated_at
        """, (
            sku_id, config['region'], config.get('type', 'write'),
            price_info['unit_price'], price_info['description'], datetime.now()
        ))
        self.conn.commit()
    
    def _handle_sku_by_description(self, sku_id: str, description: str, price_info: dict):
        """Handle SKUs by matching description patterns - discovers SKUs dynamically"""
        desc_lower = description.lower()
        
        # Network egress patterns - discover dynamically
        if 'egress' in desc_lower or 'network' in desc_lower or 'download' in desc_lower:
            source_region, dest_region = self._parse_egress_regions(desc_lower)
            if source_region and dest_region:
                self._upsert_egress(sku_id, {
                    'source_region': source_region,
                    'destination_region': dest_region
                }, price_info)
                print(f"    [Egress-Discovered] {source_region} -> {dest_region}: ${price_info['unit_price']}")
                return
        
        # Data retrieval patterns
        if 'retrieval' in desc_lower or 'data retrieval' in desc_lower:
            storage_class = 'Standard'
            if 'nearline' in desc_lower:
                storage_class = 'Nearline'
            elif 'coldline' in desc_lower:
                storage_class = 'Coldline'
            elif 'archive' in desc_lower:
                storage_class = 'Archive'
            self._upsert_retrieval(sku_id, {'storage_class': storage_class}, price_info)
            print(f"    [Retrieval-Discovered] {storage_class}: ${price_info['unit_price']}")
            return
        
        # Operations patterns
        if 'class a' in desc_lower or 'class b' in desc_lower:
            op_class = 'A' if 'class a' in desc_lower else 'B'
            storage_class = 'Standard'
            if 'nearline' in desc_lower:
                storage_class = 'Nearline'
            elif 'coldline' in desc_lower:
                storage_class = 'Coldline'
            elif 'archive' in desc_lower:
                storage_class = 'Archive'
            self._upsert_operations(sku_id, {
                'operation_class': op_class,
                'storage_class': storage_class,
                'location_type': 'Regional'
            }, price_info)
            print(f"    [Ops-Discovered] Class {op_class} {storage_class}: ${price_info['unit_price']}")
            return
        
        # Storage capacity patterns
        if 'storage' in desc_lower:
            storage_class = 'Standard'
            if 'nearline' in desc_lower:
                storage_class = 'Nearline'
            elif 'coldline' in desc_lower:
                storage_class = 'Coldline'
            elif 'archive' in desc_lower:
                storage_class = 'Archive'
            
            location_type = 'Region'
            if 'multi' in desc_lower:
                location_type = 'Multi-region'
            elif 'dual' in desc_lower:
                location_type = 'Dual-region'
            
            self._upsert_capacity(sku_id, {
                'storage_class': storage_class,
                'location_type': location_type,
                'region': ''
            }, price_info)
            print(f"    [Capacity-Discovered] {storage_class} {location_type}: ${price_info['unit_price']}")
    
    def _parse_egress_regions(self, desc_lower: str) -> tuple:
        """Parse source and destination regions from egress SKU description"""
        # Region mappings from description keywords
        region_keywords = {
            'north america': 'North America',
            'americas': 'North America',
            'northern america': 'North America',
            'us': 'North America',
            'europe': 'Europe',
            'emea': 'Europe',
            'eu': 'Europe',
            'asia': 'Asia',
            'apac': 'Asia',
            'asia pacific': 'Asia',
            'oceania': 'Oceania',
            'australia': 'Oceania',
            'indonesia': 'Indonesia',
            'middle east': 'Middle East',
            'latin america': 'Latin America',
            'south america': 'Latin America',
            'internet': 'Internet',
            'worldwide': 'Internet',
        }
        
        source_region = None
        dest_region = None
        
        # Pattern: "from X to Y" or "X to Y"
        if ' to ' in desc_lower:
            parts = desc_lower.split(' to ')
            for keyword, region in region_keywords.items():
                if keyword in parts[0]:
                    source_region = region
                    break
            for keyword, region in region_keywords.items():
                if keyword in parts[-1]:
                    dest_region = region
                    break
        
        # Pattern: "inter-region within X" or "within X"
        elif 'inter-region' in desc_lower or 'inter region' in desc_lower:
            for keyword, region in region_keywords.items():
                if keyword in desc_lower:
                    source_region = region
                    dest_region = region
                    break
        
        # Pattern: "egress to internet from X"
        elif 'internet' in desc_lower:
            dest_region = 'Internet'
            for keyword, region in region_keywords.items():
                if keyword != 'internet' and keyword in desc_lower:
                    source_region = region
                    break
        
        return source_region, dest_region
    
    def close(self):
        self.cursor.close()
        self.conn.close()


if __name__ == '__main__':
    credentials_path = sys.argv[1] if len(sys.argv) > 1 else None
    
    syncer = CloudStoragePricingSync(credentials_path)
    try:
        syncer.sync_all()
    finally:
        syncer.close()
