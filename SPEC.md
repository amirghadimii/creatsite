# MASTER SPECIFICATION: INSTASITE (اینستاسایت)
**Product:** پیج اینستاتو بده، سایتتو تحویل بگیر (Instagram-to-Website SaaS & Lead Engine)  
**Owner:** AppWebino (اپوبینو — appwebino.ir) | Amirhossein Ghadimi  
**Core AI Engine:** `gemini-3.8-flash` (Single API Key via Cloudflare Worker Proxy)  
**Crawler Stack:** Self-Hosted (`instaloader` + `Crawlee` + `Playwright` + `yt-dlp` + `ffmpeg` + `Sharp`)  
**Execution Mode:** Phased Autonomous Build with Mandatory Verification Gates

## Hard Constraints
1. Full RTL & Local Typography (Vazirmatn WOFF2, `dir="rtl"`, `lang="fa"`, No Google Fonts CDN).
2. Right-Aligned Navigation (AppWebino brand law).
3. Zero External Dependencies / Hotlinks (No `cdninstagram.com`, all media WebP local in `storage/sites/{handle}/assets/`).
4. Strict Brand Copy Rules (Never use "تضمینی", never display numbers/prices on public pages).
5. Gemini 3.8 Flash API Rules (No deprecated parameters `thinking_budget`, `temperature`, `top_p`, `top_k`. `thinkingLevel` strictly `"LOW"`, `"MEDIUM"`, `"HIGH"`. `responseMimeType: "application/json"`).
6. Performance & Responsive Gate (Lighthouse >= 90, 0 horizontal scroll across 360px, 375px, 768px, 1024px, 1440px).
