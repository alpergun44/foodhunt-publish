/**
 * FoodHunt — Empty State Components
 */

interface EmptyStateProps {
  emoji?: string;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ emoji = '🍽️', title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <span className="text-6xl mb-4">{emoji}</span>
      <h3 className="text-xl font-bold text-brand-cream mb-2">{title}</h3>
      {description && (
        <p className="text-brand-cream/60 max-w-sm mb-6">{description}</p>
      )}
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="px-6 py-3 bg-brand-cream text-brand-cream font-semibold rounded-xl
                     hover:bg-brand-cream-light transition-all active:scale-95"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function NoRestaurantsFound({ onReset }: { onReset?: () => void }) {
  return (
    <div className="text-center max-w-sm mx-auto space-y-6 animate-fade-in">
      <div className="relative">
        <div className="text-7xl mb-2">🍽️</div>
        <div className="absolute -top-2 -right-4 text-3xl animate-bounce" style={{ animationDelay: '0.5s' }}>❓</div>
      </div>
      <div className="space-y-2">
        <h3 className="text-xl font-bold text-brand-cream">Bu sahada av yok</h3>
        <p className="text-brand-muted text-sm leading-relaxed">
          Bu kategori ve bölgede yeterli restoran yok. Başka bir av sahası, daha geniş yarıçap ya da "Serbest Av" dene.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        {onReset && (
          <button
            onClick={onReset}
            className="btn-primary flex items-center justify-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}><path d="M1 4v6h6M23 20v-6h-6"/><path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 003.51 15"/></svg>
            Sahaya dön
          </button>
        )}
        <p className="text-brand-muted text-xs">
          İpucu: "Serbest Av" tüm kategorileri sahaya sürer
        </p>
      </div>
    </div>
  );
}

export function NoFavorites() {
  return (
    <EmptyState
      emoji="💛"
      title="Henüz favorin yok"
      description="Yakaladığın restoranları favorilere ekleyebilirsin."
    />
  );
}

export function NoHistory() {
  return (
    <EmptyState
      emoji="🏆"
      title="Henüz av yapmadın"
      description="İlk avını yap, yakaladıklarını burada gör!"
    />
  );
}
