import React, { useState } from 'react';
import { Eye } from 'lucide-react';
import { Product } from '../../types';
import { getProductUrlSlug } from '../../services/productService';
import { ProgressiveImage } from '../common/ProgressiveImage';
import { ProductCardSkeleton } from '../common/SkeletonLoader';

interface ProductCardProps {
  product: Product;
  onQuickView?: (product: Product) => void;
  onNavigate: (route: string) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onQuickView,
  onNavigate,
}) => {
  const regularPrice = Math.max(0, Number(product.price) || 0);
  const saleVal = typeof product.salePrice === 'number' && product.salePrice > 0 ? product.salePrice : 0;
  const isSale = saleVal > 0 && saleVal < regularPrice;
  const currentPrice = isSale ? saleVal : regularPrice;
  const discountPercent = isSale && regularPrice > 0 ? Math.round(((regularPrice - saleVal) / regularPrice) * 100) : 0;
  const isOutOfStock = (Number(product.totalStock) || 0) <= 0;

  const primaryImage =
    (typeof product.thumbnail === 'string' && product.thumbnail.trim()) ||
    (Array.isArray(product.images) ? product.images.find((u) => typeof u === 'string' && u.trim())?.trim() : '') ||
    '';
  const [cardReady, setCardReady] = useState(!primaryImage);

  // Compute display SKU (fallback to 6-char id or standard luxury code)
  const displaySku = product.sku || product.variants?.[0]?.sku || (product.id ? product.id.slice(0, 6).toUpperCase() : '277055');

  return (
    <div
      onClick={() => {
        if (!cardReady) return;
        onNavigate(`/product/${getProductUrlSlug(product)}`);
      }}
      className={`group relative aspect-[3/4] bg-[#0d0d0f] rounded-xl overflow-hidden shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 select-none ${
        cardReady ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      {!cardReady && (
        <div className="absolute inset-0 z-20">
          <ProductCardSkeleton />
        </div>
      )}

      <div
        aria-hidden={!cardReady}
        className={`relative w-full h-full transition-opacity duration-300 ${
          cardReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Top 4:5 image container — keeps full shirt un-zoomed & slightly lifted above bottom edge */}
        <div className="relative w-full aspect-[4/5] overflow-hidden bg-neutral-100">
          <ProgressiveImage
            src={primaryImage}
            alt={product.name}
            decoding="async"
            onReadyChange={setCardReady}
            wrapperClassName="relative w-full h-full overflow-hidden bg-neutral-100"
            className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105 will-change-transform"
          />
        </div>

        {/* Out of stock badge */}
        {isOutOfStock && (
          <div className="absolute top-2.5 left-2.5 sm:top-3.5 sm:left-3.5 z-20">
            <span className="bg-black/85 backdrop-blur-xs text-white text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-sm tracking-wider uppercase">
              Sold Out
            </span>
          </div>
        )}

        {/* Quick View Button on hover top-right */}
        {onQuickView && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onQuickView(product);
            }}
            title="Quick view"
            aria-label="Quick view"
            className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-white/90 text-neutral-900 hover:bg-black hover:text-white border border-white/40 flex items-center justify-center opacity-0 -translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 shadow-sm cursor-pointer z-20"
          >
            <Eye className="w-4 h-4" />
          </button>
        )}

        {/* Bottom Vignette Overlay — blends seamlessly over bottom edge */}
        <div className="absolute inset-0 z-10 bg-gradient-to-t from-[#0d0d0f] via-[#0d0d0f]/70 via-18% to-transparent flex flex-col justify-end p-2.5 sm:p-4 text-neutral-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]">
          {/* Row 1: Title on Left, SKU Code on Right */}
          <div className="flex items-baseline justify-between gap-1.5">
            <h4 className="text-[11px] sm:text-sm font-bold uppercase tracking-wide sm:tracking-wider text-neutral-50 truncate flex-1">
              {product.name}
            </h4>
            <span className="text-[9.5px] sm:text-[11px] font-medium lining-nums tabular-nums text-neutral-200/90 shrink-0 whitespace-nowrap tracking-wide">
              {displaySku}
            </span>
          </div>

          {/* Row 2: Single-line BDT Price Row (no color dot crowding discount) */}
          <div className="flex items-baseline flex-nowrap gap-1.5 sm:gap-2 mt-1 lining-nums tabular-nums whitespace-nowrap overflow-hidden">
            <span className="text-[11px] sm:text-sm font-bold text-neutral-50 shrink-0">
              BDT {currentPrice.toLocaleString('en-BD')}
            </span>

            {isSale && (
              <>
                <span className="text-[9.5px] sm:text-xs text-neutral-300/80 line-through font-normal shrink-0">
                  BDT {regularPrice.toLocaleString('en-BD')}
                </span>
                <span className="text-[9.5px] sm:text-xs font-bold text-red-400 shrink-0">
                  -{discountPercent}%
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
