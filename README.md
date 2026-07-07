# NL2SQL Desktop

> 桌面端自然语言转 SQL 工具。连接本地或云端数据库，配置自己的 LLM / Embedding Provider，用中文问题生成 SQL、查看执行结果、观察 RAG 检索过程。

[![Tauri](https://img.shields.io/badge/Tauri-2.x-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=111)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Windows](https://img.shields.io/badge/Windows-x64-0078D4?logo=windows&logoColor=white)](https://github.com/Polaris418/NL2SQL_Desktop/releases)

## 下载

推荐安装包：

- [下载 NL2SQL Desktop 0.1.1 安装程序](https://github.com/Polaris418/NL2SQL_Desktop/releases/download/v0.1.1/NL2SQL.Desktop_0.1.1_x64-setup.exe)
- [查看全部 Release](https://github.com/Polaris418/NL2SQL_Desktop/releases)

> 当前安装包面向 Windows x64。首次启动会在本机拉起内置 Python 后端，应用数据默认写入 `%APPDATA%\com.nl2sql.desktop`。

![NL2SQL Desktop overview](docs/assets/desktop-overview.svg)

## 能做什么

- 用自然语言提问，自动生成 SQL 并执行。
- 连接 MySQL / MariaDB、PostgreSQL、SQLite。
- 针对中文表名、中文字段注释、中文业务问题做 Schema RAG 检索增强。
- 自由配置 LLM Provider、Embedding Provider、Base URL、模型名和 API Key。
- 查看查询过程：问题改写、Schema 检索、SQL 生成、错误修复、执行结果。
- 管理 Prompt 模板、知识库、查询历史、分析报表和 RAG 索引状态。
- 桌面端内置本地 FastAPI 后端，不需要手动开命令行服务。

## 产品流程

![NL2SQL workflow](docs/assets/query-workflow.svg)

## 快速上手

### 1. 安装

1. 下载 [NL2SQL.Desktop_0.1.1_x64-setup.exe](https://github.com/Polaris418/NL2SQL_Desktop/releases/download/v0.1.1/NL2SQL.Desktop_0.1.1_x64-setup.exe)。
2. 双击安装。
3. 从开始菜单或桌面快捷方式启动 `NL2SQL Desktop`。

如果 Windows SmartScreen 提示未知发布者，点击“更多信息”后继续运行。当前安装包还没有代码签名证书。

### 2. 配置大模型

进入 `模型设置` 页面：

1. 新建或编辑一个 LLM Profile。
2. 填写 Provider、Base URL、模型名、API Key。
3. 点击“测试连接”。
4. 测试成功后保存，并设为主用模型。

OpenAI-compatible 示例：

```text
Provider: custom / openai-compatible
Base URL: https://api.example.com/v1
Model: your-chat-model
API Key: sk-...
```

### 3. 配置 Embedding

进入 `Embedding 设置` 页面：

1. 新建 Embedding Profile。
2. 填写 Base URL、模型名、API Key。
3. 点击“测试连接”。
4. 保存并设为默认 Embedding。

硅基流动 BAAI/bge-m3 示例：

```text
Provider: openai-compatible
Base URL: https://api.siliconflow.cn/v1
Model: BAAI/bge-m3
API Key: sk-...
```

不要把真实 API Key 写进仓库或截图。安装包不会内置你的密钥，配置会保存在本机应用数据目录。

### 4. 连接数据库

进入 `数据库连接` 页面：

1. 选择数据库类型：MySQL / PostgreSQL / SQLite。
2. 填写 host、port、database、username、password，或选择 SQLite 文件。
3. 点击“测试连接”。
4. 测试成功后点击“同步 Schema”。
5. 到 `RAG` 页面检查索引状态，必要时手动重建索引。

### 5. 开始查询

进入 `SQL 工作台` 页面，选择当前数据库连接，然后输入问题：

```text
查询 users 及其最近一次使用记录
```

应用会展示：

- 生成的 SQL。
- 检索到的表和字段。
- 查询过程步骤。
- 执行结果表格。
- 错误原因和修复建议。

## 架构

![NL2SQL architecture](docs/assets/architecture.svg)

```text
NL2SQL Desktop
├── apps/desktop
│   ├── React + Vite renderer
│   └── Tauri shell
├── backend
│   └── FastAPI local service
└── user data
    ├── metadata.sqlite3
    ├── chroma/
    ├── chroma_documents/
    └── documents/
```

运行时：

- Tauri 负责窗口、安装包和启动本地后端。
- React 负责桌面 UI。
- FastAPI 后端监听 `127.0.0.1:8765`。
- 元数据、RAG 索引、知识库文档写入用户目录，而不是安装目录。

## 常见问题

### 启动时还弹出命令行窗口？

请确认安装的是 `v0.1.1` 或更高版本。`v0.1.0` 的后端子进程会显示控制台窗口，`v0.1.1` 已修复。

### 页面出现 `e.map is not a function`？

请升级到 `v0.1.1` 或更高版本。旧版本在 Tauri 环境下会把 API 请求发到 `tauri.localhost`，导致页面拿到非数组响应后崩溃。

### 连接数据库失败怎么办？

优先检查：

- 数据库服务是否启动。
- host / port 是否正确。
- 账号密码是否正确。
- 数据库是否允许本机连接。
- MySQL / PostgreSQL 是否开启远程访问。
- 防火墙是否拦截。

如果是 SQLite，请确认文件路径存在，并且当前用户有读取权限。

### 日志在哪里？

Windows 默认路径：

```text
%APPDATA%\com.nl2sql.desktop\backend.stdout.log
%APPDATA%\com.nl2sql.desktop\backend.stderr.log
```

应用数据也在同一目录下，包括元数据库、RAG 索引和文档知识库。

### 安装包为什么比较大？

桌面端为了做到“安装后直接运行”，安装包会携带 Python 后端和虚拟环境。后续可以继续优化成更小的运行时或按需下载后端依赖。

## 开发

### 环境要求

- Node.js 20+
- npm
- Rust / Cargo
- Microsoft WebView2 Runtime
- Visual Studio Build Tools，包含 MSVC 和 Windows SDK
- Python 3.11+

### 安装前端依赖

```powershell
cd apps/desktop
npm install
```

### 安装后端依赖

```powershell
cd ../../backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

### 启动开发环境

```powershell
cd ..\apps\desktop
npm run tauri:dev
```

### 构建安装包

```powershell
cd apps/desktop
npm run tauri:build
```

构建产物在：

```text
apps/desktop/src-tauri/target/release/bundle/
```

## 发布检查清单

发布前建议确认：

- `npm run build` 通过。
- `cargo check` 通过。
- `npm run tauri:build` 能生成 NSIS / MSI。
- 安装包中没有 `.env`、真实 API Key、本地数据库、Chroma 缓存。
- 安装后启动不会弹出后端命令行窗口。
- `SQL 工作台`、`连接`、`模型设置`、`Embedding 设置`、`RAG` 页面能正常打开。

## 安全说明

- 不要提交真实 API Key。
- 不要提交本地数据库、向量索引、日志和用户数据。
- `.gitignore` 已默认忽略 `.env`、`.venv`、`node_modules`、`target`、本地数据库、Chroma 缓存和打包临时目录。
- 如果误提交过密钥，请立即轮换密钥，并改写 Git 历史后强推。

## Roadmap

- 自动更新。
- 安装包代码签名。
- 更小的后端运行时。
- 更完整的 Provider 能力探测。
- 查询反馈闭环和 few-shot 示例池。
- 更细粒度的 RAG 可视化和索引诊断。
- macOS / Linux 安装包。
