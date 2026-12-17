from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from app.config import settings
from app.rag.embeddings import embed_query, embed_texts

COLLECTION_NAME = "literamind_papers"


@dataclass
class RetrievedChunk:
    chunk_id: str
    document_id: str
    paper_title: str
    page_number: int
    text: str
    distance: float


_client: Any = None


def get_collection():
    global _client
    if _client is None:
        import chromadb

        _client = chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIR)
    return _client.get_or_create_collection(
        name=COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"},
    )


def upsert_document_chunks(
    chunks: List[Dict[str, Any]],
) -> int:
    if not chunks:
        return 0
    collection = get_collection()
    ids = [c["chunk_id"] for c in chunks]
    documents = [c["text"] for c in chunks]
    metadatas = [
        {
            "document_id": str(c["document_id"]),
            "paper_title": str(c["paper_title"]),
            "page_number": int(c["page_number"]),
            "chunk_id": str(c["chunk_id"]),
            "user_id": str(c["user_id"]),
        }
        for c in chunks
    ]
    embeddings = embed_texts(documents)
    collection.upsert(
        ids=ids,
        documents=documents,
        embeddings=embeddings,
        metadatas=metadatas,
    )
    return len(chunks)


def delete_document_chunks(user_id: str, document_id: str) -> None:
    collection = get_collection()
    collection.delete(
        where={
            "$and": [
                {"user_id": {"$eq": str(user_id)}},
                {"document_id": {"$eq": str(document_id)}},
            ]
        }
    )


def query_chunks(
    user_id: str,
    query: str,
    paper_ids: Optional[List[str]] = None,
    top_k: int = 8,
) -> List[RetrievedChunk]:
    collection = get_collection()
    if collection.count() == 0:
        return []

    query_embedding = embed_query(query)

    if paper_ids:
        if len(paper_ids) == 1:
            where_filter: Dict[str, Any] = {
                "$and": [
                    {"user_id": {"$eq": str(user_id)}},
                    {"document_id": {"$eq": str(paper_ids[0])}},
                ]
            }
        else:
            where_filter = {
                "$and": [
                    {"user_id": {"$eq": str(user_id)}},
                    {"document_id": {"$in": [str(pid) for pid in paper_ids]}},
                ]
            }
    else:
        where_filter = {"user_id": {"$eq": str(user_id)}}

    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=top_k,
        where=where_filter,
        include=["documents", "metadatas", "distances"],
    )

    docs = (results.get("documents") or [[]])[0]
    metas = (results.get("metadatas") or [[]])[0]
    dists = (results.get("distances") or [[]])[0]

    retrieved: List[RetrievedChunk] = []
    for text, meta, dist in zip(docs, metas, dists):
        if not meta:
            continue
        retrieved.append(
            RetrievedChunk(
                chunk_id=str(meta.get("chunk_id", "")),
                document_id=str(meta.get("document_id", "")),
                paper_title=str(meta.get("paper_title", "Untitled Paper")),
                page_number=int(meta.get("page_number", 1)),
                text=text or "",
                distance=float(dist),
            )
        )
    return retrieved
