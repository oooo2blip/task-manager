from fastapi import FastAPI, Depends, HTTPException, status, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import timedelta
import traceback
import logging

import models
import schemas
import auth
import ai_service
from database import engine, get_db
from config import get_settings
from logging_config import setup_logging, get_logger

settings = get_settings()
setup_logging()
logger = get_logger(__name__)

models.Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="AI任务管理系统 API",
    description="一个功能完整的AI任务管理系统，支持任务CRUD、AI辅助功能、用户认证等",
    version="1.0.0",
    contact={
        "name": "开发者",
        "url": "https://github.com",
    },
)

cors_origins = settings.get_cors_origins()
cors_credentials = settings.CORS_CREDENTIALS if cors_origins != ["*"] else False

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=cors_credentials,
    allow_methods=settings.CORS_METHODS,
    allow_headers=settings.CORS_HEADERS,
)

logger.info(f"CORS配置已加载: 允许的源={cors_origins}, 允许凭据={cors_credentials}")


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
    logger.warning(f"HTTP Exception: {exc.status_code} - {exc.detail} - Path: {request.url.path}")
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
    error_message = "; ".join(errors) if errors else "参数验证失败"
    logger.warning(f"Validation Error: {error_message} - Path: {request.url.path}")
    return error_response(
        message=error_message,
        code=422
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    error_detail = traceback.format_exc()
    logger.error(f"Unhandled Exception: {str(exc)} - Path: {request.url.path}\n{error_detail}")
    return error_response(
        message="服务器内部错误，请稍后重试",
        code=500
    )


@app.post(
    "/api/auth/register", 
    response_model=schemas.ApiResponse[schemas.Token],
    summary="用户注册",
    description="注册新用户，返回JWT访问令牌和刷新令牌。如果用户名或邮箱已存在，返回400错误。"
)
def register(user: schemas.UserCreate, db: Session = Depends(get_db)):
    logger.info(f"用户注册尝试: {user.username}")
    
    existing_user = auth.get_user_by_username(db, user.username)
    if existing_user:
        logger.warning(f"注册失败: 用户名已存在 {user.username}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="用户名已存在"
        )
    
    existing_email = auth.get_user_by_email(db, user.email)
    if existing_email:
        logger.warning(f"注册失败: 邮箱已被注册 {user.email}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="邮箱已被注册"
        )
    
    try:
        new_user = auth.create_user(db, user)
        
        access_token, access_expire = auth.create_access_token(data={"sub": new_user.id})
        refresh_token, _ = auth.create_refresh_token(data={"sub": new_user.id})
        
        expires_in = int((access_expire - datetime.utcnow()).total_seconds())
        
        token_data = {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "expires_in": expires_in
        }
        
        logger.info(f"用户注册成功: {user.username} (ID: {new_user.id})")
        return success_response(data=token_data, message="注册成功", code=201)
    except Exception as e:
        logger.error(f"用户注册过程中发生错误: {user.username} - {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="注册失败，请稍后重试"
        )


@app.post(
    "/api/auth/login", 
    response_model=schemas.ApiResponse[schemas.Token],
    summary="用户登录",
    description="用户登录，验证用户名和密码，返回JWT访问令牌和刷新令牌。如果凭据无效，返回401错误。"
)
def login(login_data: schemas.UserLogin, db: Session = Depends(get_db)):
    logger.info(f"用户登录尝试: {login_data.username}")
    
    user = auth.authenticate_user(db, login_data.username, login_data.password)
    if not user:
        logger.warning(f"登录失败: 用户名或密码错误 {login_data.username}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
        )
    
    try:
        access_token, access_expire = auth.create_access_token(data={"sub": user.id})
        refresh_token, _ = auth.create_refresh_token(data={"sub": user.id})
        
        expires_in = int((access_expire - datetime.utcnow()).total_seconds())
        
        token_data = {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "expires_in": expires_in
        }
        
        logger.info(f"用户登录成功: {login_data.username} (ID: {user.id})")
        return success_response(data=token_data, message="登录成功")
    except Exception as e:
        logger.error(f"用户登录过程中发生错误: {login_data.username} - {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="登录失败，请稍后重试"
        )


@app.post(
    "/api/auth/refresh", 
    response_model=schemas.ApiResponse[schemas.Token],
    summary="刷新令牌",
    description="使用刷新令牌获取新的访问令牌和刷新令牌。如果刷新令牌无效或过期，返回401错误。"
)
def refresh_token(
    refresh_request: schemas.TokenRefreshRequest,
    db: Session = Depends(get_db)
):
    logger.info("尝试刷新令牌")
    
    user_id = auth.decode_refresh_token(refresh_request.refresh_token)
    if user_id is None:
        logger.warning("刷新令牌失败: 刷新令牌无效或已过期")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="刷新令牌无效或已过期",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    user = auth.get_user(db, user_id)
    if user is None:
        logger.warning(f"刷新令牌失败: 用户不存在 (ID: {user_id})")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户不存在",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    try:
        access_token, access_expire = auth.create_access_token(data={"sub": user.id})
        new_refresh_token, _ = auth.create_refresh_token(data={"sub": user.id})
        
        expires_in = int((access_expire - datetime.utcnow()).total_seconds())
        
        token_data = {
            "access_token": access_token,
            "refresh_token": new_refresh_token,
            "token_type": "bearer",
            "expires_in": expires_in
        }
        
        logger.info(f"令牌刷新成功: 用户ID {user.id}")
        return success_response(data=token_data, message="令牌刷新成功")
    except Exception as e:
        logger.error(f"令牌刷新过程中发生错误: 用户ID {user_id} - {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="令牌刷新失败，请稍后重试"
        )


@app.get(
    "/api/auth/token-status", 
    response_model=schemas.ApiResponse[schemas.TokenStatus],
    summary="检查令牌状态",
    description="检查当前访问令牌的状态，包括是否有效、剩余过期时间等。需要有效的JWT令牌。"
)
def get_token_status(current_user: models.User = Depends(auth.get_current_user)):
    from fastapi import Request
    
    request = None
    try:
        request = Request
        authorization_header = None
    except:
        pass
    
    token_expire = None
    expires_in = None
    
    logger.info(f"用户 {current_user.username} 检查令牌状态")
    
    return success_response(
        data={
            "is_valid": True,
            "expires_in": expires_in,
            "user_id": current_user.id
        },
        message="令牌状态正常"
    )


@app.get(
    "/api/auth/me", 
    response_model=schemas.ApiResponse[schemas.UserResponse],
    summary="获取当前用户信息",
    description="获取当前已认证用户的详细信息。需要有效的JWT令牌。"
)
def get_current_user_info(current_user: models.User = Depends(auth.get_current_user)):
    logger.info(f"获取用户信息: {current_user.username} (ID: {current_user.id})")
    return success_response(data=current_user, message="获取用户信息成功")


@app.post(
    "/api/tasks", 
    response_model=schemas.ApiResponse[schemas.TaskResponse],
    summary="创建任务",
    description="创建新任务，可以设置为其他任务的子任务。需要有效的JWT令牌。"
)
def create_task(
    task: schemas.TaskCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    logger.info(f"用户 {current_user.username} 尝试创建任务: {task.title}")
    
    try:
        parent_task = None
        if task.parent_id:
            parent_task = db.query(models.Task).filter(
                models.Task.id == task.parent_id,
                models.Task.owner_id == current_user.id
            ).first()
            if not parent_task:
                logger.warning(f"创建任务失败: 父任务不存在 {task.parent_id}")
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
        
        logger.info(f"用户 {current_user.username} 成功创建任务: {task.title} (ID: {db_task.id})")
        return success_response(data=db_task, message="任务创建成功", code=201)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"创建任务过程中发生错误: {current_user.username} - {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="创建任务失败，请稍后重试"
        )


@app.get(
    "/api/tasks", 
    response_model=schemas.ApiListResponse[schemas.TaskResponse],
    summary="获取任务列表",
    description="获取当前用户的任务列表，支持按状态筛选、搜索关键词和包含子任务。需要有效的JWT令牌。"
)
def get_tasks(
    status: Optional[models.StatusEnum] = None,
    search: Optional[str] = None,
    include_subtasks: bool = False,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    logger.info(f"用户 {current_user.username} 获取任务列表 - 状态: {status}, 搜索: {search}, 包含子任务: {include_subtasks}")
    
    try:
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
        
        logger.info(f"用户 {current_user.username} 成功获取 {len(tasks)} 个任务")
        return success_response(data=tasks, message="获取任务列表成功")
    except Exception as e:
        logger.error(f"获取任务列表过程中发生错误: {current_user.username} - {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="获取任务列表失败，请稍后重试"
        )


@app.get(
    "/api/tasks/{task_id}", 
    response_model=schemas.ApiResponse[schemas.TaskResponse],
    summary="获取单个任务",
    description="获取指定ID的任务详细信息。需要有效的JWT令牌，且任务必须属于当前用户。"
)
def get_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    logger.info(f"用户 {current_user.username} 尝试获取任务: {task_id}")
    
    try:
        task = db.query(models.Task).filter(
            models.Task.id == task_id,
            models.Task.owner_id == current_user.id
        ).first()
        
        if not task:
            logger.warning(f"获取任务失败: 任务不存在 {task_id}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="任务不存在"
            )
        
        logger.info(f"用户 {current_user.username} 成功获取任务: {task_id}")
        return success_response(data=task, message="获取任务成功")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"获取任务过程中发生错误: {current_user.username} - {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="获取任务失败，请稍后重试"
        )


@app.put(
    "/api/tasks/{task_id}", 
    response_model=schemas.ApiResponse[schemas.TaskResponse],
    summary="更新任务",
    description="更新指定ID的任务信息。需要有效的JWT令牌，且任务必须属于当前用户。"
)
def update_task(
    task_id: int,
    task_update: schemas.TaskUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    logger.info(f"用户 {current_user.username} 尝试更新任务: {task_id}")
    
    try:
        db_task = db.query(models.Task).filter(
            models.Task.id == task_id,
            models.Task.owner_id == current_user.id
        ).first()
        
        if not db_task:
            logger.warning(f"更新任务失败: 任务不存在 {task_id}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="任务不存在"
            )
        
        update_data = task_update.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(db_task, key, value)
        
        db.commit()
        db.refresh(db_task)
        
        logger.info(f"用户 {current_user.username} 成功更新任务: {task_id}")
        return success_response(data=db_task, message="任务更新成功")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"更新任务过程中发生错误: {current_user.username} - {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="更新任务失败，请稍后重试"
        )


@app.delete(
    "/api/tasks/{task_id}", 
    response_model=schemas.ApiResponse[None],
    summary="删除任务",
    description="删除指定ID的任务及其所有子任务。需要有效的JWT令牌，且任务必须属于当前用户。"
)
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    logger.info(f"用户 {current_user.username} 尝试删除任务: {task_id}")
    
    try:
        db_task = db.query(models.Task).filter(
            models.Task.id == task_id,
            models.Task.owner_id == current_user.id
        ).first()
        
        if not db_task:
            logger.warning(f"删除任务失败: 任务不存在 {task_id}")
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
        
        logger.info(f"用户 {current_user.username} 成功删除任务: {task_id}")
        return success_response(message="任务删除成功")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"删除任务过程中发生错误: {current_user.username} - {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="删除任务失败，请稍后重试"
        )


@app.post(
    "/api/tasks/reorder", 
    response_model=schemas.ApiListResponse[schemas.TaskResponse],
    summary="任务排序",
    description="批量更新任务的排序顺序。需要有效的JWT令牌，且任务必须属于当前用户。"
)
def reorder_tasks(
    reorder_request: schemas.TaskReorderRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    logger.info(f"用户 {current_user.username} 尝试更新任务排序")
    
    try:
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
        
        logger.info(f"用户 {current_user.username} 成功更新 {len(tasks)} 个任务的排序")
        return success_response(data=sorted_tasks, message="排序更新成功")
    except Exception as e:
        logger.error(f"任务排序过程中发生错误: {current_user.username} - {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="任务排序失败，请稍后重试"
        )


@app.post(
    "/api/ai/generate-subtasks", 
    response_model=schemas.ApiResponse[schemas.AISubTaskResponse],
    summary="AI生成子任务",
    description="使用AI根据任务描述自动生成子任务建议。需要有效的JWT令牌。"
)
def ai_generate_subtasks(
    request: schemas.AISubTaskRequest,
    current_user: models.User = Depends(auth.get_current_user)
):
    logger.info(f"用户 {current_user.username} 尝试使用AI生成子任务")
    
    try:
        subtasks = ai_service.generate_subtasks(request.description)
        logger.info(f"用户 {current_user.username} 成功生成 {len(subtasks)} 个子任务")
        return success_response(data={"subtasks": subtasks}, message="生成子任务成功")
    except Exception as e:
        logger.error(f"AI生成子任务过程中发生错误: {current_user.username} - {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="生成子任务失败，请稍后重试"
        )


@app.post(
    "/api/ai/suggest-priority", 
    response_model=schemas.ApiResponse[schemas.AIPriorityResponse],
    summary="AI建议优先级",
    description="使用AI根据任务标题和描述分析并建议任务优先级。需要有效的JWT令牌。"
)
def ai_suggest_priority(
    task: schemas.TaskBase,
    current_user: models.User = Depends(auth.get_current_user)
):
    logger.info(f"用户 {current_user.username} 尝试使用AI获取优先级建议")
    
    try:
        priority, reason = ai_service.analyze_priority(task.title, task.description or "")
        logger.info(f"用户 {current_user.username} 成功获取优先级建议: {priority}")
        return success_response(data={"priority": priority, "reason": reason}, message="获取优先级建议成功")
    except Exception as e:
        logger.error(f"AI获取优先级建议过程中发生错误: {current_user.username} - {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="获取优先级建议失败，请稍后重试"
        )
