import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  SlidersHorizontal,
  ChevronDown,
  RotateCcw,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Product, Category, SiteSettings } from '../types';
import { productService } from '../services/productService';
import { settingsService, defaultSettings } from '../services/settingsService';
import { ProductGrid } from '../components/product/ProductGrid';

interface ShopPageProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  initialCategory?: string;
}

export const ShopPage: React.FC<ShopPageProps> = ({ currentRoute, onNavigate, initialCategory }) => {
  const initialProducts = productService.getInstantActiveProducts();
  const initialCategories = productService.getInstantCategories();

  const [allProducts, setAllProducts] = useState<Product[]>(initialProducts || []);
  const [categories, setCategories] = useState<Category[]>(() => (initialCategories || []).filter((c) => c.active));
  const [loading, setLoading] = useState(initialProducts === null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => settingsService.getInstantSettings() || defaultSettings);

  // Filters State
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory || '');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [sortBy, setSortBy] = useState<'default' | 'newest' | 'price-asc' | 'price-desc' | 'popular'>('default');
  const [priceMax, setPriceMax] = useState<number>(15000);
  const [searchQuery, setSearchQuery] = useState('');
  const [routeFilter, setRouteFilter] = useState<'new' | 'best' | ''>('');

  // Mobile single-icon filter popover state
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const mobileFilterRef = useRef<HTMLDivElement>(null);

  // Parse URL params & route category for filters
  useEffect(() => {
    const url = new URL(window.location.origin + currentRoute);
    const searchParam = url.searchParams.get('search');
    const filterParam = url.searchParams.get('filter');
    const catParam = url.searchParams.get('category');

    setSearchQuery(searchParam || '');
    setSelectedCategory(catParam || initialCategory || '');
    if (filterParam === 'best') {
      setSortBy('popular');
      setRouteFilter('best');
    } else if (filterParam === 'new') {
      setSortBy('newest');
      setRouteFilter('new');
    } else {
      setRouteFilter('');
    }
  }, [currentRoute, initialCategory]);

  // Close mobile filter popover on outside click or Escape
  useEffect(() => {
    if (!mobileFilterOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (mobileFilterRef.current && !mobileFilterRef.current.contains(e.target as Node)) {
        setMobileFilterOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileFilterOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [mobileFilterOpen]);

  // Real-time synchronization
  useEffect(() => {
    const unsubProducts = productService.subscribeToActiveProducts((products) => {
      setAllProducts(products);
      setLoading(false);
    });

    const unsubCategories = productService.subscribeToCategories((cats) => {
      setCategories(cats.filter((c) => c.active));
    });

    const unsubSettings = settingsService.subscribeToSettings((s) => {
      setSiteSettings(s);
    });

    return () => {
      unsubProducts();
      unsubCategories();
      unsubSettings();
    };
  }, []);

  const hasOnlineDiscount =
    Boolean(siteSettings.paymentSettings?.onlineDiscountActive) &&
    Number(siteSettings.paymentSettings?.onlineDiscountValue || 0) > 0;

  // Compute available sizes from products
  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    allProducts.forEach((p) => {
      (p.sizes || []).forEach((s) => set.add(s));
      (p.variants || []).forEach((v) => {
        if (v.size) set.add(v.size);
      });
    });
    return Array.from(set);
  }, [allProducts]);

  // Filtered & sorted products
  const filteredProducts = useMemo(() => {
    return allProducts
      .filter((product) => {
        if (selectedCategory) {
          const cat = categories.find((c) => c.slug === selectedCategory || c.id === selectedCategory);
          const extraIds = Array.isArray(product.categoryIds) ? product.categoryIds : [];
          const matchesDirect =
            product.category === selectedCategory ||
            product.slug === selectedCategory ||
            extraIds.includes(selectedCategory);
          const matchesResolvedCat = cat
            ? product.category === cat.id ||
              product.category === cat.slug ||
              extraIds.includes(cat.id) ||
              extraIds.includes(cat.slug)
            : false;
          if (!matchesDirect && !matchesResolvedCat) {
            return false;
          }
        }
        if (selectedSize) {
          const hasSize =
            (product.sizes || []).includes(selectedSize) ||
            (product.variants || []).some((v) => v.size === selectedSize && v.stock > 0);
          if (!hasSize) return false;
        }
        const price =
          typeof product.salePrice === 'number' && product.salePrice > 0
            ? product.salePrice
            : Number(product.price) || 0;
        if (price > priceMax) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchName = (product.name || '').toLowerCase().includes(q);
          const matchSku = (product.sku || '').toLowerCase().includes(q);
          const matchFabric = (product.fabric || '').toLowerCase().includes(q);
          const matchDesc = (product.description || '').toLowerCase().includes(q);
          if (!matchName && !matchSku && !matchFabric && !matchDesc) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const priceA = Number(a.salePrice) || Number(a.price) || 0;
        const priceB = Number(b.salePrice) || Number(b.price) || 0;
        if (sortBy === 'price-asc') return priceA - priceB;
        if (sortBy === 'price-desc') return priceB - priceA;
        if (sortBy === 'popular') return (b.bestSeller ? 1 : 0) - (a.bestSeller ? 1 : 0);
        const toMs = (val: any): number => {
          if (!val) return 0;
          if (typeof val?.toMillis === 'function') return val.toMillis();
          if (typeof val?.toDate === 'function') return val.toDate().getTime() || 0;
          if (typeof val?.seconds === 'number') return val.seconds * 1000;
          const ms = new Date(val).getTime();
          return isNaN(ms) ? 0 : ms;
        };
        return toMs(b.createdAt) - toMs(a.createdAt);
      });
  }, [allProducts, selectedCategory, selectedSize, priceMax, searchQuery, sortBy, categories]);

  const resetFilters = () => {
    setSelectedSize('');
    setPriceMax(15000);
    setSortBy('default');
    setSearchQuery('');
  };

  const activeFilterCount =
    (selectedSize ? 1 : 0) +
    (priceMax < 15000 ? 1 : 0) +
    (sortBy !== 'default' ? 1 : 0);

  const resolvedCategoryName = selectedCategory
    ? categories.find((c) => c.slug === selectedCategory || c.id === selectedCategory)?.name ||
      selectedCategory.replace(/-/g, ' ')
    : '';

  const sectionLabel = resolvedCategoryName
    ? resolvedCategoryName
    : routeFilter === 'new'
      ? 'New Arrivals'
      : routeFilter === 'best'
        ? 'Best Selling'
        : 'All Products';

  return (
    <div className="max-w-[1660px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-8 sm:pb-12">
      {/* Top Bar: Breadcrumb + Title (Left) + Inline Desktop Dropdowns / Single Mobile Filter Icon (Right) */}
      <div className="flex items-end justify-between gap-3 mb-5 sm:mb-6 relative">
        {/* Left Breadcrumb & Title */}
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 sm:gap-2 text-xs text-neutral-700 min-w-0 truncate">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="underline underline-offset-4 decoration-neutral-400 hover:text-black hover:decoration-black cursor-pointer shrink-0"
            >
              Home
            </button>
            <span className="text-neutral-400 shrink-0">/</span>
            {selectedCategory ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('/shop')}
                  className="underline underline-offset-4 decoration-neutral-400 hover:text-black hover:decoration-black cursor-pointer shrink-0"
                >
                  Shop
                </button>
                <span className="text-neutral-400 shrink-0">/</span>
                <span className="underline underline-offset-4 decoration-neutral-400 text-neutral-900 font-medium capitalize truncate">
                  {resolvedCategoryName}
                </span>
              </>
            ) : (
              <span className="underline underline-offset-4 decoration-neutral-400 text-neutral-900 font-medium truncate">
                {sectionLabel}
              </span>
            )}
          </nav>

          {!selectedCategory && (
            <h1 className="font-heading text-xl sm:text-2xl font-bold uppercase tracking-tight text-neutral-900 mt-2.5 sm:mt-3 truncate">
              {sectionLabel}
            </h1>
          )}
        </div>

        {/* Right: Desktop Inline Size / Price / Sort Dropdowns */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          {/* Size */}
          <div className="relative">
            <select
              aria-label="Filter by size"
              value={selectedSize}
              onChange={(e) => setSelectedSize(e.target.value)}
              className="h-9 min-w-[96px] pl-3 pr-8 bg-white border border-neutral-200 hover:border-neutral-400 rounded-md text-xs font-medium text-neutral-800 cursor-pointer appearance-none focus:outline-none focus:border-black transition-colors"
            >
              <option value="">Size</option>
              {availableSizes.map((s) => (
                <option key={s} value={s}>
                  Size: {s}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-500" />
          </div>

          {/* Price */}
          <div className="relative">
            <select
              aria-label="Filter by price"
              value={priceMax}
              onChange={(e) => setPriceMax(Number(e.target.value))}
              className="h-9 min-w-[96px] pl-3 pr-8 bg-white border border-neutral-200 hover:border-neutral-400 rounded-md text-xs font-medium text-neutral-800 cursor-pointer appearance-none focus:outline-none focus:border-black transition-colors"
            >
              <option value={15000}>Price</option>
              <option value={1500}>Under ৳1,500</option>
              <option value={2500}>Under ৳2,500</option>
              <option value={4000}>Under ৳4,000</option>
              <option value={6000}>Under ৳6,000</option>
              <option value={10000}>Under ৳10,000</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-500" />
          </div>

          {/* Sort */}
          <div className="relative">
            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e: any) => setSortBy(e.target.value)}
              className="h-9 pl-3 pr-8 bg-white border border-neutral-200 hover:border-neutral-400 rounded-md text-xs font-medium text-neutral-800 cursor-pointer appearance-none focus:outline-none focus:border-black transition-colors"
            >
              <option value="default">Sort: Default</option>
              <option value="newest">Sort: Newest</option>
              <option value="popular">Sort: Best Selling</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-500" />
          </div>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              aria-label="Reset filters"
              title="Reset filters"
              className="h-9 px-2.5 border border-neutral-200 hover:border-black rounded-md text-xs text-neutral-600 hover:text-black flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Right: Mobile Single Filter Icon Button & Compact Popover */}
        <div ref={mobileFilterRef} className="md:hidden relative shrink-0">
          <button
            type="button"
            onClick={() => setMobileFilterOpen((prev) => !prev)}
            aria-label="Open filters"
            aria-expanded={mobileFilterOpen}
            className={`relative w-9 h-9 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
              mobileFilterOpen || activeFilterCount > 0
                ? 'border-black bg-black text-white'
                : 'border-neutral-200 bg-white text-neutral-800 hover:border-neutral-400'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                {activeFilterCount}
              </span>
            )}
          </button>

          <AnimatePresence>
            {mobileFilterOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="absolute right-0 top-full mt-2 w-64 bg-white border border-neutral-200 rounded-xl shadow-xl p-3.5 z-40 space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-900">
                    Filter & Sort
                  </span>
                  <div className="flex items-center gap-2">
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="text-[11px] font-semibold text-red-600 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMobileFilterOpen(false)}
                      aria-label="Close filters"
                      className="p-0.5 text-neutral-500 hover:text-black cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Mobile Size */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Size
                  </label>
                  <div className="relative">
                    <select
                      value={selectedSize}
                      onChange={(e) => setSelectedSize(e.target.value)}
                      className="w-full h-9 pl-3 pr-8 bg-neutral-50 border border-neutral-200 rounded-md text-xs font-medium text-neutral-800 cursor-pointer appearance-none focus:outline-none focus:border-black"
                    >
                      <option value="">All Sizes</option>
                      {availableSizes.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-500" />
                  </div>
                </div>

                {/* Mobile Price */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Price
                  </label>
                  <div className="relative">
                    <select
                      value={priceMax}
                      onChange={(e) => setPriceMax(Number(e.target.value))}
                      className="w-full h-9 pl-3 pr-8 bg-neutral-50 border border-neutral-200 rounded-md text-xs font-medium text-neutral-800 cursor-pointer appearance-none focus:outline-none focus:border-black"
                    >
                      <option value={15000}>Any Price</option>
                      <option value={1500}>Under ৳1,500</option>
                      <option value={2500}>Under ৳2,500</option>
                      <option value={4000}>Under ৳4,000</option>
                      <option value={6000}>Under ৳6,000</option>
                      <option value={10000}>Under ৳10,000</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-500" />
                  </div>
                </div>

                {/* Mobile Sort */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Sort
                  </label>
                  <div className="relative">
                    <select
                      value={sortBy}
                      onChange={(e: any) => setSortBy(e.target.value)}
                      className="w-full h-9 pl-3 pr-8 bg-neutral-50 border border-neutral-200 rounded-md text-xs font-medium text-neutral-800 cursor-pointer appearance-none focus:outline-none focus:border-black"
                    >
                      <option value="default">Default</option>
                      <option value="newest">Newest</option>
                      <option value="popular">Best Selling</option>
                      <option value="price-asc">Price: Low to High</option>
                      <option value="price-desc">Price: High to Low</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-500" />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Promotional Bar */}
      <div className="bg-black text-white text-xs sm:text-sm font-medium py-2.5 sm:py-3 px-4 rounded-xl text-center mb-5 sm:mb-6 tracking-wide">
        <span>
          {hasOnlineDiscount
            ? `Save ${siteSettings.paymentSettings?.onlineDiscountType === 'percentage' ? `${siteSettings.paymentSettings?.onlineDiscountValue}%` : `৳${siteSettings.paymentSettings?.onlineDiscountValue}`} On Entire Order With Digital Payment`
            : 'Digital Prepayment (bKash, Nagad, Rocket) & Cash on Delivery Available Across Bangladesh'}
        </span>
      </div>

      {/* Search Active Chip (only if user searched from header) */}
      {searchQuery && (
        <div className="flex items-center gap-2 mb-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-neutral-100 text-neutral-800 text-xs rounded-full">
            Search: &ldquo;{searchQuery}&rdquo;
            <X className="w-3.5 h-3.5 cursor-pointer hover:text-black" onClick={() => setSearchQuery('')} />
          </span>
        </div>
      )}

      {/* Product Catalog Grid */}
      <div>
        <ProductGrid
          products={filteredProducts}
          loading={loading}
          onNavigate={onNavigate}
        />
      </div>
    </div>
  );
};
