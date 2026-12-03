"""App 版本 ORM 模型：后端只读，发版脚本写入。"""

from datetime import datetime  # 官方概念：标准库日期时间；当前实现：created_at 出参类型

from sqlalchemy import DateTime, Integer, String, func  # 官方概念：列类型与 SQL 函数生成器；当前实现：版本码用整数、created_at 由数据库 now() 填
from sqlalchemy.orm import Mapped, mapped_column  # 官方概念：声明式映射工具；当前实现：生成真实列

from fuel_core.orm import Base, IDMixin  # 当前实现：只用 id 主键，不需要 TimestampMixin（表自带 created_at）


class AppVersion(Base, IDMixin):
    """发版记录表：契约要求 version_code / version_name / release_notes / apk_url / created_at。"""

    __tablename__ = "app_versions"
    # 官方概念：显式表名；当前实现：与 v1 同表，批 10 可原样导入历史版本

    version_code: Mapped[int] = mapped_column(Integer, nullable=False, comment="版本码：MAJOR*10000+MINOR*100+PATCH")
    version_name: Mapped[str] = mapped_column(String(20), nullable=False, comment="版本名，如 1.1.8")
    apk_url: Mapped[str] = mapped_column(String(500), nullable=False, comment="APK 下载地址")
    release_notes: Mapped[str | None] = mapped_column(String(500), nullable=True, comment="更新说明")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now(), comment="发版时间"
    )
    # 官方概念：server_default=func.now() 让数据库在 INSERT 未给值时填时间戳；当前实现：发版脚本只写业务列
