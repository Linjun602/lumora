# 开启「使用 Google 登录」

大约 15 分钟。登录和填写都由你自己完成。网站这边已经做好：你在 Supabase 里打开 Google 之后，登录弹窗里会自动出现「使用 Google 登录」按钮，不用再改代码。

**不要把 Client secret 发给任何人，包括我。** 它只粘贴到 Supabase 里。

---

## 1. 在 Google Cloud 里建项目

1. 打开 https://console.cloud.google.com ，用你的 Google 账号登录。
2. 点顶部的项目选择框，再点 **New project（新建项目）**。
   - 名称填 `Hello Stone`，点 **Create**。
3. 确认顶部已经切换到这个新项目。

## 2. 设置同意页面（用户看到的「Hello Stone 想访问你的账号」）

1. 左侧菜单：**APIs & Services → OAuth consent screen**（新版界面叫 **Google Auth Platform → Branding**）。
2. 按下面填写：
   - **App name：** `Hello Stone`
   - **User support email：** 选你的邮箱
   - **Audience / User type：** 选 **External（外部）**
   - **Developer contact：** 你的邮箱
3. 在 **Branding** 里补充（可以以后再填，但填了用户看着更放心）：
   - **App home page：** `https://linjun602.github.io/lumora/`
   - **Privacy policy：** `https://linjun602.github.io/lumora/datenschutz.html`
   - **Terms of service：** 暂时留空。网站还没有 AGB（条款）页面，以后开始卖货时要补一个。
   - **Authorized domains：** 添加这两条：`fxspzkpexdqffalmslof.supabase.co` 和 `linjun602.github.io`
4. **Data access / Scopes：** 只要默认的三项：`email`、`profile`、`openid`，不要加别的。
5. **Audience：** 点 **Publish app（发布）**，让所有人都能登录。
   - 只用这三项基本权限，一般不需要 Google 审核，发布后马上生效。
   - 如果不发布，只有你手动加进「测试用户」的人能登录。

## 3. 建登录凭证

1. 左侧菜单：**APIs & Services → Credentials**（新版叫 **Clients**），点 **Create credentials → OAuth client ID**。
2. **Application type：** 选 **Web application**。
3. **Name：** `Hello Stone website`
4. **Authorized JavaScript origins**，点 Add URI 添加：
   - `https://linjun602.github.io`
   - `http://localhost:8765`（本地测试用）
5. **Authorized redirect URIs**，只加这一条（注意是 Supabase 的地址，不是网站的）：
   - `https://fxspzkpexdqffalmslof.supabase.co/auth/v1/callback`
6. 点 **Create**。会弹出 **Client ID** 和 **Client secret**，先别关这个窗口。

## 4. 粘贴到 Supabase

1. 打开 Supabase 后台，进入你的项目。
2. 左侧菜单：**Authentication → Sign In / Providers**（旧版叫 **Providers**），找到 **Google**，打开开关。
3. 把第 3 步的 **Client ID** 和 **Client secret** 分别粘贴进去，点 **Save**。
4. 检查 **Authentication → URL Configuration** 里的 Redirect URLs 还有 `https://linjun602.github.io/lumora/**`。设置邮箱登录时已经加过，有就不用动。

## 5. 告诉我一声

做完后跟我说「Google 开好了」，我会在线上帮你检查按钮有没有出现、跳转是否正常。真正点 Google 登录这一步需要你自己来。

---

## 需要知道的

- **同一个邮箱只有一个账号：** 用户之前用邮箱 a@gmail.com 登录过，再用同一个 Google 账号登录，进的是同一个账号，设计和发布都在。
- **以后换了自己的域名：** 要回到第 3 步，在 Authorized JavaScript origins 里加上新域名，Supabase 的 Redirect URLs 也要加。
- **同意页面上显示的是 supabase.co 地址：** 用户在 Google 页面会看到「继续前往 fxspzkpexdqffalmslof.supabase.co」。想显示成自己的域名，需要 Supabase 付费版的自定义域名功能，可以等正式上线再说。
