import React from 'react';
import { Package, Plus, Star, AlertTriangle, Zap, Gem, Pencil } from 'lucide-react';
import { Product } from '../../types';
import { ProductPerformanceInfo } from '../../utils/salesPerformance';
import { useCurrency } from '../../utils/currency';
import { getMemoryCachedImage } from '../../utils/imageStorage';

interface POSProductItemProps {
  product: Product;
  perf?: ProductPerformanceInfo;
  inCartQty: number;
  cartUnitPrice?: number;
  isSelected: boolean;
  onAddToCart: (product: Product) => void;
  onQuickPriceOverride?: (product: Product) => void;
  showImages?: boolean;
  showBarcode?: boolean;
  priceMode?: 'retail' | 'wholesale';
  hideStockBalance?: boolean;
  hideProfitPerf?: boolean;
}

const POSProductListRowComponent: React.FC<POSProductItemProps> = ({
  product: p,
  perf,
  inCartQty,
  cartUnitPrice,
  isSelected,
  onAddToCart,
  onQuickPriceOverride,
  showImages = true,
  showBarcode = true,
  priceMode = 'retail',
  hideStockBalance = false,
  hideProfitPerf = false,
}) => {
  const { formatMoney } = useCurrency();
  const [imgFailed, setImgFailed] = React.useState(false);
  const isWholesaleActive = priceMode === 'wholesale' && Number(p.wholesalePrice) > 0;
  const catalogPrice = isWholesaleActive ? Number(p.wholesalePrice) : p.sellingPrice;
  const hasOverridePrice =
    inCartQty > 0 &&
    typeof cartUnitPrice === 'number' &&
    Math.abs(cartUnitPrice - catalogPrice) > 0.01;
  const displayPrice = hasOverridePrice ? cartUnitPrice : catalogPrice;
  const resolvedImageUrl =
    (typeof p.imageUrl === 'string' && p.imageUrl.trim()) ||
    (typeof (p as any).photoUrl === 'string' && (p as any).photoUrl.trim()) ||
    (typeof (p as any).thumbnail === 'string' && (p as any).thumbnail.trim()) ||
    getMemoryCachedImage(p.id) ||
    '';

  React.useEffect(() => {
    setImgFailed(false);
  }, [resolvedImageUrl]);

  const isLowStock = p.stockQuantity <= p.minStockAlert;
  const isOutOfStock = p.stockQuantity <= 0;
  const isInCart = inCartQty > 0;

  return (
    <tr
      onClick={() => onAddToCart(p)}
      className={`cursor-pointer group ${
        isSelected
          ? 'bg-slate-800 border-l-4 border-l-sky-400'
          : isInCart
          ? 'bg-slate-800 border-l-4 border-l-emerald-500'
          : 'hover:bg-slate-800/70'
      } ${!hideProfitPerf && perf && !isSelected && !isInCart ? perf.accentBorderLeft : ''} ${!hideProfitPerf && perf && !isSelected && !isInCart ? perf.tableRowHighlight : ''}`}
    >
      <td className="p-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {showImages && (
            <div className="w-10 h-10 rounded-lg bg-slate-950 border border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
              {resolvedImageUrl && !imgFailed ? (
                <img
                  src={resolvedImageUrl}
                  alt={p.name}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover block"
                  onError={() => setImgFailed(true)}
                />
              ) : (
                <Package className="w-5 h-5 text-slate-600" />
              )}
            </div>
          )}
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`font-bold text-xs ${
                  isSelected ? 'text-sky-300 font-black' : 'text-slate-100 group-hover:text-sky-300'
                }`}
              >
                {p.name}
              </span>

              {isSelected && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black bg-sky-500 text-slate-950 shrink-0">
                  ● Selected ({inCartQty})
                </span>
              )}
              {!isSelected && isInCart && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-600 shrink-0">
                  ✓ In Cart ({inCartQty})
                </span>
              )}

              {!hideProfitPerf && perf && perf.tier !== 'unranked_no_sales' && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black border ${perf.badgeBg} ${perf.badgeText} ${perf.badgeBorder}`}
                  title={perf.description}
                >
                  {perf.tier === 'high_sales_high_profit' && (
                    <Star className="w-3 h-3 fill-emerald-400 text-emerald-400 shrink-0" />
                  )}
                  {perf.tier === 'low_sales_low_profit' && (
                    <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                  )}
                  {perf.tier === 'high_sales_low_profit' && <Zap className="w-3 h-3 text-sky-400 shrink-0" />}
                  {perf.tier === 'low_sales_high_profit' && <Gem className="w-3 h-3 text-purple-400 shrink-0" />}
                  <span>{perf.tierLabel}</span>
                  <span className="font-mono tabular-nums opacity-85">
                    ({perf.unitsSold} sold • {perf.marginPercent.toFixed(0)}% profit)
                  </span>
                </span>
              )}
              {!hideProfitPerf && perf && perf.tier === 'unranked_no_sales' && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] bg-slate-800 text-slate-400 border border-slate-700">
                  0 sold
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-400 font-mono truncate">
              SKU: {p.sku}{showBarcode && p.barcode ? ` | QR: ${p.barcode}` : ''}
            </div>
          </div>
        </div>
      </td>

      <td className="p-3">
        <div className="text-sky-400 font-semibold text-[11px]">{p.category}</div>
        {p.sizeCapacity && (
          <span className="text-[10px] bg-slate-950 border border-slate-800 text-slate-300 px-1.5 py-0.5 rounded font-mono">
            {p.sizeCapacity}
          </span>
        )}
      </td>

      <td className="p-3 text-right font-mono tabular-nums font-bold text-white text-sm whitespace-nowrap">
        <div className="inline-flex items-center gap-1 justify-end whitespace-nowrap">
          {isWholesaleActive && !hasOverridePrice && (
            <span className="text-[9px] font-sans font-bold px-1 py-0.2 rounded bg-amber-950 text-amber-300 border border-amber-600/60 shrink-0">
              WS
            </span>
          )}
          {onQuickPriceOverride && !isOutOfStock ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickPriceOverride(p);
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border whitespace-nowrap transition cursor-pointer ${
                hasOverridePrice
                  ? 'bg-sky-950/80 border-sky-500/70 text-sky-300'
                  : 'bg-slate-900/90 border-slate-700/80 hover:border-sky-500/60 hover:bg-sky-950/50 text-white'
              }`}
              title="Tap to adjust price for this sale only"
            >
              <span className="whitespace-nowrap">{formatMoney(displayPrice, { showDecimals: true })}</span>
              <Pencil className="w-3 h-3 text-sky-400 shrink-0" />
            </button>
          ) : (
            <span className="whitespace-nowrap">{formatMoney(displayPrice, { showDecimals: true })}</span>
          )}
        </div>
      </td>

      <td className="p-3 text-center font-mono tabular-nums">
        <span
          className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
            hideStockBalance
              ? 'bg-slate-800 text-slate-400 border border-slate-700'
              : isOutOfStock
              ? 'bg-red-950 text-red-400 border border-red-800'
              : isLowStock
              ? 'bg-amber-950 text-amber-400 border border-amber-800'
              : 'bg-emerald-950 text-emerald-400 border border-emerald-800'
          }`}
        >
          {hideStockBalance ? 'Hidden' : isOutOfStock ? '0 stock' : `${p.stockQuantity} ${p.unit}`}
        </span>
      </td>

      <td className="p-3 text-right">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAddToCart(p);
          }}
          disabled={isOutOfStock}
          className="bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition-colors flex items-center gap-1 ml-auto"
        >
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </td>
    </tr>
  );
};

export const POSProductListRow = React.memo(POSProductListRowComponent);

const POSProductGridCardComponent: React.FC<POSProductItemProps> = ({
  product: p,
  perf,
  inCartQty,
  cartUnitPrice,
  isSelected,
  onAddToCart,
  onQuickPriceOverride,
  showImages = true,
  priceMode = 'retail',
  hideStockBalance = false,
  hideProfitPerf = false,
}) => {
  const { formatMoney } = useCurrency();
  const [imgFailed, setImgFailed] = React.useState(false);
  const isWholesaleActive = priceMode === 'wholesale' && Number(p.wholesalePrice) > 0;
  const catalogPrice = isWholesaleActive ? Number(p.wholesalePrice) : p.sellingPrice;
  const hasOverridePrice =
    inCartQty > 0 &&
    typeof cartUnitPrice === 'number' &&
    Math.abs(cartUnitPrice - catalogPrice) > 0.01;
  const displayPrice = hasOverridePrice ? cartUnitPrice : catalogPrice;
  const resolvedImageUrl =
    (typeof p.imageUrl === 'string' && p.imageUrl.trim()) ||
    (typeof (p as any).photoUrl === 'string' && (p as any).photoUrl.trim()) ||
    (typeof (p as any).thumbnail === 'string' && (p as any).thumbnail.trim()) ||
    getMemoryCachedImage(p.id) ||
    '';

  React.useEffect(() => {
    setImgFailed(false);
  }, [resolvedImageUrl]);

  const isLowStock = p.stockQuantity <= p.minStockAlert;
  const isOutOfStock = p.stockQuantity <= 0;
  const isInCart = inCartQty > 0;

  return (
    <div
      onClick={() => onAddToCart(p)}
      className={`group relative flex flex-col justify-between min-w-0 overflow-hidden rounded-xl p-2.5 sm:p-3 border cursor-pointer select-none ${
        isSelected
          ? 'bg-slate-800 border-sky-400'
          : isInCart
          ? 'bg-slate-800 border-emerald-500'
          : isOutOfStock
          ? 'bg-slate-900 border-slate-800 opacity-60'
          : `bg-slate-800 hover:bg-slate-700 ${!hideProfitPerf && perf ? perf.cardBorder : 'border-slate-700 hover:border-slate-600'}`
      }`}
    >
      {isSelected ? (
        <div className="absolute top-2 right-2 z-10 pointer-events-none">
          <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-md bg-sky-400 text-slate-950 border border-sky-200 flex items-center gap-1">
            ● Selected ({inCartQty})
          </span>
        </div>
      ) : isInCart ? (
        <div className="absolute top-2 right-2 z-10 pointer-events-none">
          <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 border border-emerald-300 flex items-center gap-1">
            ✓ In Cart ({inCartQty})
          </span>
        </div>
      ) : null}

      <div className="min-w-0">
        {!hideProfitPerf && perf && !isInCart && (
          <div className="flex items-center justify-between gap-1 mb-2 min-w-0">
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold border truncate min-w-0 ${perf.badgeBg} ${perf.badgeText} ${perf.badgeBorder}`}
              title={perf.description}
            >
              {perf.tier === 'high_sales_high_profit' && (
                <Star className="w-2.5 h-2.5 fill-emerald-400 text-emerald-400 shrink-0" />
              )}
              {perf.tier === 'low_sales_low_profit' && <AlertTriangle className="w-2.5 h-2.5 text-amber-400 shrink-0" />}
              {perf.tier === 'high_sales_low_profit' && <Zap className="w-2.5 h-2.5 text-sky-400 shrink-0" />}
              {perf.tier === 'low_sales_high_profit' && <Gem className="w-2.5 h-2.5 text-purple-400 shrink-0" />}
              {perf.tier === 'unranked_no_sales' && <Package className="w-2.5 h-2.5 text-slate-400 shrink-0" />}
              <span className="truncate">{perf.tierShortLabel}</span>
            </span>

            <span className="text-[9px] font-mono tabular-nums font-bold text-slate-400 shrink-0">
              {perf.unitsSold > 0 ? `${perf.unitsSold} sold` : '0 sold'}
            </span>
          </div>
        )}

        {showImages && (
          <div className="w-full h-28 mb-2 rounded-lg overflow-hidden bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0">
            {resolvedImageUrl && !imgFailed ? (
              <img
                src={resolvedImageUrl}
                alt={p.name}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover block"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-slate-500 gap-1">
                <Package className="w-6 h-6 text-slate-500" />
                <span className="text-[9px] font-mono text-slate-400">{p.unit}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-1 mb-1 min-w-0">
          <span className="text-[10px] text-sky-400 font-mono uppercase font-semibold truncate min-w-0">
            {p.category}
          </span>
          {p.sizeCapacity && (
            <span className="bg-slate-900 border border-slate-700 text-slate-300 text-[9px] px-1.5 py-0.5 rounded font-mono shrink-0">
              {p.sizeCapacity}
            </span>
          )}
        </div>

        <h4 className="font-semibold text-xs text-slate-100 group-hover:text-sky-300 line-clamp-2 break-words">
          {p.name}
        </h4>

        <div className="text-[10px] text-slate-400 font-mono mt-1 truncate">SKU: {p.sku}</div>
      </div>

      <div className="mt-3 pt-2 border-t border-slate-700/80 flex flex-col items-start gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 flex-wrap">
          {isWholesaleActive && !hasOverridePrice && (
            <span className="text-[9px] font-sans font-bold px-1 py-0.2 rounded bg-amber-950 text-amber-300 border border-amber-600/60 shrink-0">
              WS
            </span>
          )}
          {onQuickPriceOverride && !isOutOfStock ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickPriceOverride(p);
              }}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border whitespace-nowrap transition cursor-pointer ${
                hasOverridePrice
                  ? 'bg-sky-950/80 border-sky-500/70 text-sky-300'
                  : 'bg-slate-900/90 border-slate-700/80 hover:border-sky-500/60 hover:bg-sky-950/50 text-white'
              }`}
              title="Tap to adjust price for this sale only"
            >
              <span className="text-xs sm:text-sm font-extrabold font-mono tabular-nums whitespace-nowrap">
                {formatMoney(displayPrice, { showDecimals: true })}
              </span>
              <Pencil className="w-3 h-3 text-sky-400 shrink-0" />
            </button>
          ) : (
            <span className="text-xs sm:text-sm font-extrabold text-white font-mono tabular-nums whitespace-nowrap">
              {formatMoney(displayPrice, { showDecimals: true })}
            </span>
          )}
        </div>

        <span
          className={`text-[10px] px-2 py-0.5 rounded-md font-bold font-mono tabular-nums whitespace-nowrap shrink-0 ${
            hideStockBalance
              ? 'bg-slate-900 text-slate-400 border border-slate-700'
              : isOutOfStock
              ? 'bg-red-950 text-red-400 border border-red-800'
              : isLowStock
              ? 'bg-amber-950 text-amber-400 border border-amber-800'
              : 'bg-emerald-950 text-emerald-400 border border-emerald-800'
          }`}
        >
          {hideStockBalance ? 'Hidden' : isOutOfStock ? '0 in stock' : `${p.stockQuantity} ${p.unit}`}
        </span>
      </div>
    </div>
  );
};

export const POSProductGridCard = React.memo(POSProductGridCardComponent);
