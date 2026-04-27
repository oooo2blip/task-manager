from typing import List, Tuple
import random
import re
from models import PriorityEnum
import schemas


def analyze_priority(title: str, description: str) -> Tuple[PriorityEnum, str]:
    combined_text = f"{title} {description}".lower()
    
    high_keywords = [
        "紧急", "重要", "必须", "立即", "今天", "截止", "死线", "马上",
        "urgent", "important", "asap", "critical", "today", "deadline",
        "high", "priority"
    ]
    
    low_keywords = [
        "稍后", "有空", "未来", "计划", "可能", "大概", "下次", "以后",
        "later", "sometime", "future", "plan", "maybe", "low"
    ]
    
    matched_high_keywords = []
    matched_low_keywords = []
    
    for keyword in high_keywords:
        if keyword in combined_text:
            matched_high_keywords.append(keyword)
    
    for keyword in low_keywords:
        if keyword in combined_text:
            matched_low_keywords.append(keyword)
    
    if matched_high_keywords:
        matched_words = "、".join(matched_high_keywords[:3])
        return PriorityEnum.HIGH, f"检测到关键词「{matched_words}」，这些词语通常表示任务需要优先处理，因此建议设置为高优先级。"
    
    if matched_low_keywords:
        matched_words = "、".join(matched_low_keywords[:3])
        return PriorityEnum.LOW, f"检测到关键词「{matched_words}」，这些词语通常表示任务可以延后处理，因此建议设置为低优先级。"
    
    return PriorityEnum.MEDIUM, "未检测到明显的优先级关键词，根据内容判断为普通优先级任务，建议设置为中优先级。"


def generate_subtasks(description: str) -> List[schemas.SubTaskBase]:
    subtasks = []
    
    combined_text = description.lower()
    
    default_subtasks = {
        "项目": [
            ("需求分析", "收集和整理项目需求"),
            ("技术选型", "选择合适的技术栈和架构"),
            ("开发实现", "按照需求进行功能开发"),
            ("测试验证", "进行单元测试和集成测试"),
            ("部署上线", "将项目部署到生产环境")
        ],
        "文档": [
            ("大纲规划", "规划文档结构和章节"),
            ("内容撰写", "按照大纲撰写主要内容"),
            ("审核校对", "对文档进行审核和校对"),
            ("格式调整", "调整文档格式使其美观")
        ],
        "会议": [
            ("会议准备", "准备会议资料和议程"),
            ("会议通知", "通知参会人员"),
            ("会议记录", "记录会议内容和决议"),
            ("会后跟进", "跟进会议决议的执行")
        ],
        "学习": [
            ("资料收集", "收集相关学习资料"),
            ("理论学习", "学习基础理论知识"),
            ("实践练习", "进行动手实践练习"),
            ("总结回顾", "总结学习成果并记录")
        ],
        "测试": [
            ("测试计划", "制定测试计划和用例"),
            ("环境准备", "准备测试环境"),
            ("执行测试", "按照用例执行测试"),
            ("问题跟踪", "跟踪和回归测试问题")
        ],
        "开发": [
            ("需求理解", "理解需求并确认"),
            ("代码开发", "编写功能代码"),
            ("代码审查", "进行代码审查"),
            ("自测验证", "进行自我测试验证")
        ]
    }
    
    matched_category = None
    for category in default_subtasks.keys():
        if category in combined_text:
            matched_category = category
            break
    
    if matched_category:
        for title, desc in default_subtasks[matched_category]:
            subtasks.append(schemas.SubTaskBase(title=title, description=desc))
    else:
        words = re.findall(r'\b\w+\b', description)
        if len(words) > 3:
            key_phrases = " ".join(words[:5])
        else:
            key_phrases = description
        
        subtasks.append(schemas.SubTaskBase(
            title=f"准备 - {key_phrases[:20]}",
            description="收集必要的信息和资源"
        ))
        subtasks.append(schemas.SubTaskBase(
            title=f"执行 - {key_phrases[:20]}",
            description="按照计划执行主要任务"
        ))
        subtasks.append(schemas.SubTaskBase(
            title=f"验证 - {key_phrases[:20]}",
            description="检查任务完成质量"
        ))
    
    return subtasks
