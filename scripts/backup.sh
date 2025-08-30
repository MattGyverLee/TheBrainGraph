#!/bin/bash
set -e

# Configuration
BACKUP_DIR="./backups"
DATE=$(date +%Y%m%d_%H%M%S)
NEO4J_CONTAINER="thebrain-neo4j"
NEO4J_DATABASE="${NEO4J_DATABASE:-thebrain}"

echo "🗄️  Creating backup of TheBrain GraphQL Gateway data..."

# Create backup directory
mkdir -p "$BACKUP_DIR"

# Check if Neo4j container is running
if ! docker ps | grep -q "$NEO4J_CONTAINER"; then
    echo "❌ Neo4j container is not running"
    echo "   Start with: docker-compose up -d neo4j"
    exit 1
fi

# Create database dump
echo "📦 Creating Neo4j database dump..."
DUMP_FILE="thebrain_${DATE}.dump"

docker-compose exec -T neo4j neo4j-admin database dump "$NEO4J_DATABASE" \
    --to-path=/tmp --overwrite-destination=true

# Copy dump file from container
docker cp "${NEO4J_CONTAINER}:/tmp/${NEO4J_DATABASE}.dump" "$BACKUP_DIR/$DUMP_FILE"

# Create metadata file
echo "📝 Creating backup metadata..."
cat > "$BACKUP_DIR/${DUMP_FILE}.meta" << EOF
{
  "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "database": "$NEO4J_DATABASE",
  "version": "$(docker-compose exec -T neo4j neo4j --version | head -1)",
  "dump_file": "$DUMP_FILE",
  "size_bytes": $(stat -f%z "$BACKUP_DIR/$DUMP_FILE" 2>/dev/null || stat -c%s "$BACKUP_DIR/$DUMP_FILE"),
  "description": "Neo4j database dump containing cached TheBrain data"
}
EOF

# Get cache statistics
echo "📊 Collecting cache statistics..."
if curl -s "http://localhost:${APP_PORT:-4000}/health" > "$BACKUP_DIR/${DUMP_FILE}.stats" 2>/dev/null; then
    echo "✅ Cache statistics saved"
else
    echo "⚠️  Could not collect cache statistics (application may be down)"
fi

# Compress backup files
echo "🗜️  Compressing backup..."
cd "$BACKUP_DIR"
tar -czf "backup_${DATE}.tar.gz" "$DUMP_FILE" "${DUMP_FILE}.meta" "${DUMP_FILE}.stats" 2>/dev/null || true

# Clean up individual files
rm -f "$DUMP_FILE" "${DUMP_FILE}.meta" "${DUMP_FILE}.stats"

cd ..

# Display backup information
BACKUP_FILE="$BACKUP_DIR/backup_${DATE}.tar.gz"
BACKUP_SIZE=$(stat -f%z "$BACKUP_FILE" 2>/dev/null || stat -c%s "$BACKUP_FILE")
BACKUP_SIZE_MB=$(echo "scale=2; $BACKUP_SIZE / 1024 / 1024" | bc -l 2>/dev/null || echo "Unknown")

echo ""
echo "✅ Backup completed successfully!"
echo "   File: $BACKUP_FILE"
echo "   Size: ${BACKUP_SIZE_MB}MB"
echo "   Database: $NEO4J_DATABASE"
echo ""
echo "📋 To restore this backup:"
echo "   1. Stop the application: docker-compose down"
echo "   2. Extract backup: tar -xzf $BACKUP_FILE -C $BACKUP_DIR"
echo "   3. Restore database: ./scripts/restore.sh $DUMP_FILE"
echo "   4. Start application: docker-compose up -d"
echo ""

# Clean up old backups (keep last 5)
echo "🧹 Cleaning up old backups (keeping last 5)..."
cd "$BACKUP_DIR"
ls -t backup_*.tar.gz 2>/dev/null | tail -n +6 | xargs rm -f || true
cd ..

echo "🎉 Backup process completed!"