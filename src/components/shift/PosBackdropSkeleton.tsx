const SKELETON_CARDS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

export function PosBackdropSkeleton() {
  return (
    <div aria-hidden="true" className="flex-1 flex bg-lavender-mist select-none pointer-events-none overflow-hidden">
      {/* Kiri: Katalog POS skeleton */}
      <div className="flex-1 p-5 lg:p-6 flex flex-col gap-5 overflow-hidden">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl font-bold text-charcoal-purple/75">Kasir POS</span>
            <span className="h-6 w-32 rounded-full bg-subtle-divider/80" />
          </div>
          <div className="hidden sm:block h-10 w-64 lg:w-80 rounded-full bg-crisp-white border border-subtle-divider" />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {SKELETON_CARDS.map((card) => (
            <div
              key={card}
              className="rounded-2xl bg-crisp-white border border-subtle-divider p-3 flex flex-col gap-3"
            >
              <div className="h-28 lg:h-32 rounded-xl bg-gradient-to-br from-primary-soft/80 to-subtle-divider/70" />
              <div className="flex flex-col gap-2">
                <div className="h-3.5 w-4/5 rounded-full bg-charcoal-purple/15" />
                <div className="h-3 w-2/5 rounded-full bg-royal-amethyst/20" />
                <div className="h-4 w-1/2 rounded-full bg-royal-amethyst/30 mt-1" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Kanan: Panel Pesanan skeleton */}
      <aside className="hidden xl:flex w-80 bg-crisp-white border-l border-subtle-divider p-6 flex-col justify-between shrink-0">
        <div className="flex flex-col gap-2">
          <span className="text-lg font-bold text-charcoal-purple/75">Pesanan Baru</span>
          <span className="text-sm text-slate-purple/75">
            Buka shift untuk memulai transaksi
          </span>
        </div>

        <div className="h-12 w-full rounded-xl bg-royal-amethyst/35" />
      </aside>
    </div>
  );
}
