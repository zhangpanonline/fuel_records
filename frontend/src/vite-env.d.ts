/// <reference types="vite/client" />
// 官方概念：三斜线 reference 是 TypeScript 的指令，显式引入 Vite 提供的类型定义（import.meta.env 等）
// 当前实现：tsconfig.app.json 的 types 已含 vite/client，这里保留引用以兼容编辑器单独打开文件的场景

// 官方概念：interface 同名声明会合并（declaration merging），可扩展第三方已定义的接口而不改动其源码
// 当前实现：vite.config.ts 通过 define 把 package.json 的 version 注入为 VITE_APP_VERSION，这里补上类型
interface ImportMetaEnv {
  // 官方概念：readonly 属性只能在声明处初始化，防止运行时误写构建期常量
  // 当前实现：应用版本号字符串（如 "2.0.0"），与后端 app_versions.version_code 同口径比较
  readonly VITE_APP_VERSION: string
}

// 官方概念：ImportMeta 是 ES 模块元数据对象，Vite 在其上挂 env 属性
// 当前实现：重新声明 env 指向扩展后的 ImportMetaEnv，让 tsc 认识 VITE_APP_VERSION
interface ImportMeta {
  // 官方概念：属性声明把 env 的类型从 Vite 默认定义覆盖为上面的扩展接口
  // 当前实现：供 upgrade.ts 读取当前版本号使用
  readonly env: ImportMetaEnv
}
