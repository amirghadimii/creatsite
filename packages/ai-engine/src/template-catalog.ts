import { BusinessVertical, TemplateType } from '@instasite/shared';
import { PRESET_PALETTES } from '@instasite/design-system';

export interface VerticalPreset {
  vertical: BusinessVertical;
  defaultTemplate: TemplateType;
  defaultPaletteId: string;
  defaultTone: string;
  defaultServices: Array<{ title: string; description: string }>;
  defaultFaqs: Array<{ question: string; answer: string }>;
}

export const VERTICAL_CATALOG: Record<BusinessVertical, VerticalPreset> = {
  'beauty-clinic': {
    vertical: 'beauty-clinic',
    defaultTemplate: 'modern',
    defaultPaletteId: 'wine-gold',
    defaultTone: 'پزشکی، لوکس و آرامش‌بخش',
    defaultServices: [
      {
        title: 'جوانسازی و مراقبت تخصصی پوست',
        description: 'روش‌های نوین پاکسازی عمیق و تحریک کلاژن‌سازی طبیعی صورت.',
      },
      {
        title: 'کاشت مو و ابروی طبیعی',
        description: 'طراحی خط رویش متناسب با چهره با حداکثر تراکم ممکن.',
      },
      {
        title: 'لیزر پیشرفته و بدون درد',
        description: 'استفاده از به‌روزترین دستگاه‌های خنک‌کننده برای تمامی تیپ‌های پوستی.',
      },
    ],
    defaultFaqs: [
      {
        question: 'آیا برای مشاوره اولیه نیاز به نوبت قبلی است؟',
        answer: 'بله، جهت اختصاص زمان کافی توسط پزشک متخصص، لطفاً از قبل نوبت رزرو نمایید.',
      },
      {
        question: 'طول دوره مراقبت‌های پوستی چقدر است؟',
        answer: 'تعداد جلسات با توجه به نوع پوست و پاسخ‌دهی بیولوژیک در جلسه مشاوره مشخص می‌شود.',
      },
      {
        question: 'دستگاه‌های مورد استفاده چه استانداردهایی دارند؟',
        answer: 'تمامی تجهیزات دارای تاییدیه وزارت بهداشت و استانداردهای بین‌المللی معتبر هستند.',
      },
    ],
  },
  'dental': {
    vertical: 'dental',
    defaultTemplate: 'classic',
    defaultPaletteId: 'teal-white',
    defaultTone: 'تخصصی، بهداشتی و اطمینان‌بخش',
    defaultServices: [
      {
        title: 'ایمپلنت و کاشت تخصصی دندان',
        description: 'جایگزینی ریشه دندان با فیکسچرهای استاندارد با دوام بالا.',
      },
      {
        title: 'اصلاح طرح لبخند و کامپوزیت',
        description: 'فرم‌دهی دقیق و هماهنگ دندان‌ها متناسب با آناتومی فک و چهره.',
      },
      {
        title: 'درمان ریشه و دندانپزشکی ترمیمی',
        description: 'حفظ دندان طبیعی با روش‌های مدرن و کمترین میزان ناراحتی.',
      },
    ],
    defaultFaqs: [
      {
        question: 'آیا کاشت ایمپلنت با درد همراه است؟',
        answer: 'با بی‌حسی‌های موضعی مدرن، فرآیند کاشت دندان کاملاً بدون درد و با آرامش سپری می‌شود.',
      },
      {
        question: 'طول عمر لمینت و کامپوزیت چقدر است؟',
        answer: 'با رعایت بهداشت دهان و دندان و چکاپ‌های دوره‌ای، سال‌های متمادی درخشش خود را حفظ می‌کنند.',
      },
      {
        question: 'نحوه استریل تجهیزات در مطب چگونه است؟',
        answer: 'استفاده از اتوکلاوهای کلاس B و پک‌های یکبار مصرف اختصاصی برای هر بیمار الزامی است.',
      },
    ],
  },
  'pharmacy': {
    vertical: 'pharmacy',
    defaultTemplate: 'minimal',
    defaultPaletteId: 'emerald-cream',
    defaultTone: 'سلامت‌محور، علمی و پاسخگو',
    defaultServices: [
      {
        title: 'مشاوره دارویی و نسخه‌پیچی آنلاین',
        description: 'بررسی تداخلات دارویی و ارائه راهنمای مصرف صحیح داروها.',
      },
      {
        title: 'مکمل‌های غذایی و ورزشی اصل',
        description: 'تامین برندهای معتبر با برچسب اصالت سازمان غذا و دارو.',
      },
      {
        title: 'محصولات درماتولوژی و مراقبت مو',
        description: 'ارائه کرم‌ها و سرم‌های تخصصی تجویزشده توسط پزشکان پوست.',
      },
    ],
    defaultFaqs: [
      {
        question: 'چگونه از اصالت مکمل‌ها مطمئن شویم؟',
        answer: 'تمامی اقلام دارای کد رهگیری TTAC سازمان غذا و دارو بوده و قابل استعلام پیامکی هستند.',
      },
      {
        question: 'آیا داروساز حاضر در داروخانه مشاوره می‌دهد؟',
        answer: 'بله، دکتر داروساز در تمام ساعات فعالیت جهت راهنمایی دقیق دارویی پاسخگوی شماست.',
      },
    ],
  },
  'retail-shop': {
    vertical: 'retail-shop',
    defaultTemplate: 'modern',
    defaultPaletteId: 'terracotta-sand',
    defaultTone: 'جذاب، صمیمی و شیک',
    defaultServices: [
      {
        title: 'جدیدترین کالکشن‌های فصلی',
        description: 'انتخاب بهترین متریال و طراحی‌های مطابق با ترندهای روز.',
      },
      {
        title: 'ارسال فوری و بسته‌بندی ایمن',
        description: 'تحویل سریع بسته‌ها در سراسر کشور با هماهنگی کامل.',
      },
      {
        title: 'راهنمای سایزبندی و ست اختصاصی',
        description: 'مشاوره پیش از خرید برای انتخاب دقیق سایز و رنگ مناسب شما.',
      },
    ],
    defaultFaqs: [
      {
        question: 'شرایط تعویض کالا در صورت نامناسب بودن سایز چگونه است؟',
        answer: 'تا ۴۸ ساعت پس از تحویل امکان تعویض سایز با حفظ سلامت بسته‌بندی و تگ کالا وجود دارد.',
      },
      {
        question: 'ارسال به شهرستان چقدر زمان می‌برد؟',
        answer: 'معمولاً بین ۲ تا ۴ روز کاری از طریق پست پیشتاز تحویل داده می‌شود.',
      },
    ],
  },
  'cafe-restaurant': {
    vertical: 'cafe-restaurant',
    defaultTemplate: 'modern',
    defaultPaletteId: 'terracotta-sand',
    defaultTone: 'گرم، صمیمی و اشتها‌برانگیز',
    defaultServices: [
      {
        title: 'منوی نوشیدنی‌های تخصصی بار سرد و گرم',
        description: 'تهیه شده از تازه‌ترین دانه‌های قهوه با روش‌های دم‌آوری مدرن.',
      },
      {
        title: 'غذاها و دسرهای دست‌ساز روز',
        description: 'طعم اصیل و باکیفیت با استفاده از مواد اولیه درجه‌یک محلی.',
      },
      {
        title: 'رزرو میز برای مراسم و دورهمی‌ها',
        description: 'فضایی دلنشین و آرام برای قرارهای دوستانه و جشن‌های خانوادگی.',
      },
    ],
    defaultFaqs: [
      {
        question: 'آیا برای روزهای تعطیل نیاز به رزرو قبلی میز است؟',
        answer: 'به دلیل تقاضای بالا در آخر هفته‌ها، پیشنهاد می‌شود حداقل ۲۴ ساعت قبل میز خود را رزرو کنید.',
      },
      {
        question: 'آیا منوی گیاهی (وگن) هم در دسترس است؟',
        answer: 'بله، گزینه‌های متنوعی از سالادها، پاستاها و نوشیدنی‌های بدون لبنیات در منو موجود است.',
      },
    ],
  },
  'technical-service': {
    vertical: 'technical-service',
    defaultTemplate: 'classic',
    defaultPaletteId: 'navy-silver',
    defaultTone: 'حرفه‌ای، سریع و مسئولیت‌پذیر',
    defaultServices: [
      {
        title: 'عیب‌یابی و تعمیرات در محل',
        description: 'اعزام کارشناسان فنی مجرب با تجهیزات پیشرفته در سریع‌ترین زمان.',
      },
      {
        title: 'تامین قطعات اورجینال و باکیفیت',
        description: 'استفاده انحصاری از قطعات اصل دارای تاییدیه کارخانه سازنده.',
      },
      {
        title: 'سرویس‌های دوره‌ای و نگهداری پیشگیرانه',
        description: 'افزایش طول عمر تجهیزات و پیشگیری از خرابی‌های ناگهانی.',
      },
    ],
    defaultFaqs: [
      {
        question: 'زمان پاسخ‌گویی و حضور کارشناس چقدر است؟',
        answer: 'بسته به موقعیت شما در شهر، معمولاً کارشناس ظرف چند ساعت در محل حاضر خواهد بود.',
      },
      {
        question: 'آیا قطعات تعویض‌شده تست می‌شوند؟',
        answer: 'بله، پس از پایان تعمیر، عملکرد کامل دستگاه در حضور مشتری ارزیابی و تایید می‌شود.',
      },
    ],
  },
  'academy': {
    vertical: 'academy',
    defaultTemplate: 'modern',
    defaultPaletteId: 'navy-silver',
    defaultTone: 'آموزنده، انگیزشی و ساختاریافته',
    defaultServices: [
      {
        title: 'دوره‌های جامع از پایه تا پیشرفته',
        description: 'سرفصل‌های پروژه‌محور متناسب با نیازهای عملی بازار کار.',
      },
      {
        title: 'منتورینگ و پشتیبانی مستقیم اساتید',
        description: 'رفع اشکال مستمر و بررسی تکالیف در طول دوره.',
      },
      {
        title: 'ارائه گواهینامه معتبر پایان دوره',
        description: 'مدرک رسمی جهت تقویت رزومه و تسهیل ورود به بازار کار.',
      },
    ],
    defaultFaqs: [
      {
        question: 'آیا شرکت در دوره‌ها پیش‌نیاز خاصی می‌خواهد؟',
        answer: 'دوره‌ها از مفاهیم پایه‌ای شروع می‌شوند و داشتن علاقه و تعهد به تمرین کافی است.',
      },
      {
        question: 'در صورت از دست دادن یک جلسه چگونه جبران می‌شود؟',
        answer: 'تمامی جلسات ضبط شده و ویدیوهای باکیفیت در پنل دانشجویان قرار می‌گیرد.',
      },
    ],
  },
  'corporate': {
    vertical: 'corporate',
    defaultTemplate: 'classic',
    defaultPaletteId: 'navy-silver',
    defaultTone: 'سازمانی، معتبر و نوآورانه',
    defaultServices: [
      {
        title: 'مشاوره راهبردی و مدیریت پروژه',
        description: 'طراحی استراتژی‌های موثر برای رشد پایدار کسب‌وکارها.',
      },
      {
        title: 'توسعه راهکارهای دیجیتال یکپارچه',
        description: 'پیاده‌سازی سامانه‌های مدرن جهت اتوماسیون فرآیندهای سازمانی.',
      },
      {
        title: 'پشتیبانی فنی و ارزیابی ریسک',
        description: 'نظارت مداوم و حفظ امنیت دارایی‌های اطلاعاتی شرکت.',
      },
    ],
    defaultFaqs: [
      {
        question: 'فرآیند همکاری چگونه آغاز می‌شود؟',
        answer: 'جلسه آشنایی اولیه و سنجش نیازها برگزار شده و سپس پروپوزال متناسب تدوین می‌گردد.',
      },
      {
        question: 'نحوه گزارش‌دهی پیشرفت پروژه‌ها به چه صورت است؟',
        answer: 'جلسات منظم هفتگی به همراه گزارش‌های مکتوب شفاف به مدیران مجموعه تحویل داده می‌شود.',
      },
    ],
  },
};

export function getVerticalPreset(vertical?: string): VerticalPreset {
  if (vertical && vertical in VERTICAL_CATALOG) {
    return VERTICAL_CATALOG[vertical as BusinessVertical];
  }
  return VERTICAL_CATALOG['beauty-clinic'];
}
