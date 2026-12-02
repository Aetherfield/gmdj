# 棍母电竞平台 (`gmdj.abnt.it`)

`src/` Angular 18 前端源码（Standalone 组件 + Signals + 懒加载路由）
`public/` Angular 生产构建输出目录（Cloudflare Pages 静态资源目录）
`functions/` Cloudflare Pages Functions 后端接口
`migrations/0001_init.sql` Cloudflare D1 (SQLite) 表结构

## 本地开发与构建

```bash
npm install
npm run start   # 本地开发服务器
npm run build   # 生产构建，直接输出到 public/
```

## 部署步骤（GitHub + Cloudflare Pages）

1. **Cloudflare Pages 构建配置**：
   - **Build command**：`npm run build`
   - **Build output directory**：`public`
2. **创建 D1 数据库**：
   ```bash
   npx wrangler d1 create gmdj-db
   npx wrangler d1 execute gmdj-db --remote --file=migrations/0001_init.sql
   ```
3. **Cloudflare Pages 绑定（Settings → Bindings）**：
   - **D1 Database**：变量名填 `DB`，选择 `gmdj-db`
   - **KV Namespace**（保留用于图片存储与旧数据自动迁移）：变量名填 `GMDJ`
4. **环境变量与机密（Settings → Variables and Secrets）**：
   - `ADMIN_PASSWORD`（Secret）：应急超管口令，也是首位超管注册时的激活口令
   - `SESSION_SECRET`（Secret）：用于签名 Session Cookie 的随机长字符串
   - `SMTP_HOST`：`smtp.qq.com`（可选，默认即此值）
   - `SMTP_PORT`：`465`（可选，默认 465 隐式 TLS）
   - `SMTP_USER`：发信 QQ 邮箱（如 `123456@qq.com`）
   - `SMTP_PASS`（Secret）：QQ 邮箱客户端授权码（非 QQ 登录密码）
5. **重新部署**一次使绑定和变量生效。
6. **激活首位超管**：打开 `gmdj.abnt.it/#me` →「邮箱注册」→ 填入邮箱、验证码、密码，并在「超管激活口令（选填）」中填入 `ADMIN_PASSWORD`，即可成为首位超管；旧 KV 中的 `data` 会在首次访问时自动迁移进 D1。
