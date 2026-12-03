"""业务异常基类：所有自定义业务异常的 Root。"""


class BusinessException(Exception):
    """业务异常基类

    官方概念：继承 Exception 才能被 try/except 捕获，也才能被 FastAPI 的异常 handler 接管。
    当前实现：本类是本仓所有业务异常的父类，handler 用 isinstance 识别它并区分内外消息。

    Attributes:
        message: 对外暴露的信息，可安全展示给用户（进 HTTP 响应）
        detail: 对内详细信息，仅供日志记录，不进响应
        original_exception: 原始异常实例，便于追溯根因
    """

    def __init__(
        self,
        message: str,
        *,  # 官方概念：* 之后的参数只能用关键字传入，防止 detail/original 被位置参数误传
        detail: str = "",
        original_exception: Exception | None = None,  # 官方概念：| 是联合类型语法，表示"Exception 或 None"
    ):
        # 官方概念：self.xxx = 把值存为实例属性；对外/对内分开存是"信息分级"的关键
        # 当前实现：message 进响应、detail 只进日志，实现"500 只回通用消息、细节不外泄"
        self.message = message
        self.detail = detail
        self.original_exception = original_exception

        # 官方概念：super() 调用父类 Exception 的 __init__，把 message 存进 args，使 str(e) 可打印
        # 当前实现：不写这行 str(e) 会是空串；写了才能打印出对外消息
        super().__init__(message)
