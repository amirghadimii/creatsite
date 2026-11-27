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

export interface MinimalTemplateProps {
  config: SiteProjectConfig;
}

export const MinimalTemplate: React.FC<MinimalTemplateProps> = ({ config }) => {
  const [selectedService, setSelectedService] = useState<string | undefined>(undefined);

  const scrollToBooking = (service?: string) => {
    if (service) setSelectedService(service);
    const bookingEl = document.getElementById('booking');
    if (bookingEl) {
      bookingEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const sectionsMap: Record<string, React.ReactNode> = {
    hero: <HeroSection key="hero" config={config} onBookingClick={() => scrollToBooking()} />,
    services: (
      <ServicesSection
        key="services"
        config={config}
        onSelectService={(s) => scrollToBooking(s)}
      />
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
      className="min-h-screen flex flex-col font-sans antialiased tracking-normal"
      style={{
        backgroundColor: 'var(--color-bg)',
        color: 'var(--color-text)',
      }}
    >
      <SiteHeader config={config} onBookingClick={() => scrollToBooking()} />

      <main className="flex-1 w-full flex flex-col max-w-6xl mx-auto divide-y divide-black/5">
        {config.sectionsOrder
          .filter((s) => s.enabled)
          .map((s) => sectionsMap[s.key] || null)}
      </main>

      <AppwebinoFooterBadge showBadge={config.studioMeta?.showAppwebinoBadge ?? true} />
    </div>
  );
};
