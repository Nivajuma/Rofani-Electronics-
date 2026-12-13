import React, { useState, useEffect, useRef } from 'react';
import {
  Product,
  OfferDeal,
  OnlineOrder,
  StoreLocation,
  CartItem,
  StoreSubscriptionProfile,
} from '../../types';
import {
  ShoppingBag,
  Tag,
  Search,
  Plus,
  Minus,
  Trash2,
  MapPin,
  Phone,
  User,
  CreditCard,
  Truck,
  Store,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Gift,
  Share2,
  ExternalLink,
  ShieldCheck,
  Zap,
  ShoppingBasket,
  MessageSquare,
  X,
  Check,
  AlertCircle,
  Building2,
} from 'lucide-react';
import { safeGetJSON, safeSetJSON } from '../../utils/safeStorage';
import { useCurrency } from '../../utils/currency';

interface OnlineStorefrontViewProps {
  products: Product[];
  offers: OfferDeal[];
  stores: StoreLocation[];
  onPlaceOrder: (order: Omit<OnlineOrder, 'id' | 'createdAt' | 'orderNumber'>) => void;
  activeStore: StoreLocation;
  storeProfile?: StoreSubscriptionProfile | null;
  activeCloudStoreId?: string;
}

export const OnlineStorefrontView: React.FC<OnlineStorefrontViewProps> = ({
  products,
  offers,
  stores,
  onPlaceOrder,
  activeStore,
  storeProfile,
  activeCloudStoreId,
}) => {
  const { formatMoney } = useCurrency();

  const storeScope =
    (activeCloudStoreId || storeProfile?.id || activeStore?.id || 'default').trim() || 'default';
  const isDefaultScope =
    storeScope === 'default' ||
    storeScope === 'store-main' ||
    storeScope === 'rofani-pos' ||
    storeScope === activeStore?.id;
  const scopedOnlineKey = (base: string) => (isDefaultScope ? base : `${base}_${storeScope}`);

  const onlineCfg = storeProfile?.onlineStoreSettings;
  const locPin = storeProfile?.locationPin;
  const isStorefrontEnabled = onlineCfg ? onlineCfg.enabled !== false : true;
  const storefrontTitle = (
    onlineCfg?.storefrontName ||
    storeProfile?.storeName ||
    activeStore?.name ||
    'Online Store'
  ).trim();
  const storefrontTagline = (
    onlineCfg?.tagline ||
    'Shop online with instant discounts, special promo codes, and fast M-Pesa delivery or store pickup.'
  ).trim();
  const allowDelivery = onlineCfg ? onlineCfg.enableDelivery !== false : true;
  const allowPickup = onlineCfg ? onlineCfg.enableStorePickup !== false : true;
  const configuredDeliveryFee =
    typeof onlineCfg?.deliveryFee === 'number' && onlineCfg.deliveryFee >= 0
      ? onlineCfg.deliveryFee
      : 300;
  const configuredFreeThreshold =
    typeof onlineCfg?.freeDeliveryThreshold === 'number' && onlineCfg.freeDeliveryThreshold >= 0
      ? onlineCfg.freeDeliveryThreshold
      : 3000;
  const acceptMpesa = onlineCfg ? onlineCfg.acceptMpesa !== false : true;
  const acceptCard = onlineCfg ? onlineCfg.acceptCard !== false : true;
  const acceptCash = onlineCfg ? onlineCfg.acceptCashOnDelivery !== false : true;
  const rawWaPhone = (
    onlineCfg?.whatsappPhone ||
    activeStore?.whatsappPhone ||
    storeProfile?.phone ||
    activeStore?.phone ||
    '+254700111222'
  ).trim();
  const mapsUrl =
    locPin?.googleMapsUrl ||
    activeStore?.googleMapsUrl ||
    (typeof locPin?.latitude === 'number' && typeof locPin?.longitude === 'number'
      ? `https://www.google.com/maps?q=${locPin.latitude},${locPin.longitude}`
      : '');
  const displayAddress = [
    locPin?.address || activeStore?.address,
    locPin?.city || activeStore?.city,
    locPin?.country || activeStore?.country,
  ]
    .filter(Boolean)
    .join(', ');

  // Shopping Cart state
  const [cart, setCart] = useState<CartItem[]>(() =>
    safeGetJSON<CartItem[]>(scopedOnlineKey('retail_pos_online_cart'), [], (val) => Array.isArray(val))
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_cart'), cart);
  }, [cart, storeScope]);

  const [searchQuery, setSearchQuery] = useState(() =>
    safeGetJSON<string>(scopedOnlineKey('retail_pos_online_search'), '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_search'), searchQuery);
  }, [searchQuery, storeScope]);

  const [selectedCategory, setSelectedCategory] = useState<string>(() =>
    safeGetJSON<string>(scopedOnlineKey('retail_pos_online_category'), 'All', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_category'), selectedCategory);
  }, [selectedCategory, storeScope]);

  // Checkout modal & Promo state
  const [showCheckoutModal, setShowCheckoutModal] = useState<boolean>(() =>
    safeGetJSON<boolean>(scopedOnlineKey('retail_pos_online_show_checkout'), false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_show_checkout'), showCheckoutModal);
  }, [showCheckoutModal, storeScope]);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedOffer, setAppliedOffer] = useState<OfferDeal | null>(null);
  const [promoError, setPromoError] = useState('');
  const [linkCopiedToast, setLinkCopiedToast] = useState(false);

  // Checkout Form fields
  const [customerName, setCustomerName] = useState(() =>
    safeGetJSON<string>(scopedOnlineKey('retail_pos_online_cust_name'), '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_cust_name'), customerName);
  }, [customerName, storeScope]);

  const [customerPhone, setCustomerPhone] = useState(() =>
    safeGetJSON<string>(scopedOnlineKey('retail_pos_online_cust_phone'), '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_cust_phone'), customerPhone);
  }, [customerPhone, storeScope]);

  const [customerEmail, setCustomerEmail] = useState(() =>
    safeGetJSON<string>(scopedOnlineKey('retail_pos_online_cust_email'), '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_cust_email'), customerEmail);
  }, [customerEmail, storeScope]);

  const [deliveryType, setDeliveryType] = useState<'Delivery' | 'Store Pickup'>(() =>
    safeGetJSON<'Delivery' | 'Store Pickup'>(
      scopedOnlineKey('retail_pos_online_delivery_type'),
      allowDelivery ? 'Delivery' : 'Store Pickup',
      (val) => val === 'Delivery' || val === 'Store Pickup'
    )
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_delivery_type'), deliveryType);
  }, [deliveryType, storeScope]);

  const [pickupStoreId, setPickupStoreId] = useState<string>(() =>
    safeGetJSON<string>(scopedOnlineKey('retail_pos_online_pickup_store'), activeStore.id, (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_pickup_store'), pickupStoreId);
  }, [pickupStoreId, storeScope]);

  const [deliveryAddress, setDeliveryAddress] = useState(() =>
    safeGetJSON<string>(scopedOnlineKey('retail_pos_online_delivery_addr'), '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_delivery_addr'), deliveryAddress);
  }, [deliveryAddress, storeScope]);

  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'card' | 'cash_on_delivery'>(() =>
    safeGetJSON<'mpesa' | 'card' | 'cash_on_delivery'>(
      scopedOnlineKey('retail_pos_online_payment_method'),
      'mpesa',
      (val) => ['mpesa', 'card', 'cash_on_delivery'].includes(val)
    )
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_payment_method'), paymentMethod);
  }, [paymentMethod, storeScope]);

  const [orderNotes, setOrderNotes] = useState<string>(() =>
    safeGetJSON<string>(scopedOnlineKey('retail_pos_online_notes'), '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON(scopedOnlineKey('retail_pos_online_notes'), orderNotes);
  }, [orderNotes, storeScope]);

  // Re-hydrate online storefront state when storeScope switches between tenants or branches
  const prevScopeRef = useRef(storeScope);
  useEffect(() => {
    if (prevScopeRef.current === storeScope) return;
    prevScopeRef.current = storeScope;
    setCart(safeGetJSON<CartItem[]>(scopedOnlineKey('retail_pos_online_cart'), [], (val) => Array.isArray(val)));
    setSearchQuery(safeGetJSON<string>(scopedOnlineKey('retail_pos_online_search'), '', (val) => typeof val === 'string'));
    setSelectedCategory(safeGetJSON<string>(scopedOnlineKey('retail_pos_online_category'), 'All', (val) => typeof val === 'string'));
    setShowCheckoutModal(safeGetJSON<boolean>(scopedOnlineKey('retail_pos_online_show_checkout'), false, (val) => typeof val === 'boolean'));
    setCustomerName(safeGetJSON<string>(scopedOnlineKey('retail_pos_online_cust_name'), '', (val) => typeof val === 'string'));
    setCustomerPhone(safeGetJSON<string>(scopedOnlineKey('retail_pos_online_cust_phone'), '', (val) => typeof val === 'string'));
    setCustomerEmail(safeGetJSON<string>(scopedOnlineKey('retail_pos_online_cust_email'), '', (val) => typeof val === 'string'));
    setDeliveryType(
      safeGetJSON<'Delivery' | 'Store Pickup'>(
        scopedOnlineKey('retail_pos_online_delivery_type'),
        allowDelivery ? 'Delivery' : 'Store Pickup',
        (val) => val === 'Delivery' || val === 'Store Pickup'
      )
    );
    setPickupStoreId(safeGetJSON<string>(scopedOnlineKey('retail_pos_online_pickup_store'), activeStore.id, (val) => typeof val === 'string'));
    setDeliveryAddress(safeGetJSON<string>(scopedOnlineKey('retail_pos_online_delivery_addr'), '', (val) => typeof val === 'string'));
    setPaymentMethod(
      safeGetJSON<'mpesa' | 'card' | 'cash_on_delivery'>(
        scopedOnlineKey('retail_pos_online_payment_method'),
        'mpesa',
        (val) => ['mpesa', 'card', 'cash_on_delivery'].includes(val)
      )
    );
    setOrderNotes(safeGetJSON<string>(scopedOnlineKey('retail_pos_online_notes'), '', (val) => typeof val === 'string'));
    setAppliedOffer(null);
    setPromoError('');
  }, [storeScope, activeStore.id, allowDelivery]);

  // Keep delivery type and payment method valid against owner's Online Store toggles
  useEffect(() => {
    if (deliveryType === 'Store Pickup' && !allowPickup && allowDelivery) {
      setDeliveryType('Delivery');
    } else if (deliveryType === 'Delivery' && !allowDelivery && allowPickup) {
      setDeliveryType('Store Pickup');
    }
  }, [deliveryType, allowDelivery, allowPickup]);

  useEffect(() => {
    if (paymentMethod === 'mpesa' && !acceptMpesa) {
      if (acceptCard) setPaymentMethod('card');
      else if (acceptCash) setPaymentMethod('cash_on_delivery');
    } else if (paymentMethod === 'card' && !acceptCard) {
      if (acceptMpesa) setPaymentMethod('mpesa');
      else if (acceptCash) setPaymentMethod('cash_on_delivery');
    } else if (paymentMethod === 'cash_on_delivery' && !acceptCash) {
      if (acceptMpesa) setPaymentMethod('mpesa');
      else if (acceptCard) setPaymentMethod('card');
    }
  }, [paymentMethod, acceptMpesa, acceptCard, acceptCash]);

  // Order Placement Success state
  const [createdOrder, setCreatedOrder] = useState<OnlineOrder | null>(null);

  // Categories
  const categories = ['All', ...Array.from(new Set(products.map((p) => p.category)))];

  // Filter products
  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  // Cart operations
  const handleAddToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1, total: (item.quantity + 1) * item.unitPrice }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          unitPrice: product.sellingPrice,
          discount: 0,
          total: product.sellingPrice
        }
      ];
    });
  };

  const handleUpdateQuantity = (productId: string, newQty: number) => {
    if (newQty <= 0) {
      setCart((prev) => prev.filter((item) => item.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? { ...item, quantity: newQty, total: newQty * item.unitPrice }
          : item
      )
    );
  };

  // Subtotal & Calculations
  const subtotal = cart.reduce((sum, item) => sum + item.total, 0);

  // Calculate promo discount
  let discountAmount = 0;
  if (appliedOffer) {
    if (appliedOffer.discountType === 'percentage') {
      discountAmount = Math.round(subtotal * (appliedOffer.discountValue / 100));
    } else if (appliedOffer.discountType === 'fixed') {
      discountAmount = Math.min(subtotal, appliedOffer.discountValue);
    } else if (appliedOffer.discountType === 'bogo') {
      discountAmount = Math.round(subtotal * 0.15); // Buy 1 Get 1 estimated incentive
    }
  }

  const deliveryFee =
    deliveryType === 'Delivery' && allowDelivery
      ? configuredFreeThreshold > 0 && subtotal >= configuredFreeThreshold
        ? 0
        : configuredDeliveryFee
      : 0;
  const grandTotal = Math.max(0, subtotal - discountAmount + deliveryFee);

  // Apply promo code handle
  const handleApplyPromo = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setPromoError('');

    const found = offers.find(
      (o) => o.code.toUpperCase() === promoCodeInput.trim().toUpperCase() && o.active
    );

    if (!found) {
      setPromoError('Invalid or expired promotional code.');
      return;
    }

    if (found.minOrderAmount && subtotal < found.minOrderAmount) {
      setPromoError(`Requires a minimum order of ${formatMoney(found.minOrderAmount)}`);
      return;
    }

    setAppliedOffer(found);
    setPromoError('');
  };

  const handleApplyOfferDirect = (offer: OfferDeal) => {
    setPromoCodeInput(offer.code);
    if (subtotal < (offer.minOrderAmount || 0)) {
      setPromoError(`Add more items to reach min order ${formatMoney(offer.minOrderAmount || 0)}`);
      setAppliedOffer(null);
    } else {
      setAppliedOffer(offer);
      setPromoError('');
    }
  };

  // Submit Order
  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStorefrontEnabled) return;
    if (cart.length === 0) return;
    if (!customerName || !customerPhone) return;

    const selectedStoreObj = stores.find((s) => s.id === pickupStoreId) || activeStore;

    const newOrderData = {
      storeId: selectedStoreObj.id,
      storeName: selectedStoreObj.name,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim() || undefined,
      deliveryAddress: deliveryType === 'Delivery' ? deliveryAddress.trim() : `Store Pickup at ${selectedStoreObj.name}`,
      deliveryType,
      items: [...cart],
      subtotal,
      promoCodeApplied: appliedOffer ? appliedOffer.code : undefined,
      discountAmount,
      deliveryFee,
      grandTotal,
      paymentMethod,
      paymentStatus: paymentMethod === 'cash_on_delivery' ? ('Pending Payment' as const) : ('Paid' as const),
      orderStatus: 'Pending' as const,
      notes: orderNotes.trim() || undefined
    };

    onPlaceOrder(newOrderData);

    const generatedNumber = `ORD-${Math.floor(1000 + Math.random() * 9000)}`;
    setCreatedOrder({
      ...newOrderData,
      id: `ord-${Date.now()}`,
      orderNumber: generatedNumber,
      createdAt: new Date().toISOString()
    });

    // Reset cart
    setCart([]);
    setShowCheckoutModal(false);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-28">
      {/* Top E-Store Banner Header */}
      <div className="bg-gradient-to-r from-sky-950 via-slate-900 to-indigo-950 border-b border-slate-800 p-6 md:p-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-400 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" /> Official Online Customer Storefront &amp; Offers Portal
              </div>
              {storeProfile?.isSupplier && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
                  <Building2 className="w-3.5 h-3.5" /> B2B / Wholesale Supplier
                </div>
              )}
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-100 tracking-tight">
              {storefrontTitle}
            </h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1 max-w-xl">
              {storefrontTagline}
            </p>
            {(displayAddress || mapsUrl) && (
              <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-slate-300">
                {displayAddress && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>{displayAddress}</span>
                    {locPin?.landmarkNote ? (
                      <span className="text-slate-400">({locPin.landmarkNote})</span>
                    ) : null}
                  </span>
                )}
                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-bold underline underline-offset-2"
                  >
                    <span>View on Google Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => {
                if (navigator.clipboard && window.isSecureContext) {
                  navigator.clipboard.writeText(window.location.href).catch(() => {});
                }
                setLinkCopiedToast(true);
                window.setTimeout(() => setLinkCopiedToast(false), 2600);
              }}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer"
            >
              {linkCopiedToast ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-300">Link Copied!</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4 text-sky-400" />
                  <span>Share Store Link</span>
                </>
              )}
            </button>
            <div className="bg-slate-900/80 border border-slate-800 p-3 rounded-2xl flex items-center gap-3">
              <Store className="w-5 h-5 text-emerald-400" />
              <div className="text-left">
                <span className="text-[10px] text-slate-400 block font-medium">Default Fulfillment Outlet</span>
                <span className="text-xs font-bold text-slate-200">{activeStore.name}</span>
              </div>
            </div>
          </div>
        </div>

        {!isStorefrontEnabled && (
          <div className="max-w-7xl mx-auto mt-4 bg-amber-950/50 border border-amber-500/40 rounded-xl p-3 flex items-center gap-2.5 text-xs text-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Storefront Paused by Owner:</strong> Online ordering is currently paused for{' '}
              {storefrontTitle}. Customers can browse items, while checkout is temporarily disabled.
            </span>
          </div>
        )}
      </div>

      {/* Promotional Offers Carousel / Grid */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2 uppercase tracking-wider">
            <Tag className="w-4 h-4 text-amber-400" /> Hot Customer Deals & Promo Offers
          </h2>
          <span className="text-xs text-slate-400">Apply promo codes at checkout</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {offers.filter((o) => o.active).map((offer) => (
            <div
              key={offer.id}
              onClick={() => handleApplyOfferDirect(offer)}
              className={`p-4 rounded-2xl border transition cursor-pointer relative overflow-hidden group ${
                appliedOffer?.id === offer.id
                  ? 'bg-amber-950/40 border-amber-500 shadow-lg shadow-amber-950/40'
                  : 'bg-slate-900/80 border-slate-800 hover:border-amber-500/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                  {offer.bannerTag || 'SPECIAL OFFER'}
                </span>
                <span className="font-mono text-xs font-bold bg-slate-800 text-sky-300 px-2 py-0.5 rounded-md border border-slate-700">
                  {offer.code}
                </span>
              </div>

              <h3 className="text-sm font-bold text-slate-100 group-hover:text-amber-300 transition">
                {offer.title}
              </h3>
              <p className="text-xs text-slate-400 mt-1 line-clamp-2">{offer.description}</p>

              {offer.minOrderAmount && (
                <div className="text-[11px] text-slate-400 mt-2 pt-2 border-t border-slate-800/80 font-mono">
                  Min Order: {formatMoney(offer.minOrderAmount)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Main Catalog & Shopping Cart Layout */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8 Cols: Product Catalog */}
        <div className="lg:col-span-8 space-y-4">
          {/* Search & Category Filter Bar */}
          <div className="bg-slate-900/90 border border-slate-800 p-4 rounded-2xl space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Search online catalog by product name, SKU, or category..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition border ${
                    selectedCategory === cat
                      ? 'bg-sky-600 border-sky-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 items-stretch">
            {filteredProducts.map((p) => {
              const inCart = cart.find((i) => i.product.id === p.id);
              return (
                <div
                  key={p.id}
                  className="relative bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden hover:border-slate-600 flex flex-col justify-between min-w-0 group"
                >
                  <div className="p-4 space-y-2 min-w-0">
                    <div className="aspect-video w-full bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center border border-slate-700 relative shrink-0">
                      {p.imageUrl ? (
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover block"
                        />
                      ) : (
                        <ShoppingBag className="w-8 h-8 text-slate-700" />
                      )}
                      <span className="absolute top-2 right-2 bg-slate-900 text-slate-300 border border-slate-700 text-[10px] font-mono px-2 py-0.5 rounded-md">
                        {p.category}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-100 group-hover:text-sky-400 transition-colors line-clamp-1 break-words">
                        {p.name}
                      </h3>
                      {p.sizeCapacity && (
                        <p className="text-[11px] text-slate-400 font-mono truncate">{p.sizeCapacity}</p>
                      )}
                      <p className="text-xs text-slate-400 line-clamp-2 mt-1 break-words">{p.description}</p>
                    </div>
                  </div>

                  <div className="p-4 bg-slate-900 border-t border-slate-700 flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-400 block font-medium">Online Price</span>
                      <span className="text-sm font-extrabold text-sky-400 font-mono truncate block">
                        {formatMoney(p.sellingPrice, { showDecimals: true })}
                      </span>
                    </div>

                    {inCart ? (
                      <div className="flex items-center gap-1 bg-slate-950 border border-slate-700 rounded-xl p-1 shrink-0">
                        <button
                          onClick={() => handleUpdateQuantity(p.id, inCart.quantity - 1)}
                          className="p-1 text-slate-300 hover:text-white"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-bold text-slate-100 px-2 font-mono">
                          {inCart.quantity}
                        </span>
                        <button
                          onClick={() => handleUpdateQuantity(p.id, inCart.quantity + 1)}
                          className="p-1 text-slate-300 hover:text-white"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleAddToCart(p)}
                          className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold px-2.5 py-2 rounded-xl transition-colors flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Cart
                        </button>
                        <a
                          href={(() => {
                            const waPhone = rawWaPhone.replace(/\D/g, '');
                            const cleanPhone = waPhone.startsWith('0') ? '254' + waPhone.substring(1) : waPhone;
                            const msg = encodeURIComponent(
                              `Hello ${storefrontTitle}, I want to order: ${p.name} (${formatMoney(p.sellingPrice)}) from your online store.`
                            );
                            return `https://wa.me/${cleanPhone}?text=${msg}`;
                          })()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-slate-950 border border-emerald-500/30 text-xs font-bold px-2.5 py-2 rounded-xl transition flex items-center gap-1"
                          title="Order directly via WhatsApp"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 4 Cols: Shopping Cart & Order Summary */}
        <div className="lg:col-span-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sticky top-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <ShoppingBasket className="w-4 h-4 text-sky-400" /> Online Basket ({cart.length})
              </h3>
              {cart.length > 0 && (
                <button
                  onClick={() => setCart([])}
                  className="text-xs text-red-400 hover:text-red-300 transition"
                >
                  Clear All
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="py-12 text-center text-slate-500 space-y-2">
                <ShoppingBag className="w-10 h-10 mx-auto text-slate-700 stroke-1" />
                <p className="text-xs">Your shopping basket is empty.</p>
                <p className="text-[11px] text-slate-600">Select products from the catalog to build your order.</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1 scrollbar-thin">
                {cart.map((item) => (
                  <div
                    key={item.product.id}
                    className="bg-slate-950 border border-slate-800 p-3 rounded-xl flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-bold text-slate-200 truncate">{item.product.name}</h4>
                      <p className="text-[11px] text-slate-400 font-mono">
                        {formatMoney(item.unitPrice)} × {item.quantity}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-sky-400 font-mono">
                        {formatMoney(item.total)}
                      </span>
                      <button
                        onClick={() => handleUpdateQuantity(item.product.id, 0)}
                        className="text-slate-500 hover:text-red-400 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Promo Code Input Box */}
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2">
              <label className="text-[11px] font-bold text-amber-400 flex items-center gap-1.5 uppercase tracking-wider">
                <Tag className="w-3.5 h-3.5" /> Promo / Offer Code
              </label>
              <form onSubmit={handleApplyPromo} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter code (e.g. WELCOME10)"
                  value={promoCodeInput}
                  onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-100 uppercase focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  disabled={!promoCodeInput.trim()}
                  className="bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-slate-950 font-bold px-3 py-1.5 rounded-xl text-xs transition shrink-0"
                >
                  Apply
                </button>
              </form>

              {appliedOffer && (
                <div className="flex items-center justify-between bg-amber-500/10 border border-amber-500/20 p-2 rounded-lg text-xs text-amber-300">
                  <span className="font-bold">Applied: {appliedOffer.code} ({appliedOffer.title})</span>
                  <button
                    onClick={() => {
                      setAppliedOffer(null);
                      setPromoCodeInput('');
                    }}
                    className="text-slate-400 hover:text-amber-200"
                  >
                    ✕
                  </button>
                </div>
              )}

              {promoError && <p className="text-[11px] text-red-400 font-medium">{promoError}</p>}
            </div>

            {/* Calculations Breakdown */}
            <div className="space-y-2 pt-2 border-t border-slate-800 text-xs font-mono text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Items Subtotal:</span>
                <span>{formatMoney(subtotal, { showDecimals: true })}</span>
              </div>
              {appliedOffer && (
                <div className="flex justify-between text-amber-400">
                  <span>Offer Discount ({appliedOffer.code}):</span>
                  <span>- {formatMoney(discountAmount, { showDecimals: true })}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-400">Delivery Fee:</span>
                <span>
                  {deliveryFee === 0 ? (
                    <span className="text-emerald-400 font-bold">FREE</span>
                  ) : (
                    formatMoney(deliveryFee)
                  )}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-100 pt-2 border-t border-slate-800 font-mono">
                <span>Grand Total:</span>
                <span className="text-sky-400">
                  {formatMoney(grandTotal, { showDecimals: true })}
                </span>
              </div>
            </div>

            {/* Checkout Button */}
            <button
              onClick={() => setShowCheckoutModal(true)}
              disabled={cart.length === 0 || !isStorefrontEnabled}
              className="w-full bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-extrabold py-3 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-sky-600/20"
            >
              <span>
                {!isStorefrontEnabled ? 'Storefront Temporarily Paused' : 'Proceed to Customer Checkout'}
              </span>{' '}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Checkout Modal */}
      {showCheckoutModal && (
        <div className="fixed inset-0 z-[115] bg-slate-950/85 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh]">
            <div className="sticky top-0 z-20 shrink-0 p-4 sm:p-5 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-sky-400" /> Online Customer Order Checkout
                </h3>
                <p className="text-xs text-slate-400">Confirm delivery details &amp; M-Pesa payment choice</p>
              </div>
              <button
                onClick={() => setShowCheckoutModal(false)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl transition text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitOrder} className="p-4 sm:p-5 pb-32 sm:pb-5 overflow-y-auto space-y-4 flex-1 min-h-0 text-xs">
              {/* Delivery Type Option */}
              <div className="grid grid-cols-2 gap-3">
                {allowDelivery && (
                  <button
                    type="button"
                    onClick={() => setDeliveryType('Delivery')}
                    className={`p-3 rounded-xl border font-bold flex items-center justify-center gap-2 transition ${
                      deliveryType === 'Delivery'
                        ? 'bg-sky-950/60 border-sky-500 text-sky-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <Truck className="w-4 h-4" /> Express Home Delivery
                  </button>
                )}

                {allowPickup && (
                  <button
                    type="button"
                    onClick={() => setDeliveryType('Store Pickup')}
                    className={`p-3 rounded-xl border font-bold flex items-center justify-center gap-2 transition ${
                      deliveryType === 'Store Pickup'
                        ? 'bg-sky-950/60 border-sky-500 text-sky-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <Store className="w-4 h-4" /> Store Branch Pickup
                  </button>
                )}
              </div>

              {/* Customer Info */}
              <div className="space-y-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
                <h4 className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">
                  Customer Contact & Shipping Information
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-400 block mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. John Kamau"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="text-slate-400 block mb-1">Phone Number (M-Pesa) *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. +254 712 345678"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {deliveryType === 'Delivery' ? (
                  <div>
                    <label className="text-slate-400 block mb-1">Detailed Delivery Address *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Apartment 3B, Kilimani Road, Nairobi"
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="text-slate-400 block mb-1">Select Branch Outlet for Pickup</label>
                    <select
                      value={pickupStoreId}
                      onChange={(e) => setPickupStoreId(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                    >
                      {stores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.city})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Payment Method */}
              <div className="space-y-2 bg-slate-950 p-4 rounded-xl border border-slate-800">
                <h4 className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">
                  Select Payment Option
                </h4>
                <div className="grid grid-cols-3 gap-2">
                  {acceptMpesa && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('mpesa')}
                      className={`p-2.5 rounded-xl border text-center font-bold transition ${
                        paymentMethod === 'mpesa'
                          ? 'bg-emerald-950/60 border-emerald-500 text-emerald-300'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      M-Pesa Express
                    </button>
                  )}
                  {acceptCard && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`p-2.5 rounded-xl border text-center font-bold transition ${
                        paymentMethod === 'card'
                          ? 'bg-sky-950/60 border-sky-500 text-sky-300'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      Credit/Debit Card
                    </button>
                  )}
                  {acceptCash && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash_on_delivery')}
                      className={`p-2.5 rounded-xl border text-center font-bold transition ${
                        paymentMethod === 'cash_on_delivery'
                          ? 'bg-amber-950/60 border-amber-500 text-amber-300'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      Cash on Delivery
                    </button>
                  )}
                </div>
              </div>

              {/* Order Notes */}
              <div>
                <label className="text-slate-400 block mb-1">Delivery Notes / Specific Instructions</label>
                <input
                  type="text"
                  placeholder="Optional delivery instructions or preferred time..."
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none"
                />
              </div>

              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl font-mono space-y-1 text-slate-300">
                <div className="flex justify-between">
                  <span>Payable Total:</span>
                  <span className="text-sky-400 font-bold">
                    {formatMoney(grandTotal, { showDecimals: true })}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold py-3 rounded-xl text-xs transition shadow-lg shadow-emerald-600/20"
              >
                Submit Order Now
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Order Created Success Dialog */}
      {createdOrder && (
        <div className="fixed inset-0 z-[125] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto">
          <div className="relative bg-slate-900 border border-emerald-500/50 rounded-2xl w-full max-w-md p-6 text-center space-y-4 shadow-2xl my-auto">
            <button
              type="button"
              onClick={() => setCreatedOrder(null)}
              className="absolute top-3.5 right-3.5 p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              aria-label="Close order dialog"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="w-12 h-12 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <div>
              <h3 className="text-lg font-extrabold text-slate-100">Online Order Submitted!</h3>
              <p className="text-xs text-slate-400 mt-1">
                Order Reference: <strong className="text-sky-400 font-mono">{createdOrder.orderNumber}</strong>
              </p>
            </div>

            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-left text-xs font-mono space-y-1 text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Customer:</span>
                <span>{createdOrder.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Outlet:</span>
                <span>{createdOrder.storeName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Type:</span>
                <span>{createdOrder.deliveryType}</span>
              </div>
              <div className="flex justify-between text-sky-400 font-bold pt-1 border-t border-slate-800">
                <span>Amount:</span>
                <span>{formatMoney(createdOrder.grandTotal)}</span>
              </div>
            </div>

            <p className="text-[11px] text-slate-400">
              Your order has been routed to the merchant dashboard and is currently being processed.
            </p>

            <button
              onClick={() => setCreatedOrder(null)}
              className="w-full bg-sky-600 hover:bg-sky-500 text-white font-bold py-2.5 rounded-xl text-xs transition"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      )}
      {/* Floating Storefront WhatsApp Chat & Inquiry Widget */}
      <a
        href={`https://wa.me/${rawWaPhone.replace(/\D/g, '').replace(/^0/, '254')}?text=${encodeURIComponent(`Hello ${storefrontTitle}, I am visiting your online store and have a question!`)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-5 left-5 z-40 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-slate-950 font-extrabold px-4 py-3 rounded-full text-xs flex items-center gap-2 shadow-2xl shadow-emerald-600/40 border border-emerald-400/40 transition hover:scale-105"
        title="Chat on WhatsApp with store clerk"
      >
        <MessageSquare className="w-4 h-4" />
        <span>Chat on WhatsApp</span>
      </a>
    </div>
  );
};
