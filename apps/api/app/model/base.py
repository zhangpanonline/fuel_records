"""ORM 声明式基类兼容层：实现已上移到 fuel_core.orm，本模块只做重导出。"""

from fuel_core.orm import Base, IDMixin, TimestampMixin
# 官方概念：重导出（re-export）指在本模块暴露从别处 import 的名字，让旧的 import 路径继续可用
# 当前实现：批 7 把基类放进共享内核，避免 domain-fuel 反向依赖 api；保留 app.model.base 兼容已有代码

__all__ = ["Base", "IDMixin", "TimestampMixin"]
# 官方概念：__all__ 声明模块公开 API，控制通配符导入的导出范围
# 当前实现：只暴露从内核搬来的三个名字，不额外增加内容

