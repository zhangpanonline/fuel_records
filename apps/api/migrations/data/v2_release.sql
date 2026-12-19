-- v2 发版记录：由 CI/tag 与 frontend/package.json 版本一致性校验守护。
-- 幂等：同版本名已存在则跳过，不覆盖历史发版。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20000, '2.0.0', '/api/v1/app/apk', 'v2 模块化单体重构首发'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.0');

-- v2.0.1：修复登录页骨架假 token 导致登录后看不到历史数据的问题。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20001, '2.0.1', '/api/v1/app/apk', '修复登录后看不到历史数据：登录页接入真实认证接口'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.1');

-- v2.0.2：修复真 token 被用户名覆盖导致登录后仍看不到数据的问题。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20002, '2.0.2', '/api/v1/app/apk', '修复登录后看不到数据：token 不再被用户名覆盖'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.2');

-- v2.0.3：修复设置页版本号与 APK manifest 不一致（上次构建顺序错位导致内嵌版本停留在 2.0.1）。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20003, '2.0.3', '/api/v1/app/apk', '修复设置页显示的版本号与安装包不一致'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.3');

-- v2.0.4：修复 JWT 过期（24h）后 App 静默显示空白列表——401 时清 token 并引导重新登录。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20004, '2.0.4', '/api/v1/app/apk', '修复登录过期后加载不出数据：自动引导重新登录'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.4');

-- v2.0.5：无感续期——新增 refresh token（30 天）与 /auth/refresh，access token 过期后自动续期重放请求。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20005, '2.0.5', '/api/v1/app/apk', '无感续期：登录过期后自动刷新令牌，无需重新登录'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.5');

-- v2.0.6：修复登录过期后既不刷新令牌也不跳登录页的问题。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20006, '2.0.6', '/api/v1/app/apk', '修复登录过期后既不自动刷新令牌也不跳转登录页'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.6');

-- v2.0.7：移除文档模块（九宫格首页去掉文档入口，后端移除空的 domain-docs 包）。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20007, '2.0.7', '/api/v1/app/apk', '移除文档模块：九宫格首页去掉文档入口'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.7');

-- v2.0.8：okx-grid 并入主 App——九宫格新增网格入口，后端新增 okx_grid_cycles 表与 /api/v1/okx-grid/* 接口。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20008, '2.0.8', '/api/v1/app/apk', '新增网格套利手动交易记录入口（九宫格）'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.8');

-- v2.0.9：修复页面顶部额外预留顶栏高度导致的空白（顶栏为 sticky 正常流，不应再叠加 padding-top）。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20009, '2.0.9', '/api/v1/app/apk', '修复页面顶部空白：顶栏紧贴屏幕顶部，不再需要上滑'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.9');

-- v2.0.10：ETH 页体验优化——九宫格改名 ETH 与以太坊图标、统计卡片精简为 2×2、顶栏居中实时行情、表头点击排序。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20010, '2.0.10', '/api/v1/app/apk', '九宫格改 ETH 图标、顶部实时行情、统计卡片精简、表头排序'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.10');

-- v2.0.11：系统返回回首页、ETH 页合并为可展开表格并新增挂单指示灯（红=中断/绿=进行中，点击切换）。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20011, '2.0.11', '/api/v1/app/apk', '修复返回键回首页；ETH 表格行展开看记录、挂单指示灯'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.11');

-- v2.0.12：应用更名「小格账本」；首页进入即检查更新；挂单指示灯切换增加二次确认。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20012, '2.0.12', '/api/v1/app/apk', '应用更名小格账本；首页进入检查更新；指示灯二次确认'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.12');

-- v2.0.13：应用更名「九格」；绿灯+实时价到价时弹窗提醒委托可能已触发；精简持仓概要与交易记录列；首页去掉标语。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20013, '2.0.13', '/api/v1/app/apk', '更名九格；委托触发提醒弹窗；精简表格展示'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.13');

-- v2.0.14：设置页重新设计，仅保留检查更新与退出登录；移除主题切换（仅浅色）与数据库切换。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20014, '2.0.14', '/api/v1/app/apk', '设置页全新布局：仅保留检查更新与退出登录，移除主题与数据库切换'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.14');

-- v2.0.15：ETH 表格精简——持仓概览改为最近买卖时间，持仓状态用挂单点颜色区分，交易记录只显示买卖时间与累计手续费。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20015, '2.0.15', '/api/v1/app/apk', 'ETH 表格精简：最近买卖时间、持仓颜色区分、记录列简化'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.15');

-- v2.0.16：全新九格应用图标与 favicon；持仓文字改用 ETH 蓝；表格进一步紧凑。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20016, '2.0.16', '/api/v1/app/apk', '全新九格图标；持仓文字改用 ETH 蓝；表格更紧凑'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.16');

-- v2.0.17：ETH 表格细节——持仓单位 U 同步 ETH 蓝；交易时间两行展示并改名；交易记录移除手续费、循环周期、10% 校验列。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20017, '2.0.17', '/api/v1/app/apk', '持仓单位同色；交易时间分两行；精简交易记录列'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.17');

-- v2.0.18：ETH 表格列宽改为自适应（移除固定最小宽度，允许内容换行与按钮换行）。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20018, '2.0.18', '/api/v1/app/apk', 'ETH 表格列宽自适应屏幕与内容'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.18');

-- v2.0.19：移除挂单点前的折叠箭头；交易记录未卖出时卖出时间仅显示占位符。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20019, '2.0.19', '/api/v1/app/apk', '移除挂单点折叠箭头；未卖出时间仅显示横线'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.19');

-- v2.0.20：持仓状态已由行高亮与左侧色条区分，移除挂单点文字与单位 U 的持仓蓝。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20020, '2.0.20', '/api/v1/app/apk', '持仓状态由表格行边框区分，挂单点文字恢复默认色'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.20');

-- v2.0.21：投入金额列移除单元格下方「持仓金额/下次投入」说明文字。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20021, '2.0.21', '/api/v1/app/apk', '投入金额列移除次级说明文字'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.21');

-- v2.0.22：交易记录移除净收益列。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20022, '2.0.22', '/api/v1/app/apk', '交易记录移除净收益列'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.22');

-- v2.0.23：挂单点表格移除操作列与指示灯表头文字，操作移入展开明细，整体更紧凑避免横向滚动。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20023, '2.0.23', '/api/v1/app/apk', '表格移除操作列与指示灯表头，操作移入展开明细，整体更紧凑'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.23');

-- v2.0.24：交易记录移除操作列，添加记录统一为展开区单个按钮，点击记录行可编辑/删除；恢复文字字号、仅收紧列间距。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20024, '2.0.24', '/api/v1/app/apk', '交易记录去掉操作列，添加记录统一为单个按钮，恢复字号仅收紧列间距'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.24');

-- v2.0.25：ETH 表格文字放大、行高增加，避免挤压感；应用图标改为首页九宫格样式。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20025, '2.0.25', '/api/v1/app/apk', '表格文字更大行高更舒展；应用图标改为首页九宫格样式'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.25');

-- v2.0.26：列改为次数/收益并去掉收益正号，列间距均分；交易记录操作统一收进表格右上角「管理记录」弹窗。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20026, '2.0.26', '/api/v1/app/apk', '精简列名与收益显示、均分列间距；右上角统一管理新增与修改'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.26');

-- v2.0.27：主表与交易记录表每行左右增加内边距，与卡片边框留出间距。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20027, '2.0.27', '/api/v1/app/apk', '表格每行左右留出边距'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.27');

-- v2.0.28：ETH 表格整体字号 +1px，同时收窄页面左右留白避免窄屏横向滚动。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20028, '2.0.28', '/api/v1/app/apk', '表格字号整体 +1px，收窄页面左右留白保持不横向滚动'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.28');

-- v2.0.29：交易记录表同样改为子网格布局，列间距平分多余空白。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20029, '2.0.29', '/api/v1/app/apk', '交易记录表列间距平分多余空白'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.29');

-- v2.0.30：挂单点列改为两行展示，上行为挂单价位，下行为卖出价位。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20030, '2.0.30', '/api/v1/app/apk', '挂单点列两行展示：挂单价位与卖出价位'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.30');

-- v2.0.31：硬编码净 10% 卖出价表，买卖记录价格固定为表格值，无需手输。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20031, '2.0.31', '/api/v1/app/apk', '固定净 10% 卖出价表：买卖价自动取固定值无需手输'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.31');

-- v2.0.32：固定价格表按分四舍五入，个别点严格校验差 0.004U 会误报未达标，调整达标容差。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20032, '2.0.32', '/api/v1/app/apk', '修复固定卖出价按分取整导致个别点误报未达标'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.32');

-- v2.0.33：固定净 10% 卖出价表改为向上取整到个位（不保留小数），买卖记录与展示统一为整数价位。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20033, '2.0.33', '/api/v1/app/apk', '固定卖出价改为向上取整到个位（不保留小数）'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.33');

-- v2.0.34：移除手续费计算与展示；买入金额、卖出金额均手动输入，按实际支出/到手金额计算收益。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20034, '2.0.34', '/api/v1/app/apk', '不再计算和展示手续费，买入/卖出金额手动按实际到手填写'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.34');

-- v2.0.35：移除右上角管理记录按钮；交易记录标题行右侧加号新增持仓记录，点击记录行修改或补卖出平仓。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20035, '2.0.35', '/api/v1/app/apk', '移除管理记录按钮，记录标题行加号新增持仓，点击记录修改或卖出平仓'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.35');

-- v2.0.36：交易记录修改框移除备注；顶部三张统计卡移除辅助说明并改为一行展示。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20036, '2.0.36', '/api/v1/app/apk', '移除交易记录备注；顶部三个状态精简为一行展示'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.36');

-- v2.0.37：交易记录弹窗移除说明副标题。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20037, '2.0.37', '/api/v1/app/apk', '移除交易记录弹窗说明文字'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.37');

-- v2.0.38：交易记录弹窗加高并压缩内部间距，尽量一屏看完信息。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20038, '2.0.38', '/api/v1/app/apk', '交易记录弹窗加高，信息尽量一屏看完'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.38');
