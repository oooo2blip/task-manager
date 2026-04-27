from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, EmailStr
from models import PriorityEnum, StatusEnum


class UserBase(BaseModel):
    username: str
    email: EmailStr


class UserCreate(UserBase):
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(UserBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    user_id: Optional[int] = None


class SubTaskBase(BaseModel):
    title: str
    description: Optional[str] = None


class TaskBase(BaseModel):
    title: str
    description: Optional[str] = None
    status: StatusEnum = StatusEnum.TODO
    priority: PriorityEnum = PriorityEnum.MEDIUM


class TaskCreate(TaskBase):
    parent_id: Optional[int] = None


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[StatusEnum] = None
    priority: Optional[PriorityEnum] = None


class TaskResponse(TaskBase):
    id: int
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
