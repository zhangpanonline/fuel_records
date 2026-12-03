import asyncio


async def test_async_mode_auto() -> None:
    """async def 测试无需打装饰器即可运行，验证 auto 模式生效。"""
    await asyncio.sleep(0)
    assert 1 + 1 == 2
