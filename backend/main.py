from fastapi import FastAPI, Depends, HTTPException, status, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import timedelta

import models
import schemas
import auth
import ai_service
from database import engine, get_db

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="AI任务管理系统 API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def success_response(data=None, message: str = "操作成功", code: int = 200):
    if isinstance(data, list):
        return schemas.ApiListResponse(
            success=True,
            data=data,
            message=message,
            code=code,
            total=len(data)
        )
    return schemas.ApiResponse(
        success=True,
        data=data,
        message=message,
        code=code
    )


def error_response(message: str, code: int = 400, data=None):
    return JSONResponse(
        status_code=200,
        content={
            "success": False,
            "data": data,
            "message": message,
            "code": code
        }
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return error_response(
        message=exc.detail or "请求失败",
        code=exc.status_code
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = []
    for error in exc.errors():
        field = ".".join(str(loc) for loc in error["loc"] if loc != "body")
        msg = error["msg"]
        if field:
            errors.append(f"{field}: {msg}")
        else:
            errors.append(msg)
    return error_response(
        message="; ".join(errors) if errors else "参数验证失败",
        code=422
    )


@app.post("/api/auth/register", response_model=schemas.ApiResponse[schemas.Token])
def register(user: schemas.UserCreate, db: Session = Depends(get_db)):
    existing_user = auth.get_user_by_username(db, user.username)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="用户名已存在"
        )
    
    existing_email = auth.get_user_by_email(db, user.email)
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="邮箱已被注册"
        )
    
    new_user = auth.create_user(db, user)
    access_token_expires = timedelta(minutes=auth.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = auth.create_access_token(
        data={"sub": new_user.id},
        expires_delta=access_token_expires
    )
    
    token_data = {
        "access_token": access_token,
        "token_type": "bearer"
    }
    
    return success_response(data=token_data, message="注册成功", code=201)


@app.post("/api/auth/login", response_model=schemas.ApiResponse[schemas.Token])
def login(login_data: schemas.UserLogin, db: Session = Depends(get_db)):
    user = auth.authenticate_user(db, login_data.username, login_data.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
        )
    
    access_token_expires = timedelta(minutes=auth.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = auth.create_access_token(
        data={"sub": user.id},
        expires_delta=access_token_expires
    )
    
    token_data = {
        "access_token": access_token,
        "token_type": "bearer"
    }
    
    return success_response(data=token_data, message="登录成功")


@app.get("/api/auth/me", response_model=schemas.ApiResponse[schemas.UserResponse])
def get_current_user_info(current_user: models.User = Depends(auth.get_current_user)):
    return success_response(data=current_user, message="获取用户信息成功")


@app.post("/api/tasks", response_model=schemas.ApiResponse[schemas.TaskResponse])
def create_task(
    task: schemas.TaskCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    parent_task = None
    if task.parent_id:
        parent_task = db.query(models.Task).filter(
            models.Task.id == task.parent_id,
            models.Task.owner_id == current_user.id
        ).first()
        if not parent_task:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="父任务不存在"
            )
    
    from sqlalchemy import func
    
    if task.parent_id:
        max_order = db.query(func.max(models.Task.order_index)).filter(
            models.Task.parent_id == task.parent_id,
            models.Task.owner_id == current_user.id
        ).scalar()
    else:
        max_order = db.query(func.max(models.Task.order_index)).filter(
            models.Task.parent_id == None,
            models.Task.owner_id == current_user.id
        ).scalar()
    
    order_index = (max_order or -1) + 1
    
    db_task = models.Task(
        title=task.title,
        description=task.description,
        status=task.status,
        priority=task.priority,
        order_index=order_index,
        owner_id=current_user.id,
        parent_id=task.parent_id
    )
    db.add(db_task)
    db.commit()
    db.refresh(db_task)
    
    return success_response(data=db_task, message="任务创建成功", code=201)


@app.get("/api/tasks", response_model=schemas.ApiListResponse[schemas.TaskResponse])
def get_tasks(
    status: Optional[models.StatusEnum] = None,
    search: Optional[str] = None,
    include_subtasks: bool = False,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    query = db.query(models.Task).filter(models.Task.owner_id == current_user.id)
    
    if not include_subtasks:
        query = query.filter(models.Task.parent_id == None)
    
    if status:
        query = query.filter(models.Task.status == status)
    
    if search:
        search_term = f"%{search}%"
        query = query.filter(
            (models.Task.title.ilike(search_term)) |
            (models.Task.description.ilike(search_term))
        )
    
    tasks = query.order_by(models.Task.order_index.asc(), models.Task.created_at.desc()).all()
    
    return success_response(data=tasks, message="获取任务列表成功")


@app.get("/api/tasks/{task_id}", response_model=schemas.ApiResponse[schemas.TaskResponse])
def get_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    task = db.query(models.Task).filter(
        models.Task.id == task_id,
        models.Task.owner_id == current_user.id
    ).first()
    
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="任务不存在"
        )
    
    return success_response(data=task, message="获取任务成功")


@app.put("/api/tasks/{task_id}", response_model=schemas.ApiResponse[schemas.TaskResponse])
def update_task(
    task_id: int,
    task_update: schemas.TaskUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    db_task = db.query(models.Task).filter(
        models.Task.id == task_id,
        models.Task.owner_id == current_user.id
    ).first()
    
    if not db_task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="任务不存在"
        )
    
    update_data = task_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_task, key, value)
    
    db.commit()
    db.refresh(db_task)
    
    return success_response(data=db_task, message="任务更新成功")


@app.delete("/api/tasks/{task_id}", response_model=schemas.ApiResponse[None])
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    db_task = db.query(models.Task).filter(
        models.Task.id == task_id,
        models.Task.owner_id == current_user.id
    ).first()
    
    if not db_task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="任务不存在"
        )
    
    def delete_recursive(task: models.Task):
        for subtask in task.subtasks:
            delete_recursive(subtask)
        db.delete(task)
    
    delete_recursive(db_task)
    db.commit()
    
    return success_response(message="任务删除成功")


@app.post("/api/tasks/reorder", response_model=schemas.ApiListResponse[schemas.TaskResponse])
def reorder_tasks(
    reorder_request: schemas.TaskReorderRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    task_ids = [item.task_id for item in reorder_request.items]
    
    tasks = db.query(models.Task).filter(
        models.Task.id.in_(task_ids),
        models.Task.owner_id == current_user.id
    ).all()
    
    task_map = {task.id: task for task in tasks}
    
    for item in reorder_request.items:
        if item.task_id in task_map:
            task_map[item.task_id].order_index = item.order_index
    
    db.commit()
    
    for task in tasks:
        db.refresh(task)
    
    sorted_tasks = sorted(tasks, key=lambda t: t.order_index)
    
    return success_response(data=sorted_tasks, message="排序更新成功")


@app.post("/api/ai/generate-subtasks", response_model=schemas.ApiResponse[schemas.AISubTaskResponse])
def ai_generate_subtasks(
    request: schemas.AISubTaskRequest,
    current_user: models.User = Depends(auth.get_current_user)
):
    subtasks = ai_service.generate_subtasks(request.description)
    return success_response(data={"subtasks": subtasks}, message="生成子任务成功")


@app.post("/api/ai/suggest-priority", response_model=schemas.ApiResponse[schemas.AIPriorityResponse])
def ai_suggest_priority(
    task: schemas.TaskBase,
    current_user: models.User = Depends(auth.get_current_user)
):
    priority, reason = ai_service.analyze_priority(task.title, task.description or "")
    return success_response(data={"priority": priority, "reason": reason}, message="获取优先级建议成功")
