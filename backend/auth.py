from datetime import datetime, timedelta
from typing import Optional, Tuple
from jose import JWTError, jwt
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
import uuid
import models
import schemas
from database import get_db
from config import get_settings
from logging_config import get_logger

settings = get_settings()
logger = get_logger(__name__)

SECRET_KEY = settings.SECRET_KEY
ALGORITHM = settings.ALGORITHM
ACCESS_TOKEN_EXPIRE_MINUTES = settings.ACCESS_TOKEN_EXPIRE_MINUTES
REFRESH_TOKEN_EXPIRE_MINUTES = settings.REFRESH_TOKEN_EXPIRE_MINUTES
REFRESH_SECRET_KEY = settings.get_refresh_secret_key()
JWT_LEEWAY_SECONDS = settings.JWT_LEEWAY_SECONDS
JWT_ISSUER = settings.JWT_ISSUER
JWT_AUDIENCE = settings.JWT_AUDIENCE

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_token(
    data: dict,
    secret_key: str,
    expires_delta: timedelta,
    token_type: str = "access"
) -> Tuple[str, datetime]:
    to_encode = data.copy()
    now = datetime.utcnow()
    expire = now + expires_delta
    
    to_encode.update({
        "exp": expire,
        "iat": now,
        "type": token_type,
        "jti": str(uuid.uuid4())
    })
    
    if JWT_ISSUER:
        to_encode["iss"] = JWT_ISSUER
    if JWT_AUDIENCE:
        to_encode["aud"] = JWT_AUDIENCE
    
    encoded_jwt = jwt.encode(to_encode, secret_key, algorithm=ALGORITHM)
    return encoded_jwt, expire


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> Tuple[str, datetime]:
    if expires_delta is None:
        expires_delta = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    return create_token(data, SECRET_KEY, expires_delta, "access")


def create_refresh_token(data: dict, expires_delta: Optional[timedelta] = None) -> Tuple[str, datetime]:
    if expires_delta is None:
        expires_delta = timedelta(minutes=REFRESH_TOKEN_EXPIRE_MINUTES)
    return create_token(data, REFRESH_SECRET_KEY, expires_delta, "refresh")


def decode_token(
    token: str,
    secret_key: str,
    expected_type: str = "access"
) -> Optional[dict]:
    try:
        options = {
            "verify_signature": True,
            "verify_exp": True,
            "verify_nbf": True,
            "verify_iat": True,
            "verify_aud": JWT_AUDIENCE is not None,
            "verify_iss": JWT_ISSUER is not None,
        }
        
        decode_kwargs = {
            "token": token,
            "key": secret_key,
            "algorithms": [ALGORITHM],
            "leeway": JWT_LEEWAY_SECONDS,
            "options": options,
        }
        
        if JWT_AUDIENCE:
            decode_kwargs["audience"] = JWT_AUDIENCE
        if JWT_ISSUER:
            decode_kwargs["issuer"] = JWT_ISSUER
        
        payload = jwt.decode(**decode_kwargs)
        
        token_type = payload.get("type")
        if token_type != expected_type:
            logger.warning(f"Token类型不匹配: 期望 {expected_type}, 实际 {token_type}")
            return None
        
        return payload
    except jwt.ExpiredSignatureError:
        logger.warning("Token已过期")
        return None
    except jwt.JWTClaimsError as e:
        logger.warning(f"Token声明验证失败: {str(e)}")
        return None
    except JWTError as e:
        logger.warning(f"Token解码失败: {str(e)}")
        return None


def decode_access_token(token: str) -> Optional[int]:
    payload = decode_token(token, SECRET_KEY, "access")
    if payload is None:
        return None
    user_id = payload.get("sub")
    if user_id is None:
        return None
    try:
        return int(user_id)
    except (TypeError, ValueError):
        return None


def decode_refresh_token(token: str) -> Optional[int]:
    payload = decode_token(token, REFRESH_SECRET_KEY, "refresh")
    if payload is None:
        return None
    user_id = payload.get("sub")
    if user_id is None:
        return None
    try:
        return int(user_id)
    except (TypeError, ValueError):
        return None


def get_token_expiration(token: str, secret_key: str) -> Optional[datetime]:
    try:
        payload = jwt.decode(token, secret_key, algorithms=[ALGORITHM], options={"verify_signature": False})
        exp = payload.get("exp")
        if exp is None:
            return None
        return datetime.utcfromtimestamp(exp)
    except JWTError:
        return None


def get_access_token_expiration(token: str) -> Optional[datetime]:
    return get_token_expiration(token, SECRET_KEY)


def get_user(db: Session, user_id: int) -> Optional[models.User]:
    return db.query(models.User).filter(models.User.id == user_id).first()


def get_user_by_username(db: Session, username: str) -> Optional[models.User]:
    return db.query(models.User).filter(models.User.username == username).first()


def get_user_by_email(db: Session, email: str) -> Optional[models.User]:
    return db.query(models.User).filter(models.User.email == email).first()


def authenticate_user(db: Session, username: str, password: str) -> Optional[models.User]:
    user = get_user_by_username(db, username)
    if not user:
        return None
    if not verify_password(password, user.hashed_password):
        return None
    return user


def create_user(db: Session, user: schemas.UserCreate) -> models.User:
    hashed_password = get_password_hash(user.password)
    db_user = models.User(
        username=user.username,
        email=user.email,
        hashed_password=hashed_password
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
) -> models.User:
    token = credentials.credentials
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="无法验证凭据",
        headers={"WWW-Authenticate": "Bearer"},
    )
    user_id = decode_access_token(token)
    if user_id is None:
        raise credentials_exception
    user = get_user(db, user_id)
    if user is None:
        raise credentials_exception
    return user
