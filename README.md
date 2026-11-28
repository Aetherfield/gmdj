# gmdj-site

public/index.html        前端（单文件）
functions/api/data.js    读写接口（Cloudflare Pages Functions）

## 部署（GitHub + Cloudflare Pages）
1. 把这个文件夹的内容推到一个 GitHub 仓库（public/ 和 functions/ 在仓库根目录）
2. Cloudflare → Workers & Pages → 创建 → Pages → 连接 Git，选这个仓库
   框架预设 None；构建命令留空；构建输出目录填 public
3. 创建 KV：Workers & Pages → KV → 创建命名空间（名字随意，比如 gmdj）
4. 项目 → 设置 → 绑定(Bindings) → 添加 KV 命名空间，变量名必须是 GMDJ，选上一步的命名空间
5. 项目 → 设置 → 变量和机密 → 添加 ADMIN_PASSWORD（类型选 Secret，填管理员密码，要长）
6. 重新部署一次（改了绑定和变量需要重新部署才生效）
7. 自定义域 → 添加 gmdj.abnt.it
8. 打开 gmdj.abnt.it/#admin 登录，改完点「保存到线上」

## 不用 Git 的做法
npx wrangler pages deploy public --project-name gmdj
（网页拖拽上传我印象里不会带上 functions，所以别用它）
