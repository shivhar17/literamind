from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.db_models import User
from app.utils.auth import decode_local_jwt, verify_firebase_token

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide a Bearer token.",
        )

    token = credentials.credentials

    # 1. Try local JWT first
    payload = decode_local_jwt(token)
    if payload and payload.get("sub"):
        user = db.query(User).filter(User.id == payload["sub"]).first()
        if user:
            return user

    # 2. Try Firebase ID Token if configured
    fb_claims = verify_firebase_token(token)
    if fb_claims:
        uid = fb_claims.get("uid") or fb_claims.get("sub")
        email = fb_claims.get("email") or f"{uid}@firebase.local"
        full_name = fb_claims.get("name") or email.split("@")[0]

        user = db.query(User).filter(User.firebase_uid == uid).first()
        if not user:
            user = db.query(User).filter(User.email == email).first()
            if user:
                user.firebase_uid = uid
                db.commit()
                db.refresh(user)
            else:
                user = User(
                    firebase_uid=uid,
                    email=email,
                    full_name=full_name,
                    auth_provider="firebase",
                )
                db.add(user)
                db.commit()
                db.refresh(user)
        return user

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token.",
    )
