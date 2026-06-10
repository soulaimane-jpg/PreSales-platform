FROM neo4j:5.26

# Copy the restore script
COPY restore-backup.sh /restore-backup.sh
RUN chmod +x /restore-backup.sh

# Create custom entrypoint that runs restore then starts neo4j
COPY docker-entrypoint.sh /custom-entrypoint.sh
RUN chmod +x /custom-entrypoint.sh

ENTRYPOINT ["/custom-entrypoint.sh"]
