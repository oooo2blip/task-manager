from pydantic_settings import BaseSettings
from typing import List, Optional
from functools import lru_cache


class Settings(BaseSettings):
    # JWT配置
    SECRET_KEY: str = "your-default-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24
    
    # 刷新令牌配置
    REFRESH_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7
    REFRESH_TOKEN_SECRET_KEY: Optional[str] = None
    
    # JWT校验配置
    JWT_LEEWAY_SECONDS: int = 60
    JWT_ISSUER: Optional[str] = None
    JWT_AUDIENCE: Optional[str] = None
    
    # 自动刷新配置
    JWT_REFRESH_THRESHOLD_MINUTES: int = 5
    
    # 数据库配置
    DATABASE_URL: str = "sqlite:///./task_manager.db"
    
    # CORS配置
    CORS_ALLOW_ALL_ORIGINS: bool = False
    CORS_ORIGINS: List[str] = ["http://localhost:3000"]
    CORS_CREDENTIALS: bool = True
    CORS_METHODS: List[str] = ["*"]
    CORS_HEADERS: List[str] = ["*"]
    
    # 日志配置
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
    
    class Config:
        env_file = ".env"
        case_sensitive = True
    
    def get_cors_origins(self) -> List[str]:
        if self.CORS_ALLOW_ALL_ORIGINS:
            return ["*"]
        return self.CORS_ORIGINS
    
    def get_refresh_secret_key(self) -> str:
        return self.REFRESH_TOKEN_SECRET_KEY or self.SECRET_KEY


@lru_cache
def get_settings() -> Settings:
    return Settings()
