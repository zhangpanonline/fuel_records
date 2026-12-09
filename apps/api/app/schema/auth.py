"""认证 Pydantic 契约：登录、注册与当前用户出参。"""

from datetime import datetime  # 官方概念：标准库日期时间；当前实现：me 出参的 created_at（前端 UserInfo 可选字段）

from pydantic import BaseModel, ConfigDict, Field  # 官方概念：pydantic 数据校验库；当前实现：BaseModel 定义模型、Field 写长度约束


class UserRegister(BaseModel):
    """注册请求体。"""

    username: str = Field(..., min_length=3, max_length=50, description="用户名")
    password: str = Field(..., min_length=6, max_length=100, description="明文密码，服务端哈希后存储")
    # 官方概念：min_length/max_length 在入参阶段挡住明显非法输入；当前实现：与 v1 约束一致


class UserLogin(BaseModel):
    """登录请求体。"""

    username: str
    password: str
    # 官方概念：登录不做长度校验，避免区分"用户不存在"与"密码错误"；当前实现：统一回 401「用户名或密码错误」


class TokenOut(BaseModel):
    """token 出参：access_token 用于业务请求，refresh_token 用于无感续期。"""

    access_token: str
    token_type: str = "bearer"
    refresh_token: str = ""
    # 官方概念：默认值让字段可省；当前实现：契约要求返回 token_type；refresh_token 默认空串兼容老调用方


class RefreshTokenIn(BaseModel):
    """续期请求体：用 refresh token 换一对新 token。"""

    refresh_token: str
    # 官方概念：入参只收 refresh token，不收用户 id——身份从 token 的 sub 解出，防伪造


class UserOut(BaseModel):
    """当前用户出参：按前端 UserInfo 期望补 created_at。"""

    model_config = ConfigDict(from_attributes=True)
    # 官方概念：from_attributes 允许从 ORM 对象构造；当前实现：router 直接传 User 实例

    id: int
    username: str
    created_at: datetime
    # 官方概念：字段白名单裁剪；当前实现：不返回 hashed_password / email / is_active，避免敏感信息外泄
