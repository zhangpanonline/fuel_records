"""App 版本 Pydantic 契约：更新检查出参。"""

from datetime import datetime  # 官方概念：标准库日期时间；当前实现：created_at 出参

from pydantic import BaseModel, ConfigDict  # 官方概念：pydantic 模型基类与配置；当前实现：from_attributes 支持 ORM 实例


class AppVersionOut(BaseModel):
    """最新版本信息：免登录可访问。"""

    model_config = ConfigDict(from_attributes=True)
    # 官方概念：ORM→DTO 的适配配置；当前实现：router 直接把 AppVersion 实例交给响应模型

    version_code: int
    version_name: str
    release_notes: str | None
    apk_url: str
    created_at: datetime
    # 官方概念：字段与契约逐项对应；当前实现：apk_url 按 v1 口径返回相对路径，由前端拼自己的基址


class LatestVersionOut(BaseModel):
    """版本接口外层包装：契约直接给对象，不额外包字段。"""

    version: AppVersionOut | None = None
    # 官方概念：可空字段允许"暂无版本"；当前实现：实际响应直接用 AppVersionOut，此类预留给未来扩展
