# 部署上线：让国内外的人都能打开

## 选哪里放服务器？

| 方案 | 国内能否打开 | 需要备案吗 | 适合 |
| --- | --- | --- | --- |
| **香港服务器**（腾讯云 / 阿里云"轻量应用服务器"，地域选香港） | 一般可以，速度看线路 | 不需要 | **测试阶段推荐** |
| 中国大陆服务器 | 最快最稳 | 用域名访问需要 ICP 备案（通常要几周） | 正式上线 |
| Render / Vercel 等海外平台 | 不稳定，经常打不开 | 不需要 | 只给海外用户 |

另外需要一个**域名**（在腾讯云或阿里云买，几十元一年），因为浏览器只允许 **https** 网址使用麦克风。

## 步骤（以香港轻量服务器 + Ubuntu 24.04 为例）

**1. 买服务器和域名**
- 购买轻量应用服务器：地域选香港，系统选 Ubuntu 24.04，最低配置就够用。
- 在域名控制台添加一条 **A 记录**：主机记录填 `@`（或 `english`），记录值填服务器的公网 IP。

**2. 登录服务器，安装 Node.js 和 Caddy**（Caddy 会自动帮你申请 https 证书）

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs caddy
node -v
```

**3. 上传代码**（在你自己电脑上运行，把 IP 换成服务器的）

```bash
scp -r local-english-app ubuntu@服务器IP:~/
```

**4. 让网站一直运行**

```bash
cd ~/local-english-app
sudo npm install -g pm2
pm2 start server.js --name local-english
pm2 save && pm2 startup
```

**5. 配置 https**：编辑 `/etc/caddy/Caddyfile`，内容改成（换成你的域名）：

```
your-domain.com {
    reverse_proxy localhost:3000
}
```

然后运行：

```bash
sudo systemctl reload caddy
```

**6. 完成**
打开 `https://your-domain.com` 就能用了。把 `.env` 里的 `SITE_URL` 改成这个网址，再运行 `pm2 restart local-english`。
记得在服务器控制台的**防火墙**里放行 80 和 443 端口。

## 国内用户需要知道的

- **AI**：建议国内用户连接 DeepSeek、豆包或千问，OpenRouter 在国内可能用不了。
- **语音识别**：Chrome 在国内通常用不了语音输入，建议用 Edge 或 Safari；不行就打字。
- **合规**：在中国大陆面向公众提供 AI 生成内容服务有相关监管要求，正式推广前请先了解清楚。
