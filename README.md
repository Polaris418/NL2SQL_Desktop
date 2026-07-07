# NL2SQL Desktop

> 一款桌面端自然语言转 SQL 工具。连接本地或云端数据库，配置自己的 LLM / Embedding Provider，用中文问题生成 SQL、查看执行结果，并观察 RAG 检索与上下文构建过程。

[![Tauri](https://img.shields.io/badge/Tauri-2.x-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=111)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Windows](https://img.shields.io/badge/Windows-x64-0078D4?logo=windows&logoColor=white)](https://github.com/Polaris418/NL2SQL_Desktop/releases)

![SQL 工作台](docs/assets/screenshots/workbench-templates.png)

## 下载

推荐下载 EXE 安装包：

- [NL2SQL.Desktop_0.1.1_x64-setup.exe](https://github.com/Polaris418/NL2SQL_Desktop/releases/download/v0.1.1/NL2SQL.Desktop_0.1.1_x64-setup.exe)
- [查看全部 Release](https://github.com/Polaris418/NL2SQL_Desktop/releases)

当前安装包面向 Windows x64。安装后直接启动桌面应用，Tauri 会自动拉起内置 Python 后端，不需要你手动开命令行服务。

## 核心功能

- **自然语言转 SQL**：输入中文问题，自动生成 SQL、执行并展示结果。
- **多数据库连接**：支持 MySQL / MariaDB、PostgreSQL、SQLite。
- **Schema RAG**：根据表名、字段、注释、关系检索最相关上下文，提升中文字段理解能力。
- **模型自由配置**：支持本地或云端 LLM Provider、OpenAI-compatible Base URL、自定义模型名和 API Key。
- **Embedding Provider 配置**：支持外接 embedding API，用于 Schema RAG 和知识库检索。
- **过程可视化**：展示问题改写、Schema 检索、SQL 生成、错误修复、执行结果。
- **知识库与助手**：内置 AI 助手、结构化知识库和文档知识库。

## 界面预览

### SQL 工作台

根据当前数据库自动生成问题模板，也可以直接输入自然语言问题。

![SQL 工作台问题模板](docs/assets/screenshots/workbench-templates.png)

生成 SQL 后可查看 SQL 草稿、结果表格、分页和导出。

![SQL 工作台查询结果](docs/assets/screenshots/workbench-result.png)

### 数据库连接

管理本地或云端数据库连接，测试连通性，同步 Schema。

![数据库连接](docs/assets/screenshots/connections.png)

### RAG 索引

查看当前连接的索引状态、健康状态、表数量、向量数量和构建流水线。

![RAG 索引](docs/assets/screenshots/rag-index.png)

### 模型设置

配置本地或云端 LLM Provider，支持主用模型和备用模型。

![模型设置](docs/assets/screenshots/llm-settings.png)

### Embedding 设置

配置 Schema RAG 和知识库使用的向量化 Provider。切换 Embedding 后建议重建 RAG 索引。

![Embedding 设置](docs/assets/screenshots/embedding-settings.png)

### 知识库

管理结构化知识和文档知识库，供 AI 助手和检索增强使用。

![知识库](docs/assets/screenshots/knowledge-base.png)

## 快速上手

### 1. 安装

1. 下载 [NL2SQL.Desktop_0.1.1_x64-setup.exe](https://github.com/Polaris418/NL2SQL_Desktop/releases/download/v0.1.1/NL2SQL.Desktop_0.1.1_x64-setup.exe)。
2. 双击安装。
3. 从开始菜单或桌面快捷方式启动 `NL2SQL Desktop`。

如果 Windows SmartScreen 提示未知发布者，点击“更多信息”后继续运行。当前安装包还没有代码签名证书。

### 2. 配置 LLM

进入 `模型` 页面，新增一个模型配置：

```text
配置名称: SiliconFlow / OpenAI / NVIDIA NIM / Ollama 等
Provider: OpenAI-compatible 或对应 Provider
Base URL: https://api.example.com/v1
模型名称: your-chat-model
API Key: sk-...
```

保存前建议点击“测试连接”。如果模型支持思考模式，页面会根据 Provider 能力显示相关开关。

### 3. 配置 Embedding

进入 `Embedding` 页面，新增向量化配置：

```text
Provider: OpenAI-compatible
Base URL: https://api.siliconflow.cn/v1
模型名称: BAAI/bge-m3
API Key: sk-...
```

保存或切换 Embedding 后，建议到 `RAG` 页面重建索引，避免旧向量和新模型维度不一致。

### 4. 连接数据库

进入 `连接` 页面：

1. 选择数据库类型：MySQL / PostgreSQL / SQLite。
2. 填写 host、port、database、username、password，或选择 SQLite 文件。
3. 点击测试连接。
4. 测试成功后同步 Schema。
5. 到 `RAG` 页面确认索引状态为 `ready / 已构建`。

### 5. 开始查询

进入 `查询` 页面，选择当前连接，然后输入问题：

```text
查询 users 及其最近一次使用记录
```

应用会返回：

- 生成的 SQL。
- 查询结果表格。
- RAG 检索与上下文摘要。
- 查询过程步骤。
- 错误原因和修复建议。

## 运行机制

```text
Tauri 桌面窗口
  -> React / Vite 前端
  -> 127.0.0.1:8765 本地 FastAPI 后端
  -> 数据库连接器 / LLM Provider / Embedding Provider / RAG 索引
```

用户数据默认写入：

```text
%APPDATA%\com.nl2sql.desktop
```

这里会保存元数据库、RAG 索引、文档知识库和后端日志。安装目录只放程序文件。

## 常见问题

### 启动时弹出命令行窗口

请升级到 `v0.1.1` 或更高版本。`v0.1.0` 启动 Python 后端时会显示控制台窗口，`v0.1.1` 已修复。

### 页面出现 `e.map is not a function`

请升级到 `v0.1.1` 或更高版本。旧版本在 Tauri 环境下会把 API 请求发到 `tauri.localhost`，导致页面拿到非数组响应后崩溃。

### 连接数据库失败

优先检查：

- 数据库服务是否启动。
- host / port 是否正确。
- 账号密码是否正确。
- 数据库是否允许本机连接。
- MySQL / PostgreSQL 是否开启远程访问。
- 防火墙是否拦截。
- SQLite 文件路径是否存在且有读取权限。

### 日志位置

```text
%APPDATA%\com.nl2sql.desktop\backend.stdout.log
%APPDATA%\com.nl2sql.desktop\backend.stderr.log
```

### 安装包为什么比较大

为了做到安装后直接运行，当前安装包携带了 Python 后端和虚拟环境。后续可以继续优化成更小的运行时，或改成首次启动按需下载后端依赖。

## 本地开发

### 环境要求

- Node.js 20+
- npm
- Python 3.11+
- Rust / Cargo
- Microsoft WebView2 Runtime
- Visual Studio Build Tools，包含 MSVC 和 Windows SDK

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

构建产物位于：

```text
apps/desktop/src-tauri/target/release/bundle/
```

## 发布检查

发布前建议确认：

- `npm run build` 通过。
- `cargo check` 通过。
- `npm run tauri:build` 能生成 NSIS / MSI。
- 安装包中没有 `.env`、真实 API Key、本地数据库、Chroma 缓存。
- 安装后启动不会弹出后端命令行窗口。
- `查询`、`连接`、`RAG`、`模型`、`Embedding`、`知识库` 页面能正常打开。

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
