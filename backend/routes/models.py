"""
routes/models.py
----------------
GET /models — list all installed Ollama models
"""

import logging
import httpx
from fastapi import APIRouter
from models.schemas import ModelsResponse, OllamaModel
import config

logger = logging.getLogger(__name__)
router = APIRouter(tags=["System"])


@router.get("/models", response_model=ModelsResponse)
async def list_models():
    """
    Fetch the list of models installed in Ollama.
    Returns the model names, sizes, and families.
    """
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{config.OLLAMA_BASE_URL}/api/tags")
            resp.raise_for_status()
            data = resp.json()

        models = []
        for m in data.get("models", []):
            details = m.get("details", {})
            models.append(OllamaModel(
                name=m.get("name", ""),
                size=m.get("size"),
                family=details.get("family"),
                modified_at=m.get("modified_at"),
            ))

        return ModelsResponse(models=models, default_model=config.OLLAMA_MODEL)

    except httpx.ConnectError:
        logger.warning("Ollama not reachable for models list")
        # Return empty list rather than 503 — UI handles gracefully
        return ModelsResponse(models=[], default_model=config.OLLAMA_MODEL)
    except Exception as e:
        logger.error(f"Models fetch error: {e}")
        return ModelsResponse(models=[], default_model=config.OLLAMA_MODEL)
