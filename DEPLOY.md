# کتابچه راهنمای استقرار نهایی در محیط عملیاتی (DEPLOY.md Runbook)
## INSTASITE (اینستاسایت) — سامانه هوشمند تبدیل اینستاگرام به وب‌سایت
**سازمان / مالک:** اپوبینو (AppWebino.ir) | امیرحسین قدیمی  
**تاریخ انتشار بسته استقرار:** نوامبر ۲۰۲۶ (نسخه نهایی فاز ۶.۱)

---

## ۱. معماری کلی سیستم در محیط پروداکشن (Architecture Overview)

سامانه اینستاسایت به عنوان یک پلتفرم چندمستأجری با تفکیک وظایف بر روی سرور مستقر می‌شود:

```mermaid
flowchart TD
    Client["کاربر / مرورگر"] --> ReverseProxy["Reverse Proxy (Caddy با On-Demand TLS یا Nginx)"]
    
    subgraph "دامنه اصلی (pwacreat.ir)"
        ReverseProxy -- "/api/*" --> PWA["apps/pwa (پورت 3000)<br>احراز هویت OTP، مدیریت سایت‌ها، پرداخت"]
        ReverseProxy -- "/studio/*" --> PWA
        ReverseProxy -- "سایر مسیرها (/)" --> WebApp["apps/pwacreat-web/dist<br>فرانت‌اند SPA (Vite + React)"]
    end

    subgraph "زیردامنه‌های مشتریان (*.pwacreat.ir)"
        ReverseProxy -- "{slug}.pwacreat.ir" --> Renderer["apps/renderer (پورت 3001)<br>رندرر داینامیک SSR + خروجی استاتیک"]
    end

    subgraph "دامنه‌های اختصاصی مشتریان (Custom Domains)"
        ReverseProxy -- "Auto HTTPS / On-Demand TLS" --> Renderer
    end

    PWA --> DB[("SQLite Database<br>storage/instasite.db (WAL Mode)")]
    Renderer --> Storage[("فایل‌های ذخیره‌سازی<br>storage/sites/{handle}/")]
```

---

## ۲. ورودی‌های انحصاری مالک (Owner-Only Inputs)

> [!IMPORTANT]
> بر اساس دستورالعمل امنیتی پروژه، هوش مصنوعی مجاز به تعریف سرور خیالی، آی‌پی ساختگی یا اعمال تغییر در DNS واقعی نیست. ورودی‌های زیر **صرفاً توسط مالک سیستم** باید تهیه و در زمان استقرار وارد شوند:

| ردیف | مشخصه / متغیر | ماهیت ورودی | توضیح و منبع تهیه |
|---|---|---|---|
| ۱ | **سرور و آی‌پی ثابت** (`CUSTOM_DOMAIN_A_IP`) | `[OWNER-ONLY INPUT]` | خرید سرور ابری VPS (مثلاً هتزنر، ابر آروان، پارس‌پک) با سیستم‌عامل Ubuntu 22.04/24.04 LTS و حداقل ۲ هسته CPU و ۴ گیگابایت رم. |
| ۲ | **دسترسی پنل DNS دامنه** | `[OWNER-ONLY INPUT]` | دسترسی به پنل مدیریت دامنه `pwacreat.ir` در کلودفلر یا ابر آروان جهت تعریف رکوردهای Wildcard و Apex. |
| ۳ | **کلید هوش مصنوعی Gemini** (`GEMINI_API_KEY`) | `[OWNER-ONLY INPUT]` | دریافت API Key مدل Gemini 3.8 Flash از کنسول Google AI Studio (یا راه‌اندازی ورکر اختصاصی Cloudflare). |
| ۴ | **پنل پیامک و کلید API** (`SMS_PROVIDER`, `KAVENEGAR_API_KEY`) | `[OWNER-ONLY INPUT]` | قرارداد با ارائه‌دهنده پیامک ایرانی (کاوانگار/فراز اس‌ام‌اس) و ثبت پترن احراز هویت (Template). |
| ۵ | **درگاه پرداخت و کد مرچنت** (`PAYMENT_GATEWAY`, `ZARINPAL_MERCHANT_ID`) | `[OWNER-ONLY INPUT]` | دریافت ترمینال پذیرندگی آنلاین از درگاه معتبر (مانند زرین‌پال، آیدی‌پی، نکست‌پِی). |
| ۶ | **تعرفه تجاری پلن‌ها** (`PLANS_CONFIG`) | `[OWNER-ONLY INPUT]` | تصمیم تجاری مالک در خصوص قیمت پلن‌ها به تومان (مثلاً پرو: ۴۹۰,۰۰۰ تومان، بیزینس: ۱,۲۰۰,۰۰۰ تومان). |
| ۷ | **کلیدهای رمزنگاری نشست و OTP** | `[OWNER-ONLY INPUT]` | تولید دو رشته تصادفی ۶۴ کاراکتری هگز برای سالتینگ رمزنگارانه داده‌ها در دیتابیس. |

---

## ۳. مراحل گام‌به‌گام راه‌اندازی زنده (Go-Live Execution Steps)

### گام ۱: آماده‌سازی اولیه سرور VPS `[OWNER-ONLY INPUT]`
پس از اتصال به سرور لینوکس لایو با دسترسی `root`:

```bash
# به‌روزرسانی مخازن لینوکس
sudo apt update && sudo apt upgrade -y

# نصب ابزارهای پایه و ضروری
sudo apt install -y curl wget git build-essential sqlite3 certbot

# نصب Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# نصب pnpm و PM2
sudo npm install -g pnpm pm2
```

---

### گام ۲: تنظیم رکوردهای DNS دامنه `[OWNER-ONLY INPUT]`
در پنل مدیریت DNS دامنه خود (کلودفلر یا ابر آروان)، رکوردهای زیر را ثبت نمایید (به جای `SERVER_IP` آی‌پی واقعی سرور خود را قرار دهید):

| نوع رکورد | نام (Name) | مقدار / هدف (Target) | وضعیت پراکسی (Proxy) | کاربرد |
|---|---|---|---|---|
| **A** | `@` | `SERVER_IP` | Proxied / DNS Only | دامنه اصلی سایت (`pwacreat.ir`) |
| **A** | `www` | `SERVER_IP` | Proxied / DNS Only | آدرس وب دامنه اصلی |
| **A** | `*` | `SERVER_IP` | DNS Only (یا Proxied با Wildcard SSL) | رندر زیردامنه‌های مشتریان (`*.pwacreat.ir`) |
| **A** | `cname` | `SERVER_IP` | DNS Only | هدف CNAME برای دامنه‌های اختصاصی مشتریان |

---

### گام ۳: دریافت کد پروژه و ساختار پوشه‌ها
```bash
# ایجاد دایرکتوری استقرار
sudo mkdir -p /var/www/instasite
sudo chown -R $USER:$USER /var/www/instasite

# کلون مخزن
git clone <YOUR_GIT_REPOSITORY_URL> /var/www/instasite
cd /var/www/instasite

# اطمینان از دسترسی‌های پوشه ذخیره‌سازی
mkdir -p storage/sites storage/logs storage/backups
chmod -R 775 storage
```

---

### گام ۴: پیکربندی متغیرهای محیطی پروداکشن (`.env.production`)
فایل الگو را کپی کرده و مقادیر انحصاری مالک را در آن وارد نمایید:

```bash
cp deploy/.env.production.example .env.production
chmod 600 .env.production
nano .env.production
```

**مقادیر الزامی برای تکمیل:**
```dotenv
NODE_ENV=production
BASE_DOMAIN=pwacreat.ir

# اهداف دامنه‌های اختصاصی
CUSTOM_DOMAIN_CNAME_TARGET=cname.pwacreat.ir
CUSTOM_DOMAIN_A_IP=YOUR_SERVER_PUBLIC_IP

# کلید هوش مصنوعی
GEMINI_API_KEY=AIzaSy...your_gemini_key

# تنظیمات پیامک (کاوانگار)
SMS_PROVIDER=kavenegar
KAVENEGAR_API_KEY=your_kavenegar_api_key
KAVENEGAR_OTP_TEMPLATE=verify
SMS_DEV_MODE=false

# سالت‌های امنیتی (با دستور openssl rand -hex 32 تولید کنید)
OTP_SECRET_SALT=4a8f9c...random_64_hex_chars
SESSION_SECRET_SALT=7b2e1a...random_64_hex_chars

# تعرفه پلن‌ها و درگاه پرداخت
PLANS_CONFIG={"starter":0,"pro":490000,"business":1200000}
PAYMENT_GATEWAY=zarinpal
ZARINPAL_MERCHANT_ID=00000000-0000-0000-0000-000000000000
PAYMENT_CALLBACK_URL=https://pwacreat.ir/api/billing/callback

# مسیرهای فایل سرور
SQLITE_DB_PATH=/var/www/instasite/storage/instasite.db
STORAGE_BASE_DIR=/var/www/instasite/storage
STORAGE_DIR=/var/www/instasite/storage/sites
```

برای فرانت‌اند GitHub Pages، متغیر Actions به نام `NEXT_BACKEND_URL` را روی مبدأ HTTPS سرویس Next.js تنظیم کنید. این سرویس باید API ساخت و انتشار و مسیر تصاویر `/storage/sites/` را ارائه دهد. فرانت‌اند و رندرر با تنظیم `BASE_DOMAIN` یکسان به همان پروژه‌ها سرویس می‌دهند.

---

### گام ۵: پیکربندی وب‌سرور معکوس (Reverse Proxy)

#### گزینه اول (پیشنهادی): وب‌سرور Caddy با صدور خودکار SSL
وب‌سرور Caddy گواهی‌های Let's Encrypt را برای دامنه اصلی، زیردامنه‌ها و دامنه‌های اختصاصی (به کمک قابلیت On-Demand TLS) به صورت ۱۰۰٪ خودکار دریافت و تمدید می‌کند:

```bash
# نصب Caddy روی اوبونتو
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy

# کپی پیکربندی
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

#### گزینه دوم: وب‌سرور Nginx
در صورت تمایل به استفاده از Nginx:
```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/instasite.conf
sudo ln -s /etc/nginx/sites-available/instasite.conf /etc/nginx/sites-enabled/
# دریافت گواهی دامنه اصلی
sudo certbot --nginx -d pwacreat.ir -d www.pwacreat.ir
# دریافت گواهی وایلدکارد از طریق DNS چالش
sudo certbot certonly --manual --preferred-challenges=dns -d "*.pwacreat.ir"
sudo systemctl reload nginx
```

---

### گام ۶: اجرای اسکریپت استقرار (Idempotent Deployment)
اسکریپت خودکار استقرار تمام وابستگی‌ها را نصب کرده، مایگریشن‌های دیتابیس را اعمال، تمامی پکیج‌ها را کامپایل و پروسه‌ها را با PM2 راه‌اندازی می‌کند:

```bash
bash deploy/deploy.sh
```

---

### گام ۷: اعتبارسنجی نهایی عملکرد و پایش سلامت (Verification)
برای اطمینان از سلامت استقرار پروداکشن، دستورات تست را اجرا نمایید:

```bash
# ۱. تست اندپوینت وضعیت سشن در apps/pwa (باید HTTP 200 و { "authenticated": false } بازگرداند)
curl -i http://127.0.0.1:3000/api/auth/session

# ۲. تست سرویس رندرر چندمستأجری در apps/renderer برای سایت تست واقعی (@appwebino)
curl -i "http://127.0.0.1:3001/?subdomain=appwebino"

# ۳. بررسی وضعیت پروسه‌های فعال در PM2
pm2 status

# ۴. اجرای اسکریپت جامع اثبات محلی حالت پروداکشن (Local Proof)
pnpm --filter @instasite/pwa exec tsx ../../deploy/production-proof.ts
```

---

### گام ۸: پایدارسازی پروسه‌ها در راه‌اندازی مجدد سرور (Auto-Restart)
```bash
# ثبت PM2 در سرویس‌های سیستمی لینوکس
pm2 startup systemd
pm2 save
```

---

## ۴. چرخه پشتیبان‌گیری منظم و بازیابی اضطراری (Backup & Restore Operations — Task 7.2)

داده‌های حیاتی سیستم شامل دو بخش اصلی زیر است:
1. **پایگاه داده SQLite پروداکشن (`storage/instasite.db`):** شامل جداول کاربران (`users`)، پروژه‌ها (`projects`)، سشن‌ها، سفارش‌ها (`orders`)، و دسترسی‌ها (`entitlements`).
2. **پوشه محتوای سایت‌ها (`storage/sites/`):** شامل کانفیگ سایت‌ها (`site-config.json`)، نسخه‌ها، دارایی‌های رسانه‌ای (لوگو، هیرو، گالری) و خروجی‌های منتشرشده (`published/`).

برای محافظت از این دو بخش و جلوگیری از خرابی داده‌های فعال WAL، اسکریپت‌های زیر بدون هیچ وابستگی جانبی و بر پایه ابزارهای داخلی نود و better-sqlite3 تعبیه شده‌اند:

### ۴.۱ اسکریپت پشتیبان‌گیری خودکار (`scripts/backup.mjs`)
- **کپی پایدار دیتابیس:** با بهره‌گیری از SQLite Online Backup API در better-sqlite3، نسخه‌ای کاملاً همگام و یکپارچه از دیتابیس در حال اجرا (WAL mode) تهیه می‌کند و هرگز کپی خام فایلی انجام نمی‌دهد.
- **پشتیبان‌گیری از دایرکتوری سایت‌ها:** کلیه فایل‌ها و پوشه‌های `storage/sites/` را به دایرکتوری بکاپ منتقل می‌کند.
- **شناسنامه فایل پشتیبان (`manifest.json`):** ثبت تاریخ و زمان ISO، نسخه اپلیکیشن از `package.json`، حجم دیتابیس به بایت و تعداد دقیق فایل‌ها.
- **سیاست نگهداری (Retention Policy):** به صورت خودکار ۱۴ بکاپ آخر را حفظ کرده و نسخه‌های قدیمی‌تر را پاکسازی می‌کند. این مقدار از طریق متغیر محیطی `BACKUP_KEEP` قابل تنظیم است.

#### زمان‌بندی روزانه با Cron (Daily Schedule)
دستور `crontab -e` را در سرور اجرا کرده و خط زیر را وارد کنید تا هر شب رأس ساعت ۰۳:۰۰ بامداد پشتیبان‌گیری خودکار انجام شود:

```cron
# Daily automated backup at 03:00 AM (Retention: newest 14 backups kept)
0 3 * * * cd /var/www/instasite && /usr/bin/node scripts/backup.mjs >> storage/logs/backup.log 2>&1
```

اجرای دستی در صورت نیاز:
```bash
BACKUP_KEEP=14 node scripts/backup.mjs
```

### ۴.۲ اسکریپت بازیابی اضطراری (`scripts/restore.mjs`)
در صورت بروز نقص فنی یا نیاز به بازگردانی وضعیت پایگاه داده و سایت‌ها:
- **مکانیزم ایمنی بازدارنده:** اجرای اسکریپت بازگردانی بدون پرچم صریح `--yes` متوقف شده و با خطا خارج می‌شود تا از پاک شدن اتفاقی داده‌های زنده جلوگیری گردد.
- **اعتبارسنجی مانیفست و سلامت:** ساختار `manifest.json` و سلامت پایگاه داده (بررسی سالم بودن فایل دیتابیس) قبل از هرگونه بازنویسی بررسی می‌شود.
- **پاکسازی WAL باقی‌مانده:** فایل‌های موقت `-wal` و `-shm` دیتابیس فعال پاک شده و دیتابیس یکپارچه جایگزین می‌شود؛ سپس پوشه `storage/sites/` به طور کامل بازیابی می‌گردد.

دستور اجرای بازگردانی:
```bash
node scripts/restore.mjs backups/20261125-205550 --yes
```

---

## ۵. پایش خطاها و وضعیت سلامت زنده (Error Monitoring & Health Endpoint)

### ۵.۱ لاگر ساختاریافته JSON با چرخش روزانه (Daily Rotated Structured Logger)
- لاگر مرکزی در پکیج اشتراکی (`packages/shared/src/log.ts`) قرار داشته و لاگ‌ها را در قالب JSON Lines (`timestamp`, `level`, `scope`, `message`, `error`, `stack`) در مسیر `logs/app.log` ثبت می‌کند.
- با تغییر روز تقویمی، فایل فعال به نام روز قبل (`logs/app-YYYY-MM-DD.log`) چرخیده و فایل تازه برای روز جاری ایجاد می‌شود.
- لاگر در کلیه مسیرهای خطای بحرانی سیستم (`crawl`, `billing callback`, `auth`, `admin`) جایگزین `console.error`های خام شده است.

### ۵.۲ اندپوینت پایش وضعیت سیستم (`GET /api/admin/health`)
اندپوینت امن و تحت حفاظت گارد ادمین (`verifyAdminSession` - Task 7.1) تعبیه شده است:

```http
GET /api/admin/health
Authorization: Bearer <ADMIN_SESSION_TOKEN>
```

پاسخ نمونه در قالب یک تماس جامع برای مالک سیستم:
```json
{
  "success": true,
  "status": "healthy",
  "timestamp": "2026-11-25T17:35:00.000Z",
  "database": {
    "reachable": true,
    "tableCounts": {
      "users": 15,
      "projects": 12,
      "orders": 8,
      "entitlements": 5,
      "leads": 24,
      "booking_submissions": 6,
      "sessions": 18,
      "otp_codes": 32,
      "crawl_cache": 10
    }
  },
  "storage": {
    "writable": true,
    "path": "/var/www/instasite/storage"
  },
  "backup": {
    "lastBackupTimestamp": "2026-11-25T03:00:00.123Z"
  },
  "recentErrors": [
    {
      "timestamp": "2026-11-25T14:20:00.000Z",
      "level": "error",
      "scope": "crawl",
      "message": "Instagram rate limit exceeded for @some_page",
      "error": "CrawlerError: RATE_LIMITED"
    }
  ]
}
```
- در صورت عدم ورود: کد `401 Unauthorized`.
- در صورت عدم عضویت شماره کاربر در لیست `ADMIN_PHONES`: کد `403 Forbidden`.
- بدون نیاز به سرویس ابری مانیتورینگ خارجی، هزینه‌های اضافی، یا ایجاد حساب کاربری مجزا.

