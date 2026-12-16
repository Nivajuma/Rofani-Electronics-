import {
  BusinessTypeId,
  ShopFeaturesConfig,
  StoreLocation,
  StoreNotificationPreferences,
  StoreOnlineStoreSettings,
  StoreSettingsData,
  StoreSubscriptionProfile,
} from '../types';
import { safeGetJSON, safeSetJSON, safeSetRawItem } from './safeStorage';
import { getFromIDB, saveToIDB } from './idbStorage';
import {
  CLIENT_DEMO_STORE_ID,
  OWNER_PRIMARY_STORE_ID,
  UNAUTHENTICATED_SCOPE_ID,
  getActiveTenantStoreId,
  isUnauthenticatedScope,
  readTenantStorageRaw,
  resolveTenantStorageKey,
} from './tenantScope';
import {
  DEFAULT_SHOP_FEATURES,
  getPrintAndTaxStorageKey,
  loadShopFeatures,
  normalizeShopFeatures,
} from './shopFeatures';
import { loadShopProtectionSettings, saveShopProtectionSettingsLocal } from './shopProtectionSettings';
import { getBackupSettings } from '../lib/gmailService';
import {
  isValidBusinessTypeId,
  normalizeBusinessTypesList,
  normalizeCustomBusinessLines,
} from './businessTypes';

export const STORE_SETTINGS_STORAGE_KEY = 'rofani_pos_store_settings';
export const STORE_SETTINGS_UPDATED_EVENT = 'rofani:store-settings-updated';

const PLACEHOLDER_STORE_NAMES = new Set([
  '',
  'rofani pos',
  'my store',
  'online storefront',
  'main store',
  'rofani electronic and boutique',
  'rofani electronics & boutique',
  'rofani electronics and boutique',
]);

export function isPlaceholderStoreName(val?: string | null): boolean {
  const clean = (val || '').trim().toLowerCase();
  return PLACEHOLDER_STORE_NAMES.has(clean);
}

/**
 * Determines whether a store identifier corresponds to the primary/default scope keys
 * (no extra `_${storeId}` suffix appended to settings keys), preventing Super Admin UID
 * vs `'rofani-pos'` key split mismatches.
 */
export function isDefaultTenantSettingsScope(storeId?: string | null): boolean {
  const clean = (storeId || '').trim();
  if (
    !clean ||
    clean === 'default' ||
    clean === 'store-main' ||
    clean === 'active-store' ||
    clean === OWNER_PRIMARY_STORE_ID
  ) {
    return true;
  }
  const activeTenant = getActiveTenantStoreId();
  if (activeTenant === OWNER_PRIMARY_STORE_ID && !clean.includes('_br_')) {
    return true;
  }
  return false;
}

export function normalizeSettingsScopeId(storeId?: string | null): string {
  const clean = (storeId || '').trim();
  if (isDefaultTenantSettingsScope(clean)) {
    return OWNER_PRIMARY_STORE_ID;
  }
  return clean;
}

export function getScopedSettingKey(baseKey: string, storeId?: string | null): string {
  if (isDefaultTenantSettingsScope(storeId)) {
    return baseKey;
  }
  const clean = (storeId || '').trim();
  return `${baseKey}_${clean}`;
}

export function getStoreSettingsStorageKey(storeId?: string | null): string {
  const scope = normalizeSettingsScopeId(storeId);
  if (scope === OWNER_PRIMARY_STORE_ID) {
    return STORE_SETTINGS_STORAGE_KEY;
  }
  return `${STORE_SETTINGS_STORAGE_KEY}_${scope}`;
}

function cleanStr(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function pickNonEmptyString(
  incoming: unknown,
  existing: unknown,
  options?: { treatPlaceholderNameAsEmpty?: boolean }
): string {
  const inc = cleanStr(incoming);
  const ext = cleanStr(existing);
  if (options?.treatPlaceholderNameAsEmpty) {
    if (inc && !isPlaceholderStoreName(inc)) return inc;
    if (ext && !isPlaceholderStoreName(ext)) return ext;
    return inc || ext;
  }
  return inc || ext;
}

function isValidCoord(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * Merges incoming storeSettings/profile data onto existing saved settings WITHOUT
 * clobbering non-empty saved values with blanks or defaults during hydration.
 */
export function mergeStoreSettingsNonEmpty(
  existing: StoreSettingsData,
  incoming: StoreSettingsData
): StoreSettingsData {
  const mergedLat = isValidCoord(incoming.latitude, incoming.longitude)
    ? incoming.latitude
    : isValidCoord(existing.latitude, existing.longitude)
    ? existing.latitude
    : incoming.latitude ?? existing.latitude ?? null;
  const mergedLng = isValidCoord(incoming.latitude, incoming.longitude)
    ? incoming.longitude
    : isValidCoord(existing.latitude, existing.longitude)
    ? existing.longitude
    : incoming.longitude ?? existing.longitude ?? null;

  const mergedNotif: StoreNotificationPreferences | undefined =
    incoming.notificationPreferences || existing.notificationPreferences
      ? {
          lowStockThreshold:
            typeof incoming.notificationPreferences?.lowStockThreshold === 'number'
              ? incoming.notificationPreferences.lowStockThreshold
              : existing.notificationPreferences?.lowStockThreshold ?? 5,
          enableRestockAlerts:
            typeof incoming.notificationPreferences?.enableRestockAlerts === 'boolean'
              ? incoming.notificationPreferences.enableRestockAlerts
              : existing.notificationPreferences?.enableRestockAlerts ?? true,
          alertOnSaleEditDelete:
            typeof incoming.notificationPreferences?.alertOnSaleEditDelete === 'boolean'
              ? incoming.notificationPreferences.alertOnSaleEditDelete
              : existing.notificationPreferences?.alertOnSaleEditDelete ?? true,
          alertOnAnySale:
            typeof incoming.notificationPreferences?.alertOnAnySale === 'boolean'
              ? incoming.notificationPreferences.alertOnAnySale
              : existing.notificationPreferences?.alertOnAnySale ?? false,
          enable9PmDailySummary:
            typeof incoming.notificationPreferences?.enable9PmDailySummary === 'boolean'
              ? incoming.notificationPreferences.enable9PmDailySummary
              : existing.notificationPreferences?.enable9PmDailySummary ?? true,
          updatedAt:
            incoming.notificationPreferences?.updatedAt ||
            existing.notificationPreferences?.updatedAt,
        }
      : undefined;

  const mergedOnline: StoreOnlineStoreSettings | undefined =
    incoming.onlineStoreSettings || existing.onlineStoreSettings
      ? {
          enabled:
            typeof incoming.onlineStoreSettings?.enabled === 'boolean'
              ? incoming.onlineStoreSettings.enabled
              : existing.onlineStoreSettings?.enabled ?? true,
          storefrontName: pickNonEmptyString(
            incoming.onlineStoreSettings?.storefrontName,
            existing.onlineStoreSettings?.storefrontName,
            { treatPlaceholderNameAsEmpty: true }
          ),
          tagline: pickNonEmptyString(
            incoming.onlineStoreSettings?.tagline,
            existing.onlineStoreSettings?.tagline
          ),
          whatsappPhone: pickNonEmptyString(
            incoming.onlineStoreSettings?.whatsappPhone,
            existing.onlineStoreSettings?.whatsappPhone
          ),
          enableDelivery:
            typeof incoming.onlineStoreSettings?.enableDelivery === 'boolean'
              ? incoming.onlineStoreSettings.enableDelivery
              : existing.onlineStoreSettings?.enableDelivery ?? true,
          deliveryFee:
            typeof incoming.onlineStoreSettings?.deliveryFee === 'number'
              ? incoming.onlineStoreSettings.deliveryFee
              : existing.onlineStoreSettings?.deliveryFee ?? 300,
          freeDeliveryThreshold:
            typeof incoming.onlineStoreSettings?.freeDeliveryThreshold === 'number'
              ? incoming.onlineStoreSettings.freeDeliveryThreshold
              : existing.onlineStoreSettings?.freeDeliveryThreshold ?? 3000,
          enableStorePickup:
            typeof incoming.onlineStoreSettings?.enableStorePickup === 'boolean'
              ? incoming.onlineStoreSettings.enableStorePickup
              : existing.onlineStoreSettings?.enableStorePickup ?? true,
          acceptMpesa:
            typeof incoming.onlineStoreSettings?.acceptMpesa === 'boolean'
              ? incoming.onlineStoreSettings.acceptMpesa
              : existing.onlineStoreSettings?.acceptMpesa ?? true,
          acceptCard:
            typeof incoming.onlineStoreSettings?.acceptCard === 'boolean'
              ? incoming.onlineStoreSettings.acceptCard
              : existing.onlineStoreSettings?.acceptCard ?? true,
          acceptCashOnDelivery:
            typeof incoming.onlineStoreSettings?.acceptCashOnDelivery === 'boolean'
              ? incoming.onlineStoreSettings.acceptCashOnDelivery
              : existing.onlineStoreSettings?.acceptCashOnDelivery ?? true,
          updatedAt:
            incoming.onlineStoreSettings?.updatedAt || existing.onlineStoreSettings?.updatedAt,
        }
      : undefined;

  const mergedFeatures: ShopFeaturesConfig | undefined =
    incoming.features || existing.features
      ? normalizeShopFeatures({
          ...DEFAULT_SHOP_FEATURES,
          ...(existing.features || {}),
          ...(incoming.features || {}),
          receiptShopLogoUrl: pickNonEmptyString(
            incoming.features?.receiptShopLogoUrl,
            existing.features?.receiptShopLogoUrl
          ),
        })
      : undefined;

  const resolvedIncomingTill = pickNonEmptyString(
    incoming.paybillTillNumber || incoming.tillNumber || incoming.mpesaTill,
    ''
  );
  const resolvedExistingTill = pickNonEmptyString(
    existing.paybillTillNumber || existing.tillNumber || existing.mpesaTill,
    ''
  );
  const mergedTill = pickNonEmptyString(resolvedIncomingTill, resolvedExistingTill);
  const mergedAddress = pickNonEmptyString(
    incoming.address || incoming.location,
    existing.address || existing.location
  );
  const mergedLocation = pickNonEmptyString(
    incoming.location || incoming.address || incoming.branchLocation,
    existing.location || existing.address || existing.branchLocation
  );

  return {
    ...existing,
    ...incoming,
    storeName: pickNonEmptyString(incoming.storeName, existing.storeName, {
      treatPlaceholderNameAsEmpty: true,
    }),
    phone: pickNonEmptyString(incoming.phone, existing.phone),
    whatsappPhone: pickNonEmptyString(incoming.whatsappPhone, existing.whatsappPhone),
    paybillTillNumber: mergedTill,
    tillNumber: mergedTill,
    mpesaTill: mergedTill,
    kraPin: pickNonEmptyString(incoming.kraPin, existing.kraPin).toUpperCase(),
    receiptLogoUrl: pickNonEmptyString(incoming.receiptLogoUrl, existing.receiptLogoUrl),
    branchLocation: pickNonEmptyString(
      incoming.branchLocation || incoming.location,
      existing.branchLocation || existing.location
    ),
    location: mergedLocation,
    address: mergedAddress,
    city: pickNonEmptyString(incoming.city, existing.city),
    country: pickNonEmptyString(incoming.country, existing.country) || 'Kenya',
    landmarkNote: pickNonEmptyString(incoming.landmarkNote, existing.landmarkNote),
    latitude: mergedLat,
    longitude: mergedLng,
    googleMapsUrl: pickNonEmptyString(incoming.googleMapsUrl, existing.googleMapsUrl),
    businessType: (incoming.businessType || existing.businessType) as BusinessTypeId | undefined,
    businessTypes: (() => {
      const incList = Array.isArray(incoming.businessTypes)
        ? incoming.businessTypes.filter((v) => isValidBusinessTypeId(v))
        : [];
      const extList = Array.isArray(existing.businessTypes)
        ? existing.businessTypes.filter((v) => isValidBusinessTypeId(v))
        : [];
      if (incList.length > 0) {
        return normalizeBusinessTypesList(incList, incoming.businessType || existing.businessType);
      }
      if (extList.length > 0) {
        return normalizeBusinessTypesList(extList, existing.businessType || incoming.businessType);
      }
      const primary = incoming.businessType || existing.businessType;
      return isValidBusinessTypeId(primary) ? [primary] : undefined;
    })(),
    customBusinessLines: (() => {
      const incCustom = normalizeCustomBusinessLines(incoming.customBusinessLines);
      const extCustom = normalizeCustomBusinessLines(existing.customBusinessLines);
      if (incCustom.length > 0) return incCustom;
      if (extCustom.length > 0) return extCustom;
      return Array.isArray(incoming.customBusinessLines) || Array.isArray(existing.customBusinessLines)
        ? []
        : undefined;
    })(),
    notificationPreferences: mergedNotif,
    backupEmail: pickNonEmptyString(incoming.backupEmail, existing.backupEmail),
    emailAutoBackupEnabled:
      typeof incoming.emailAutoBackupEnabled === 'boolean'
        ? incoming.emailAutoBackupEnabled
        : existing.emailAutoBackupEnabled,
    backupScheduleTime: pickNonEmptyString(
      incoming.backupScheduleTime,
      existing.backupScheduleTime
    ),
    onlineStoreSettings: mergedOnline,
    features: mergedFeatures,
    isSupplier:
      typeof incoming.isSupplier === 'boolean' ? incoming.isSupplier : existing.isSupplier,
    supplierOrderingEnabled:
      typeof incoming.supplierOrderingEnabled === 'boolean'
        ? incoming.supplierOrderingEnabled
        : existing.supplierOrderingEnabled,
    supplierMinOrderAmount:
      typeof incoming.supplierMinOrderAmount === 'number'
        ? incoming.supplierMinOrderAmount
        : existing.supplierMinOrderAmount,
    supplierOrderNote: pickNonEmptyString(incoming.supplierOrderNote, existing.supplierOrderNote),
    updatedAt: incoming.updatedAt || existing.updatedAt,
  };
}

function readLegacySettingWithUidFallback<T>(
  baseKey: string,
  storeId: string | null | undefined,
  defaultValue: T,
  validator?: (v: any) => boolean
): T {
  const canonicalKey = getScopedSettingKey(baseKey, storeId);
  const direct = safeGetJSON<T>(canonicalKey, defaultValue, validator);
  if (
    direct !== defaultValue &&
    !(typeof direct === 'string' && direct.trim() === '')
  ) {
    return direct;
  }
  const rawStoreId = (storeId || '').trim();
  if (rawStoreId && `${baseKey}_${rawStoreId}` !== canonicalKey) {
    const suffixed = safeGetJSON<T>(`${baseKey}_${rawStoreId}`, defaultValue, validator);
    if (
      suffixed !== defaultValue &&
      !(typeof suffixed === 'string' && suffixed.trim() === '')
    ) {
      return suffixed;
    }
  }
  return direct;
}

function readStoredSettingsRawForScope(scope: string, key: string): StoreSettingsData | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage && !isUnauthenticatedScope(scope)) {
      const explicitRaw = readTenantStorageRaw(key, scope);
      if (explicitRaw) {
        const parsed = JSON.parse(explicitRaw);
        if (parsed && typeof parsed === 'object') return parsed as StoreSettingsData;
      }
      const directRaw = window.localStorage.getItem(resolveTenantStorageKey(key, scope));
      if (directRaw) {
        const parsed = JSON.parse(directRaw);
        if (parsed && typeof parsed === 'object') return parsed as StoreSettingsData;
      }
    }
  } catch {}
  return safeGetJSON<StoreSettingsData | null>(key, null);
}

/**
 * Loads the authoritative saved StoreSettingsData for `storeId` by reading:
 * 1) Dedicated `rofani_pos_store_settings` object
 * 2) Individual mirrored legacy/component keys
 * 3) Optional cloud `StoreSubscriptionProfile` + `StoreLocation`
 *
 * Non-empty saved fields are never overwritten by blank/default values.
 */
export function loadUnifiedStoreSettings(
  storeId?: string | null,
  profile?: StoreSubscriptionProfile | null,
  storeLocation?: StoreLocation | null
): StoreSettingsData {
  const scope = normalizeSettingsScopeId(storeId || profile?.id);
  const isStr = (v: any) => typeof v === 'string';

  const storedObj =
    readStoredSettingsRawForScope(scope, STORE_SETTINGS_STORAGE_KEY) ||
    readStoredSettingsRawForScope(scope, getStoreSettingsStorageKey(scope));
  const rawStoreId = (storeId || '').trim();
  const uidObj =
    rawStoreId && rawStoreId !== scope
      ? readStoredSettingsRawForScope(rawStoreId, STORE_SETTINGS_STORAGE_KEY) ||
        safeGetJSON<StoreSettingsData | null>(`${STORE_SETTINGS_STORAGE_KEY}_${rawStoreId}`, null)
      : null;

  const savedStoreName =
    readLegacySettingWithUidFallback<string>('retail_pos_store_name', storeId, '', isStr) ||
    readLegacySettingWithUidFallback<string>('rofani_settings_shop_name', storeId, '', isStr);
  const savedPhone =
    readLegacySettingWithUidFallback<string>('retail_pos_store_phone', storeId, '', isStr) ||
    readLegacySettingWithUidFallback<string>('rofani_settings_phone', storeId, '', isStr);
  const savedPaybill = readLegacySettingWithUidFallback<string>(
    'retail_pos_store_paybill',
    storeId,
    '',
    isStr
  );
  const savedPrintTax = safeGetJSON<{ kraPinNumber?: string } | null>(
    getPrintAndTaxStorageKey(scope),
    null
  );
  const savedKraPin =
    readLegacySettingWithUidFallback<string>('retail_pos_kra_pin', storeId, '', isStr) ||
    cleanStr(savedPrintTax?.kraPinNumber);
  const savedBranch = readLegacySettingWithUidFallback<string>(
    'rofani_settings_branch',
    storeId,
    '',
    isStr
  );
  const savedBusinessType =
    readLegacySettingWithUidFallback<BusinessTypeId | ''>('rofani_pos_business_type', storeId, '') ||
    safeGetJSON<BusinessTypeId | ''>('rofani_pos_business_type', '');
  const savedBusinessTypes = readLegacySettingWithUidFallback<BusinessTypeId[]>(
    'rofani_pos_business_types',
    storeId,
    [],
    (v) => Array.isArray(v)
  );
  const legacyUnscopedBusinessTypes = safeGetJSON<BusinessTypeId[]>(
    'rofani_pos_business_types',
    [],
    (v) => Array.isArray(v)
  );
  const resolvedSavedBusinessTypes =
    savedBusinessTypes.length > 0 ? savedBusinessTypes : legacyUnscopedBusinessTypes;
  const savedCustomBusinessLines = normalizeCustomBusinessLines(
    readLegacySettingWithUidFallback<string[]>(
      'rofani_pos_custom_business_lines',
      storeId,
      [],
      (v) => Array.isArray(v)
    )
  );
  const legacyUnscopedCustomLines = normalizeCustomBusinessLines(
    safeGetJSON<string[]>('rofani_pos_custom_business_lines', [], (v) => Array.isArray(v))
  );
  const resolvedSavedCustomLines =
    savedCustomBusinessLines.length > 0 ? savedCustomBusinessLines : legacyUnscopedCustomLines;
  const savedBackupEmail = safeGetJSON<string>('rofani_pos_backup_email', '', isStr);
  const backupCfg = getBackupSettings();
  const controls = loadShopProtectionSettings(scope);
  const localLowStock = readLegacySettingWithUidFallback<number>(
    'rofani_settings_low_stock_threshold',
    storeId,
    5,
    (v) => typeof v === 'number'
  );
  const localRestock = readLegacySettingWithUidFallback<boolean>(
    'rofani_settings_restock_alerts',
    storeId,
    true,
    (v) => typeof v === 'boolean'
  );
  const localFeatures = loadShopFeatures(scope);

  const fromLocalLegacy: StoreSettingsData = {
    storeName: savedStoreName || storeLocation?.name || '',
    phone: savedPhone || storeLocation?.phone || '',
    whatsappPhone: storeLocation?.whatsappPhone || '',
    paybillTillNumber: savedPaybill,
    kraPin: savedKraPin.toUpperCase(),
    receiptLogoUrl: localFeatures.receiptShopLogoUrl || '',
    branchLocation: savedBranch,
    address: storeLocation?.address || '',
    city: storeLocation?.city || '',
    country: storeLocation?.country || 'Kenya',
    landmarkNote: storeLocation?.landmarkNote || '',
    latitude: storeLocation?.latitude ?? null,
    longitude: storeLocation?.longitude ?? null,
    googleMapsUrl: storeLocation?.googleMapsUrl || '',
    businessType: (
      resolvedSavedBusinessTypes[0] ||
      savedBusinessType ||
      undefined
    ) as BusinessTypeId | undefined,
    businessTypes:
      resolvedSavedBusinessTypes.length > 0
        ? normalizeBusinessTypesList(resolvedSavedBusinessTypes, savedBusinessType)
        : isValidBusinessTypeId(savedBusinessType)
        ? [savedBusinessType]
        : undefined,
    customBusinessLines: resolvedSavedCustomLines.length > 0 ? resolvedSavedCustomLines : undefined,
    notificationPreferences: {
      lowStockThreshold: localLowStock,
      enableRestockAlerts: localRestock,
      alertOnSaleEditDelete: controls.alertOnSaleEditDelete,
      alertOnAnySale: controls.alertOnAnySale,
      enable9PmDailySummary: controls.enable9PmDailySummary,
    },
    backupEmail: savedBackupEmail || backupCfg.recipientEmail || '',
    emailAutoBackupEnabled: backupCfg.enabled,
    onlineStoreSettings: storeLocation?.whatsappPhone
      ? {
          enabled: true,
          storefrontName: savedStoreName || storeLocation?.name || 'Rofani POS',
          tagline: 'Order quality products online with instant M-Pesa delivery or store pickup.',
          whatsappPhone: storeLocation.whatsappPhone,
          enableDelivery: true,
          deliveryFee: 300,
          freeDeliveryThreshold: 3000,
          enableStorePickup: true,
          acceptMpesa: true,
          acceptCard: true,
          acceptCashOnDelivery: true,
        }
      : undefined,
    features: localFeatures,
  };

  let combined = mergeStoreSettingsNonEmpty(fromLocalLegacy, uidObj || {});
  combined = mergeStoreSettingsNonEmpty(combined, storedObj || {});

  if (profile) {
    const resolvedProfTill =
      profile.storeSettings?.paybillTillNumber ||
      profile.storeSettings?.tillNumber ||
      profile.storeSettings?.mpesaTill ||
      profile.mpesaShortcode ||
      profile.tillNumber ||
      profile.mpesaTill ||
      '';
    const resolvedProfAddress =
      profile.storeSettings?.address ||
      profile.locationPin?.address ||
      profile.branchAddress ||
      profile.address ||
      profile.location ||
      profile.storeSettings?.location ||
      profile.storeSettings?.branchLocation ||
      '';
    const profileDirect: StoreSettingsData = {
      ...(profile.storeSettings || {}),
      storeName: profile.storeSettings?.storeName || profile.storeName,
      phone: profile.storeSettings?.phone || profile.phone,
      whatsappPhone:
        profile.storeSettings?.whatsappPhone ||
        profile.onlineStoreSettings?.whatsappPhone ||
        profile.phone,
      paybillTillNumber: resolvedProfTill,
      tillNumber: resolvedProfTill,
      mpesaTill: resolvedProfTill,
      kraPin: (profile.storeSettings?.kraPin || profile.kraPin || '').toUpperCase(),
      receiptLogoUrl:
        profile.storeSettings?.receiptLogoUrl || profile.features?.receiptShopLogoUrl || '',
      branchLocation:
        profile.storeSettings?.branchLocation ||
        profile.location ||
        profile.branchAddress ||
        profile.locationPin?.address ||
        '',
      location:
        profile.storeSettings?.location ||
        profile.location ||
        resolvedProfAddress,
      address: resolvedProfAddress,
      city:
        profile.storeSettings?.city || profile.locationPin?.city || profile.branchCity || '',
      country: profile.storeSettings?.country || profile.locationPin?.country || 'Kenya',
      landmarkNote:
        profile.storeSettings?.landmarkNote || profile.locationPin?.landmarkNote || '',
      latitude:
        profile.storeSettings?.latitude ?? profile.locationPin?.latitude ?? null,
      longitude:
        profile.storeSettings?.longitude ?? profile.locationPin?.longitude ?? null,
      googleMapsUrl:
        profile.storeSettings?.googleMapsUrl || profile.locationPin?.googleMapsUrl || '',
      businessType:
        profile.storeSettings?.businessType ||
        profile.businessTypes?.[0] ||
        profile.storeSettings?.businessTypes?.[0] ||
        profile.businessType,
      businessTypes:
        Array.isArray(profile.storeSettings?.businessTypes) && profile.storeSettings!.businessTypes!.length > 0
          ? normalizeBusinessTypesList(profile.storeSettings!.businessTypes, profile.businessType)
          : Array.isArray(profile.businessTypes) && profile.businessTypes.length > 0
          ? normalizeBusinessTypesList(profile.businessTypes, profile.businessType)
          : isValidBusinessTypeId(profile.storeSettings?.businessType || profile.businessType)
          ? [profile.storeSettings?.businessType || profile.businessType!]
          : undefined,
      customBusinessLines:
        Array.isArray(profile.storeSettings?.customBusinessLines) &&
        profile.storeSettings!.customBusinessLines!.length > 0
          ? normalizeCustomBusinessLines(profile.storeSettings!.customBusinessLines)
          : Array.isArray(profile.customBusinessLines) && profile.customBusinessLines.length > 0
          ? normalizeCustomBusinessLines(profile.customBusinessLines)
          : undefined,
      notificationPreferences:
        profile.notificationPreferences || profile.storeSettings?.notificationPreferences,
      backupEmail: profile.storeSettings?.backupEmail || profile.backupEmail,
      emailAutoBackupEnabled:
        typeof profile.emailAutoBackupEnabled === 'boolean'
          ? profile.emailAutoBackupEnabled
          : profile.storeSettings?.emailAutoBackupEnabled,
      backupScheduleTime:
        profile.backupScheduleTime || profile.storeSettings?.backupScheduleTime,
      onlineStoreSettings:
        profile.onlineStoreSettings || profile.storeSettings?.onlineStoreSettings,
      features: profile.features || profile.storeSettings?.features,
      isSupplier:
        typeof profile.isSupplier === 'boolean'
          ? profile.isSupplier
          : profile.storeSettings?.isSupplier,
      supplierOrderingEnabled:
        typeof profile.supplierOrderingEnabled === 'boolean'
          ? profile.supplierOrderingEnabled
          : profile.storeSettings?.supplierOrderingEnabled,
      supplierMinOrderAmount:
        typeof profile.supplierMinOrderAmount === 'number'
          ? profile.supplierMinOrderAmount
          : profile.storeSettings?.supplierMinOrderAmount,
      supplierOrderNote:
        profile.supplierOrderNote ?? profile.storeSettings?.supplierOrderNote,
      updatedAt: profile.storeSettings?.updatedAt || profile.updatedAt,
    };

    // Keep whichever side (local vs cloud) has non-empty values, preferring non-empty saved values
    // and favoring newer timestamps when both sides have distinct non-empty values.
    const localUpdatedMs = Date.parse(combined.updatedAt || '');
    const cloudUpdatedMs = Date.parse(profileDirect.updatedAt || '');
    if (
      Number.isFinite(cloudUpdatedMs) &&
      (!Number.isFinite(localUpdatedMs) || cloudUpdatedMs >= localUpdatedMs)
    ) {
      combined = mergeStoreSettingsNonEmpty(combined, profileDirect);
    } else {
      combined = mergeStoreSettingsNonEmpty(profileDirect, combined);
    }
  }

  return combined;
}

export interface SaveUnifiedStoreSettingsOptions {
  /** Fields the user explicitly edited or cleared in the form (allows clearing optional strings like PIN or logo) */
  allowClearKeys?: Array<keyof StoreSettingsData>;
}

/**
 * Immediately saves `patch` merged into the store's `storeSettings` record in BOTH:
 * - unified `rofani_pos_store_settings` (+ IndexedDB mirror via safeSetJSON)
 * - all individual legacy/component storage keys
 *
 * Returns `{ saved: boolean; quotaExceeded: boolean; settings: StoreSettingsData }`.
 */
export function saveUnifiedStoreSettingsLocal(
  storeId: string | null | undefined,
  patch: Partial<StoreSettingsData>,
  options?: SaveUnifiedStoreSettingsOptions
): { saved: boolean; quotaExceeded: boolean; settings: StoreSettingsData } {
  const scope = normalizeSettingsScopeId(storeId);
  const existing = loadUnifiedStoreSettings(scope);
  const nowIso = new Date().toISOString();

  let next = mergeStoreSettingsNonEmpty(existing, {
    ...patch,
    updatedAt: patch.updatedAt || nowIso,
  });

  // Allow explicit user clears (e.g., removing logo or clearing optional PIN/phone/notes)
  if (options?.allowClearKeys && options.allowClearKeys.length > 0) {
    next = { ...next };
    for (const k of options.allowClearKeys) {
      if (k in patch) {
        (next as any)[k] = (patch as any)[k];
        if (k === 'paybillTillNumber') {
          next.tillNumber = (patch as any)[k];
          next.mpesaTill = (patch as any)[k];
        } else if (k === 'address') {
          next.location = (patch as any)[k];
        }
      }
    }
  }

  const activeScope = getActiveTenantStoreId();
  if (
    isUnauthenticatedScope(activeScope) &&
    scope !== CLIENT_DEMO_STORE_ID &&
    scope === UNAUTHENTICATED_SCOPE_ID
  ) {
    return { saved: false, quotaExceeded: false, settings: next };
  }

  let allSaved = true;
  const track = (ok: boolean) => {
    if (!ok) allSaved = false;
  };

  track(safeSetJSON(getStoreSettingsStorageKey(scope), next));

  // Also persist directly under explicit target scope in BOTH localStorage and IndexedDB
  // so settings survive reloads, service worker updates, and UID/primary scope switches.
  if (!isUnauthenticatedScope(scope)) {
    const serialized = JSON.stringify(next);
    safeSetRawItem(resolveTenantStorageKey(STORE_SETTINGS_STORAGE_KEY, scope), serialized);
    saveToIDB(resolveTenantStorageKey(STORE_SETTINGS_STORAGE_KEY, scope), next).catch(() => {});
    saveToIDB(`rofani_idb_store_settings_${scope}`, next).catch(() => {});
    const rawId = (storeId || '').trim();
    if (rawId && rawId !== scope && !isUnauthenticatedScope(rawId)) {
      safeSetRawItem(resolveTenantStorageKey(STORE_SETTINGS_STORAGE_KEY, rawId), serialized);
      saveToIDB(resolveTenantStorageKey(STORE_SETTINGS_STORAGE_KEY, rawId), next).catch(() => {});
      saveToIDB(`rofani_idb_store_settings_${rawId}`, next).catch(() => {});
    }
  }

  if (typeof next.storeName === 'string' && next.storeName.trim()) {
    track(safeSetJSON(getScopedSettingKey('retail_pos_store_name', scope), next.storeName.trim()));
    track(safeSetJSON(getScopedSettingKey('rofani_settings_shop_name', scope), next.storeName.trim()));
  }

  if (typeof next.phone === 'string' && ('phone' in patch || options?.allowClearKeys?.includes('phone'))) {
    track(safeSetJSON(getScopedSettingKey('retail_pos_store_phone', scope), next.phone.trim()));
    track(safeSetJSON(getScopedSettingKey('rofani_settings_phone', scope), next.phone.trim()));
  }

  if (
    typeof next.paybillTillNumber === 'string' &&
    ('paybillTillNumber' in patch ||
      'tillNumber' in patch ||
      'mpesaTill' in patch ||
      options?.allowClearKeys?.includes('paybillTillNumber'))
  ) {
    track(
      safeSetJSON(
        getScopedSettingKey('retail_pos_store_paybill', scope),
        next.paybillTillNumber.trim()
      )
    );
  }

  if (typeof next.kraPin === 'string' && ('kraPin' in patch || options?.allowClearKeys?.includes('kraPin'))) {
    const cleanPin = next.kraPin.trim().toUpperCase();
    track(safeSetJSON(getScopedSettingKey('retail_pos_kra_pin', scope), cleanPin));
    const printKey = getPrintAndTaxStorageKey(scope);
    const curPrint = safeGetJSON<Record<string, any>>(printKey, {});
    track(
      safeSetJSON(printKey, {
        ...curPrint,
        kraPinNumber: cleanPin,
      })
    );
  }

  if (
    (typeof next.branchLocation === 'string' && 'branchLocation' in patch) ||
    (typeof next.address === 'string' && 'address' in patch) ||
    (typeof next.location === 'string' && 'location' in patch)
  ) {
    const branchText = (next.branchLocation || next.location || next.address || '').trim();
    track(safeSetJSON(getScopedSettingKey('rofani_settings_branch', scope), branchText));
  }

  if (next.businessTypes && next.businessTypes.length > 0) {
    const cleanTypes = normalizeBusinessTypesList(next.businessTypes, next.businessType);
    next.businessTypes = cleanTypes;
    next.businessType = cleanTypes[0];
    track(safeSetJSON(getScopedSettingKey('rofani_pos_business_types', scope), cleanTypes));
    track(safeSetJSON('rofani_pos_business_types', cleanTypes));
    track(safeSetJSON(getScopedSettingKey('rofani_pos_business_type', scope), cleanTypes[0]));
    track(safeSetJSON('rofani_pos_business_type', cleanTypes[0]));
  } else if (next.businessType) {
    const cleanTypes = normalizeBusinessTypesList([next.businessType], next.businessType);
    next.businessTypes = cleanTypes;
    track(safeSetJSON(getScopedSettingKey('rofani_pos_business_types', scope), cleanTypes));
    track(safeSetJSON('rofani_pos_business_types', cleanTypes));
    track(safeSetJSON(getScopedSettingKey('rofani_pos_business_type', scope), cleanTypes[0]));
    track(safeSetJSON('rofani_pos_business_type', cleanTypes[0]));
  }

  if (
    Array.isArray(next.customBusinessLines) &&
    ('customBusinessLines' in patch || options?.allowClearKeys?.includes('customBusinessLines'))
  ) {
    const cleanCustom = normalizeCustomBusinessLines(next.customBusinessLines);
    next.customBusinessLines = cleanCustom;
    track(
      safeSetJSON(getScopedSettingKey('rofani_pos_custom_business_lines', scope), cleanCustom)
    );
    track(safeSetJSON('rofani_pos_custom_business_lines', cleanCustom));
  }

  if (next.backupEmail && next.backupEmail.trim()) {
    track(safeSetJSON('rofani_pos_backup_email', next.backupEmail.trim()));
  }

  if (next.notificationPreferences) {
    track(
      safeSetJSON(
        getScopedSettingKey('rofani_settings_low_stock_threshold', scope),
        Math.max(0, Number(next.notificationPreferences.lowStockThreshold) || 0)
      )
    );
    track(
      safeSetJSON(
        getScopedSettingKey('rofani_settings_restock_alerts', scope),
        Boolean(next.notificationPreferences.enableRestockAlerts)
      )
    );
    const curControls = loadShopProtectionSettings(scope);
    saveShopProtectionSettingsLocal(
      {
        ...curControls,
        alertOnSaleEditDelete: Boolean(next.notificationPreferences.alertOnSaleEditDelete),
        alertOnAnySale: Boolean(next.notificationPreferences.alertOnAnySale),
        enable9PmDailySummary: Boolean(next.notificationPreferences.enable9PmDailySummary),
      },
      scope
    );
  }

  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent(STORE_SETTINGS_UPDATED_EVENT, {
          detail: { storeId: scope, settings: next, saved: allSaved },
        })
      );
    } catch {}
  }

  return {
    saved: allSaved,
    quotaExceeded: !allSaved,
    settings: next,
  };
}

/**
 * Reads persisted StoreSettingsData from IndexedDB across canonical and raw store keys.
 */
export async function readStoreSettingsFromIDB(
  storeId?: string | null
): Promise<StoreSettingsData | null> {
  const cleanRaw = (storeId || '').trim();
  const scope = normalizeSettingsScopeId(cleanRaw);
  const candidateKeys = Array.from(
    new Set(
      [
        scope && !isUnauthenticatedScope(scope) ? `rofani_idb_store_settings_${scope}` : '',
        cleanRaw && !isUnauthenticatedScope(cleanRaw) ? `rofani_idb_store_settings_${cleanRaw}` : '',
        scope && !isUnauthenticatedScope(scope)
          ? resolveTenantStorageKey(STORE_SETTINGS_STORAGE_KEY, scope)
          : '',
        cleanRaw && !isUnauthenticatedScope(cleanRaw)
          ? resolveTenantStorageKey(STORE_SETTINGS_STORAGE_KEY, cleanRaw)
          : '',
        scope && !isUnauthenticatedScope(scope)
          ? resolveTenantStorageKey(getStoreSettingsStorageKey(scope), scope)
          : '',
      ].filter(Boolean)
    )
  );

  let merged: StoreSettingsData | null = null;
  for (const key of candidateKeys) {
    try {
      const val = (await getFromIDB(key)) as StoreSettingsData | null;
      if (val && typeof val === 'object') {
        merged = merged ? mergeStoreSettingsNonEmpty(merged, val) : val;
      }
    } catch {}
  }
  return merged;
}

/**
 * Hydrates StoreSettingsData from IndexedDB, localStorage, and optional cloud StoreSubscriptionProfile,
 * preserving all non-empty saved values and repairing localStorage if cleared by a browser/SW reload.
 */
export async function hydrateUnifiedStoreSettingsFromIDB(
  storeId?: string | null,
  profile?: StoreSubscriptionProfile | null,
  storeLocation?: StoreLocation | null
): Promise<StoreSettingsData> {
  const localAndCloud = loadUnifiedStoreSettings(storeId, profile, storeLocation);
  const idbSettings = await readStoreSettingsFromIDB(storeId || profile?.id);
  if (!idbSettings) {
    return localAndCloud;
  }

  const localTs = Date.parse(localAndCloud.updatedAt || '');
  const idbTs = Date.parse(idbSettings.updatedAt || '');
  const merged =
    Number.isFinite(idbTs) && (!Number.isFinite(localTs) || idbTs >= localTs)
      ? mergeStoreSettingsNonEmpty(localAndCloud, idbSettings)
      : mergeStoreSettingsNonEmpty(idbSettings, localAndCloud);

  const scope = normalizeSettingsScopeId(storeId || profile?.id);
  if (!isUnauthenticatedScope(scope)) {
    try {
      safeSetRawItem(
        resolveTenantStorageKey(STORE_SETTINGS_STORAGE_KEY, scope),
        JSON.stringify(merged)
      );
    } catch {}
  }

  return merged;
}
