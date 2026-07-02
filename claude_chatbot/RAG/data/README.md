# Diana AI Knowledge Base - Data Folder

Drop your files here to be embedded into Neo4j for Diana to use.

## Supported File Types
- **PDF** (.pdf) - Technical documents, guides, best practices
- **Text** (.txt) - Plain text files
- **Markdown** (.md) - Documentation files
- **Word** (.docx) - Microsoft Word documents

## How to Ingest Files

### Option 1: From inside the backend container
```bash
docker compose exec backend python -m graphrag.ingest_files
```

### Option 2: Force re-process all files
```bash
docker compose exec backend python -m graphrag.ingest_files --force
```

### Option 3: Custom folder
```bash
docker compose exec backend python -m graphrag.ingest_files --folder /path/to/folder
```

## What Happens During Ingestion

1. **Text Extraction** - Text is extracted from PDFs/DOCX files
2. **Chunking** - Text is split into ~1500 character chunks with overlap
3. **Embedding** - Each chunk is embedded with Jina (2048-d vectors)
4. **Storage** - Chunks are stored in Neo4j with vector index

## After Ingestion

Diana will automatically use the knowledge from these files when you chat with her.
She queries Neo4j GraphRAG on every message to find relevant context.

## Example Files to Add

- Cloud architecture best practices guides
- GCP/AWS/Azure documentation
- Solution architecture patterns
- Presales playbooks
- Technical reference documents
- Case studies
