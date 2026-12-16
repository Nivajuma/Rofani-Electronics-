import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Navigation,
  ExternalLink,
  Truck,
  Bell,
  Mail,
  ShoppingBag,
  Save,
  Check,
  Lock,
  Building2,
  AlertCircle,
  Loader2,
  RotateCcw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  StoreLocation,
  StoreLocationPin,
  StoreNotificationPreferences,
  StoreOnlineStoreSettings,
  StoreSubscriptionProfile,
} from '../../types';
import { safeGetJSON } from '../../utils/safeStorage';
import { getBackupSettings } from '../../lib/gmailService';
import { loadShopProtectionSettings } from '../../utils/shopProtectionSettings';
import {
  getScopedSettingKey,
  loadUnifiedStoreSettings,
  saveUnifiedStoreSettingsLocal,
} from '../../utils/storeSettings';
import { useCurrency } from '../../utils/currency';
import { isSuperAdminEmail } from '../../lib/firebase';

export interface CompanyCustomizationPayload {
  storeName?: string;
  phone?: string;
  locationPin: StoreLocationPin;
  isSupplier: boolean;
  supplierOrderingEnabled: boolean;
  supplierMinOrderAmount: number;
  supplierOrderNote: string;
  notificationPreferences: StoreNotificationPreferences;
  backupEmail?: string;
  emailAutoBackupEnabled?: boolean;
  onlineStoreSettings: StoreOnlineStoreSettings;
}

interface CompanyOnlineStoreSettingsCardProps {
  activeStoreId?: string;
  activeStoreName?: string;
  storeProfile?: StoreSubscriptionProfile | null;
  activeStoreLocation?: StoreLocation;
  confirmedBackupEmail?: string;
  accountEmail?: string;
  ownerPhone?: string;
  isShopOwner?: boolean;
  isSuperAdmin?: boolean;
  externalSearchQuery?: string;
  externalExpanded?: boolean | null;
  hideIdentityFields?: boolean;
  onSaveCompanySettings: (payload: CompanyCustomizationPayload) => Promise<void> | void;
  onOpenEmailBackupModal?: () => void;
}

export const CompanyOnlineStoreSettingsCard: React.FC<CompanyOnlineStoreSettingsCardProps> = ({
  activeStoreId,
  activeStoreName = 'Rofani POS',
  storeProfile,
  activeStoreLocation,
  confirmedBackupEmail,
  accountEmail,
  ownerPhone,
  isShopOwner = true,
  isSuperAdmin = false,
  externalSearchQuery = '',
  externalExpanded = null,
  hideIdentityFields = true,
  onSaveCompanySettings,
  onOpenEmailBackupModal,
}) => {
  const showInternalStorePath = Boolean(isSuperAdmin || isSuperAdminEmail(accountEmail));
  const [isExpanded, setIsExpanded] = useState(true);
  useEffect(() => {
    if (externalExpanded !== null && externalExpanded !== undefined) {
      setIsExpanded(externalExpanded);
    }
  }, [externalExpanded]);
  useEffect(() => {
    if (externalSearchQuery.trim()) {
      setIsExpanded(true);
    }
  }, [externalSearchQuery]);
  const { symbol } = useCurrency();
  const cleanStoreId = (activeStoreId || storeProfile?.id || 'default').trim() || 'default';

  const getScopedLowStock = () =>
    safeGetJSON<number>(getScopedSettingKey('rofani_settings_low_stock_threshold', cleanStoreId), 5);

  const getScopedRestockAlerts = () =>
    safeGetJSON<boolean>(getScopedSettingKey('rofani_settings_restock_alerts', cleanStoreId), true);

  const buildInitialForm = () => {
    const unified = loadUnifiedStoreSettings(cleanStoreId, storeProfile, activeStoreLocation);
    const controls = loadShopProtectionSettings(cleanStoreId);
    const backupCfg = getBackupSettings();
    const locPin = storeProfile?.locationPin;
    const online = storeProfile?.onlineStoreSettings || unified.onlineStoreSettings;
    const notif = storeProfile?.notificationPreferences || unified.notificationPreferences;

    const rawLat =
      typeof unified.latitude === 'number'
        ? unified.latitude
        : typeof locPin?.latitude === 'number'
        ? locPin.latitude
        : typeof activeStoreLocation?.latitude === 'number'
        ? activeStoreLocation.latitude
        : null;
    const rawLng =
      typeof unified.longitude === 'number'
        ? unified.longitude
        : typeof locPin?.longitude === 'number'
        ? locPin.longitude
        : typeof activeStoreLocation?.longitude === 'number'
        ? activeStoreLocation.longitude
        : null;
    const hasPinnedCoords =
      rawLat !== null &&
      rawLng !== null &&
      Number.isFinite(rawLat) &&
      Number.isFinite(rawLng) &&
      !(rawLat === 0 && rawLng === 0);
    const lat = hasPinnedCoords ? String(rawLat) : '';
    const lng = hasPinnedCoords ? String(rawLng) : '';

    return {
      storeName:
        unified.storeName ||
        storeProfile?.storeName ||
        activeStoreName ||
        activeStoreLocation?.name ||
        'Rofani POS',
      phone:
        unified.phone ||
        storeProfile?.phone ||
        ownerPhone ||
        activeStoreLocation?.phone ||
        '',
      address:
        unified.address ||
        locPin?.address ||
        storeProfile?.branchAddress ||
        activeStoreLocation?.address ||
        '',
      city:
        unified.city ||
        locPin?.city ||
        storeProfile?.branchCity ||
        activeStoreLocation?.city ||
        '',
      country:
        unified.country ||
        locPin?.country ||
        activeStoreLocation?.country ||
        'Kenya',
      landmarkNote:
        unified.landmarkNote ||
        locPin?.landmarkNote ||
        activeStoreLocation?.landmarkNote ||
        '',
      latitude: lat,
      longitude: lng,

      isSupplier: Boolean(storeProfile?.isSupplier ?? unified.isSupplier),
      supplierOrderingEnabled: Boolean(
        storeProfile?.supplierOrderingEnabled ?? unified.supplierOrderingEnabled
      ),
      supplierMinOrderAmount:
        typeof storeProfile?.supplierMinOrderAmount === 'number'
          ? storeProfile.supplierMinOrderAmount
          : typeof unified.supplierMinOrderAmount === 'number'
          ? unified.supplierMinOrderAmount
          : 0,
      supplierOrderNote:
        storeProfile?.supplierOrderNote || unified.supplierOrderNote || '',

      lowStockThreshold:
        typeof notif?.lowStockThreshold === 'number'
          ? notif.lowStockThreshold
          : getScopedLowStock(),
      enableRestockAlerts:
        typeof notif?.enableRestockAlerts === 'boolean'
          ? notif.enableRestockAlerts
          : getScopedRestockAlerts(),
      alertOnSaleEditDelete:
        typeof notif?.alertOnSaleEditDelete === 'boolean'
          ? notif.alertOnSaleEditDelete
          : controls.alertOnSaleEditDelete,
      alertOnAnySale:
        typeof notif?.alertOnAnySale === 'boolean'
          ? notif.alertOnAnySale
          : controls.alertOnAnySale,
      enable9PmDailySummary:
        typeof notif?.enable9PmDailySummary === 'boolean'
          ? notif.enable9PmDailySummary
          : controls.enable9PmDailySummary,

      backupEmail:
        storeProfile?.backupEmail ||
        unified.backupEmail ||
        confirmedBackupEmail ||
        backupCfg.recipientEmail ||
        accountEmail ||
        '',
      emailAutoBackupEnabled:
        typeof storeProfile?.emailAutoBackupEnabled === 'boolean'
          ? storeProfile.emailAutoBackupEnabled
          : typeof unified.emailAutoBackupEnabled === 'boolean'
          ? unified.emailAutoBackupEnabled
          : Boolean(backupCfg.enabled),

      onlineEnabled: online ? Boolean(online.enabled) : true,
      onlineStorefrontName:
        online?.storefrontName ||
        unified.storeName ||
        storeProfile?.storeName ||
        activeStoreName ||
        'Online Storefront',
      onlineTagline:
        online?.tagline ||
        'Order quality products online with instant M-Pesa delivery or store pickup.',
      onlineWhatsappPhone:
        online?.whatsappPhone ||
        unified.whatsappPhone ||
        activeStoreLocation?.whatsappPhone ||
        unified.phone ||
        storeProfile?.phone ||
        ownerPhone ||
        '',
      enableDelivery: online ? Boolean(online.enableDelivery) : true,
      deliveryFee: typeof online?.deliveryFee === 'number' ? online.deliveryFee : 300,
      freeDeliveryThreshold:
        typeof online?.freeDeliveryThreshold === 'number' ? online.freeDeliveryThreshold : 3000,
      enableStorePickup: online ? Boolean(online.enableStorePickup) : true,
      acceptMpesa: online ? Boolean(online.acceptMpesa) : true,
      acceptCard: online ? Boolean(online.acceptCard) : true,
      acceptCashOnDelivery: online ? Boolean(online.acceptCashOnDelivery) : true,
    };
  };

  const [form, setForm] = useState(buildInitialForm);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const lastScopeRef = React.useRef(cleanStoreId);

  useEffect(() => {
    const scopeChanged = lastScopeRef.current !== cleanStoreId;
    if (scopeChanged) {
      lastScopeRef.current = cleanStoreId;
      setForm(buildInitialForm());
      setIsDirty(false);
      setGpsNotice(null);
      return;
    }
    if (!isDirty) {
      setForm(buildInitialForm());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    cleanStoreId,
    storeProfile?.updatedAt,
    storeProfile?.storeName,
    storeProfile?.phone,
    storeProfile?.mpesaShortcode,
    storeProfile?.branchAddress,
    storeProfile?.locationPin?.address,
    storeProfile?.locationPin?.city,
    storeProfile?.locationPin?.updatedAt,
    storeProfile?.storeSettings?.updatedAt,
    activeStoreLocation?.latitude,
    activeStoreLocation?.longitude,
  ]);

  if (!isShopOwner) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex items-center gap-3 text-slate-300">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div>
          <h3 className="font-bold text-sm text-white">Shop Owner Access Required</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Company location pin, supplier ordering mode, backup email destination, and online store settings can only be changed by the Shop Owner.
          </p>
        </div>
      </div>
    );
  }

  const normalizedQuery = externalSearchQuery.trim().toLowerCase();
  const matchesSection = (...terms: string[]) => {
    if (!normalizedQuery) return true;
    return terms.some((t) => t.toLowerCase().includes(normalizedQuery));
  };

  const showLocationSection = matchesSection(
    'location',
    'map',
    'pin',
    'gps',
    'latitude',
    'longitude',
    'address',
    'city',
    'country',
    'landmark',
    'company',
    'phone'
  );
  const showSupplierSection = matchesSection(
    'supplier',
    'are you a supplier',
    'wholesale',
    'b2b',
    'ordering',
    'min order'
  );
  const showNotifBackupSection = matchesSection(
    'notification',
    'alert',
    'low stock',
    '9pm',
    'backup',
    'email',
    'gmail',
    'restock'
  );
  const showOnlineStoreSection = matchesSection(
    'online store',
    'storefront',
    'ecommerce',
    'whatsapp',
    'delivery',
    'pickup',
    'mpesa',
    'card',
    'cash on delivery'
  );

  if (
    normalizedQuery &&
    !showLocationSection &&
    !showSupplierSection &&
    !showNotifBackupSection &&
    !showOnlineStoreSection
  ) {
    return null;
  }

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
    if (statusMessage) setStatusMessage(null);
  };

  const isCoordPairValid = (latStr: string, lngStr: string) => {
    const lt = latStr.trim();
    const lg = lngStr.trim();
    if (!lt || !lg) return false;
    const nLat = Number(lt);
    const nLng = Number(lg);
    return (
      Number.isFinite(nLat) &&
      Number.isFinite(nLng) &&
      Math.abs(nLat) <= 90 &&
      Math.abs(nLng) <= 180 &&
      !(nLat === 0 && nLng === 0)
    );
  };

  const handleCoordinateChange = (field: 'latitude' | 'longitude', rawValue: string) => {
    const trimmed = rawValue.trim();
    const pairMatch = trimmed.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (pairMatch) {
      const nextLat = pairMatch[1];
      const nextLng = pairMatch[2];
      setForm((prev) => ({ ...prev, latitude: nextLat, longitude: nextLng }));
      setIsDirty(true);
      if (isCoordPairValid(nextLat, nextLng)) {
        setGpsNotice(null);
      }
      if (statusMessage) setStatusMessage(null);
      return;
    }

    setForm((prev) => {
      const next = { ...prev, [field]: rawValue };
      if (isCoordPairValid(next.latitude, next.longitude)) {
        setGpsNotice(null);
      }
      return next;
    });
    setIsDirty(true);
    if (statusMessage) setStatusMessage(null);
  };

  const latTrimmed = form.latitude.trim();
  const lngTrimmed = form.longitude.trim();
  const hasAnyCoordinateInput = latTrimmed !== '' || lngTrimmed !== '';
  const parsedLat = latTrimmed !== '' ? Number(latTrimmed) : null;
  const parsedLng = lngTrimmed !== '' ? Number(lngTrimmed) : null;
  const hasValidCoordinates =
    parsedLat !== null &&
    parsedLng !== null &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    Math.abs(parsedLat) <= 90 &&
    Math.abs(parsedLng) <= 180 &&
    !(parsedLat === 0 && parsedLng === 0);

  const visibleGpsNotice =
    gpsNotice && !(gpsNotice.type === 'error' && hasValidCoordinates) ? gpsNotice : null;

  const mapsPreviewUrl = hasValidCoordinates
    ? `https://www.google.com/maps?q=${parsedLat},${parsedLng}`
    : form.address.trim() || form.city.trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        [form.address, form.city, form.country].filter(Boolean).join(', ')
      )}`
    : '';

  const handlePinCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsNotice({
        type: 'error',
        text: 'GPS geolocation is unavailable in this browser. Enter Latitude & Longitude manually below and tap Save Store Settings.',
      });
      return;
    }
    setIsLocating(true);
    setGpsNotice(null);
    setStatusMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setForm((prev) => ({
          ...prev,
          latitude: lat,
          longitude: lng,
        }));
        setIsDirty(true);
        setGpsNotice({
          type: 'success',
          text: `Detected GPS coordinates (${lat}, ${lng}). Tap Save Store Settings to store them.`,
        });
      },
      (err) => {
        setIsLocating(false);
        setGpsNotice({
          type: 'error',
          text:
            err.code === 1
              ? 'Browser GPS permission was denied. Enter Latitude & Longitude manually below (for example: -1.286389, 36.817223) and tap Save Store Settings.'
              : 'Unable to fetch GPS position right now. Enter Latitude & Longitude manually below and tap Save Store Settings.',
        });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  };

  const handleSaveAll = async () => {
    if (hasAnyCoordinateInput && !hasValidCoordinates) {
      const msg =
        'Enter both a valid Latitude (-90 to 90) and Longitude (-180 to 180), or clear both coordinate fields before saving.';
      setGpsNotice({ type: 'error', text: msg });
      setStatusMessage({ type: 'error', text: msg });
      return;
    }

    const cleanEmail = form.backupEmail.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setStatusMessage({
        type: 'error',
        text: 'Please enter a valid Backup Email address before saving.',
      });
      return;
    }

    if (hasValidCoordinates) {
      setGpsNotice(null);
    }

    setIsSaving(true);
    setStatusMessage(null);
    try {
      const nowIso = new Date().toISOString();
      const locationPin: StoreLocationPin = {
        address: form.address.trim(),
        city: form.city.trim(),
        country: form.country.trim() || 'Kenya',
        landmarkNote: form.landmarkNote.trim() || undefined,
        latitude: hasValidCoordinates ? parsedLat : null,
        longitude: hasValidCoordinates ? parsedLng : null,
        googleMapsUrl: hasValidCoordinates
          ? `https://www.google.com/maps?q=${parsedLat},${parsedLng}`
          : undefined,
        updatedAt: nowIso,
      };

      const notificationPreferences: StoreNotificationPreferences = {
        lowStockThreshold: Math.max(0, Math.round(Number(form.lowStockThreshold) || 0)),
        enableRestockAlerts: Boolean(form.enableRestockAlerts),
        alertOnSaleEditDelete: Boolean(form.alertOnSaleEditDelete),
        alertOnAnySale: Boolean(form.alertOnAnySale),
        enable9PmDailySummary: Boolean(form.enable9PmDailySummary),
        updatedAt: nowIso,
      };

      const onlineStoreSettings: StoreOnlineStoreSettings = {
        enabled: Boolean(form.onlineEnabled),
        storefrontName: form.onlineStorefrontName.trim() || form.storeName.trim() || activeStoreName,
        tagline: form.onlineTagline.trim(),
        whatsappPhone: form.onlineWhatsappPhone.trim(),
        enableDelivery: Boolean(form.enableDelivery),
        deliveryFee: Math.max(0, Number(form.deliveryFee) || 0),
        freeDeliveryThreshold: Math.max(0, Number(form.freeDeliveryThreshold) || 0),
        enableStorePickup: Boolean(form.enableStorePickup),
        acceptMpesa: Boolean(form.acceptMpesa),
        acceptCard: Boolean(form.acceptCard),
        acceptCashOnDelivery: Boolean(form.acceptCashOnDelivery),
        updatedAt: nowIso,
      };

      const localSave = saveUnifiedStoreSettingsLocal(
        cleanStoreId,
        {
          ...(hideIdentityFields ? {} : { storeName: form.storeName.trim(), phone: form.phone.trim() }),
          whatsappPhone: onlineStoreSettings.whatsappPhone,
          location: locationPin.address,
          address: locationPin.address,
          city: locationPin.city,
          country: locationPin.country,
          landmarkNote: locationPin.landmarkNote || '',
          latitude: locationPin.latitude,
          longitude: locationPin.longitude,
          googleMapsUrl: locationPin.googleMapsUrl || '',
          isSupplier: Boolean(form.isSupplier),
          supplierOrderingEnabled: Boolean(form.isSupplier && form.supplierOrderingEnabled),
          supplierMinOrderAmount: Math.max(0, Number(form.supplierMinOrderAmount) || 0),
          supplierOrderNote: form.supplierOrderNote.trim(),
          notificationPreferences,
          backupEmail: cleanEmail || '',
          emailAutoBackupEnabled: Boolean(form.emailAutoBackupEnabled),
          onlineStoreSettings,
          updatedAt: nowIso,
        },
        {
          allowClearKeys: [
            'location',
            'address',
            'city',
            'landmarkNote',
            'latitude',
            'longitude',
            'googleMapsUrl',
            'backupEmail',
            'supplierOrderNote',
            'whatsappPhone',
          ],
        }
      );

      await onSaveCompanySettings({
        storeName: hideIdentityFields ? undefined : form.storeName.trim() || undefined,
        phone: hideIdentityFields ? undefined : form.phone.trim() || undefined,
        locationPin,
        isSupplier: Boolean(form.isSupplier),
        supplierOrderingEnabled: Boolean(form.isSupplier && form.supplierOrderingEnabled),
        supplierMinOrderAmount: Math.max(0, Number(form.supplierMinOrderAmount) || 0),
        supplierOrderNote: form.supplierOrderNote.trim(),
        notificationPreferences,
        backupEmail: cleanEmail || undefined,
        emailAutoBackupEnabled: Boolean(form.emailAutoBackupEnabled),
        onlineStoreSettings,
      });

      setIsDirty(false);
      const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;
      if (!localSave.saved || localSave.quotaExceeded) {
        setStatusMessage({
          type: 'error',
          text: 'Saved to Cloud Firestore, but browser localStorage is full — clean temporary caches in Store Settings so offline copies save too.',
        });
      } else if (isOfflineNow) {
        setStatusMessage({
          type: 'success',
          text: `Saved locally for ${activeStoreName} — will automatically sync to Cloud Firestore once online.`,
        });
      } else {
        setStatusMessage({
          type: 'success',
          text: `Company, GPS pin, notifications & online store settings saved and synced for ${activeStoreName}.`,
        });
      }
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Failed to save shop customization settings. Please try again.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-sm text-white">
                Company Location, Supplier, Alerts &amp; Online Store
              </h3>
              {showInternalStorePath && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-sky-300">
                  stores/{cleanStoreId}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Customize GPS map pin, supplier ordering mode, alerts, email backup destination &amp; your online store for{' '}
              <strong className="text-slate-200">{activeStoreName}</strong>.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={isSaving}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 shadow-lg ${
              isDirty
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/25'
                : 'bg-sky-600 hover:bg-sky-500 text-white shadow-sky-600/20'
            }`}
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{isSaving ? 'Saving...' : isDirty ? 'Save Store Settings' : 'Saved'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer transition"
            aria-label={isExpanded ? 'Collapse company settings' : 'Expand company settings'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <>
      {statusMessage && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* 1. Location & GPS Map Pin */}
      {showLocationSection && (
        <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-sky-400" />
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                  Shop Location &amp; GPS Map Pin
                </h4>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Enter Latitude &amp; Longitude manually (or paste e.g. <span className="font-mono text-slate-300">-1.286389, 36.817223</span>), or tap <strong className="text-slate-200">Detect GPS Location</strong> when on-site.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <button
                type="button"
                onClick={handlePinCurrentGps}
                disabled={isLocating}
                className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                {isLocating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Navigation className="w-3.5 h-3.5" />
                )}
                <span>{isLocating ? 'Detecting GPS...' : 'Detect GPS Location'}</span>
              </button>
              {hasAnyCoordinateInput && (
                <button
                  type="button"
                  onClick={() => {
                    updateField('latitude', '');
                    updateField('longitude', '');
                    setGpsNotice(null);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                  title="Clear GPS coordinates"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Clear Pin</span>
                </button>
              )}
            </div>
          </div>

          {visibleGpsNotice && (
            <div
              className={`p-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-2 ${
                visibleGpsNotice.type === 'success'
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                  : 'bg-amber-950/60 border-amber-500/40 text-amber-200'
              }`}
            >
              {visibleGpsNotice.type === 'success' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              )}
              <span>{visibleGpsNotice.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {!hideIdentityFields && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Shop / Company Name
                  </label>
                  <input
                    type="text"
                    value={form.storeName}
                    onChange={(e) => updateField('storeName', e.target.value)}
                    placeholder="e.g. Rofani General Store"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-semibold focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Store Phone Number
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    placeholder="e.g. +254 712 345 678"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>
              </>
            )}
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Country
              </label>
              <input
                type="text"
                value={form.country}
                onChange={(e) => updateField('country', e.target.value)}
                placeholder="e.g. Kenya"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 placeholder:text-slate-500/70 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                City / Town
              </label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => updateField('city', e.target.value)}
                placeholder="e.g. Nairobi"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 placeholder:text-slate-500/70 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Street / Physical Address
              </label>
              <textarea
                rows={2}
                value={form.address}
                onChange={(e) => updateField('address', e.target.value)}
                placeholder="e.g. Moi Avenue, Bazaar Plaza Ground Floor"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 leading-relaxed resize-y break-words placeholder:text-slate-500/70 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Landmark / Directions Note
              </label>
              <input
                type="text"
                value={form.landmarkNote}
                onChange={(e) => updateField('landmarkNote', e.target.value)}
                placeholder="e.g. Opposite National Archives"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 placeholder:text-slate-500/70 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Latitude
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={form.latitude}
                onChange={(e) => handleCoordinateChange('latitude', e.target.value)}
                placeholder="-1.286389"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono placeholder:text-slate-500/70 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Longitude
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={form.longitude}
                onChange={(e) => handleCoordinateChange('longitude', e.target.value)}
                placeholder="36.817223"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono placeholder:text-slate-500/70 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {mapsPreviewUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2">
              <span className="text-slate-300 font-mono break-words min-w-0">
                {hasValidCoordinates
                  ? `Pinned GPS: ${parsedLat}, ${parsedLng}`
                  : `Address Pin: ${[form.address, form.city, form.country].filter(Boolean).join(', ')}`}
              </span>
              <a
                href={mapsPreviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-bold shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Verify Pin on Google Maps</span>
              </a>
            </div>
          )}
        </div>
      )}

      {/* 2. "Are You a Supplier?" & Ordering Toggle */}
      {showSupplierSection && (
        <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                  Are You a Supplier? (B2B Wholesale Ordering)
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Enable this if your store supplies stock or accepts wholesale/bulk ordering requests from business buyers.
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={form.isSupplier}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setForm((prev) => ({
                    ...prev,
                    isSupplier: checked,
                    supplierOrderingEnabled: checked ? prev.supplierOrderingEnabled || true : false,
                  }));
                  setIsDirty(true);
                }}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-700 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600" />
            </label>
          </div>

          {form.isSupplier && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80 text-xs">
              <label className="flex items-center gap-2.5 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.supplierOrderingEnabled}
                  onChange={(e) => updateField('supplierOrderingEnabled', e.target.checked)}
                  className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-amber-500 focus:ring-amber-500 cursor-pointer"
                />
                <span className="font-semibold text-slate-200">Accept Supplier Orders</span>
              </label>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Min Wholesale Order ({symbol})
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.supplierMinOrderAmount}
                  onChange={(e) =>
                    updateField('supplierMinOrderAmount', Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-slate-100 font-mono focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Supplier Lead / Dispatch Note
                </label>
                <input
                  type="text"
                  value={form.supplierOrderNote}
                  onChange={(e) => updateField('supplierOrderNote', e.target.value)}
                  placeholder="e.g. Same-day wholesale dispatch"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Notifications & Backup Email Destination */}
      {showNotifBackupSection && (
        <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-rose-400" />
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                Store Notifications &amp; Backup Email Destination
              </h4>
            </div>
            {onOpenEmailBackupModal && (
              <button
                type="button"
                onClick={onOpenEmailBackupModal}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Mail className="w-3 h-3" />
                <span>Send / Test Backup Email</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-200">Low Stock Threshold</div>
                <div className="text-[11px] text-slate-400">Warn when item stock drops to/below</div>
              </div>
              <input
                type="number"
                min={0}
                max={999}
                value={form.lowStockThreshold}
                onChange={(e) =>
                  updateField('lowStockThreshold', Math.max(0, Number(e.target.value) || 0))
                }
                className="w-20 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-center font-mono font-bold text-rose-300 focus:outline-none focus:border-sky-500"
              />
            </div>

            <label className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-bold text-slate-200">Low-Stock Restock Alerts</div>
                <div className="text-[11px] text-slate-400">Highlight items needing restock</div>
              </div>
              <input
                type="checkbox"
                checked={form.enableRestockAlerts}
                onChange={(e) => updateField('enableRestockAlerts', e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
              />
            </label>

            <label className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-bold text-slate-200">Alert on Sale Edit / Delete</div>
                <div className="text-[11px] text-slate-400">Immediate banner if staff void/edit</div>
              </div>
              <input
                type="checkbox"
                checked={form.alertOnSaleEditDelete}
                onChange={(e) => updateField('alertOnSaleEditDelete', e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
              />
            </label>

            <label className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-bold text-slate-200">Alert on Any Sale + 9 PM Recap</div>
                <div className="text-[11px] text-slate-400">Live sale toast &amp; 9:00 PM summary</div>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  title="Alert on any sale"
                  checked={form.alertOnAnySale}
                  onChange={(e) => updateField('alertOnAnySale', e.target.checked)}
                  className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-sky-500 focus:ring-sky-500 cursor-pointer"
                />
                <input
                  type="checkbox"
                  title="9 PM Daily Summary"
                  checked={form.enable9PmDailySummary}
                  onChange={(e) => updateField('enable9PmDailySummary', e.target.checked)}
                  className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-amber-500 focus:ring-amber-500 cursor-pointer"
                />
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs items-end">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Store Backup Email Destination (Owner Only)
              </label>
              <input
                type="email"
                value={form.backupEmail}
                onChange={(e) => updateField('backupEmail', e.target.value)}
                placeholder="owner@example.com"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono focus:outline-none focus:border-sky-500"
              />
            </div>
            <label className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-bold text-slate-200 text-xs">Daily Auto-Email Backup</span>
              <input
                type="checkbox"
                checked={form.emailAutoBackupEnabled}
                onChange={(e) => updateField('emailAutoBackupEnabled', e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}

      {/* 4. Online Store Settings */}
      {showOnlineStoreSection && (
        <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShoppingBag className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                  Online Storefront Settings
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Configure your store’s public customer storefront name, WhatsApp order line, delivery fees &amp; checkout methods.
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={form.onlineEnabled}
                onChange={(e) => updateField('onlineEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-700 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Online Storefront Title
              </label>
              <input
                type="text"
                value={form.onlineStorefrontName}
                onChange={(e) => updateField('onlineStorefrontName', e.target.value)}
                placeholder="My Shop Online Store"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-semibold placeholder:text-slate-500/70 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                WhatsApp Order Number
              </label>
              <input
                type="text"
                value={form.onlineWhatsappPhone}
                onChange={(e) => updateField('onlineWhatsappPhone', e.target.value)}
                placeholder="e.g. +254 712 345 678"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono placeholder:text-slate-500/70 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Storefront Tagline
              </label>
              <input
                type="text"
                value={form.onlineTagline}
                onChange={(e) => updateField('onlineTagline', e.target.value)}
                placeholder="Fast local delivery & pickup"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 placeholder:text-slate-500/70 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Delivery Fee ({symbol})
              </label>
              <input
                type="number"
                min={0}
                value={form.deliveryFee}
                onChange={(e) => updateField('deliveryFee', Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Free Delivery Above ({symbol}, 0 = always charge)
              </label>
              <input
                type="number"
                min={0}
                value={form.freeDeliveryThreshold}
                onChange={(e) =>
                  updateField('freeDeliveryThreshold', Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2">
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-200">
                <input
                  type="checkbox"
                  checked={form.enableDelivery}
                  onChange={(e) => updateField('enableDelivery', e.target.checked)}
                  className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-sky-500 cursor-pointer"
                />
                <span>Delivery</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-200">
                <input
                  type="checkbox"
                  checked={form.enableStorePickup}
                  onChange={(e) => updateField('enableStorePickup', e.target.checked)}
                  className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-emerald-500 cursor-pointer"
                />
                <span>Store Pickup</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Checkout Payments:
            </span>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer font-semibold text-slate-200">
              <input
                type="checkbox"
                checked={form.acceptMpesa}
                onChange={(e) => updateField('acceptMpesa', e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-emerald-500 cursor-pointer"
              />
              <span>M-Pesa</span>
            </label>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer font-semibold text-slate-200">
              <input
                type="checkbox"
                checked={form.acceptCard}
                onChange={(e) => updateField('acceptCard', e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-sky-500 cursor-pointer"
              />
              <span>Card</span>
            </label>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer font-semibold text-slate-200">
              <input
                type="checkbox"
                checked={form.acceptCashOnDelivery}
                onChange={(e) => updateField('acceptCashOnDelivery', e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-amber-500 cursor-pointer"
              />
              <span>Cash on Delivery</span>
            </label>
          </div>
        </div>
      )}

      {/* Bottom Save Store Settings Bar */}
      <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-[11px] text-slate-400 leading-relaxed">
          {statusMessage ? (
            <span className={statusMessage.type === 'success' ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>
              {statusMessage.text}
            </span>
          ) : showInternalStorePath ? (
            <span>
              Changes are saved strictly to <code className="text-sky-300">stores/{cleanStoreId}</code>.
            </span>
          ) : (
            <span>
              Changes are saved strictly to <strong className="text-slate-200">{activeStoreName}</strong>.
            </span>
          )}
        </p>
        <button
          type="button"
          onClick={handleSaveAll}
          disabled={isSaving}
          className={`w-full sm:w-auto px-5 py-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer shrink-0 shadow-lg ${
            isDirty
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/25'
              : 'bg-sky-600 hover:bg-sky-500 text-white shadow-sky-600/20'
          }`}
        >
          {isSaving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>{isSaving ? 'Saving...' : 'Save Store Settings'}</span>
        </button>
      </div>
        </>
      )}
    </div>
  );
};
