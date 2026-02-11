"""JWT authentication middleware using Supabase JWT secret."""

from __future__ import annotations

from fastapi import Depends, HTTPException, Request
from jose import JWTError, jwt

from app.config import Settings, get_settings


async def get_current_user_id(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> str:
    """Extract and verify user ID from Supabase JWT token or trusted internal header."""
    # Trust X-User-Id from the Node proxy (internal traffic only)
    internal_user_id = request.headers.get("x-user-id")
    if internal_user_id:
        return internal_user_id

    auth_header = request.headers.get("authorization", "")

    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")

    token = auth_header[7:]

    try:
        payload = jwt.decode(
            token,
            settings.SUPABASE_JWT_SECRET,
            algorithms=["HS256"],
            audience="authenticated",
        )
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token: no subject")
        return user_id
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
