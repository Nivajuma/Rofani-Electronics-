import React, { useMemo, useState } from 'react';
import {
  Tag,
  Plus,
  Search,
  Power,
  Trash2,
  Calendar,
  Package,
  Sparkles,
  CheckCircle2,
  X,
} from 'lucide-react';
import { OfferDeal, Product } from '../../types';

interface OffersManagerPanelProps {
  offers: OfferDeal[];
  products: Product[];
  canManageOffers: boolean;
  onAddOffer: (offer: Omit<OfferDeal, 'id'>) => void;
  onToggleOffer: (offerId: string) => void;
  onDeleteOffer: (offerId: string) => void;
}

export const OffersManagerPanel: React.FC<OffersManagerPanelProps> = ({
  offers,
  products,
  canManageOffers,
  onAddOffer,
  onToggleOffer,
  onDeleteOffer,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed' | 'bogo'>('percentage');
  const [discountValue, setDiscountValue] = useState('10');
  const [bannerTag, setBannerTag] = useState('10% OFF');
  const [applicableCategory, setApplicableCategory] = useState('');
  const [validUntil, setValidUntil] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [active, setActive] = useState(true);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    return Array.from(set).sort();
  }, [products]);

  const formatOfferBadge = (offer: OfferDeal) => {
    if (offer.bannerTag && offer.bannerTag.trim()) return offer.bannerTag;
    if (offer.discountType === 'percentage') return `${offer.discountValue}% OFF`;
    if (offer.discountType === 'bogo') return 'Buy 1 Get 1';
    return `Save ${offer.discountValue}`;
  };

  const filteredOffers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return offers.filter((offer) => {
      if (statusFilter === 'active' && !offer.active) return false;
      if (statusFilter === 'inactive' && offer.active) return false;
      if (!q) return true;
      return (
        offer.title.toLowerCase().includes(q) ||
        offer.code.toLowerCase().includes(q) ||
        offer.description.toLowerCase().includes(q) ||
        (offer.bannerTag || '').toLowerCase().includes(q) ||
        (offer.applicableCategory || '').toLowerCase().includes(q)
      );
    });
  }, [offers, statusFilter, searchQuery]);

  const activeCount = offers.filter((o) => o.active).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageOffers) return;
    const trimmedTitle = title.trim();
    const numericDiscount = Math.max(0, Number(discountValue) || 0);
    const trimmedCode =
      code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') ||
      `${trimmedTitle.slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'PROMO'}${numericDiscount || 10}`;
    const trimmedBadge =
      bannerTag.trim() ||
      (discountType === 'percentage'
        ? `${numericDiscount}% OFF`
        : discountType === 'bogo'
        ? 'Buy 1 Get 1'
        : `Save ${numericDiscount}`);

    if (!trimmedTitle) {
      setFormError('Please enter an offer title.');
      return;
    }
    if (discountType !== 'bogo' && numericDiscount <= 0) {
      setFormError('Please enter a discount value greater than 0.');
      return;
    }
    setFormError('');
    onAddOffer({
      code: trimmedCode,
      title: trimmedTitle,
      description: description.trim() || `${trimmedBadge} promotional offer`,
      discountType,
      discountValue: discountType === 'bogo' ? Math.max(1, numericDiscount) : numericDiscount,
      bannerTag: trimmedBadge,
      applicableCategory: applicableCategory || undefined,
      validUntil: validUntil || undefined,
      active,
    });
    setCode('');
    setTitle('');
    setDescription('');
    setDiscountType('percentage');
    setDiscountValue('10');
    setBannerTag('10% OFF');
    setApplicableCategory('');
    setActive(true);
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-4">
      {/* Header & Summary Strip */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
            <Tag className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <span>Shop Offers &amp; Promotions</span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {activeCount} Active
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Create promotional deals, seasonal markdown badges, and product-specific offers for your store.
            </p>
          </div>
        </div>

        {canManageOffers ? (
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setShowCreateForm((v) => !v);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition cursor-pointer shrink-0 shadow-sm"
          >
            {showCreateForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showCreateForm ? 'Close Form' : 'New Offer / Promo'}</span>
          </button>
        ) : (
          <div className="px-3 py-2 rounded-xl bg-slate-800/80 border border-slate-700 text-[11px] text-amber-300 font-semibold">
            View Only — Role lacks offer creation permission
          </div>
        )}
      </div>

      {/* Create Offer Form */}
      {showCreateForm && canManageOffers && (
        <form
          onSubmit={handleSubmit}
          className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
              <Sparkles className="w-4 h-4" />
              <span>Create Promotional Offer</span>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-slate-400 hover:text-white p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-700/70 text-rose-200 text-xs font-semibold">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Offer Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weekend Flash Sale"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Promo Code</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. WEEKEND10"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sky-300 font-mono font-bold placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Discount Type</label>
              <select
                value={discountType}
                onChange={(e) => {
                  const nextType = e.target.value as 'percentage' | 'fixed' | 'bogo';
                  setDiscountType(nextType);
                  if (nextType === 'percentage') setBannerTag(`${discountValue || 10}% OFF`);
                  else if (nextType === 'bogo') setBannerTag('Buy 1 Get 1');
                  else setBannerTag(`Save ${discountValue || 100}`);
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount</option>
                <option value="bogo">Buy One Get One (BOGO)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                {discountType === 'percentage' ? 'Discount (%)' : discountType === 'fixed' ? 'Discount Amount' : 'Bundle Qty'}
              </label>
              <input
                type="number"
                min={0}
                value={discountValue}
                onChange={(e) => {
                  setDiscountValue(e.target.value);
                  if (discountType === 'percentage') setBannerTag(`${e.target.value || 0}% OFF`);
                  else if (discountType === 'fixed') setBannerTag(`Save ${e.target.value || 0}`);
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono font-bold focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Banner / Discount Badge</label>
              <input
                type="text"
                value={bannerTag}
                onChange={(e) => setBannerTag(e.target.value)}
                placeholder="e.g. 20% OFF or 🔥 Flash Sale"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-amber-300 font-bold placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Valid Until</label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-300 font-semibold mb-1">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe offer terms or qualifying items..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Category Scope (Optional)</label>
              <select
                value={applicableCategory}
                onChange={(e) => setApplicableCategory(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="">All Store Items (General Offer)</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-0"
              />
              <span>Activate offer immediately</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Save Offer</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search offers by title, badge, or product..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
        </div>
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 shrink-0">
          {(['all', 'active', 'inactive'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition cursor-pointer ${
                statusFilter === tab
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Offers Grid */}
      {filteredOffers.length === 0 ? (
        <div className="bg-slate-900 border border-dashed border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <Tag className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-300">No offers found</p>
          <p className="text-xs text-slate-500">
            {offers.length === 0
              ? 'Create your first store promotion or discount deal to highlight special pricing.'
              : 'Try clearing your search or switching the status filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredOffers.map((offer) => {
            const isExpired = Boolean(offer.validUntil && offer.validUntil < new Date().toISOString().slice(0, 10));
            return (
              <div
                key={offer.id}
                className={`bg-slate-900 border rounded-2xl p-4 flex flex-col justify-between gap-3 transition ${
                  offer.active ? 'border-slate-700' : 'border-slate-800 opacity-75'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-extrabold">
                      <Tag className="w-3 h-3" />
                      {formatOfferBadge(offer)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                        offer.active
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {offer.active ? 'Active' : 'Paused'}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-white">{offer.title}</h3>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-sky-300">
                        {offer.code}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{offer.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 pt-1">
                    {offer.applicableCategory && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800 text-sky-300 font-medium">
                        <Package className="w-3 h-3" />
                        {offer.applicableCategory}
                      </span>
                    )}
                    {offer.validUntil && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-950 border font-mono ${
                          isExpired
                            ? 'border-rose-700/60 text-rose-300'
                            : 'border-slate-800 text-slate-300'
                        }`}
                      >
                        <Calendar className="w-3 h-3" />
                        {isExpired ? `Expired ${offer.validUntil}` : `Ends ${offer.validUntil}`}
                      </span>
                    )}
                  </div>
                </div>

                {canManageOffers && (
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => onToggleOffer(offer.id)}
                      className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        offer.active
                          ? 'bg-slate-800 hover:bg-slate-700 text-amber-300'
                          : 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{offer.active ? 'Pause Offer' : 'Activate'}</span>
                    </button>

                    {confirmDeleteId === offer.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteOffer(offer.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(offer.id)}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-rose-950/80 text-slate-400 hover:text-rose-400 transition cursor-pointer"
                        title="Delete offer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
