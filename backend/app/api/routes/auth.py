from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import AuthenticationError
from app.db.session import get_db
from app.middleware.auth import CurrentUser, get_client_ip, get_current_user, get_user_agent
from app.schemas.auth import ForgotPasswordRequest, LoginRequest, RefreshTokenRequest
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["Authentication"])

REFRESH_COOKIE_NAME = "hs_refresh_token"


def _set_refresh_cookie(response: Response, refresh_token: str) -> None:
    """Store refresh token in an HttpOnly, SameSite-protected cookie."""
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        domain=settings.COOKIE_DOMAIN,
        path="/api/v1/auth",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path="/api/v1/auth",
        domain=settings.COOKIE_DOMAIN,
    )


@router.post("/login")
async def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    """Authenticate a leader account and return short-lived access token + HttpOnly refresh cookie."""
    service = AuthService(db)
    result = await service.login(
        email=body.email,
        password=body.password,
        ip_address=get_client_ip(request),
        user_agent=get_user_agent(request),
    )
    if result.get("refresh_token"):
        _set_refresh_cookie(response, result["refresh_token"])
    return result


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Log out the current session and revoke its refresh token."""
    cookie_token = request.cookies.get(REFRESH_COOKIE_NAME)
    service = AuthService(db)
    result = await service.logout(
        user_id=current_user.id,
        refresh_token_str=cookie_token,
        ip_address=get_client_ip(request),
        user_agent=get_user_agent(request),
    )
    _clear_refresh_cookie(response)
    return result


@router.post("/logout-all")
async def logout_all(
    request: Request,
    response: Response,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Revoke all active refresh tokens for the current user across every device."""
    service = AuthService(db)
    result = await service.logout_all(
        user_id=current_user.id,
        ip_address=get_client_ip(request),
        user_agent=get_user_agent(request),
    )
    _clear_refresh_cookie(response)
    return result


@router.post("/refresh")
async def refresh_token(
    request: Request,
    response: Response,
    body: RefreshTokenRequest = RefreshTokenRequest(),
    db: AsyncSession = Depends(get_db),
):
    """Rotate the refresh token using HttpOnly cookie or request body."""
    raw_token = request.cookies.get(REFRESH_COOKIE_NAME) or (body.refresh_token if body else None)
    if not raw_token:
        raise AuthenticationError("Refresh token missing")

    service = AuthService(db)
    result = await service.refresh(
        refresh_token_str=raw_token,
        ip_address=get_client_ip(request),
        user_agent=get_user_agent(request),
    )
    if result.get("refresh_token"):
        _set_refresh_cookie(response, result["refresh_token"])
    return result


@router.post("/forgot-password")
async def forgot_password(
    body: ForgotPasswordRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Request a password reset email without exposing tokens or account existence."""
    service = AuthService(db)
    return await service.forgot_password(
        email=body.email,
        ip_address=get_client_ip(request),
        user_agent=get_user_agent(request),
    )
