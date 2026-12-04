#!/usr/bin/env python3
"""发版守护：扫描前端构建产物，确保"真登录"代码在、"假登录"占位代码不在。

背景（为什么需要这道关卡）：
    阶段二曾把"骨架假登录"（造 dev-<时间戳> 当 token、不调后端）当成完成提交，
    CI 全绿但功能是假的。根因是当时没有任何测试/关卡校验登录是真实现。
    本脚本在 CI 的 build 之后运行：构建会剥离源码注释，所以产物里若还出现
    假登录特征字符串，就一定是真实代码，而非注释误伤——命中即让 CI 失败。

判定规则（双向）：
    1. 必须存在真登录标记：/auth/login（真实接口路径）、access_token（真 JWT 字段）。
    2. 不得存在假登录标记：dev-（假 token 前缀）、任意账号 / 骨架阶段（占位提示语）。
"""

from __future__ import annotations
# 官方概念：from __future__ import annotations 是 Python 3.7+ 的后向兼容开关，
#           让所有类型注解在运行时以字符串形式保存（延迟求值），避免循环引用或前向引用报错。
# 当前实现：这里没有复杂注解，但统一开启以对齐项目其它模块的写法，保持风格一致。

from pathlib import Path
# 官方概念：pathlib 是 Python 3.4+ 标准库，Path 用面向对象方式表示文件系统路径，
#           比 os.path 的字符串拼接更可读、跨平台（自动处理 / 与 \ 分隔符）。
# 当前实现：用它定位 frontend/dist 构建产物目录并递归收集 .js 文件。

import sys
# 官方概念：sys 是标准库的系统模块，sys.exit(n) 用退出码结束进程——0 成功、非 0 失败。
# 当前实现：守护失败时 sys.exit(1) 让 CI 的这一步变红，从而阻断发版。

import json
# 官方概念：json 是标准库的 JSON 编解码模块，loads 把 JSON 字符串还原成 Python 对象。
# 当前实现：读取 frontend/package.json 里的 version 字段，作为"产物应注入的版本"基准。

# 官方概念：常量用全大写命名是 PEP 8 约定，表示"不应被修改的配置值"。
# 当前实现：把"必须出现"和"禁止出现"的字符串集中成元组，便于维护、也便于测试复用。

# 真登录标记：产品代码里必须能搜到，证明构建产物包含真实认证链路。
REQUIRED_MARKERS: tuple[str, ...] = (
    "/auth/login",     # 真实登录接口路径——假登录从不请求后端，绝不会包含它
    "access_token",    # 后端返回的 JWT 字段名——假登录造的是 dev- 假串，不含此字段
)

# 假登录标记：构建产物里一旦出现即为占位实现（注释已被 build 剥离，不会误伤）。
FORBIDDEN_MARKERS: tuple[str, ...] = (
    "dev-",        # 骨架阶段假 token 的前缀，如 `dev-${Date.now()}`
    "任意账号",     # 假登录提示语"任意账号密码登录"的片段
    "骨架阶段",     # 骨架占位代码里的中文标记
)


def collect_js(dist_dir: Path) -> list[Path]:
    """递归收集 dist 下所有 .js 产物文件。"""
    # 官方概念：Path.rglob(pattern) 递归匹配 Glob 模式，** 表示任意层级子目录。
    # 当前实现：只扫构建产物里的 JS（CSS 不含登录逻辑），返回 Path 列表。
    return sorted(dist_dir.rglob("*.js"))


def main() -> int:
    """执行守护检查：通过返回 0，失败返回 1。"""
    # 官方概念：Path(__file__) 是当前脚本路径，.resolve() 转绝对路径，.parent 取所在目录，
    #           .parent.parent 再上一级得到仓库根（脚本在 scripts/ 下）。
    # 当前实现：无论从哪个工作目录调用脚本，都能定位到仓库根，避免依赖 cwd。
    repo_root = Path(__file__).resolve().parent.parent
    # 当前实现：构建产物固定在 frontend/dist（Vite 默认输出目录）。
    dist_dir = repo_root / "frontend" / "dist"

    # 官方概念：Path.is_dir() 判断路径是否为已存在的目录。
    # 当前实现：dist 不存在说明还没跑 build，直接报错退出，避免"什么都没扫却通过"的假阳性。
    if not dist_dir.is_dir():
        print(f"[FAIL] 构建产物目录不存在：{dist_dir}（请先执行 npm run build）")
        return 1

    js_files = collect_js(dist_dir)
    # 当前实现：一个 .js 都没有说明 build 异常，同样不能放行。
    if not js_files:
        print(f"[FAIL] {dist_dir} 下没有找到任何 .js 产物")
        return 1

    # 官方概念：dict.fromkeys 去重保序；这里只是把多文件内容拼成一个大字符串统一搜索。
    # 当前实现：read_text(encoding='utf-8') 按 UTF-8 读文本；默认值语言环境在某些 CI 上是 ASCII 会报错，故显式指定。
    bundle = "\n".join(p.read_text(encoding="utf-8") for p in js_files)
    print(f"[INFO] 扫描 {len(js_files)} 个 JS 产物，共 {len(bundle)} 字符")

    failed = False

    # 当前实现：逐个检查"必须出现"的标记，缺失即失败。
    for marker in REQUIRED_MARKERS:
        # 官方概念：in 操作符对字符串做子串判断。
        if marker in bundle:
            print(f"[OK]   真登录标记存在：{marker}")
        else:
            print(f"[FAIL] 缺少真登录标记：{marker}（疑似假登录/占位实现）")
            failed = True

    # 当前实现：逐个检查"禁止出现"的标记，命中即失败。
    for marker in FORBIDDEN_MARKERS:
        if marker in bundle:
            # 当前实现：统计出现次数，帮助定位是哪里混进了占位代码。
            count = bundle.count(marker)
            print(f"[FAIL] 发现假登录标记：{marker} × {count}（构建已剥离注释，这是真实代码）")
            failed = True
        else:
            print(f"[OK]   无假登录标记：{marker}")

    # 官方概念：json.loads 把 JSON 文本转成 dict；['version'] 取包版本号。
    # 当前实现：Vite 在 build 时把 VITE_APP_VERSION 注入成 `X.Y.Z` 字面量；
    #           若先改 version.properties 后改 package.json 再 build，产物里版本就会错位
    #           （历史事故：manifest=2.0.2 但内嵌 CURRENT_VERSION=2.0.1）。
    #           这里强制校验"产物含 package.json 的版本串"，构建顺序错了 CI 直接红。
    pkg_path = repo_root / "frontend" / "package.json"
    pkg_version = json.loads(pkg_path.read_text(encoding="utf-8"))["version"]
    # 官方概念：格式化字符串把变量嵌入文本；这里拼出 Vite 注入的字面量形态 `2.0.3`。
    # 当前实现：minify 后常量赋值为反引号模板字面量，搜 `X.Y.Z` 即可确认注入的是当前版本。
    version_literal = f"`{pkg_version}`"
    if version_literal in bundle:
        print(f"[OK]   产物注入版本与 package.json 一致：{pkg_version}")
    else:
        print(f"[FAIL] 产物未注入当前版本 {pkg_version}（搜不到 {version_literal}）——疑似改版本后未重新 build")
        failed = True

    # 当前实现：汇总结果——任一失败返回 1 让 CI 变红，全部通过返回 0。
    if failed:
        print("[RESULT] 守护失败：构建产物含假登录/占位实现，禁止发版。")
        return 1
    print("[RESULT] 守护通过：真登录链路完整，无假登录占位代码。")
    return 0


# 官方概念：Python 模块被直接运行时 __name__ 为 "__main__"；被 import 时为模块名。
# 当前实现：只有直接执行脚本才跑 main，便于测试文件 import 其中的常量做校验。
if __name__ == "__main__":
    sys.exit(main())
