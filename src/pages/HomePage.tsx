import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { Product, Banner } from '../types';
import { productService } from '../services/productService';
import { settingsService } from '../services/settingsService';
import { ProductGrid } from '../components/product/ProductGrid';
import { ProgressiveImage } from '../components/common/ProgressiveImage';
import { HeroBannerSkeleton, HeroBannerTileSkeleton, ProductCardSkeleton } from '../components/common/SkeletonLoader';

interface HomePageProps {
  onNavigate: (route: string) => void;
}

const HeroBannerTile: React.FC<{ banner: Banner; onNavigate: (route: string) => void; priority?: boolean; index?: number }> = ({
  banner,
  onNavigate,
  priority = false,
  index = 0,
}) => {
  const hasImage = Boolean(banner.image && banner.image.trim());
  const [ready, setReady] = useState(!hasImage);
  const hasText = Boolean(banner.badge?.trim() || banner.title?.trim() || banner.subtitle?.trim());

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      whileHover={!hasImage || ready ? { y: -3 } : undefined}
      onClick={() => {
        if (hasImage && !ready) return;
        onNavigate(banner.buttonLink || '/shop');
      }}
      className={`relative w-full aspect-[3/2] bg-neutral-100 text-white rounded-xl overflow-hidden group shadow-xs hover:shadow-lg transition-shadow duration-300 ${
        hasImage && !ready ? 'cursor-default' : 'cursor-pointer'
      }`}
    >
      {hasImage && !ready && (
        <div className="absolute inset-0 z-20">
          <HeroBannerTileSkeleton />
        </div>
      )}

      <div
        className={`w-full h-full transition-opacity duration-300 ${
          hasImage && !ready ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {hasImage ? (
          <ProgressiveImage
            src={banner.image.trim()}
            alt={banner.title || 'Selvee Promotional Banner'}
            decoding="async"
            fetchPriority={priority ? 'high' : 'auto'}
            onReadyChange={setReady}
            wrapperClassName="relative w-full h-full overflow-hidden bg-neutral-900"
            skeletonClassName="skeleton-shimmer"
            className={`w-full h-full object-cover object-center block select-none group-hover:scale-[1.02] transition-transform duration-500 ${
              hasText ? 'opacity-80' : 'opacity-100'
            }`}
            emptyFallback={<div className="w-full h-full bg-black" />}
          />
        ) : (
          <div className="w-full h-full bg-black" />
        )}

        {hasText && (
          <div className="absolute inset-0 flex items-center p-5 sm:p-8 lg:p-10 bg-gradient-to-r from-black/75 via-black/35 to-transparent">
            <div className="max-w-md space-y-1.5 sm:space-y-3">
              {banner.badge?.trim() && (
                <span className="inline-block bg-white/20 backdrop-blur-md border border-white/30 text-white text-[9px] sm:text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded">
                  {banner.badge}
                </span>
              )}
              {banner.title?.trim() && (
                <h2 className="text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight">
                  {banner.title}
                </h2>
              )}
              {banner.subtitle?.trim() && (
                <p className="text-xs sm:text-sm lg:text-base text-neutral-200 font-light leading-snug line-clamp-2">
                  {banner.subtitle}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const initialProducts = productService.getInstantActiveProducts();
  const bannersReady = settingsService.hasLoadedBanners();

  const pickNewArrivals = (products: Product[]) => {
    const arrivals = products.filter((p) => p.newArrival);
    return (arrivals.length > 0 ? arrivals : products).slice(0, 12);
  };

  const [banners, setBanners] = useState<Banner[]>(() => settingsService.getInstantBanners(true));
  const [loadingBanners, setLoadingBanners] = useState(!bannersReady);
  const [newArrivals, setNewArrivals] = useState<Product[]>(() =>
    initialProducts ? pickNewArrivals(initialProducts) : []
  );
  const [loadingProducts, setLoadingProducts] = useState(initialProducts === null);

  useEffect(() => {
    // Real-time products subscription
    const unsubProducts = productService.subscribeToActiveProducts((products) => {
      setNewArrivals(pickNewArrivals(products));
      setLoadingProducts(false);
    });

    // Real-time banners subscription
    const unsubBanners = settingsService.subscribeToBanners((bList) => {
      setBanners(bList.filter((b) => b.active));
      setLoadingBanners(false);
    });

    return () => {
      unsubProducts();
      unsubBanners();
    };
  }, []);

  const heroBanners = banners.slice(0, 2);

  return (
    <div className="space-y-5 sm:space-y-7 pb-8 sm:pb-12">
      
      {/* Banner Section — 2 compact cards side-by-side on desktop, stacked same 3:2 size on mobile */}
      <section className="max-w-[1660px] mx-auto px-4 sm:px-6 lg:px-8 pt-3.5 sm:pt-5">
        {loadingBanners ? (
          <HeroBannerSkeleton />
        ) : heroBanners.length >= 2 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-5">
            {heroBanners.map((b, idx) => (
              <HeroBannerTile key={b.id} banner={b} onNavigate={onNavigate} priority={idx === 0} index={idx} />
            ))}
          </div>
        ) : heroBanners.length === 1 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-5">
            <HeroBannerTile banner={heroBanners[0]} onNavigate={onNavigate} priority />
            <div
              onClick={() => onNavigate('/shop?filter=new')}
              className="relative w-full aspect-[3/2] bg-neutral-100 border border-neutral-200 text-neutral-900 rounded-xl overflow-hidden flex items-center p-6 sm:p-10 lg:p-12 cursor-pointer group"
            >
              <div className="max-w-md space-y-2 sm:space-y-3.5">
                <p className="text-[10px] sm:text-xs uppercase tracking-[0.2em] text-neutral-500 font-semibold">
                  Fresh From The Atelier
                </p>
                <h2 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-none">
                  NEW ARRIVALS
                </h2>
                <p className="text-xs sm:text-sm lg:text-base text-neutral-600 font-normal leading-relaxed line-clamp-2 sm:line-clamp-3">
                  Explore pure cotton shirts, regal panjabis, and tailored silhouettes crafted for everyday distinction.
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* Default Dual Brand Showcase when no banners exist in Firestore yet */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-5">
            <div
              onClick={() => onNavigate('/shop')}
              className="relative w-full aspect-[3/2] bg-black text-white rounded-xl overflow-hidden flex items-center p-6 sm:p-10 lg:p-12 cursor-pointer"
            >
              <div className="max-w-md space-y-2 sm:space-y-3.5">
                <p className="text-[10px] sm:text-xs uppercase tracking-[0.2em] text-neutral-400 font-medium">
                  Elegance Defined · Bangladeshi Menswear
                </p>
                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-none">
                  SELVEE
                </h1>
                <p className="text-xs sm:text-sm lg:text-base text-neutral-300 font-light leading-relaxed line-clamp-3">
                  Elevate your presence with meticulously engineered menswear, breathable cottons, and sharp silhouettes tailored for distinction.
                </p>
              </div>
            </div>

            <div
              onClick={() => onNavigate('/shop?filter=new')}
              className="relative w-full aspect-[3/2] bg-neutral-100 border border-neutral-200 text-neutral-900 rounded-xl overflow-hidden flex items-center p-6 sm:p-10 lg:p-12 cursor-pointer"
            >
              <div className="max-w-md space-y-2 sm:space-y-3.5">
                <p className="text-[10px] sm:text-xs uppercase tracking-[0.2em] text-neutral-500 font-semibold">
                  Curated Collection · Seasonal Edit
                </p>
                <h2 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-none">
                  NEW DROP
                </h2>
                <p className="text-xs sm:text-sm lg:text-base text-neutral-600 font-normal leading-relaxed line-clamp-3">
                  Discover handcrafted panjabis, structured shirts, and refined wardrobe essentials ready for nationwide delivery.
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* New Arrivals Section */}
      <section className="max-w-[1660px] mx-auto px-4 sm:px-6 lg:px-8">
        {loadingProducts ? (
          <div className="flex items-end justify-between pb-2.5 sm:pb-3 border-b border-neutral-200 mb-3.5 sm:mb-4">
            <div className="h-7 w-44 skeleton-shimmer rounded-sm" />
            <div className="h-4 w-20 skeleton-shimmer rounded-sm" />
          </div>
        ) : (
          <div className="flex items-end justify-between pb-2.5 sm:pb-3 border-b border-neutral-200 mb-3.5 sm:mb-4">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900">New Arrivals</h2>
            <button
              onClick={() => onNavigate('/shop?filter=new')}
              className="text-xs font-bold uppercase tracking-wider text-black hover:underline flex items-center gap-1 cursor-pointer group shrink-0"
            >
              <span>See All New</span>
              <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        )}

        {loadingProducts ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <ProductCardSkeleton key={i} aspectClassName="aspect-square" />
            ))}
          </div>
        ) : (
          <ProductGrid
            products={newArrivals}
            loading={false}
            emptyTitle="New collection releasing soon"
            emptyDescription="Our craftsmen are preparing the next drop. Check back shortly or browse our current catalog."
            onNavigate={onNavigate}
            cardImageAspect="square"
          />
        )}
      </section>

    </div>
  );
};
