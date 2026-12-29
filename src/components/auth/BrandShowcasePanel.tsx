import { useEffect, useState } from 'react';
import { formatIndonesianShortDate, getActiveShiftLabel } from '../../utils/shiftUtils';

const OUTLET_NAME = 'Outlet Utama';

export function BrandShowcasePanel() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const shiftLabel = getActiveShiftLabel(now);
  const formattedDate = formatIndonesianShortDate(now);

  return (
    <section
      aria-label="Identitas Toko Hendhy's Brownies"
      className="relative bg-gradient-to-br from-deep-velvet-purple to-velvet-night text-white flex flex-col justify-between items-center px-6 py-5 sm:py-6 lg:h-full lg:px-10 lg:py-8 tall:py-12 overflow-hidden shrink-0"
    >
      {/* Glow ungu halus murni CSS */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(109, 40, 217, 0.48) 0%, rgba(46, 16, 101, 0) 64%)',
        }}
      />

      {/* Aksen garis tipis & lingkaran konsentris Champagne Gold murni CSS */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="hidden lg:block absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] xl:w-[580px] xl:h-[580px] rounded-full border border-champagne-gold/[0.14]" />
        <div className="hidden lg:block absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[640px] h-[640px] xl:w-[720px] xl:h-[720px] rounded-full border border-dashed border-champagne-gold/[0.12]" />
        <div className="hidden lg:block absolute inset-y-0 left-[12%] w-px bg-champagne-gold/[0.08]" />
        <div className="hidden lg:block absolute inset-y-0 right-[12%] w-px bg-champagne-gold/[0.08]" />
      </div>

      {/* Garis aksen atas */}
      <div className="relative z-10 hidden lg:flex w-full justify-center">
        <div className="h-px w-16 bg-champagne-gold/60" />
      </div>

      {/* Logo Oval & Tagline */}
      <div className="relative z-10 flex flex-col items-center text-center gap-3 sm:gap-4 lg:gap-5 tall:gap-6 my-auto">
        <div className="w-32 sm:w-40 lg:w-56 xl:w-64 tall:w-72 rounded-2xl overflow-hidden border border-champagne-gold/30 shadow-velvet-emblem bg-deep-velvet-purple">
          <img
            src="/assets/logo-hendhys.jpg"
            alt="Logo Oval Hendhy's Brownies"
            width={640}
            height={478}
            className="w-full h-auto block object-cover"
          />
        </div>

        <div className="flex flex-col items-center gap-2 lg:gap-3">
          <div className="h-px w-14 lg:w-20 bg-champagne-gold/75" />
          <p className="text-base sm:text-lg lg:text-xl font-semibold text-white tracking-wide">
            Sistem Kasir &amp; Manajemen Toko
          </p>
        </div>
      </div>

      {/* Status Pill Shift Aktif */}
      <div className="relative z-10 mt-3 lg:mt-0">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 lg:px-4 lg:py-2 rounded-full bg-velvet-night/70 border border-champagne-gold/35 backdrop-blur-sm">
          <span className="w-2 h-2 rounded-full bg-champagne-gold shrink-0" aria-hidden="true" />
          <span className="text-xs font-medium text-dark-muted tabular-nums whitespace-nowrap">
            {shiftLabel} • {OUTLET_NAME} • {formattedDate}
          </span>
        </div>
      </div>
    </section>
  );
}
