import React, { useState } from 'react';
import { Globe, Loader2 } from 'lucide-react';
import type { SiteData } from '../lib/canonicalData';

interface PublishScreenProps {
  siteData: SiteData;
  onConfirmPublish: () => void;
  onBack: () => void;
  error: string;
  publishing: boolean;
}

export const PublishScreen: React.FC<PublishScreenProps> = ({
  siteData, onConfirmPublish, onBack, error, publishing,
}) => {
  const [consent, setConsent] = useState(false);

  return (
    <section className="w-full max-w-xl mx-auto px-4 py-12">
      <div className="rounded-2xl border border-[#E8E2D8] bg-white p-6">
        <h1 className="flex items-center gap-2 text-xl font-extrabold">
          <Globe className="size-5 text-[#0E7A5F]" />
          انتشار سایت
        </h1>
        <p className="mt-4 text-sm">زیردامنهٔ سایت <bdi className="font-mono">{siteData.domain}</bdi></p>
        <label className="mt-4 flex items-start gap-2 text-sm">
          <input type="checkbox" checked={consent} disabled={publishing} onChange={(event) => setConsent(event.target.checked)} />
          اجازهٔ انتشار محتوای این پیج را دارم.
        </label>
        {error && <p role="alert" className="mt-4 text-sm text-[#BA1A1A]">{error}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={publishing || !consent}
            onClick={onConfirmPublish}
            className="flex items-center gap-2 rounded-xl bg-[#0E7A5F] px-5 py-3 font-bold text-white disabled:opacity-50"
          >
            {publishing && <Loader2 className="size-4 animate-spin" />}
            {publishing ? 'در حال انتشار…' : 'تأیید و انتشار'}
          </button>
          <button type="button" disabled={publishing} onClick={onBack} className="rounded-xl border border-[#E8E2D8] px-5 py-3">
            بازگشت به استودیو
          </button>
        </div>
      </div>
    </section>
  );
};
