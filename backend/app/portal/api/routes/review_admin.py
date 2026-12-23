"""Admin-only portal review helpers."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from app.portal.api.dependencies import require_admin
from app.portal.db.portal_tables import proof_media, proof_media_by_id
from app.portal.schemas.portal_schemas import ProofMedia
from app.portal.services.proof_service import mock_storage_path

router = APIRouter()
AdminReviewer = Annotated[str, Depends(require_admin)]


@router.get("/admin/proof", response_model=list[ProofMedia])
def list_proof_media(_: AdminReviewer) -> list[ProofMedia]:
    return proof_media()


@router.get("/admin/proof/{media_id}", response_model=ProofMedia)
def admin_proof_metadata(media_id: str, _: AdminReviewer) -> ProofMedia:
    media = proof_media_by_id(media_id)
    if media is None:
        raise HTTPException(status_code=404, detail="Proof media not found.")
    return media


@router.get("/admin/proof/{media_id}/file", response_class=FileResponse)
def admin_proof_file(media_id: str, _: AdminReviewer) -> FileResponse:
    """The photo itself, so a reviewer can look before confirming it."""
    media = proof_media_by_id(media_id)
    if media is None:
        raise HTTPException(status_code=404, detail="Proof media not found.")
    path = mock_storage_path(media.facility_id, media.media_id, media.original_filename)
    if not path.is_file():
        raise HTTPException(
            status_code=404, detail="This photo is no longer on the server. Ask for a new one."
        )
    return FileResponse(
        path,
        media_type=media.mime_type,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
            "Content-Security-Policy": "sandbox; default-src 'none'",
        },
    )
