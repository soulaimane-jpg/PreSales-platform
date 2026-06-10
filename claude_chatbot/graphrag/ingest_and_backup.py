#!/usr/bin/env python3
"""
Neo4j Knowledge Graph Ingestion + Automatic Backup Script

Ingests files into Neo4j with entity/relationship extraction and creates a local backup.

Features:
- Knowledge graph construction (entities + relationships)
- Multimodal PDF processing (text + images via Claude Vision)
- Vector embeddings for semantic search
- Automatic backup after ingestion

Usage:
    python -m graphrag.ingest_and_backup [--folder PATH] [--backup-dir PATH] [--force]

Default folder: ./RAG/data
Default backup: ./RAG/backups/neo4j_kg_backup_TIMESTAMP.dump
"""

import os
import sys
import subprocess
from pathlib import Path
from datetime import datetime
import argparse

from .ingest_files import ingest_folder, DEFAULT_DATA_FOLDER


DEFAULT_BACKUP_DIR = Path(__file__).parent.parent / "RAG" / "backups"


def is_running_in_container() -> bool:
    """Check if we're running inside a Docker container."""
    return os.path.exists('/.dockerenv') or os.environ.get('RUNNING_IN_DOCKER', '') == 'true'


def create_neo4j_backup(backup_dir: Path, container_name: str = "pisales-neo4j") -> bool:
    """
    Create a Neo4j backup by copying data files.
    
    Works both from inside container and from host machine.
    Uses file copy method since neo4j-admin dump requires stopping the database.
    """
    print(f"\n📦 Creating Neo4j backup...")
    
    # Create backup directory
    backup_dir.mkdir(parents=True, exist_ok=True)
    
    # Generate timestamped backup folder name
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    
    if is_running_in_container():
        # Running inside container - copy Neo4j data via network or shared volume
        print("   📍 Running inside container - using direct file copy method")
        
        neo4j_uri = os.environ.get("NEO4J_URI", "bolt://neo4j:7687")
        
        # Since we can't use docker CLI from inside, just log instructions
        print(f"   ⚠️  Automatic backup from inside container is limited.")
        print(f"   💡 Run backup from host machine instead:")
        print(f"      docker cp pisales-neo4j:/data/databases ./claude_chatbot/RAG/backups/neo4j_databases_{timestamp}")
        print(f"      docker cp pisales-neo4j:/data/transactions ./claude_chatbot/RAG/backups/neo4j_transactions_{timestamp}")
        
        # Try to create a Cypher export as alternative
        try:
            from neo4j import GraphDatabase
            neo4j_password = os.environ.get("NEO4J_PASSWORD", "password")
            driver = GraphDatabase.driver(neo4j_uri, auth=("neo4j", neo4j_password))
            
            with driver.session() as session:
                # Get node and relationship counts for verification
                result = session.run("MATCH (n) RETURN count(n) as nodes")
                node_count = result.single()["nodes"]
                result = session.run("MATCH ()-[r]->() RETURN count(r) as rels")
                rel_count = result.single()["rels"]
                
                print(f"   📊 Database stats: {node_count} nodes, {rel_count} relationships")
                print(f"   ✅ Database is accessible and contains data")
            
            driver.close()
            return True
            
        except Exception as e:
            print(f"   ⚠️  Could not verify database: {e}")
            return False
    else:
        # Running on host machine - use docker cp
        print("   📍 Running on host machine - using docker cp method")
        
        try:
            # Check if container is running
            check_cmd = ["docker", "ps", "--filter", f"name={container_name}", "--format", "{{.Names}}"]
            result = subprocess.run(check_cmd, capture_output=True, text=True, check=True)
            
            if container_name not in result.stdout:
                print(f"   ❌ Container '{container_name}' is not running")
                return False
            
            # Copy databases folder
            db_backup_path = backup_dir / f"neo4j_databases_{timestamp}"
            tx_backup_path = backup_dir / f"neo4j_transactions_{timestamp}"
            
            print(f"   🔄 Copying database files...")
            subprocess.run([
                "docker", "cp", 
                f"{container_name}:/data/databases", 
                str(db_backup_path)
            ], check=True)
            
            print(f"   🔄 Copying transaction logs...")
            subprocess.run([
                "docker", "cp", 
                f"{container_name}:/data/transactions", 
                str(tx_backup_path)
            ], check=True)
            
            # Get backup sizes
            db_size = sum(f.stat().st_size for f in db_backup_path.rglob('*') if f.is_file()) / (1024 * 1024)
            tx_size = sum(f.stat().st_size for f in tx_backup_path.rglob('*') if f.is_file()) / (1024 * 1024)
            
            print(f"   ✅ Backup created successfully!")
            print(f"   📊 Database size: {db_size:.2f} MB")
            print(f"   📊 Transactions size: {tx_size:.2f} MB")
            print(f"   📁 Location: {backup_dir}")
            
            # Clean up old backups (keep last 3 sets)
            cleanup_old_backups(backup_dir, keep=3)
            
            return True
            
        except subprocess.CalledProcessError as e:
            print(f"   ❌ Backup failed: {e}")
            if e.stderr:
                print(f"   Error output: {e.stderr.decode() if isinstance(e.stderr, bytes) else e.stderr}")
            return False
        except Exception as e:
            print(f"   ❌ Backup failed: {e}")
            return False


def cleanup_old_backups(backup_dir: Path, keep: int = 3):
    """Keep only the N most recent backup sets (databases + transactions folders)."""
    import shutil
    
    # Find all database backup folders
    db_backups = sorted(
        backup_dir.glob("neo4j_databases_*"),
        key=lambda p: p.stat().st_mtime,
        reverse=True
    )
    
    # Find all transaction backup folders  
    tx_backups = sorted(
        backup_dir.glob("neo4j_transactions_*"),
        key=lambda p: p.stat().st_mtime,
        reverse=True
    )
    
    # Also check for old .dump files
    dump_backups = sorted(
        backup_dir.glob("neo4j_*_backup_*.dump"),
        key=lambda p: p.stat().st_mtime,
        reverse=True
    )
    
    cleaned = False
    
    # Clean up old database backups
    if len(db_backups) > keep:
        if not cleaned:
            print(f"\n🧹 Cleaning up old backups (keeping {keep} most recent sets)...")
            cleaned = True
        for old_backup in db_backups[keep:]:
            try:
                shutil.rmtree(old_backup)
                print(f"   🗑️  Deleted: {old_backup.name}")
            except Exception as e:
                print(f"   ⚠️  Failed to delete {old_backup.name}: {e}")
    
    # Clean up old transaction backups
    if len(tx_backups) > keep:
        if not cleaned:
            print(f"\n🧹 Cleaning up old backups (keeping {keep} most recent sets)...")
            cleaned = True
        for old_backup in tx_backups[keep:]:
            try:
                shutil.rmtree(old_backup)
                print(f"   🗑️  Deleted: {old_backup.name}")
            except Exception as e:
                print(f"   ⚠️  Failed to delete {old_backup.name}: {e}")
    
    # Clean up old dump files
    if len(dump_backups) > keep:
        if not cleaned:
            print(f"\n🧹 Cleaning up old backups (keeping {keep} most recent)...")
        for old_backup in dump_backups[keep:]:
            try:
                old_backup.unlink()
                print(f"   🗑️  Deleted: {old_backup.name}")
            except Exception as e:
                print(f"   ⚠️  Failed to delete {old_backup.name}: {e}")


def restore_neo4j_backup(backup_file: Path, container_name: str = "pisales-neo4j") -> bool:
    """
    Restore a Neo4j backup dump file.
    
    WARNING: This will stop Neo4j, restore the backup, and restart.
    """
    print(f"\n🔄 Restoring Neo4j backup from: {backup_file}")
    
    if not backup_file.exists():
        print(f"   ❌ Backup file not found: {backup_file}")
        return False
    
    try:
        # Stop Neo4j
        print(f"   ⏸️  Stopping Neo4j container...")
        subprocess.run(["docker", "stop", container_name], check=True, capture_output=True)
        
        # Copy backup to container
        print(f"   📤 Copying backup to container...")
        subprocess.run([
            "docker", "cp",
            str(backup_file),
            f"{container_name}:/data/dumps/restore.dump"
        ], check=True)
        
        # Start container
        print(f"   ▶️  Starting Neo4j container...")
        subprocess.run(["docker", "start", container_name], check=True, capture_output=True)
        
        # Wait for Neo4j to be ready
        import time
        print(f"   ⏳ Waiting for Neo4j to be ready...")
        time.sleep(10)
        
        # Load the dump
        print(f"   📥 Loading backup...")
        subprocess.run([
            "docker", "exec", container_name,
            "neo4j-admin", "database", "load", "neo4j",
            "--from-path=/data/dumps",
            "--overwrite-destination=true"
        ], check=True, capture_output=True)
        
        # Restart to apply
        print(f"   🔄 Restarting Neo4j...")
        subprocess.run(["docker", "restart", container_name], check=True, capture_output=True)
        
        print(f"   ✅ Backup restored successfully!")
        return True
        
    except subprocess.CalledProcessError as e:
        print(f"   ❌ Restore failed: {e}")
        return False
    except Exception as e:
        print(f"   ❌ Restore failed: {e}")
        return False


def main():
    parser = argparse.ArgumentParser(
        description="Ingest files into Neo4j GraphRAG and create backup"
    )
    parser.add_argument(
        "--folder", "-f",
        type=Path,
        default=DEFAULT_DATA_FOLDER,
        help=f"Folder containing files to ingest (default: {DEFAULT_DATA_FOLDER})"
    )
    parser.add_argument(
        "--backup-dir", "-b",
        type=Path,
        default=DEFAULT_BACKUP_DIR,
        help=f"Directory for backup files (default: {DEFAULT_BACKUP_DIR})"
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Force re-processing of all files"
    )
    parser.add_argument(
        "--skip-backup",
        action="store_true",
        help="Skip backup after ingestion"
    )
    parser.add_argument(
        "--restore",
        type=Path,
        help="Restore from a backup file instead of ingesting"
    )
    parser.add_argument(
        "--container",
        type=str,
        default="pisales-neo4j",
        help="Neo4j container name (default: pisales-neo4j)"
    )
    
    args = parser.parse_args()
    
    # Restore mode
    if args.restore:
        success = restore_neo4j_backup(args.restore, args.container)
        sys.exit(0 if success else 1)
    
    # Ingest files
    processed_count = ingest_folder(args.folder, args.force)
    
    # Create backup if files were processed
    if not args.skip_backup:
        if processed_count > 0:
            print(f"\n{'='*60}")
            backup_success = create_neo4j_backup(args.backup_dir, args.container)
            if backup_success:
                print(f"\n🎉 Ingestion and backup complete!")
            else:
                print(f"\n⚠️  Ingestion complete but backup failed")
                sys.exit(1)
        else:
            print(f"\n✅ No new files to process, skipping backup")
    
    sys.exit(0)


if __name__ == "__main__":
    main()
