from datetime import datetime
from typing import Optional, List, Generic, TypeVar
from pydantic import BaseModel, EmailStr, Field, field_validator
from models import PriorityEnum, StatusEnum

T = TypeVar('T')


class ApiResponse(BaseModel, Generic[T]):
    success: bool = True
    data: Optional[T] = None
    message: str = ""
    code: int = 200

    class Config:
        from_attributes = True


class ApiListResponse(BaseModel, Generic[T]):
    success: bool = True
    data: List[T] = []
    message: str = ""
    code: int = 200
    total: int = 0

    class Config:
        from_attributes = True


class UserBase(BaseModel):
    username: str = Field(..., min_length=1, max_length=50)
    email: EmailStr


class UserCreate(UserBase):
    password: str = Field(..., min_length=6, max_length=128)

    @field_validator('username')
    @classmethod
    def username_not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError('用户名不能为空')
        return v


class UserLogin(BaseModel):
    username: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)


class UserResponse(UserBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str
    expires_in: Optional[int] = None


class TokenData(BaseModel):
    user_id: Optional[int] = None


class TokenRefreshRequest(BaseModel):
    refresh_token: str


class TokenStatus(BaseModel):
    is_valid: bool
    expires_in: Optional[int] = None
    user_id: Optional[int] = None


class SubTaskBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=1000)

    @field_validator('title')
    @classmethod
    def title_not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError('子任务标题不能为空')
        return v


class TaskBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=2000)
    status: StatusEnum = StatusEnum.TODO
    priority: PriorityEnum = PriorityEnum.MEDIUM

    @field_validator('title')
    @classmethod
    def title_not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError('任务标题不能为空')
        return v


class TaskCreate(TaskBase):
    parent_id: Optional[int] = None


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=2000)
    status: Optional[StatusEnum] = None
    priority: Optional[PriorityEnum] = None
    order_index: Optional[int] = None

    @field_validator('title')
    @classmethod
    def title_not_empty(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and not v.strip():
            raise ValueError('任务标题不能为空')
        return v


class TaskReorderItem(BaseModel):
    task_id: int
    order_index: int


class TaskReorderRequest(BaseModel):
    items: List[TaskReorderItem]


class TaskResponse(TaskBase):
    id: int
    order_index: int = 0
    created_at: datetime
    updated_at: datetime
    owner_id: int
    parent_id: Optional[int] = None
    subtasks: List["TaskResponse"] = []

    class Config:
        from_attributes = True


TaskResponse.model_rebuild()


class AISubTaskRequest(BaseModel):
    description: str


class AISubTaskResponse(BaseModel):
    subtasks: List[SubTaskBase]


class AIPriorityResponse(BaseModel):
    priority: PriorityEnum
    reason: str
