# Local English · 独立版（用户自带 AI）

**在线试用：https://happy0010101.github.io/local-english/**（GitHub Pages 版，无需安装；推荐用 OpenRouter 一键连接）

和 Claude 里的版本功能一样：13 个澳新城市、78 个场景、中英对照的实时纠错、说完自动发送。
区别是：**每个用户用自己的 AI 账号**（DeepSeek / 豆包 / 通义千问 / Kimi / 智谱 / OpenRouter），不需要 Claude 账号，在国内也能用，也不会消耗你的额度。

## 一、运行

1. 安装 **Node.js 18 或更新版本**：https://nodejs.org （终端输入 `node -v` 能看到版本号即可）
2. 在终端运行：

```bash
cd local-english-app
node server.js
```

3. 浏览器打开 `http://localhost:3000`。不需要 `npm install`，也不需要填任何配置。

## 二、用户怎么连接自己的 AI

页面上点 **"Connect AI · 连接 AI"**：

| 服务 | 方式 |
| --- | --- |
| **OpenRouter** | **一键授权**：点按钮 → 跳到 OpenRouter 登录并点授权 → 自动跳回，完成。上面也能用 DeepSeek 等模型。海外服务，国内访问和充值可能不稳定。 |
| DeepSeek | 点"Open DeepSeek"打开官网 → 创建并复制 key → 回来点"粘贴" → 自动测试，显示"已连接" |
| 豆包（火山方舟） | 同上，另外要填控制台里的 **Model ID**（或接入点 ID `ep-...`） |
| 通义千问 | 同上 |
| Kimi / 智谱 | 同上，需要填模型名 |

- key **只保存在用户自己的浏览器里**（localStorage）。服务器只负责转发，不保存也不记录 key，而且只会把请求发到这几家的官方地址。
- 豆包 App 免费，不代表 API 免费；各家 API 都按用量计费，用户需要先在官网充值。
- 如果你愿意替没有 key 的访客付费：把 `.env.example` 复制成 `.env`，填入你的 key，再设一个 `ACCESS_CODE` 访问码。

## 三、语音说明（重要）

- **语音识别**用的是浏览器自带的功能：
  - Chrome：识别走谷歌的服务，**在中国大陆通常连不上**。
  - **Edge**（微软）和 **Safari**（苹果）在国内一般更容易用，回国后建议优先试这两个。
  - 都不行的话就直接打字，纠错照常工作。
- **朗读**用的是电脑自带的声音，不联网、不花钱。在设置里可以选澳洲（en-AU）或新西兰（en-NZ）口音，前提是系统装了这个声音（Mac 一般自带澳洲口音）。
- 建议戴耳机，避免麦克风录到朗读的声音。
- 浏览器只允许在 `localhost` 或 `https://` 网址上使用麦克风。

## 四、发布给别人用

把整个文件夹部署到一台服务器上（国内：阿里云/腾讯云轻量服务器；海外：Render、Railway 等），运行 `node server.js`，再配好 https 域名，并把 `.env` 里的 `SITE_URL` 改成你的网址（OpenRouter 一键授权会用到）。

- 默认每个人用自己的 key，不花你的钱。
- `RATE_LIMIT_PER_HOUR` 限制每个 IP 每小时的请求数，防止服务器被刷。
- 在中国大陆用自己的域名对外提供网站，通常需要做 ICP 备案；面向公众提供 AI 服务还有相关的监管要求，正式上线前请先了解清楚。

## 五、文件说明

| 文件 | 作用 |
| --- | --- |
| `server.js` | 后台：提供网页，把对话转发给用户连接的模型（只允许官方地址，流式返回），处理 OpenRouter 一键授权 |
| `public/index.html` | 前端页面：界面、场景、纠错面板、"连接 AI"页面 |
| `docs/index.html` | GitHub Pages 用的同一个页面（没有后台时，浏览器直接连接 AI） |
| `.env.example` | 可选配置：只有你想替访客付费时才需要 |

想增加新的 AI 服务，在 `server.js` 顶部的 `PRESETS` 里加一行即可（任何兼容 OpenAI 格式的服务都行）。
