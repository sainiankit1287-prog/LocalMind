"""
document_service.py
--------------------
Handles file system operations for uploaded PDFs.

Keeps file management separate from the RAG pipeline concerns.
"""

import os
import logging
from pathlib import Path
from typing import List, Dict

import config

logger = logging.getLogger(__name__)


def save_upload(filename: str, content: bytes) -> str:
    """
    Save an uploaded PDF to the uploads folder.
    
    Args:
        filename: Original filename (sanitized).
        content:  Raw file bytes.
    
    Returns:
        Absolute path to the saved file.
    """
    os.makedirs(config.UPLOAD_FOLDER, exist_ok=True)

    # Sanitize filename — replace spaces with underscores
    safe_name = filename.replace(" ", "_")
    filepath = os.path.join(config.UPLOAD_FOLDER, safe_name)

    with open(filepath, "wb") as f:
        f.write(content)

    logger.info(f"Saved upload: {filepath} ({len(content):,} bytes)")
    return filepath


def delete_upload(filename: str) -> bool:
    """
    Delete an uploaded PDF from the filesystem.
    
    Args:
        filename: The original filename (will try with spaces and underscores).
    
    Returns:
        True if deleted, False if file not found.
    """
    # Try both original and sanitized names
    for name in [filename, filename.replace(" ", "_")]:
        filepath = os.path.join(config.UPLOAD_FOLDER, name)
        if os.path.exists(filepath):
            os.remove(filepath)
            logger.info(f"Deleted file: {filepath}")
            return True
    return False


def list_uploads() -> List[Dict[str, str]]:
    """
    List all PDF files in the uploads folder.
    
    Returns:
        List of dicts with filename and size info.
    """
    upload_dir = Path(config.UPLOAD_FOLDER)
    if not upload_dir.exists():
        return []

    files = []
    for f in upload_dir.glob("*.pdf"):
        files.append(
            {
                "filename": f.name,
                "size_bytes": str(f.stat().st_size),
            }
        )
    return files


def clear_uploads():
    """Delete all files in the uploads folder."""
    upload_dir = Path(config.UPLOAD_FOLDER)
    if not upload_dir.exists():
        return

    for f in upload_dir.glob("*"):
        if f.is_file():
            f.unlink()
            logger.info(f"Cleared upload: {f.name}")
