import React, { useState } from 'react';
import { SiteProjectConfig } from '@instasite/shared';
import { SiteHeader } from '../sections/SiteHeader.js';
import { HeroSection } from '../sections/HeroSection.js';
import { ServicesSection } from '../sections/ServicesSection.js';
import { GallerySection } from '../sections/GallerySection.js';
import { StepsSection } from '../sections/StepsSection.js';
import { TestimonialsSection } from '../sections/TestimonialsSection.js';
import { FaqSection } from '../sections/FaqSection.js';
import { BookingSection } from '../sections/BookingSection.js';
import { ContactSection } from '../sections/ContactSection.js';
import { AppwebinoFooterBadge } from '../sections/AppwebinoFooterBadge.js';

export interface ModernTemplateProps {
  config: SiteProjectConfig;
}

export const ModernTemplate: React.FC<ModernTemplateProps> = ({ config }) => {
  const [selectedService, setSelectedService] = useState<string | undefined>(undefined);

  const scrollToBooking = (service?: string) => {
    if (service) setSelectedService(service);
    const bookingEl = document.getElementById('booking');
    if (bookingEl) {
      bookingEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const sectionsMap: Record<string, React.ReactNode> = {
    hero: (
      <div key="hero" className="relative">
        <div
          className="absolute inset-0 pointer-events-none opacity-10"
          style={{
            background: `radial-gradient(circle at 80% 20%, var(--color-primary) 0%, transparent 60%)`,
          }}
        />
        <HeroSection config={config} onBookingClick={() => scrollToBooking()} />
      </div>
    ),
    services: (
      <div key="services" className="relative">
        <ServicesSection config={config} onSelectService={(s) => scrollToBooking(s)} />
      </div>
    ),
    gallery: <GallerySection key="gallery" config={config} />,
    steps: <StepsSection key="steps" config={config} />,
    testimonials: <TestimonialsSection key="testimonials" config={config} />,
    faq: <FaqSection key="faq" config={config} />,
    booking: (
      <BookingSection
        key="booking"
        config={config}
        selectedServiceTitle={selectedService}
      />
    ),
    contact: <ContactSection key="contact" config={config} />,
  };

  return (
    <div
      className="min-h-screen flex flex-col font-sans antialiased relative selection:bg-black selection:text-white"
      style={{
        backgroundColor: 'var(--color-bg)',
        color: 'var(--color-text)',
      }}
    >
      <SiteHeader config={config} onBookingClick={() => scrollToBooking()} />

      <main className="flex-1 w-full flex flex-col">
        {config.sectionsOrder
          .filter((s) => s.enabled)
          .map((s) => sectionsMap[s.key] || null)}
      </main>

      <AppwebinoFooterBadge showBadge={config.studioMeta?.showAppwebinoBadge ?? true} />
    </div>
  );
};
