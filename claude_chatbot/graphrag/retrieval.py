from __future__ import annotations

from typing import Any, Dict, List, Optional

from neo4j import GraphDatabase

from .embeddings_jina import get_jina_client_from_env


class Neo4jVectorRetriever:
    def __init__(
        self,
        uri: str,
        username: str,
        password: str,
        index_name: str = "chunk_embedding",
        embedding_dim: int = 2048,
    ):
        self._driver = GraphDatabase.driver(uri, auth=(username, password))
        self._index_name = index_name
        self._embedding_dim = embedding_dim
        self._ensure_vector_index()

    def close(self) -> None:
        self._driver.close()

    def _ensure_vector_index(self) -> None:
        # Create vector index if missing using Neo4j 5.x compatible syntax
        try:
            with self._driver.session() as s:
                # Check if index exists using SHOW INDEXES (Neo4j 5.x)
                result = s.run("SHOW INDEXES YIELD name, type WHERE name = $name", name=self._index_name)
                exists = any(True for _ in result)
                
                if not exists:
                    # Create vector index
                    create_cypher = f"""
                    CREATE VECTOR INDEX {self._index_name} IF NOT EXISTS
                    FOR (c:Chunk) ON (c.embedding)
                    OPTIONS {{indexConfig: {{
                        `vector.dimensions`: {self._embedding_dim},
                        `vector.similarity_function`: 'cosine'
                    }}}}
                    """
                    s.run(create_cypher)
        except Exception:
            # Best-effort: index creation may fail if not supported or already exists
            pass

    def retrieve(self, query: str, top_k: int = 6) -> List[Dict[str, Any]]:
        jina = get_jina_client_from_env()
        if jina is None:
            return []
        embedding = jina.embed_query(query)
        cypher = """
        CALL db.index.vector.queryNodes($index_name, $k, $embedding)
        YIELD node, score
        RETURN node, score
        """
        out: List[Dict[str, Any]] = []
        with self._driver.session() as s:
            res = s.run(cypher, index_name=self._index_name, k=top_k, embedding=embedding)
            for rec in res:
                n = rec["node"]
                score = float(rec["score"] or 0.0)
                props = dict(n)
                out.append(
                    {
                        "text": props.get("text") or "",
                        "score": score,
                        "metadata": {
                            "source": props.get("source"),
                            "chunk_id": props.get("id"),
                            "page": props.get("page"),
                        },
                    }
                )
        return out


_NEO4J_RETRIEVER: Optional[Neo4jVectorRetriever] = None


def get_vector_retriever_from_env() -> Optional[Neo4jVectorRetriever]:
    import os

    global _NEO4J_RETRIEVER
    if _NEO4J_RETRIEVER is not None:
        return _NEO4J_RETRIEVER

    uri = os.getenv("NEO4J_URI")
    username = os.getenv("NEO4J_USERNAME")
    password = os.getenv("NEO4J_PASSWORD")
    if not uri or not username or not password:
        return None

    if get_jina_client_from_env() is None:
        return None

    _NEO4J_RETRIEVER = Neo4jVectorRetriever(uri=uri, username=username, password=password)
    return _NEO4J_RETRIEVER
