/**
 * FoodHunt — Onboarding Component
 * 3-step intro for first-time users
 */
import { useState } from 'react';
import { safeGetItem, safeSetItem } from '../../api';

const ONBOARDING_KEY = 'foodhunt_onboarding_done';

const steps = [
  {
    emoji: '🎯',
    title: 'Av sahanı seç',
    description: 'Kahvaltı, kebap, balık, tatlı… Bir kategori seç, konumunu ver. Etrafındaki restoranlar sahaya çıksın.',
  },
  {
    emoji: '🆚',
    title: 'Özelliklerine bak, yarıştır',
    description: 'Her turda iki restoran: puan, fiyat, mesafe, açık mı, imza ürünler. Yakalamak istediğine dokun.',
  },
  {
    emoji: '🏷️',
    title: 'Yakala, sipariş ver',
    description: 'Sonunda biri yakalanır. Yemeksepeti, Getir, Uber Eats, telefon ya da yol tarifi — sen seç.',
  },
];

export function Onboarding({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState(0);

  const handleNext = () => {
    if (step < steps.length - 1) {
      setStep(step + 1);
    } else {
      safeSetItem('local', ONBOARDING_KEY, 'true');
      onComplete();
    }
  };

  const handleSkip = () => {
    safeSetItem('local', ONBOARDING_KEY, 'true');
    onComplete();
  };

  const current = steps[step];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-brand-dark border border-brand-line rounded-3xl p-8 max-w-sm w-full text-center
                      shadow-card transform transition-all">
        {/* Progress dots */}
        <div className="flex justify-center gap-2 mb-6">
          {steps.map((_, i) => (
            <div
              key={i}
              className={`w-2 h-2 rounded-full transition-all ${
                i === step ? 'bg-brand-cream w-6' : i < step ? 'bg-brand-elevated' : 'bg-brand-elevated'
              }`}
            />
          ))}
        </div>

        {/* Content */}
        <span className="text-6xl block mb-4">{current.emoji}</span>
        <h2 className="text-2xl font-bold text-brand-cream mb-3">{current.title}</h2>
        <p className="text-brand-cream/70 mb-8 leading-relaxed">{current.description}</p>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={handleSkip}
            className="flex-1 py-3 text-brand-cream/50 hover:text-brand-cream/80 transition-colors text-sm"
          >
            Atla
          </button>
          <button
            onClick={handleNext}
            className="flex-1 py-3 bg-brand-cream text-brand-cream font-semibold rounded-xl
                       hover:bg-brand-cream-light transition-all active:scale-95"
          >
            {step < steps.length - 1 ? 'Devam' : 'Başla!'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function shouldShowOnboarding(): boolean {
  return !safeGetItem('local', ONBOARDING_KEY);
}
