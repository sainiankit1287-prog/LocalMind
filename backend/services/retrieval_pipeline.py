"""
retrieval_pipeline.py
---------------------
Advanced RAG retrieval: hybrid search, re-ranking, MMR, deduplication,
related-chunk merging, and context optimization.
"""

from __future__ import annotations

import hashlib
import logging
import re
import time
from collections import defaultdict
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

import config

logger = logging.getLogger(__name__)

try:
    from rank_bm25 import BM25Okapi
except ImportError:
    BM25Okapi = None  # type: ignore

try:
    from sentence_transformers import CrossEncoder
except ImportError:
    CrossEncoder = None  # type: ignore


# ─── Prompts ─────────────────────────────────────────────────────────────────

RAG_SYSTEM_PROMPT = """You are a precise document analysis assistant. Your only job is to answer questions using the document context provided below.

CRITICAL RULES — follow every one of them:
1. READ ALL context sections before writing a single word of your answer.
2. SYNTHESIZE information across ALL provided sections into one cohesive, complete answer.
3. NEVER stop at the first relevant point — look through every section for additional relevant details.
4. If the answer involves a list, table, or multiple items, enumerate ALL of them found in the context.
5. If information is spread across multiple pages or sections, COMBINE it all.
6. Do NOT summarize aggressively — provide the full detail the context contains.
7. Write naturally in your own words. Do NOT copy chunk labels, filenames, page numbers, IDs, or scores into your answer.
8. START your answer immediately and directly — do NOT begin with phrases like "Sure", "Of course", "Here's the answer", "Certainly", "Great question", or any preamble whatsoever.
9. If and ONLY if you have checked every context section and genuinely cannot find relevant information, say: "The uploaded document does not appear to contain this information."
10. Never invent information not present in the context."""

RAG_USER_PROMPT_TEMPLATE = """Here are {num_chunks} sections retrieved from the uploaded document(s):

{context}

---

Question: {question}

IMPORTANT: Review ALL {num_chunks} sections above before answering. Combine every relevant detail into a complete, thorough answer. Do not stop at the first match."""


# ─── Utilities ───────────────────────────────────────────────────────────────

def _tokenize(text: str) -> List[str]:
    return re.findall(r"\w+", text.lower())


def _text_fingerprint(text: str) -> str:
    normalized = re.sub(r"\s+", " ", text.strip().lower())
    return hashlib.md5(normalized.encode()).hexdigest()


def _jaccard_similarity(a: str, b: str) -> float:
    sa, sb = set(_tokenize(a)), set(_tokenize(b))
    if not sa or not sb:
        return 0.0
    return len(sa & sb) / len(sa | sb)


def estimate_tokens(text: str) -> int:
    """Rough token estimate (~4 chars per token)."""
    return max(1, len(text) // 4)


def build_retrieval_query(question: str, history: Optional[List[Dict]] = None) -> str:
    """
    Expand short follow-up questions using recent conversation context.
    """
    if not history:
        return question.strip()

    recent = history[-6:]
    last_user = next((m["content"] for m in reversed(recent) if m.get("role") == "user"), "")
    last_assistant = next((m["content"] for m in reversed(recent) if m.get("role") == "assistant"), "")

    q_lower = question.lower().strip()
    words = set(_tokenize(q_lower))
    pronouns = {"its", "it", "they", "them", "this", "that", "those", "these", "above", "previous"}
    has_pronoun = not words.isdisjoint(pronouns)

    follow_up_signals = (
        len(question.split()) <= 3
        or has_pronoun
        or q_lower.startswith(("what about", "how about", "and ", "also ", "why ", "tell me more"))
    )

    if follow_up_signals and last_user:
        topic_hint = last_user[:200]
        return f"{topic_hint} — follow-up: {question}"

    if follow_up_signals and last_assistant:
        return f"Continuing from: {last_assistant[:150]} — {question}"

    return question.strip()


def format_history_summary(history: Optional[List[Dict]], max_chars: int = 800) -> str:
    if not history:
        return "(none)"
    lines = []
    for msg in history[-config.CONTEXT_WINDOW_MESSAGES:]:
        role = msg.get("role", "user").capitalize()
        content = msg.get("content", "")[:300]
        lines.append(f"{role}: {content}")
    summary = "\n".join(lines)
    return summary[:max_chars] if len(summary) > max_chars else summary


# ─── Retrieval Pipeline ──────────────────────────────────────────────────────

class RetrievalPipeline:
    """
    Multi-stage retrieval pipeline:
      1. Vector candidate retrieval
      2. BM25 hybrid scoring (optional)
      3. Cross-encoder re-ranking (optional)
      4. MMR diversification
      5. Duplicate / near-duplicate removal
      6. Adaptive threshold filtering
      7. Related chunk merging
      8. Context window optimization
    """

    def __init__(self, vector_store, embedding_manager):
        self.vector_store = vector_store
        self.embedding_manager = embedding_manager
        self._reranker: Any = None
        self._bm25_index: Any = None
        self._bm25_ids: List[str] = []
        self._bm25_texts: List[str] = []
        self._bm25_built_at: float = 0.0
        self._query_cache: Dict[str, Tuple[float, List[Dict]]] = {}
        self._chunk_embedding_cache: Dict[str, np.ndarray] = {}

    def _get_reranker(self):
        if not config.ENABLE_RERANK or CrossEncoder is None:
            return None
        if self._reranker is None:
            try:
                logger.info(f"Loading cross-encoder: {config.RERANK_MODEL}")
                self._reranker = CrossEncoder(config.RERANK_MODEL)
            except Exception as e:
                logger.warning(f"Cross-encoder unavailable: {e}")
        return self._reranker

    def _build_bm25_index(self):
        if not config.ENABLE_HYBRID or BM25Okapi is None:
            return
        now = time.time()
        if self._bm25_index and (now - self._bm25_built_at) < config.BM25_CACHE_TTL:
            return

        try:
            coll = self.vector_store.collection
            if not coll or coll.count() == 0:
                return
            results = coll.get(include=["documents"])
            self._bm25_ids = results.get("ids", [])
            self._bm25_texts = results.get("documents", [])
            if not self._bm25_texts:
                return
            tokenized = [_tokenize(t) for t in self._bm25_texts]
            self._bm25_index = BM25Okapi(tokenized)
            self._bm25_built_at = now
            logger.debug(f"BM25 index built with {len(self._bm25_ids)} chunks")
        except Exception as e:
            logger.warning(f"BM25 index build failed: {e}")

    def invalidate_caches(self, chunk_ids: Optional[List[str]] = None):
        """Clear retrieval caches after chunk/document mutations."""
        self._query_cache.clear()
        self._bm25_index = None
        self._bm25_ids = []
        self._bm25_texts = []
        if chunk_ids:
            for cid in chunk_ids:
                self._chunk_embedding_cache.pop(cid, None)
        else:
            self._chunk_embedding_cache.clear()

    def _vector_retrieve(
        self,
        query: str,
        top_k: int,
        where: Optional[Dict] = None,
    ) -> List[Dict[str, Any]]:
        query_embedding = self.embedding_manager.generate_embeddings([query])[0]
        kwargs: Dict[str, Any] = {
            "query_embeddings": [query_embedding.tolist()],
            "n_results": min(top_k, max(self.vector_store.count(), 1)),
            "include": ["documents", "metadatas", "distances"],
        }
        if where:
            kwargs["where"] = where

        results = self.vector_store.collection.query(**kwargs)
        docs = []
        if results["documents"] and results["documents"][0]:
            for i, (doc_id, document, metadata, distance) in enumerate(
                zip(
                    results["ids"][0],
                    results["documents"][0],
                    results["metadatas"][0],
                    results["distances"][0],
                )
            ):
                similarity = max(0.0, 1.0 - distance)
                docs.append({
                    "id": doc_id,
                    "content": document or "",
                    "metadata": metadata or {},
                    "similarity_score": similarity,
                    "vector_score": similarity,
                    "distance": distance,
                    "rank": i + 1,
                })
        return docs

    def _bm25_retrieve(self, query: str, top_k: int) -> List[Dict[str, Any]]:
        """
        Perform keyword-based retrieval using BM25 (Best Match 25).

        BM25 excels at exact term matching, which complements the semantic
        vector search. Scores are normalised to [0, 1] relative to the
        top-ranked result so they can be blended with vector scores.

        Returns an empty list if hybrid search is disabled or the index
        has not been built yet.
        """
        self._build_bm25_index()
        if not self._bm25_index or not self._bm25_ids:
            return []

        scores = self._bm25_index.get_scores(_tokenize(query))
        ranked_idx = np.argsort(scores)[::-1][:top_k]

        docs = []
        max_score = float(scores[ranked_idx[0]]) if len(ranked_idx) else 1.0
        for rank, idx in enumerate(ranked_idx):
            if scores[idx] <= 0:
                continue
            doc_id = self._bm25_ids[idx]
            docs.append({
                "id": doc_id,
                "content": self._bm25_texts[idx],
                "metadata": {},
                "bm25_score": float(scores[idx]),
                "similarity_score": float(scores[idx]) / max(max_score, 1e-6),
                "rank": rank + 1,
            })
        return docs

    def _merge_hybrid(
        self,
        vector_docs: List[Dict],
        bm25_docs: List[Dict],
    ) -> List[Dict]:
        """
        Combine vector search results and BM25 results using Reciprocal Rank
        Fusion (RRF) and weighted score blending.

        RRF with constant k=60 is rank-position-based: a document ranked 1st
        contributes 1/(60+1) regardless of its raw score, which makes the
        fusion robust to score-scale differences between the two retrievers.

        The final similarity_score is a linear combination:
          score = HYBRID_VECTOR_WEIGHT * vector_score
                + (1 - HYBRID_VECTOR_WEIGHT) * bm25_score
                + 0.1 * rrf_score
        """
        combined: Dict[str, Dict] = {}
        k = 60  # RRF constant

        for rank, doc in enumerate(vector_docs):
            doc_id = doc["id"]
            combined.setdefault(doc_id, {**doc})
            combined[doc_id]["vector_score"] = doc.get("vector_score", doc.get("similarity_score", 0))
            combined[doc_id]["rrf_score"] = combined[doc_id].get("rrf_score", 0) + 1 / (k + rank + 1)

        for rank, doc in enumerate(bm25_docs):
            doc_id = doc["id"]
            if doc_id in combined:
                combined[doc_id]["bm25_score"] = doc.get("bm25_score", 0)
                combined[doc_id]["rrf_score"] = combined[doc_id].get("rrf_score", 0) + 1 / (k + rank + 1)
            else:
                combined[doc_id] = {**doc, "vector_score": 0.0, "rrf_score": 1 / (k + rank + 1)}

        # Fill missing metadata from ChromaDB for BM25-only hits
        missing_meta_ids = [cid for cid, d in combined.items() if not d.get("metadata")]
        if missing_meta_ids:
            try:
                fetched = self.vector_store.collection.get(
                    ids=missing_meta_ids[:100],
                    include=["documents", "metadatas"],
                )
                for cid, content, meta in zip(
                    fetched.get("ids", []),
                    fetched.get("documents", []),
                    fetched.get("metadatas", []),
                ):
                    if cid in combined:
                        combined[cid]["content"] = content or combined[cid].get("content", "")
                        combined[cid]["metadata"] = meta or {}
            except Exception as e:
                logger.warning(f"Metadata fetch for BM25 hits failed: {e}")

        vw = config.HYBRID_VECTOR_WEIGHT
        for doc in combined.values():
            vs = doc.get("vector_score", 0)
            bs = doc.get("bm25_score", 0)
            rrf = doc.get("rrf_score", 0)
            doc["similarity_score"] = vw * vs + (1 - vw) * bs + 0.1 * rrf

        return sorted(combined.values(), key=lambda d: d["similarity_score"], reverse=True)

    def _expand_related_sections(self, docs: List[Dict], limit: int) -> List[Dict]:
        """Add sibling chunks from the same numbered section group.

        A broad question often matches the introductory subsection (for example
        4.1) but not the practical example in 4.2.  Section-group expansion
        preserves that relationship without hardcoding any subject matter.
        """
        groups = {
            str(d.get("metadata", {}).get("section_group", ""))
            for d in docs[:5]
            if d.get("metadata", {}).get("section_group")
        }
        if not groups:
            return docs

        known = {d.get("id") for d in docs}
        expanded = list(docs)
        for group in groups:
            try:
                result = self.vector_store.collection.get(
                    where={"section_group": group},
                    include=["documents", "metadatas"],
                )
                rows = list(zip(
                    result.get("ids", []),
                    result.get("documents", []),
                    result.get("metadatas", []),
                ))
                rows.sort(key=lambda row: (
                    str(row[2].get("source_file", "")),
                    int(row[2].get("doc_index", 0))
                    if str(row[2].get("doc_index", 0)).isdigit() else 0,
                ))
                for chunk_id, content, metadata in rows:
                    if chunk_id in known or not content:
                        continue
                    expanded.append({
                        "id": chunk_id,
                        "content": content,
                        "metadata": metadata or {},
                        "similarity_score": 0.35,
                        "vector_score": 0.35,
                        "related_section": True,
                    })
                    known.add(chunk_id)
                    if len(expanded) >= limit:
                        break
            except Exception as e:
                logger.debug("Section expansion failed for group %s: %s", group, e)
        if len(expanded) > len(docs):
            logger.info("Expanded retrieval with %d related section chunks", len(expanded) - len(docs))
        return expanded

    def _rerank(self, query: str, docs: List[Dict]) -> List[Dict]:
        reranker = self._get_reranker()
        if not reranker or not docs:
            return docs

        pairs = [[query, d.get("content", "")] for d in docs]
        try:
            scores = reranker.predict(pairs)
            for doc, score in zip(docs, scores):
                doc["rerank_score"] = float(score)
                # Blend rerank with existing score
                doc["similarity_score"] = 0.6 * float(score) + 0.4 * doc.get("similarity_score", 0)
            return sorted(docs, key=lambda d: d["similarity_score"], reverse=True)
        except Exception as e:
            logger.warning(f"Re-ranking failed: {e}")
            return docs

    def _get_chunk_embedding(self, doc: Dict) -> np.ndarray:
        cid = doc["id"]
        if cid in self._chunk_embedding_cache:
            return self._chunk_embedding_cache[cid]
        emb = self.embedding_manager.generate_embeddings([doc.get("content", "")])[0]
        self._chunk_embedding_cache[cid] = emb
        return emb

    def _apply_mmr(self, query: str, docs: List[Dict], top_k: int) -> List[Dict]:
        """
        Apply Maximal Marginal Relevance (MMR) to balance relevance and diversity.

        MMR iteratively selects the next document by maximising:
          MMR = lambda * relevance(doc, query) - (1 - lambda) * max_similarity(doc, selected)

        A higher MMR_LAMBDA (e.g. 0.9) strongly favours relevance, producing
        answers with depth. A lower value (e.g. 0.5) favours diversity, which
        is useful when the answer draws from multiple distinct topics.

        Embeddings are cached per chunk ID to avoid redundant model calls
        during the iterative selection loop.
        """
        if len(docs) <= 1:
            return docs

        query_emb = self.embedding_manager.generate_embeddings([query])[0]
        selected: List[Dict] = []
        remaining = list(docs)
        lam = config.MMR_LAMBDA

        while remaining and len(selected) < top_k:
            best_idx = 0
            best_score = -1e9
            for i, doc in enumerate(remaining):
                doc_emb = self._get_chunk_embedding(doc)
                rel = float(np.dot(query_emb, doc_emb) / (np.linalg.norm(query_emb) * np.linalg.norm(doc_emb) + 1e-9))
                div = 0.0
                if selected:
                    divs = []
                    for sel in selected:
                        sel_emb = self._get_chunk_embedding(sel)
                        sim = float(np.dot(doc_emb, sel_emb) / (np.linalg.norm(doc_emb) * np.linalg.norm(sel_emb) + 1e-9))
                        divs.append(sim)
                    div = max(divs)
                mmr = lam * rel - (1 - lam) * div
                if mmr > best_score:
                    best_score = mmr
                    best_idx = i
            selected.append(remaining.pop(best_idx))

        return selected

    def _remove_duplicates(self, docs: List[Dict]) -> List[Dict]:
        """
        Remove exact and near-duplicate chunks.

        Two-pass approach:
          1. MD5 fingerprint on normalised text catches byte-identical chunks.
          2. Jaccard similarity (token-level set overlap) catches paraphrased
             or slightly-different copies of the same content.

        The Jaccard threshold is configurable via DUPLICATE_JACCARD_THRESHOLD
        (default 0.85). Lower values are more aggressive; at 1.0 only exact
        fingerprint matches are removed.
        """
        seen_fps: set = set()
        unique = []
        for doc in docs:
            content = doc.get("content", "").strip()
            if not content:
                continue
            fp = _text_fingerprint(content)
            if fp in seen_fps:
                continue
            # Near-duplicate check against accepted docs
            is_dup = any(
                _jaccard_similarity(content, u.get("content", "")) >= config.DUPLICATE_JACCARD_THRESHOLD
                for u in unique
            )
            if is_dup:
                continue
            seen_fps.add(fp)
            unique.append(doc)
        return unique

    def _adaptive_threshold(self, docs: List[Dict]) -> List[Dict]:
        if not docs:
            return docs

        # Cross-encoder scores are not calibrated like cosine similarity. A
        # hard threshold here can discard a relevant sibling section merely
        # because it describes an example rather than the definition.
        if any(d.get("rerank_score") is not None for d in docs):
            return docs

        scores = [d.get("similarity_score", 0) for d in docs]
        max_score = max(scores)

        # Keep chunks within 50% of the top score (was 70%) — prevents over-filtering
        # after cross-encoder re-ranking blends and normalises scores downward.
        # Hard floor is 0.15 (was 0.35) to permit relevant chunks with modest similarity.
        adaptive = max(config.SIMILARITY_THRESHOLD, max_score * 0.5)
        filtered = [
            d for d in docs
            if d.get("similarity_score", 0) >= adaptive
            or d.get("related_section")
        ]

        # Always keep at least 3 chunks if available and reasonably relevant
        if len(filtered) < 3 and len(docs) >= 3:
            filtered = docs[: min(config.RETRIEVAL_FINAL_K, len(docs))]

        return filtered

    def _merge_related_chunks(self, docs: List[Dict]) -> List[Dict]:
        """Merge consecutive chunks from the same document into logical groups."""
        if not docs:
            return docs

        groups: Dict[str, List[Dict]] = defaultdict(list)
        for doc in docs:
            meta = doc.get("metadata", {})
            source = meta.get("source_file", "unknown")
            section = meta.get("section_number") or meta.get("section_heading") or "unsectioned"
            page = int(meta.get("page", 0) if meta.get("page") is not None else 0)
            groups[f"{source}:{section}"].append((page, doc))

        merged: List[Dict] = []
        for source, page_docs in groups.items():
            page_docs.sort(key=lambda x: x[0])
            cluster: List[Dict] = []
            last_page = -999

            for page, doc in page_docs:
                if cluster and page - last_page <= 2:
                    cluster.append(doc)
                else:
                    if cluster:
                        merged.append(self._combine_cluster(cluster, source))
                    cluster = [doc]
                last_page = page

            if cluster:
                merged.append(self._combine_cluster(cluster, source))

        merged.sort(key=lambda d: d.get("similarity_score", 0), reverse=True)
        return merged

    def _combine_cluster(self, cluster: List[Dict], source: str) -> Dict:
        if len(cluster) == 1:
            return cluster[0]

        contents = []
        pages = []
        ids = []
        max_score = 0.0
        for doc in cluster:
            contents.append(doc.get("content", ""))
            meta = doc.get("metadata", {})
            pages.append(meta.get("page", "?"))
            ids.append(doc.get("id", ""))
            max_score = max(max_score, doc.get("similarity_score", 0))

        combined_content = "\n\n".join(c for c in contents if c.strip())
        first_meta = dict(cluster[0].get("metadata", {}))
        first_meta["merged_from"] = ids
        first_meta["merged_pages"] = pages

        return {
            "id": cluster[0]["id"],
            "content": combined_content,
            "metadata": first_meta,
            "similarity_score": max_score,
            "merged_chunk_ids": ids,
            "is_merged": True,
        }

    def _optimize_context(self, docs: List[Dict]) -> List[Dict]:
        """Keep complete chunks within the context budget.

        Partial chunks are worse than a visible omission because they can remove
        the condition or conclusion from an example. The omission is logged with
        chunk IDs so the budget can be tuned during development.
        """
        max_chars = config.MAX_CONTEXT_CHARS
        total = 0
        optimized = []
        omitted = []
        for doc in docs:
            content = doc.get("content", "")
            if not content.strip():
                continue
            chunk_len = len(content)
            if total + chunk_len > max_chars:
                omitted.append(doc.get("id", "unknown"))
                continue
            optimized.append(doc)
            total += chunk_len
        if omitted:
            logger.warning(
                "Context budget omitted %d complete chunks: %s",
                len(omitted), omitted,
            )
        logger.info("Assembled context: %d chunks, %d characters", len(optimized), total)
        return optimized

    def retrieve(
        self,
        query: str,
        top_k: Optional[int] = None,
        history: Optional[List[Dict]] = None,
        cached_chunk_ids: Optional[List[str]] = None,
        metadata_filter: Optional[Dict] = None,
    ) -> List[Dict[str, Any]]:
        """
        Run the full retrieval pipeline and return ranked, optimized chunks.
        """
        if self.vector_store.count() == 0:
            return []

        final_k = top_k or config.RETRIEVAL_FINAL_K
        candidate_k = max(config.RETRIEVAL_CANDIDATE_K, final_k * 3)
        search_query = build_retrieval_query(query, history)

        # Cache key
        cache_key = hashlib.md5(f"{search_query}:{final_k}:{metadata_filter}".encode()).hexdigest()
        cached = self._query_cache.get(cache_key)
        if cached and (time.time() - cached[0]) < config.RETRIEVAL_CACHE_TTL:
            return cached[1]

        # Reuse prior chunks for same-topic follow-ups
        reused: List[Dict] = []
        if cached_chunk_ids:
            try:
                fetched = self.vector_store.collection.get(
                    ids=cached_chunk_ids[:20],
                    include=["documents", "metadatas"],
                )
                for cid, content, meta in zip(
                    fetched.get("ids", []),
                    fetched.get("documents", []),
                    fetched.get("metadatas", []),
                ):
                    if content:
                        reused.append({
                            "id": cid,
                            "content": content,
                            "metadata": meta or {},
                            "similarity_score": 0.5,
                            "from_cache": True,
                        })
            except Exception as e:
                logger.debug(f"Could not load cached chunks: {e}")

        vector_docs = self._vector_retrieve(search_query, candidate_k, where=metadata_filter)
        bm25_docs = self._bm25_retrieve(search_query, candidate_k) if config.ENABLE_HYBRID else []

        if vector_docs and bm25_docs:
            candidates = self._merge_hybrid(vector_docs, bm25_docs)
        else:
            candidates = vector_docs or bm25_docs

        # Bound the initial pool before expansion so related sibling sections
        # have room to enter the candidate set.
        candidates = self._expand_related_sections(candidates[:candidate_k], candidate_k)

        # Merge in reused session chunks (deduped)
        if reused:
            existing_ids = {d["id"] for d in candidates}
            for r in reused:
                if r["id"] not in existing_ids:
                    candidates.append(r)

        candidates = self._rerank(search_query, candidates[:candidate_k])
        candidates = self._remove_duplicates(candidates)
        candidates = self._apply_mmr(search_query, candidates, final_k * 2)
        candidates = self._adaptive_threshold(candidates)
        candidates = self._merge_related_chunks(candidates)
        candidates = candidates[:final_k]

        # Convert raw similarity scores to calibrated confidence values.
        # For re-ranked docs, apply the logistic (sigmoid) function to map
        # unbounded cross-encoder scores to (0, 1). For vector-only docs,
        # scores are already in [0, 1] so clamp directly.
        import math
        for i, doc in enumerate(candidates):
            doc["rank"] = i + 1
            score = doc.get("similarity_score", 0)
            if doc.get("rerank_score") is not None:
                try:
                    confidence = 1.0 / (1.0 + math.exp(-score))
                except OverflowError:
                    confidence = 0.0 if score < 0 else 1.0
            else:
                confidence = min(1.0, max(0.0, score))
            doc["confidence_score"] = round(confidence, 4)

        # Sort by document source, page, and chunk index so the LLM receives
        # context in document-reading order. This improves answer coherence
        # compared to relevance ordering, which can jump back and forth between
        # pages and documents within the same context window.
        candidates.sort(key=lambda d: (
            d.get("metadata", {}).get("source_file", "unknown"),
            int(d.get("metadata", {}).get("page", 0) if str(d.get("metadata", {}).get("page")).isdigit() else 0),
            int(d.get("metadata", {}).get("doc_index", 0) if str(d.get("metadata", {}).get("doc_index")).isdigit() else 0)
        ))

        candidates = self._optimize_context(candidates)

        logger.info(
            "RAG retrieval query=%r rewritten=%r chunks=%s",
            query,
            search_query,
            [
                {
                    "id": d.get("id"),
                    "score": d.get("similarity_score"),
                    "source": d.get("metadata", {}).get("source_file"),
                    "page": d.get("metadata", {}).get("page"),
                    "section": d.get("metadata", {}).get("section_heading"),
                }
                for d in candidates
            ],
        )

        self._query_cache[cache_key] = (time.time(), candidates)
        logger.info(f"Retrieval pipeline returned {len(candidates)} chunks for query")
        return candidates


def build_context_string(docs: List[Dict[str, Any]]) -> str:
    """Build ordered context block for the LLM.

    Labels contain only source file and page — no chunk IDs or scores.
    This prevents the LLM from echoing internal metadata in its answers.
    """
    parts = []
    for i, doc in enumerate(docs, 1):
        meta = doc.get("metadata", {})
        source = meta.get("source_file", "unknown")
        page = meta.get("page", "?")
        page_label = f"Page {int(page) + 1}" if str(page).isdigit() else f"Page {page}"
        section_number = meta.get("section_number", "")
        section_heading = meta.get("section_heading", "")
        section_label = " — ".join(p for p in (section_number, section_heading) if p)
        merged = doc.get("is_merged", False)
        label = f"[Section {i} — {source}, {page_label}"
        if section_label:
            label += f", {section_label}"
        if merged:
            label += "  (merged)"
        label += "]"
        parts.append(f"{label}\n{doc.get('content', '')}")
    context = "\n\n---\n\n".join(parts)
    if config.DEBUG_RAG:
        logger.info("Final LLM context (%d chars):\n%s", len(context), context)
    return context


def format_sources(docs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Format retrieved docs as citation sources for API responses."""
    sources = []
    for doc in docs:
        meta = doc.get("metadata", {})
        page = meta.get("page")
        page_num = int(page) + 1 if page is not None and str(page).isdigit() else page
        sources.append({
            "content": doc.get("content", "")[:400] + ("..." if len(doc.get("content", "")) > 400 else ""),
            "source_file": meta.get("source_file", "unknown"),
            "page": page_num,
            "similarity_score": round(doc.get("similarity_score", 0), 4),
            "confidence_score": doc.get("confidence_score", round(doc.get("similarity_score", 0), 4)),
            "rank": doc.get("rank", 0),
            "chunk_id": doc.get("id"),
            "chunk_index": meta.get("doc_index"),
            "section_number": meta.get("section_number"),
            "section_heading": meta.get("section_heading"),
            "source_location": meta.get("source_location"),
            "merged_chunk_ids": doc.get("merged_chunk_ids", []),
            "is_merged": doc.get("is_merged", False),
        })
    return sources
