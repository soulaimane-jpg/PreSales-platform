#!/bin/bash
# Custom Neo4j entrypoint that restores backup before starting

set -e

BACKUP_DIR="/backups"
DATA_DIR="/data/databases/neo4j"

echo "🔍 PiSales Neo4j - Checking for backup restore..."

# Check if database already has data
if [ -d "$DATA_DIR" ] && [ "$(ls -A $DATA_DIR 2>/dev/null)" ]; then
    echo "✅ Database already has data, skipping restore"
else
    # Find the latest backup (folder-based backup from docker cp)
    LATEST_DB_BACKUP=$(ls -td ${BACKUP_DIR}/neo4j_databases_* 2>/dev/null | head -1)
    LATEST_TX_BACKUP=$(ls -td ${BACKUP_DIR}/neo4j_transactions_* 2>/dev/null | head -1)

    if [ -n "$LATEST_DB_BACKUP" ]; then
        echo "📦 Found backup: $LATEST_DB_BACKUP"

        # Create data directories if they don't exist
        mkdir -p /data/databases
        mkdir -p /data/transactions

        # Restore database files
        echo "🔄 Restoring database files..."
        if [ -d "$LATEST_DB_BACKUP/neo4j" ]; then
            cp -r "$LATEST_DB_BACKUP/neo4j" /data/databases/
            echo "✅ Database files restored from neo4j subfolder"
        elif [ -d "$LATEST_DB_BACKUP" ]; then
            # Copy all contents
            cp -r "$LATEST_DB_BACKUP"/* /data/databases/ 2>/dev/null || true
            echo "✅ Database files restored"
        fi

        # Restore transaction logs if available
        if [ -n "$LATEST_TX_BACKUP" ] && [ -d "$LATEST_TX_BACKUP" ]; then
            echo "🔄 Restoring transaction logs..."
            if [ -d "$LATEST_TX_BACKUP/neo4j" ]; then
                cp -r "$LATEST_TX_BACKUP/neo4j" /data/transactions/
            else
                cp -r "$LATEST_TX_BACKUP"/* /data/transactions/ 2>/dev/null || true
            fi
            echo "✅ Transaction logs restored"
        fi

        # Set proper permissions
        chown -R neo4j:neo4j /data 2>/dev/null || true

        echo "✅ Neo4j backup restore complete!"
    else
        echo "ℹ️  No backup found in $BACKUP_DIR, starting with fresh database"
    fi
fi

echo "🚀 Starting Neo4j..."

# Call the original Neo4j entrypoint
exec /startup/docker-entrypoint.sh neo4j
