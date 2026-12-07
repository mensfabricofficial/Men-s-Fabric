import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ShoppingBag, 
  Heart, 
  User as UserIcon, 
  Search, 
  Menu, 
  X, 
  ShieldCheck,
  Package,
  LogOut,
  ArrowRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { useAuth } from '../../context/AuthContext';
import { Category, Product } from '../../types';
import { productService, getProductUrlSlug } from '../../services/productService';
import { settingsService, defaultSettings } from '../../services/settingsService';

import { BrandLogo } from '../common/BrandLogo';
import { FloatingInput } from '../common/FloatingInput';
import { PWAInstallButton } from '../common/PWAInstallButton';

interface HeaderProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
}

export const Header: React.FC<HeaderProps> = ({ currentRoute, onNavigate }) => {
  const { totalItems, isCartDrawerOpen, setIsCartDrawerOpen } = useCart();
  const { wishlistIds } = useWishlist();
  const { currentUser, isAdmin, logOut } = useAuth();

  const headerRef = useRef<HTMLElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [products, setProducts] = useState<Product[]>(() => productService.getInstantActiveProducts() || []);
  const [categories, setCategories] = useState<Category[]>(() => (productService.getInstantCategories() || []).filter((c) => c.active));
  const initialSettings = settingsService.getInstantSettings() || defaultSettings;
  const [announcement, setAnnouncement] = useState(() => initialSettings.announcementText || 'Welcome to Selvee — Save 5% on online payment!');
  const [announcementActive, setAnnouncementActive] = useState(() => initialSettings.announcementActive !== false);

  useEffect(() => {
    const unsubProducts = productService.subscribeToActiveProducts((list) => {
      setProducts(list);
    });
    const unsubCategories = productService.subscribeToCategories((cats) => {
      setCategories(cats.filter((c) => c.active));
    });
    const unsubSettings = settingsService.subscribeToSettings((s) => {
      if (s.announcementText) setAnnouncement(s.announcementText);
      setAnnouncementActive(s.announcementActive !== false);
    });
    return () => {
      unsubProducts();
      unsubCategories();
      unsubSettings();
    };
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchOpen(false);
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [searchOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const trimmedQuery = searchQuery.trim();

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => {
      if (c.id) map.set(c.id, c.name);
      if (c.slug) map.set(c.slug, c.name);
    });
    return map;
  }, [categories]);

  const searchResults = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    if (!q) return [];

    const scored: Array<{ product: Product; rank: number }> = [];
    for (const p of products) {
      const nameLower = (p.name || '').toLowerCase();
      const skuLower = (p.sku || '').toLowerCase();
      const catLabel = categoryNameMap.get(p.category) || p.category || '';
      const catLower = catLabel.toLowerCase();
      const fabricLower = (p.fabric || '').toLowerCase();
      const descLower = (p.description || '').toLowerCase();
      const variantMatch = Array.isArray(p.variants)
        ? p.variants.some((v) => (v.sku || '').toLowerCase().includes(q))
        : false;

      let rank = -1;
      if (skuLower === q || nameLower.startsWith(q)) {
        rank = 0;
      } else if (nameLower.includes(q) || skuLower.includes(q) || variantMatch) {
        rank = 1;
      } else if (catLower.includes(q) || fabricLower.includes(q)) {
        rank = 2;
      } else if (descLower.includes(q)) {
        rank = 3;
      }

      if (rank >= 0) {
        scored.push({ product: p, rank });
      }
    }

    scored.sort((a, b) => a.rank - b.rank);
    return scored.map((item) => item.product);
  }, [products, categoryNameMap, trimmedQuery]);

  const handleSelectSearchProduct = (product: Product) => {
    onNavigate(`/product/${getProductUrlSlug(product)}`);
    setSearchOpen(false);
    setMobileMenuOpen(false);
    setSearchQuery('');
  };

  const handleViewAllSearchResults = () => {
    if (!trimmedQuery) return;
    onNavigate(`/shop?search=${encodeURIComponent(trimmedQuery)}`);
    setSearchOpen(false);
    setMobileMenuOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedQuery) return;
    if (searchResults.length === 1) {
      handleSelectSearchProduct(searchResults[0]);
      return;
    }
    handleViewAllSearchResults();
  };

  const navLinks = [
    { label: 'Home', href: '/' },
    { label: 'All Products', href: '/shop' },
    { label: 'New Arrivals', href: '/shop?filter=new' },
    { label: 'Best Selling', href: '/shop?filter=best' },
    { label: 'Track Order', href: '/track-order' },
    { label: 'About', href: '/about' },
  ];

  const desktopNavLinks = navLinks.filter((link) => link.label !== 'Best Selling');

  return (
    <>
      <header ref={headerRef} className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-neutral-200 shadow-xs">
        {/* Announcement Bar */}
        {announcementActive && (
          <div className="bg-black text-white text-[11px] sm:text-xs font-medium py-2 px-4 text-center tracking-wide flex items-center justify-center gap-2">
            <span>{announcement}</span>
          </div>
        )}

        {/* Main Header Container */}
        <div className="max-w-[1660px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 sm:h-20 gap-4">
            
            {/* Mobile Menu Button */}
            <div className="flex items-center lg:hidden">
              <button
                type="button"
                onClick={() => {
                  setIsCartDrawerOpen(false);
                  setMobileMenuOpen(true);
                }}
                aria-label="Open menu"
                aria-expanded={mobileMenuOpen}
                className="p-2 -ml-2 text-neutral-800 hover:text-black rounded-lg active:bg-neutral-100 cursor-pointer"
              >
                <Menu className="w-6 h-6" />
              </button>
            </div>

            {/* Official Brand Logo */}
            <div 
              onClick={() => {
                setIsCartDrawerOpen(false);
                onNavigate('/');
              }}
              className="flex items-center cursor-pointer select-none py-1 shrink-0"
            >
              <BrandLogo variant="dark" size="md" />
            </div>

            {/* Desktop Navigation */}
            <nav className="hidden lg:flex items-center space-x-7">
              {desktopNavLinks.map((link) => {
                const isActive = currentRoute === link.href;
                return (
                  <button
                    key={link.label}
                    onClick={() => onNavigate(link.href)}
                    className={`relative py-1 text-xs uppercase tracking-wider font-semibold transition-colors cursor-pointer ${
                      isActive ? 'text-black font-bold' : 'text-neutral-600 hover:text-black'
                    }`}
                  >
                    {link.label}
                    {isActive && (
                      <motion.span
                        layoutId="header-nav-underline"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute left-0 right-0 -bottom-0.5 h-[2px] bg-black rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Header Action Icons */}
            <div className="flex items-center space-x-2 sm:space-x-3">
              {/* Search Toggle */}
              <button
                onClick={() => {
                  setIsCartDrawerOpen(false);
                  setSearchOpen(!searchOpen);
                }}
                aria-label="Search"
                className="p-2 text-neutral-700 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                <Search className="w-5 h-5" />
              </button>

              {/* Wishlist (Desktop header only) */}
              <motion.button
                whileTap={{ scale: 0.92 }}
                onClick={() => onNavigate('/wishlist')}
                aria-label="Wishlist"
                className="hidden lg:inline-flex relative p-2 text-neutral-700 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                <Heart className="w-5 h-5" />
                {wishlistIds.length > 0 && (
                  <motion.span
                    key={wishlistIds.length}
                    initial={{ scale: 0.6 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                    className="absolute top-1 right-1 w-4 h-4 bg-black text-white text-[10px] font-bold rounded-full flex items-center justify-center"
                  >
                    {wishlistIds.length}
                  </motion.span>
                )}
              </motion.button>

              {/* Account / Admin Portal (Desktop header only) */}
              {currentUser ? (
                <div className="hidden lg:block relative group">
                  <button
                    onClick={() => onNavigate('/account')}
                    className="flex items-center gap-1 p-2 text-neutral-700 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
                    aria-label="My Account"
                  >
                    <UserIcon className="w-5 h-5" />
                  </button>
                  <div className="absolute right-0 top-full hidden group-hover:block w-48 bg-white border border-neutral-200 rounded-lg shadow-xl py-2 z-50">
                    <div className="px-4 py-2 border-b border-neutral-100">
                      <p className="text-xs font-semibold text-neutral-900 truncate">{currentUser.displayName || 'Customer'}</p>
                      <p className="text-[11px] text-neutral-500 truncate">{currentUser.email}</p>
                    </div>
                    <button
                      onClick={() => onNavigate('/account')}
                      className="w-full text-left px-4 py-2 text-xs text-neutral-700 hover:bg-neutral-50 cursor-pointer flex items-center gap-2"
                    >
                      <Package className="w-3.5 h-3.5" /> My Orders
                    </button>
                    {isAdmin && (
                      <button
                        onClick={() => onNavigate('/admin')}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-black bg-neutral-100 hover:bg-neutral-200 cursor-pointer flex items-center gap-2"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" /> Admin Dashboard
                      </button>
                    )}
                    <button
                      onClick={() => logOut()}
                      className="w-full text-left px-4 py-2 text-xs text-red-600 hover:bg-red-50 cursor-pointer flex items-center gap-2 border-t border-neutral-100"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Logout
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => onNavigate('/account')}
                  aria-label="Account Login"
                  className="hidden lg:inline-flex p-2 text-neutral-700 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
                >
                  <UserIcon className="w-5 h-5" />
                </button>
              )}

              {/* Cart Trigger */}
              <motion.button
                whileTap={{ scale: 0.92 }}
                onClick={() => setIsCartDrawerOpen(!isCartDrawerOpen)}
                aria-label="Cart"
                className="relative p-2 text-neutral-700 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-5 h-5" />
                {totalItems > 0 && (
                  <motion.span
                    key={totalItems}
                    initial={{ scale: 0.6 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                    className="absolute top-1 right-1 w-4 h-4 bg-black text-white text-[10px] font-bold rounded-full flex items-center justify-center"
                  >
                    {totalItems}
                  </motion.span>
                )}
              </motion.button>
            </div>
          </div>
        </div>

        {/* Expandable Instant Search Bar */}
        <AnimatePresence initial={false}>
          {searchOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden bg-neutral-50 border-t border-neutral-200 shadow-lg"
            >
              <div className="p-3.5 sm:p-4 max-w-3xl mx-auto">
                <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                  <div className="flex-1">
                    <FloatingInput
                      compact
                      label="Type product name, fabric, or SKU..."
                      labelBgClass="bg-[linear-gradient(to_bottom,#fafafa_50%,#ffffff_50%)]"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      autoFocus
                      leftIcon={<Search className="w-4 h-4" />}
                      rightElement={
                        searchQuery ? (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Clear search"
                            className="p-1 text-neutral-400 hover:text-black rounded-full transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        ) : undefined
                      }
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    aria-label="Close search"
                    className="h-10 w-10 flex items-center justify-center text-neutral-500 hover:text-black hover:bg-neutral-200/60 rounded-[6px] transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </form>

                {/* Instant Live Results */}
                {trimmedQuery.length > 0 && (
                  <div className="mt-3 bg-white border border-neutral-200 rounded-xl shadow-sm overflow-hidden">
                    {searchResults.length > 0 ? (
                      <>
                        <div className="px-3.5 py-2 border-b border-neutral-100 flex items-center justify-between gap-2 bg-neutral-50/70">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 lining-nums tabular-nums">
                            {searchResults.length} {searchResults.length === 1 ? 'Product' : 'Products'} Found
                          </span>
                          <button
                            type="button"
                            onClick={handleViewAllSearchResults}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-black hover:underline cursor-pointer"
                          >
                            <span>View All</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="max-h-[55vh] overflow-y-auto divide-y divide-neutral-100">
                          {searchResults.slice(0, 8).map((product) => {
                            const regularPrice = Math.max(0, Number(product.price) || 0);
                            const saleVal = typeof product.salePrice === 'number' && product.salePrice > 0 ? product.salePrice : 0;
                            const isSale = saleVal > 0 && saleVal < regularPrice;
                            const currentPrice = isSale ? saleVal : regularPrice;
                            const discountPercent = isSale && regularPrice > 0 ? Math.round(((regularPrice - saleVal) / regularPrice) * 100) : 0;
                            const thumb =
                              (typeof product.thumbnail === 'string' && product.thumbnail.trim()) ||
                              (Array.isArray(product.images) ? product.images.find((u) => typeof u === 'string' && u.trim())?.trim() : '') ||
                              '';
                            const displaySku = product.sku || product.variants?.[0]?.sku || '';
                            const isOutOfStock = (Number(product.totalStock) || 0) <= 0;
                            const categoryLabel =
                              categoryNameMap.get(product.category) ||
                              (!/^cat-/i.test(product.category || '') ? product.category : '');

                            return (
                              <button
                                key={product.id}
                                type="button"
                                onClick={() => handleSelectSearchProduct(product)}
                                className="w-full text-left px-3.5 py-2.5 hover:bg-neutral-50 active:bg-neutral-100 transition-colors flex items-center gap-3 cursor-pointer group"
                              >
                                <div className="w-11 h-14 rounded-lg overflow-hidden bg-neutral-100 shrink-0 border border-neutral-200/70">
                                  {thumb ? (
                                    <img
                                      src={thumb}
                                      alt={product.name}
                                      loading="lazy"
                                      className="w-full h-full object-cover object-[50%_20%] group-hover:scale-105 transition-transform duration-300"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-neutral-400">
                                      <Package className="w-4 h-4" />
                                    </div>
                                  )}
                                </div>

                                <div className="flex-1 min-w-0">
                                  <p className="font-heading text-xs sm:text-sm font-bold uppercase tracking-[-0.01em] text-neutral-900 truncate">
                                    {product.name}
                                  </p>
                                  <div className="flex items-center gap-2 mt-0.5 text-[11px] text-neutral-500 truncate">
                                    {categoryLabel && <span>{categoryLabel}</span>}
                                    {displaySku && (
                                      <>
                                        {categoryLabel && <span aria-hidden="true">·</span>}
                                        <span className="lining-nums tabular-nums">{displaySku}</span>
                                      </>
                                    )}
                                    {isOutOfStock && (
                                      <span className="px-1.5 py-0.5 bg-neutral-900 text-white text-[9px] font-bold uppercase rounded-sm tracking-wider">
                                        Sold Out
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="text-right shrink-0 lining-nums tabular-nums">
                                  <p className="text-xs sm:text-sm font-bold text-neutral-950 whitespace-nowrap">
                                    BDT {currentPrice.toLocaleString('en-BD')}
                                  </p>
                                  {isSale && (
                                    <p className="text-[10px] sm:text-[11px] whitespace-nowrap">
                                      <span className="text-neutral-400 line-through mr-1">
                                        BDT {regularPrice.toLocaleString('en-BD')}
                                      </span>
                                      <span className="text-red-600 font-bold">-{discountPercent}%</span>
                                    </p>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <div className="px-4 py-6 text-center">
                        <p className="text-xs sm:text-sm font-medium text-neutral-600">
                          No products found for <span className="font-semibold text-neutral-900">"{trimmedQuery}"</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            onNavigate('/shop');
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className="mt-2.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-black text-white text-[11px] font-semibold uppercase tracking-wider rounded-[6px] hover:bg-neutral-800 transition-colors cursor-pointer"
                        >
                          <span>Browse All Products</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Mobile Drawer Navigation — Rendered outside sticky backdrop-blurred <header> so fixed viewport positioning is never clipped */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Mobile navigation menu">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />

            {/* Drawer content */}
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="fixed inset-y-0 left-0 w-[85%] max-w-xs h-dvh bg-white shadow-2xl flex flex-col z-50"
            >
            {/* Drawer header with logo */}
            <div className="px-4 py-3.5 border-b border-neutral-800 flex items-center justify-between bg-black shrink-0">
              <BrandLogo variant="light" imgClassName="h-7 w-auto" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile Instant Search */}
            <form onSubmit={handleSearchSubmit} className="p-4 border-b border-neutral-100 shrink-0 bg-white">
              <FloatingInput
                compact
                label="Search products by name or SKU"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                leftIcon={<Search className="w-4 h-4" />}
                rightElement={
                  searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="p-1 text-neutral-400 hover:text-black rounded-full transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : undefined
                }
              />
            </form>

            {/* Scrollable Body: Live Search Results when typing, otherwise Navigation Links */}
            <div className="flex-1 overflow-y-auto py-3 px-4 space-y-1">
              {trimmedQuery.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between py-1">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400 lining-nums tabular-nums">
                      {searchResults.length} {searchResults.length === 1 ? 'Result' : 'Results'}
                    </span>
                    {searchResults.length > 0 && (
                      <button
                        type="button"
                        onClick={handleViewAllSearchResults}
                        className="text-[11px] font-semibold uppercase tracking-wider text-black hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <span>View All</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {searchResults.length > 0 ? (
                    <div className="divide-y divide-neutral-100">
                      {searchResults.slice(0, 10).map((product) => {
                        const regularPrice = Math.max(0, Number(product.price) || 0);
                        const saleVal = typeof product.salePrice === 'number' && product.salePrice > 0 ? product.salePrice : 0;
                        const isSale = saleVal > 0 && saleVal < regularPrice;
                        const currentPrice = isSale ? saleVal : regularPrice;
                        const thumb =
                          (typeof product.thumbnail === 'string' && product.thumbnail.trim()) ||
                          (Array.isArray(product.images) ? product.images.find((u) => typeof u === 'string' && u.trim())?.trim() : '') ||
                          '';
                        const displaySku = product.sku || product.variants?.[0]?.sku || '';

                        return (
                          <button
                            key={product.id}
                            type="button"
                            onClick={() => handleSelectSearchProduct(product)}
                            className="w-full text-left py-2.5 flex items-center gap-3 active:bg-neutral-50 transition-colors cursor-pointer"
                          >
                            <div className="w-10 h-12 rounded-md overflow-hidden bg-neutral-100 shrink-0 border border-neutral-200/70">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={product.name}
                                  loading="lazy"
                                  className="w-full h-full object-cover object-[50%_20%]"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-neutral-400">
                                  <Package className="w-3.5 h-3.5" />
                                </div>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-heading text-xs font-bold uppercase tracking-[-0.01em] text-neutral-900 truncate">
                                {product.name}
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] lining-nums tabular-nums">
                                <span className="font-bold text-neutral-950">
                                  BDT {currentPrice.toLocaleString('en-BD')}
                                </span>
                                {displaySku && (
                                  <span className="text-neutral-400 truncate">· {displaySku}</span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="py-8 text-center">
                      <p className="text-xs font-medium text-neutral-500">
                        No products found for "{trimmedQuery}"
                      </p>
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="mt-3 px-3.5 py-1.5 border border-neutral-300 rounded-[6px] text-[11px] font-semibold uppercase tracking-wider text-neutral-800 hover:border-black cursor-pointer"
                      >
                        Clear Search
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {navLinks.map((link) => (
                    <button
                      key={link.label}
                      type="button"
                      onClick={() => {
                        onNavigate(link.href);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full text-left py-3 text-xs font-semibold uppercase tracking-wider border-b border-neutral-100 transition-colors cursor-pointer flex items-center justify-between ${
                        currentRoute === link.href ? 'text-black font-bold' : 'text-neutral-700 hover:text-black'
                      }`}
                    >
                      <span>{link.label}</span>
                    </button>
                  ))}

                  {/* Wishlist Shortcut on Mobile */}
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('/wishlist');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left py-3 text-xs font-semibold uppercase tracking-wider text-neutral-700 hover:text-black border-b border-neutral-100 transition-colors cursor-pointer flex items-center justify-between"
                  >
                    <span>Wishlist</span>
                    {wishlistIds.length > 0 && (
                      <span className="px-2 py-0.5 bg-black text-white text-[10px] font-bold rounded-full tabular-nums">
                        {wishlistIds.length}
                      </span>
                    )}
                  </button>

                  {/* Mobile Categories Section */}
                  {categories.length > 0 && (
                    <div className="pt-4 pb-2">
                      <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-2.5">Categories</p>
                      <div className="pl-3 space-y-1 border-l-2 border-neutral-200">
                        {categories.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              onNavigate(`/category/${c.slug || c.id}`);
                              setMobileMenuOpen(false);
                            }}
                            className="w-full text-left py-2 text-xs font-medium text-neutral-600 hover:text-black cursor-pointer"
                          >
                            {c.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Mobile Footer in drawer */}
            <div className="p-4 border-t border-neutral-200 bg-neutral-50 space-y-2 shrink-0">
              <PWAInstallButton />
              {currentUser ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('/account');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left p-2.5 bg-white border border-neutral-200 rounded-lg flex items-center justify-between hover:border-neutral-400 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="text-xs font-semibold text-neutral-900 truncate">{currentUser.displayName || 'Customer'}</p>
                      <p className="text-neutral-500 text-[11px] truncate">{currentUser.email}</p>
                    </div>
                    <Package className="w-4 h-4 text-neutral-500 shrink-0" />
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('/admin');
                        setMobileMenuOpen(false);
                      }}
                      className="w-full py-2.5 bg-black text-white text-xs font-semibold uppercase tracking-wider rounded-lg text-center flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Admin Dashboard</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      logOut();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full py-2 text-xs text-red-600 font-semibold text-center rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('/account');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2.5 bg-black text-white text-xs font-semibold uppercase tracking-wider rounded-lg text-center block cursor-pointer"
                >
                  Customer Login / Register
                </button>
              )}
            </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
