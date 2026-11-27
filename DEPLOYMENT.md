# راهنمای استقرار و تنظیمات DNS سامانه اینستاسایت (INSTASITE)
**مالک:** اپوبینو (AppWebino.ir) | امیرحسین قدیمی

---

## ۱. تنظیم DNS وایلدکارد (Wildcard DNS)

برای اینکه تمامی زیردامنه‌های مشتریان (مانند `doctorjabbari.appwebino.ir`، `cafevanak.appwebino.ir` و...) به صورت خودکار بدون نیاز به تنظیم دستی ساب‌دامین به سرور رندرینگ هدایت شوند، تنظیمات زیر را در پنل کلودفلر یا ابرآروان دامنه `appwebino.ir` اعمال نمایید:

| Type | Name | Content / Target | Proxy Status | TTL |
|---|---|---|---|---|
| **A** | `*` | `IP_OF_YOUR_SERVER` | DNS Only (یا Proxied با SSL Wildcard) | Auto |
| **A** | `@` | `IP_OF_YOUR_SERVER` | Proxied | Auto |
| **A** | `pwa` | `IP_OF_YOUR_SERVER` | Proxied | Auto |

> [!IMPORTANT]
> در صورت استفاده از کلودفلر، گواهی SSL وایلدکارد رایگان کلودفلر به صورت پیش‌فرض ساب‌دامین‌های سطح یک `*.appwebino.ir` را پوشش می‌دهد.

---

## ۲. کانفیگ معکوس NGINX (Reverse Proxy)

نمونه کانفیگ Nginx جهت هدایت ترافیک سابدامین‌ها به `apps/renderer` (پورت ۳۰۰۱) و ترافیک لندینگ/استودیو به `apps/pwa` (پورت ۳۰۰۰):

```nginx
# 1. سرویس رندر چندمستأجری زیردامنه‌ها (*.appwebino.ir)
server {
    listen 80;
    listen 443 ssl http2;
    server_name ~^(?<subdomain>.+)\.appwebino\.ir$;

    # نادیده گرفتن سابدامین‌های خاص سیستم
    if ($subdomain ~* "^(www|pwa|api|admin)$") {
        return 301 https://appwebino.ir$request_uri;
    }

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

# 2. فرانت‌اند اصلی لندینگ، استودیو و PWA (appwebino.ir یا pwa.appwebino.ir)
server {
    listen 80;
    listen 443 ssl http2;
    server_name appwebino.ir pwa.appwebino.ir;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## ۳. اجرای سریع با داکر

```bash
# تنظیم کلید جیمنای در متغیرهای محیطی
export GEMINI_API_KEY="your-gemini-api-key"

# ساخت و اجرای کانتینرها
docker compose up -d --build
```
