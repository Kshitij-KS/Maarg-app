"""Proof media metadata routes."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.portal.api.dependencies import current_user
from app.portal.db.portal_tables import append_record, proof_media, proof_media_by_id
from app.portal.schemas.portal_schemas import PortalUser, ProofMedia, ProofUploadCreate
from app.portal.services.proof_service import create_proof_media, kind_of_file

router = APIRouter()
CurrentPortalUser = Annotated[PortalUser, Depends(current_user)]
ProofFile = Annotated[UploadFile, File()]
OptionalRequestId = Annotated[str | None, Form(max_length=64)]
LocationLat = Annotated[float, Form(ge=-90, le=90, allow_inf_nan=False)]
LocationLon = Annotated[float, Form(ge=-180, le=180, allow_inf_nan=False)]
LocationAccuracy = Annotated[float, Form(ge=0, le=1_000_000, allow_inf_nan=False)]
CapturedAt = Annotated[datetime, Form()]


@router.post("/proof/upload", response_model=ProofMedia)
async def upload_proof(
    user: CurrentPortalUser,
    file: ProofFile,
    location_lat: LocationLat,
    location_lon: LocationLon,
    location_accuracy_m: LocationAccuracy,
    location_captured_at: CapturedAt,
    update_request_id: OptionalRequestId = None,
) -> ProofMedia:
    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=422, detail="Proof file is empty.")
    # Read from the file itself. The name and type the sender gives can be anything.
    mime_type = kind_of_file(file_bytes)
    if mime_type is None:
        raise HTTPException(status_code=422, detail="Proof must be a JPEG, PNG, WebP or PDF.")
    if sum(media.facility_id == user.facility_id for media in proof_media()) >= 200:
        raise HTTPException(status_code=422, detail="This hospital has sent too many files.")
    payload = ProofUploadCreate(
        update_request_id=update_request_id,
        original_filename=(file.filename or "proof-upload")[:120],
        mime_type=mime_type,
        file_size_bytes=len(file_bytes),
        location_lat=location_lat,
        location_lon=location_lon,
        location_accuracy_m=location_accuracy_m,
        location_captured_at=location_captured_at,
    )
    media = create_proof_media(user.facility_id, payload, file_bytes)
    append_record("proof_media", media)
    return media


@router.get("/proof/{media_id}", response_model=ProofMedia)
def proof_metadata(media_id: str, user: CurrentPortalUser) -> ProofMedia:
    media = proof_media_by_id(media_id)
    if media is None or media.facility_id != user.facility_id:
        raise HTTPException(status_code=404, detail="Proof media not found.")
    return media
