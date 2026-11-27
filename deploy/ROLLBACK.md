# راهنمای به‌روزرسانی و بازگشت به نسخه قبل (Update & Rollback Runbook)

این سند مراحل استاندارد به‌روزرسانی زنده (Update) و بازگشت اضطراری به نسخه قبلی (Rollback) سامانه اینستاسایت را تشریح می‌کند.

---

## ۱. به‌روزرسانی استاندارد سامانه (Zero-Downtime Update)

برای اعمال نسخه جدید کد روی سرور پروداکشن:

```bash
cd /var/www/instasite

# ۱. دریافت آخرین تغییرات از گیت
git fetch origin main
git checkout main
git pull origin main

# ۲. اجرای اسکریپت استقرار (نصب وابستگی‌ها، مایگریشن دیتابیس، بیلد پکیج‌ها و اپلیکیشن‌ها)
bash deploy/deploy.sh
```

در صورت استفاده از PM2، به‌روزرسانی پروسه‌ها بدون قطعی (Zero-Downtime Reload) از طریق دستور زیر به صورت خودکار توسط `deploy.sh` انجام می‌شود:
```bash
pm2 reload deploy/ecosystem.config.cjs --update-env
```

---

## ۲. پشتیبان‌گیری خودکار قبل از تغییرات حساس (Backup)

قبل از انجام تغییرات ساختاری در دیتابیس یا به‌روزرسانی‌های بزرگ، همیشه یک نسخه پشتیبان از دیتابیس تهیه فرمایید:

```bash
# ایجاد دایرکتوری بکاپ
mkdir -p /var/www/instasite/storage/backups

# پشتیبان‌گیری امن از دیتابیس SQLite در حالت آنلاین (با استفاده از دستور sqlite3 backup)
sqlite3 /var/www/instasite/storage/instasite.db ".backup '/var/www/instasite/storage/backups/instasite_$(date +%Y%m%d_%H%M%S).db'"
```

---

## ۳. بازگشت اضطراری به نسخه قبل (Rollback)

در صورتی که بیلد جدید دچار باگ ناشناخته شد یا پروسه‌ها خطای بحرانی دادند:

### گام ۱: بازگرداندن کد به تگ یا کامیت قبلی
```bash
cd /var/www/instasite

# مشاهده آخرین تگ‌ها و کامیت‌ها
git log --oneline -n 5

# بازگشت به کامیت پایدار قبلی (مثال: commit_hash)
git checkout <PREVIOUS_STABLE_COMMIT_OR_TAG>
```

### گام ۲: بازسازی سریع و بیلد مجدد
```bash
# نصب و بیلد مجدد پکیج‌ها برای نسخه قبلی
pnpm install --frozen-lockfile
pnpm build
```

### گام ۳: ری‌استارت سرویس‌ها
```bash
# ری‌استارت با PM2
pm2 reload deploy/ecosystem.config.cjs --update-env

# یا ری‌استارت با systemd
sudo systemctl restart instasite-pwa instasite-renderer
```

### گام ۴: در صورت نیاز به بازگرداندن دیتابیس
اگر مایگریشن جدیدی باعث تغییرات ناسازگار شده باشد:
```bash
# ۱. توقف موقت سرویس‌ها
pm2 stop deploy/ecosystem.config.cjs

# ۲. بازگردانی فایل دیتابیس از آخرین بکاپ سالم
cp /var/www/instasite/storage/backups/instasite_<DATE>.db /var/www/instasite/storage/instasite.db

# ۳. شروع مجدد سرویس‌ها
pm2 start deploy/ecosystem.config.cjs
```

---

## ۴. بررسی وضعیت پس از بازگشت (Verification)
```bash
# بررسی لاگ‌های خطا
pm2 logs --lines 50

# پایش وضعیت سلامت پروسه‌ها
pm2 status

# تست اندپوینت سشن
curl -i http://127.0.0.1:3000/api/auth/session

# تست رندر سایت
curl -i "http://127.0.0.1:3001/?subdomain=appwebino"
```
