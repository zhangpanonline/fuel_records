"""发布产物表：把 APK 二进制存进 v2 数据库，彻底去掉对旧 Supabase Storage 的依赖。"""

from datetime import datetime  # 官方概念：标准库时间类型；当前实现：记录产物最后更新时间

from sqlalchemy import DateTime, LargeBinary, String, func  # 官方概念：SQLAlchemy 列类型与 SQL 函数；当前实现：bytea/文本/时间戳
from sqlalchemy.orm import Mapped, mapped_column  # 官方概念：ORM 声明式映射的类型注解与列定义；当前实现：对齐 framework 的 2.x 写法

from fuel_core.orm import Base  # 当前实现：共享声明式基类，保证 Alembic 能收集到本表


class AppArtifact(Base):
    """APK 发布产物：name 作主键，One-row-per-artifact。

    官方概念：LargeBinary 在 PostgreSQL 上映射为 bytea，适合存放几 MB 的二进制；
    当前实现：只存最新版本 APK，发版时按 name='apk' 覆盖更新，客户端下载路径保持不变。
    """

    __tablename__ = "app_artifacts"
    # 官方概念：__tablename__ 指定物理表名；当前实现：与业务表命名风格一致

    name: Mapped[str] = mapped_column(String(64), primary_key=True)
    # 官方概念：主键唯一标识一行；当前实现：固定值 'apk'，后续若有其它产物可扩展

    content: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    # 官方概念：bytes 对应数据库 bytea；当前实现：存放已签名的 release APK

    content_type: Mapped[str] = mapped_column(String(128), nullable=False)
    # 官方概念：MIME 类型字符串；当前实现：下载响应直接复用，保持 application/vnd.android.package-archive

    size: Mapped[int] = mapped_column(nullable=False)
    # 官方概念：整数列；当前实现：记录字节数，便于下载时设置 Content-Length

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    # 官方概念：server_default 由数据库生成默认值；onupdate 在更新时自动刷新；当前实现：追踪发版时间
