# 单位业务资料共享与检索平台

这是一个面向单位或课题组内部的小范围资料平台第一版。成员登录后可以上传业务资料，系统按资料保密等级控制查看和下载，并支持审核、检索、版本和审计记录。

## 使用文档

详细的安装、管理员操作、成员使用、权限规则和远程访问说明见 [docs/使用文档.md](docs/使用文档.md)。

## 已实现功能

- 邀请制登录，默认不开放公开注册
- 系统管理员、部门管理员和普通成员角色
- 普通资料对单位成员公开，内部资料限同部门访问，重要资料可查看但下载需发布人授权，机密资料继续按部门和保密等级控制
- 部门范围和保密等级双重访问控制
- PDF、DOCX、PPTX、XLSX、TXT、Markdown 文件上传
- 文档草稿、提交审核、发布、驳回、归档
- 标题、说明和已提取正文检索
- 文档版本记录、下载和审计日志
- SQLite 加本地文件存储的轻量开发模式
- PostgreSQL、MinIO、Redis、OpenSearch 的 Docker Compose 部署骨架

## 本地启动

当前开发环境不依赖 Docker。请准备 Python 3.11 或更高版本、Node.js 18 或更高版本。

### 1. 配置后端

```powershell
Copy-Item .env.example .env
cd apps/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e .
cd ..\..
python scripts/seed_demo_data.py
```

示例管理员为 `admin@example.com`，初始密码为 `change-me-now`。部署后请立即修改密码，并替换 `.env` 中的 JWT 密钥。

### 2. 启动 API

```powershell
cd apps/api
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

API 文档地址为 `http://localhost:8000/docs`。

### 3. 启动前端

另开终端执行：

```powershell
cd apps/web
npm install
npm run dev
```

打开 `http://localhost:3000`。前端默认请求 `http://localhost:8000`，如有需要可以设置 `NEXT_PUBLIC_API_BASE_URL`。

## 业务流程

1. 管理员通过邀请接口创建成员
2. 成员上传资料，未指定范围时默认共享给自己的所属部门
3. 成员提交审核
4. 管理员审核通过后，资料才进入已发布检索结果
5. 系统依据资料保密等级、成员所属部门、个人保密等级和资料状态判断查看权限，重要资料的下载由发布人单独授权
6. 资料负责人或管理员可以上传新版本，管理员可以归档资料

## 常用命令

```powershell
make api-test
make api-run
make web-install
make web-run
```

Windows PowerShell 也可以直接使用对应的 `python`、`uvicorn` 和 `npm` 命令。

## 生产部署

根目录的 `docker-compose.yml` 提供 PostgreSQL、MinIO、Redis 和 OpenSearch 服务骨架。当前 API 仍然使用本地文件存储和数据库查询作为默认开发实现。切换到生产组件时，需要补充数据库迁移、对象存储适配、异步任务和 OpenSearch 索引初始化。

建议生产部署至少完成以下事项：

- 使用强随机 `JWT_SECRET`
- 使用 HTTPS 和内网访问控制
- 将数据库和文件存储放到独立持久化卷
- 定期执行 `scripts/backup.ps1`
- 为管理员账号启用更强的身份认证策略
- 上线前核对部门范围和保密等级字典

## 备份与恢复

本地开发模式可以使用：

```powershell
.\scripts\backup.ps1
```

脚本会将 SQLite 数据库和 `storage/` 文件目录打包到带时间戳的备份目录。生产环境应使用 PostgreSQL、MinIO 的正式备份工具，并定期演练恢复。

## 当前限制

- 首版检索使用数据库模糊查询，OpenSearch 只保留部署骨架
- 文档正文提取在审核通过时同步执行，大文件和 OCR 适合后续接入异步任务
- 当前前端采用单页工作台，管理员配置页面和更完整的在线预览可后续扩展
- Docker 未作为本机开发前置条件，SQLite 和本地文件存储是开发回退方案
