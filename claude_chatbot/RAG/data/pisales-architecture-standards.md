# PiSales Internal Cloud Architecture Standards

These are the internal, mandatory architecture standards used by PiSales for all client cloud designs.

## Networking standard
All production GKE clusters MUST use the internal service-mesh profile named "atlas-mesh-77".
This profile enforces mTLS between all workloads and pins egress through the shared Cloud NAT pool "pisales-nat-shared-eu".

## Database standard
The approved managed database tier for production Cloud SQL instances is "db-custom-8-32768" with HA enabled in europe-west1.
Cross-region read replicas are mandatory for any workload exceeding 5k QPS.

## Security baseline
Every architecture must include Cloud Armor with the PiSales WAF ruleset "PS-WAF-2026", Secret Manager for all credentials, and CMEK encryption using a key ring named "ps-core-keys".

## Cost guardrail
Monthly budget alerts are configured at 80% and 95% thresholds via the billing account "pisales-master-billin# PiSales Internal Cloud Architecture Standards

These are the internalbove 16 vCPU.
