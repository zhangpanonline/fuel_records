"""校验 git tag、前端版本与 app_versions 种子三者一致。

运行：uv run python apps/api/scripts/check_version.py [tag]
CI 里 tag 来自 GITHUB_REF_NAME；本地不传则只校验前端版本与种子。
"""

import json  # 官方概念：标准库 JSON 解析；当前实现：读取 frontend/package.json 的 version 字段
import re  # 官方概念：标准库正则；当前实现：在种子 SQL 中定位版本行
import sys  # 官方概念：标准库系统接口；当前实现：读取命令行参数并返回退出码
from pathlib import Path  # 官方概念：标准库路径；当前实现：定位工程内文件

ROOT = Path(__file__).resolve().parents[3]
# 官方概念：parents[3] 从 apps/api/scripts 上溯到仓库根；当前实现：所有路径基于仓库根，避免 cwd 依赖

FRONTEND_PACKAGE = ROOT / "frontend" / "package.json"
RELEASE_FILE = ROOT / "apps" / "api" / "migrations" / "data" / "v2_release.sql"
# 官方概念：常量集中管理路径；当前实现：CI 与本地跑同一套检查，校验 v2 发版记录而非历史 v1 种子


def version_code(version: str) -> int:
    """'1.1.8' → 10108（MAJOR*10000 + MINOR*100 + PATCH）。"""
    # 官方概念：函数把语义化版本转成单调整数；当前实现：与 app_versions.version_code 的生成规则一致
    parts = version.lstrip("v").split(".")
    if len(parts) != 3 or not all(part.isdigit() for part in parts):
        raise ValueError(f"非法版本号: {version!r}")
    major, minor, patch = (int(part) for part in parts)
    return major * 10000 + minor * 100 + patch


def main() -> int:
    """执行校验，返回进程退出码。"""
    package = json.loads(FRONTEND_PACKAGE.read_text(encoding="utf-8"))
    version = str(package["version"])
    code = version_code(version)
    # 官方概念：json.loads 把文本变成 dict；当前实现：前端版本是唯一真相来源

    tag = sys.argv[1] if len(sys.argv) > 1 else None
    if tag:
        expected = f"v{version}"
        if tag != expected:
            print(f"ERROR: tag {tag!r} 与前端版本 {expected!r} 不一致")
            return 1
        # 官方概念：tag 是发布标记；当前实现：防止打了 v1.1.8 却构建 1.1.9 的包

    sql = RELEASE_FILE.read_text(encoding="utf-8")
    pattern = rf"SELECT\s+{code},\s*'{re.escape(version)}',"
    if re.search(pattern, sql) is None:
        print(f"ERROR: 发版 SQL 中找不到 version_code={code}, version_name={version!r}")
        return 1
    # 官方概念：正则匹配而不解析全部 SQL；当前实现：发版文件由人工维护，格式稳定

    print(f"OK: version={version}, version_code={code}, tag={tag or '<not provided>'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
    # 官方概念：SystemExit 让 shell/CI 读到退出码；当前实现：非 0 即让流水线失败
