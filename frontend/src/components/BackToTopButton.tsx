import { useEffect, useState, type RefObject } from 'react';
import { ArrowUp } from 'lucide-react';

/** Appears once the hero has scrolled out of view and returns the visitor to it. */
export function BackToTopButton({ hero }: { hero: RefObject<HTMLElement | null> }) {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        if (!hero.current) { return; }
        const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting));
        observer.observe(hero.current);
        return () => observer.disconnect();
    }, [hero]);

    if (!visible) { return null; }

    const returnToHero = () => {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        // The button disappears on arrival, so keyboard focus moves to the hero with the visitor.
        hero.current?.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    };

    return (
        <button aria-label="Kembali ke atas" className="fixed bottom-5 right-5 z-20 flex size-12 cursor-pointer items-center justify-center rounded-lg border border-white/60 bg-civic-700 text-white shadow-lg transition-colors hover:bg-civic-600 focus-visible:ring-3 focus-visible:ring-white md:bottom-8 md:right-8 print:hidden" onClick={returnToHero} title="Kembali ke atas" type="button">
            <ArrowUp aria-hidden="true" size={20} />
        </button>
    );
}
