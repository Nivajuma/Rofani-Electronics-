import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  Filter,
  History,
  MessageCircle,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Square,
  Users,
  X,
} from 'lucide-react';
import { Customer, Transaction } from '../../types';
import { buildWhatsAppLink } from '../../utils/whatsappShare';
import { useCurrency } from '../../utils/currency';
import {
  BULK_SMS_TEMPLATES,
  BulkSmsCampaignLog,
  buildPhoneSmsUri,
  calculateSmsSegments,
  countCustomerPurchases,
  getCustomerBalanceDue,
  interpolateSmsTemplate,
  loadBulkSmsLogsLocal,
  resolveCustomerBestPhone,
  saveBulkSmsLogLocal,
} from '../../utils/bulkSms';
import { resolveCustomerCreditDueInfo } from '../../utils/creditDueDate';

export type BulkSmsAudienceFilter = 'all' | 'credit' | 'repeat' | 'manual';

interface BulkCustomerSmsModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeId: string;
  storeName: string;
  customers: Customer[];
  transactions: Transaction[];
  initialSelectedCustomerIds?: string[];
  initialFilter?: BulkSmsAudienceFilter;
}

interface EnrichedCustomerRecipient {
  customer: Customer;
  e164: string;
  localDisplay: string;
  digits254: string;
  hasValidPhone: boolean;
  rawPhone: string;
  balanceDue: number;
  dueDateDisplay: string;
  dueBadgeText: string;
  isOverdueDueDate: boolean;
  purchaseCount: number;
  isRepeatBuyer: boolean;
}

interface GatewayStatusInfo {
  checked: boolean;
  configured: boolean;
  provider: string;
  missingEnv: string[];
}

export const BulkCustomerSmsModal: React.FC<BulkCustomerSmsModalProps> = ({
  isOpen,
  onClose,
  storeId,
  storeName,
  customers,
  transactions,
  initialSelectedCustomerIds,
  initialFilter = 'all',
}) => {
  const { formatMoney, symbol } = useCurrency();
  const effectiveShopName = (storeName || 'Our Shop').trim() || 'Our Shop';

  const [audienceFilter, setAudienceFilter] = useState<BulkSmsAudienceFilter>(initialFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(BULK_SMS_TEMPLATES[0].id);
  const [messageTemplate, setMessageTemplate] = useState<string>(BULK_SMS_TEMPLATES[0].body);
  const [senderIdOverride, setSenderIdOverride] = useState<string>('');
  const [queueSentIds, setQueueSentIds] = useState<Set<string>>(() => new Set());
  const [campaignLogs, setCampaignLogs] = useState<BulkSmsCampaignLog[]>(() =>
    loadBulkSmsLogsLocal(storeId)
  );
  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatusInfo>({
    checked: false,
    configured: false,
    provider: 'africastalking',
    missingEnv: [],
  });
  const [isSendingGateway, setIsSendingGateway] = useState(false);
  const [gatewayResultBanner, setGatewayResultBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    title: string;
    detail: string;
    failedList?: Array<{ name: string; phone: string; error: string }>;
  } | null>(null);
  const [showLogsDrawer, setShowLogsDrawer] = useState(false);
  const [showSkippedList, setShowSkippedList] = useState(false);

  const enrichedRecipients = useMemo<EnrichedCustomerRecipient[]>(() => {
    const purchaseCounts = countCustomerPurchases(customers, transactions);
    return customers.map((customer) => {
      const phoneInfo = resolveCustomerBestPhone(customer);
      const balanceDue = getCustomerBalanceDue(customer);
      const dueInfo = balanceDue > 0 ? resolveCustomerCreditDueInfo(customer, transactions) : null;
      const txCount = purchaseCounts.get(customer.id) || 0;
      const isRepeatBuyer = txCount >= 2 || ((customer.totalPurchases || 0) > 0 && txCount >= 1);
      return {
        customer,
        e164: phoneInfo.e164,
        localDisplay: phoneInfo.localDisplay,
        digits254: phoneInfo.digits254,
        hasValidPhone: phoneInfo.valid,
        rawPhone: phoneInfo.raw,
        balanceDue,
        dueDateDisplay: dueInfo?.status.hasDueDate ? dueInfo.status.reminderDuePhrase : '',
        dueBadgeText: dueInfo?.status.hasDueDate ? dueInfo.status.badgeText : '',
        isOverdueDueDate: Boolean(dueInfo?.status.isOverdue),
        purchaseCount: txCount,
        isRepeatBuyer,
      };
    });
  }, [customers, transactions]);

  const validRecipients = useMemo(
    () => enrichedRecipients.filter((r) => r.hasValidPhone),
    [enrichedRecipients]
  );

  const skippedInvalidRecipients = useMemo(
    () => enrichedRecipients.filter((r) => !r.hasValidPhone),
    [enrichedRecipients]
  );

  const audienceCounts = useMemo(() => {
    const credit = validRecipients.filter((r) => r.balanceDue > 0).length;
    const repeat = validRecipients.filter((r) => r.isRepeatBuyer).length;
    return {
      all: validRecipients.length,
      credit,
      repeat,
      manual: selectedIds.size,
    };
  }, [validRecipients, selectedIds.size]);

  const filteredValidRecipients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return validRecipients.filter((r) => {
      if (audienceFilter === 'credit' && r.balanceDue <= 0) return false;
      if (audienceFilter === 'repeat' && !r.isRepeatBuyer) return false;
      if (q) {
        const hay = `${r.customer.name} ${r.e164} ${r.rawPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [validRecipients, audienceFilter, searchQuery]);

  // Reset/initialize selection & load logs when opened or store changes
  useEffect(() => {
    if (!isOpen) return;
    setCampaignLogs(loadBulkSmsLogsLocal(storeId));
    setGatewayResultBanner(null);
    setQueueSentIds(new Set());

    if (initialSelectedCustomerIds && initialSelectedCustomerIds.length > 0) {
      const validSet = new Set(validRecipients.map((r) => r.customer.id));
      const matched = initialSelectedCustomerIds.filter((id) => validSet.has(id));
      setAudienceFilter('manual');
      setSelectedIds(new Set(matched));
    } else {
      const nextFilter = initialFilter || 'all';
      setAudienceFilter(nextFilter);
      const initialMatching = validRecipients.filter((r) => {
        if (nextFilter === 'credit') return r.balanceDue > 0;
        if (nextFilter === 'repeat') return r.isRepeatBuyer;
        return true;
      });
      setSelectedIds(new Set(initialMatching.map((r) => r.customer.id)));
    }
  }, [isOpen, storeId, initialSelectedCustomerIds, initialFilter, validRecipients.length]);

  // Check server gateway readiness silently
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/sms/bulk', { method: 'GET' })
      .then((resp) => resp.json())
      .then((data) => {
        if (!active || !data) return;
        setGatewayStatus({
          checked: true,
          configured: Boolean(data.configured),
          provider: String(data.provider || 'africastalking'),
          missingEnv: Array.isArray(data.missingEnv) ? data.missingEnv : [],
        });
      })
      .catch(() => {
        if (!active) return;
        setGatewayStatus({
          checked: true,
          configured: false,
          provider: 'africastalking',
          missingEnv: ['SMS_API_KEY', 'SMS_USERNAME'],
        });
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleSelectAudienceFilter = (nextFilter: BulkSmsAudienceFilter) => {
    setAudienceFilter(nextFilter);
    if (nextFilter === 'manual') return;
    const matchingIds = validRecipients
      .filter((r) => {
        if (nextFilter === 'credit') return r.balanceDue > 0;
        if (nextFilter === 'repeat') return r.isRepeatBuyer;
        return true;
      })
      .map((r) => r.customer.id);
    setSelectedIds(new Set(matchingIds));
  };

  const selectedRecipients = useMemo(
    () => validRecipients.filter((r) => selectedIds.has(r.customer.id)),
    [validRecipients, selectedIds]
  );

  const toggleRecipient = (customerId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(customerId)) next.delete(customerId);
      else next.add(customerId);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredValidRecipients.forEach((r) => next.add(r.customer.id));
      return next;
    });
  };

  const clearAllSelection = () => {
    setSelectedIds(new Set());
  };

  const applyTemplate = (tplId: string) => {
    const tpl = BULK_SMS_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setSelectedTemplateId(tpl.id);
    setMessageTemplate(tpl.body);
  };

  const insertToken = (token: string) => {
    setMessageTemplate((prev) => {
      const sep = prev && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : '';
      return `${prev}${sep}${token}`;
    });
  };

  const previewSample = useMemo(() => {
    const first = selectedRecipients[0] || validRecipients[0];
    if (!first) {
      return interpolateSmsTemplate(messageTemplate, {
        customerName: 'Amina',
        shopName: effectiveShopName,
        balanceDue: 1500,
        currency: symbol,
        dueDate: '26 Dec 2026',
      });
    }
    return interpolateSmsTemplate(messageTemplate, {
      customerName: first.customer.name,
      shopName: effectiveShopName,
      balanceDue: first.balanceDue,
      currency: symbol,
      dueDate: first.dueDateDisplay || undefined,
    });
  }, [messageTemplate, selectedRecipients, validRecipients, effectiveShopName, symbol]);

  const smsStats = useMemo(() => calculateSmsSegments(previewSample), [previewSample]);

  const queueSentCount = useMemo(
    () => selectedRecipients.filter((r) => queueSentIds.has(r.customer.id)).length,
    [selectedRecipients, queueSentIds]
  );

  const nextPendingRecipient = useMemo(
    () => selectedRecipients.find((r) => !queueSentIds.has(r.customer.id)) || null,
    [selectedRecipients, queueSentIds]
  );

  const markRecipientSent = (customerId: string, channel: 'phone_sms' | 'whatsapp_queue') => {
    setQueueSentIds((prev) => {
      const next = new Set(prev);
      next.add(customerId);
      const totalSentNow = selectedRecipients.filter((r) => next.has(r.customer.id)).length;
      if (totalSentNow === selectedRecipients.length && selectedRecipients.length > 0) {
        const activeTpl = BULK_SMS_TEMPLATES.find((t) => t.id === selectedTemplateId);
        const updatedLogs = saveBulkSmsLogLocal(storeId, {
          id: `smslog-${Date.now()}`,
          storeId,
          createdAt: new Date().toISOString(),
          mode: channel,
          templateLabel: activeTpl?.label || 'Custom Campaign',
          messagePreview: previewSample.slice(0, 140),
          totalSelected: selectedRecipients.length,
          sentCount: totalSentNow,
          failedCount: 0,
        });
        setCampaignLogs(updatedLogs);
      }
      return next;
    });
  };

  const launchHref = (href: string, newTab: boolean) => {
    if (!href) return;
    const a = document.createElement('a');
    a.href = href;
    if (newTab) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleOpenPhoneSmsBatch = () => {
    if (selectedRecipients.length === 0 || !messageTemplate.trim()) return;
    const batch = selectedRecipients.slice(0, 10);
    const bodyForBatch =
      batch.length === 1
        ? interpolateSmsTemplate(messageTemplate, {
            customerName: batch[0].customer.name,
            shopName: effectiveShopName,
            balanceDue: batch[0].balanceDue,
            currency: symbol,
            dueDate: batch[0].dueDateDisplay || undefined,
          })
        : interpolateSmsTemplate(messageTemplate, {
            customerName: 'Valued Customer',
            shopName: effectiveShopName,
            balanceDue: 0,
            currency: symbol,
            dueDate: 'your agreed due date',
          });
    const uri = buildPhoneSmsUri(
      batch.map((r) => r.e164),
      bodyForBatch
    );
    if (!uri) return;
    launchHref(uri, false);
    const activeTpl = BULK_SMS_TEMPLATES.find((t) => t.id === selectedTemplateId);
    const updatedLogs = saveBulkSmsLogLocal(storeId, {
      id: `smslog-${Date.now()}`,
      storeId,
      createdAt: new Date().toISOString(),
      mode: 'phone_sms',
      templateLabel: activeTpl?.label || 'Custom Campaign',
      messagePreview: bodyForBatch.slice(0, 140),
      totalSelected: batch.length,
      sentCount: batch.length,
      failedCount: 0,
    });
    setCampaignLogs(updatedLogs);
  };

  const handleSendNextQueueItem = (channel: 'sms' | 'whatsapp') => {
    if (!nextPendingRecipient) return;
    const personalized = interpolateSmsTemplate(messageTemplate, {
      customerName: nextPendingRecipient.customer.name,
      shopName: effectiveShopName,
      balanceDue: nextPendingRecipient.balanceDue,
      currency: symbol,
      dueDate: nextPendingRecipient.dueDateDisplay || undefined,
    });
    if (channel === 'sms') {
      const uri = buildPhoneSmsUri([nextPendingRecipient.e164], personalized);
      launchHref(uri, false);
      markRecipientSent(nextPendingRecipient.customer.id, 'phone_sms');
    } else {
      const waUrl = buildWhatsAppLink({
        phone: nextPendingRecipient.digits254,
        message: personalized,
      });
      launchHref(waUrl, true);
      markRecipientSent(nextPendingRecipient.customer.id, 'whatsapp_queue');
    }
  };

  const handleDispatchGatewayBulkSms = async () => {
    if (selectedRecipients.length === 0 || !messageTemplate.trim() || isSendingGateway) return;
    setIsSendingGateway(true);
    setGatewayResultBanner(null);

    try {
      const payload = {
        storeId,
        storeName: effectiveShopName,
        senderId: senderIdOverride.trim() || undefined,
        recipients: selectedRecipients.map((r) => ({
          customerId: r.customer.id,
          name: r.customer.name,
          phone: r.e164,
          message: interpolateSmsTemplate(messageTemplate, {
            customerName: r.customer.name,
            shopName: effectiveShopName,
            balanceDue: r.balanceDue,
            currency: symbol,
            dueDate: r.dueDateDisplay || undefined,
          }),
        })),
      };

      const resp = await fetch('/api/sms/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => ({}));

      if (resp.status === 503 || data?.configured === false) {
        setGatewayStatus((prev) => ({
          ...prev,
          checked: true,
          configured: false,
          missingEnv: Array.isArray(data?.missingEnv) ? data.missingEnv : prev.missingEnv,
        }));
        setGatewayResultBanner({
          type: 'warning',
          title: 'SMS Gateway Keys Not Configured Yet',
          detail:
            data?.error ||
            'Add SMS_API_KEY, SMS_USERNAME, and optional SMS_SENDER_ID in Vercel Environment Variables to send directly, or use Mode A (Phone SMS / WhatsApp Quick-Send Queue) right now.',
        });
        return;
      }

      const sentCount = Number(data?.sentCount || 0);
      const failedCount = Number(data?.failedCount || 0);
      const results = Array.isArray(data?.results) ? data.results : [];
      const failedList = results
        .filter((r: any) => r.status === 'FAILED' || r.status === 'SKIPPED')
        .map((r: any) => ({
          name: String(r.name || 'Customer'),
          phone: String(r.phone || ''),
          error: String(r.error || 'Failed'),
        }));

      const activeTpl = BULK_SMS_TEMPLATES.find((t) => t.id === selectedTemplateId);
      const updatedLogs = saveBulkSmsLogLocal(storeId, {
        id: `smslog-${Date.now()}`,
        storeId,
        createdAt: new Date().toISOString(),
        mode: 'gateway',
        provider: data?.provider || gatewayStatus.provider,
        templateLabel: activeTpl?.label || 'Custom Campaign',
        messagePreview: previewSample.slice(0, 140),
        totalSelected: selectedRecipients.length,
        sentCount,
        failedCount,
      });
      setCampaignLogs(updatedLogs);

      if (!resp.ok || sentCount === 0) {
        setGatewayResultBanner({
          type: 'error',
          title: 'Bulk SMS Dispatch Failed',
          detail: data?.error || 'Could not deliver messages through the SMS gateway.',
          failedList,
        });
        return;
      }

      setGatewayResultBanner({
        type: failedCount > 0 ? 'warning' : 'success',
        title: `Dispatched ${sentCount} of ${selectedRecipients.length} SMS`,
        detail:
          failedCount > 0
            ? `${sentCount} sent via ${data?.provider || 'gateway'}, ${failedCount} could not be delivered.`
            : `All ${sentCount} personalized SMS messages were accepted by ${data?.provider || 'gateway'}.`,
        failedList: failedList.length > 0 ? failedList : undefined,
      });
    } catch (err: any) {
      setGatewayResultBanner({
        type: 'error',
        title: 'Network Error Reaching SMS Gateway',
        detail: err?.message || 'Check your internet connection or use the Phone SMS Queue.',
      });
    } finally {
      setIsSendingGateway(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[115] bg-slate-950/90 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl bg-slate-900 border-0 sm:border sm:border-slate-700/80 rounded-none sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[94dvh]">
        {/* Header */}
        <div className="bg-slate-950/90 border-b border-slate-800 px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-white truncate">
                Bulk Customer SMS &amp; Promo Messaging
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {effectiveShopName} • {selectedRecipients.length} selected ({validRecipients.length} valid +254 numbers)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowLogsDrawer((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                showLogsDrawer
                  ? 'bg-sky-600/20 border-sky-500/50 text-sky-300'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logs</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">
                {campaignLogs.length}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Bulk SMS"
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 pb-32 sm:pb-6 space-y-5">
          {showLogsDrawer && (
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <History className="w-4 h-4 text-sky-400" />
                  Recent Campaigns ({effectiveShopName})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowLogsDrawer(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Hide
                </button>
              </div>
              {campaignLogs.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No bulk SMS or WhatsApp queue campaigns sent for this store yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {campaignLogs.map((log) => (
                    <div
                      key={log.id}
                      className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white">{log.templateLabel}</span>
                          <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-300 uppercase">
                            {log.mode === 'gateway'
                              ? log.provider || 'SMS API'
                              : log.mode === 'whatsapp_queue'
                              ? 'WhatsApp Queue'
                              : 'Phone SMS'}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-1">
                          {log.messagePreview}
                        </p>
                      </div>
                      <div className="text-right shrink-0 font-mono text-[11px]">
                        <span className="text-emerald-400 font-bold">{log.sentCount} sent</span>
                        {log.failedCount > 0 && (
                          <span className="text-rose-400 font-bold ml-2">{log.failedCount} failed</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* LEFT COLUMN: Audience Filter & Customer Selection */}
            <div className="lg:col-span-5 bg-slate-950/70 border border-slate-800 rounded-2xl p-4 flex flex-col space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-sky-400" />
                  <h3 className="text-sm font-extrabold text-white">1. Select Audience</h3>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 text-xs font-mono font-bold">
                  {selectedRecipients.length} / {validRecipients.length}
                </span>
              </div>

              {/* Filter Pills */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectAudienceFilter('all')}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold border text-left transition cursor-pointer flex items-center justify-between ${
                    audienceFilter === 'all'
                      ? 'bg-sky-600 border-sky-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">All Customers</span>
                  <span className="font-mono text-[10px] opacity-85">{audienceCounts.all}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectAudienceFilter('credit')}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold border text-left transition cursor-pointer flex items-center justify-between ${
                    audienceFilter === 'credit'
                      ? 'bg-rose-600 border-rose-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-rose-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">Credit Owing</span>
                  <span className="font-mono text-[10px] opacity-85">{audienceCounts.credit}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectAudienceFilter('repeat')}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold border text-left transition cursor-pointer flex items-center justify-between ${
                    audienceFilter === 'repeat'
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-emerald-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">Repeat Buyers</span>
                  <span className="font-mono text-[10px] opacity-85">{audienceCounts.repeat}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectAudienceFilter('manual')}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold border text-left transition cursor-pointer flex items-center justify-between ${
                    audienceFilter === 'manual'
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">Manual Pick</span>
                  <span className="font-mono text-[10px] opacity-85">{selectedIds.size}</span>
                </button>
              </div>

              {/* Search + Bulk Toggle */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by name or +254..."
                    className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={selectAllVisible}
                  className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-sky-300 shrink-0 cursor-pointer"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={clearAllSelection}
                  className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-400 shrink-0 cursor-pointer"
                >
                  None
                </button>
              </div>

              {/* Customer Checkbox List */}
              <div className="flex-1 min-h-[220px] max-h-[320px] overflow-y-auto space-y-1.5 pr-1">
                {filteredValidRecipients.length === 0 ? (
                  <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 text-center space-y-1">
                    <Users className="w-6 h-6 text-slate-500 mx-auto" />
                    <p className="text-xs font-bold text-slate-300">
                      No matching customers with valid Kenyan (+254) numbers
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Add phone numbers (07... / 01...) in Customers to include them here.
                    </p>
                  </div>
                ) : (
                  filteredValidRecipients.map((r) => {
                    const checked = selectedIds.has(r.customer.id);
                    return (
                      <button
                        key={r.customer.id}
                        type="button"
                        onClick={() => {
                          setAudienceFilter('manual');
                          toggleRecipient(r.customer.id);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition cursor-pointer ${
                          checked
                            ? 'bg-sky-950/50 border-sky-500/40 text-white'
                            : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-sky-400 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-600 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{r.customer.name}</div>
                            <div className="text-[11px] font-mono text-slate-400 truncate">
                              {r.e164}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {r.balanceDue > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-[10px] font-mono font-bold text-rose-300">
                              Due {formatMoney(r.balanceDue)}
                            </span>
                          )}
                          {r.balanceDue > 0 && r.dueBadgeText && (
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${
                                r.isOverdueDueDate
                                  ? 'bg-rose-950 border-rose-500 text-rose-200'
                                  : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                              }`}
                            >
                              {r.dueBadgeText}
                            </span>
                          )}
                          {r.purchaseCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-mono font-bold text-emerald-300">
                              {r.purchaseCount}x
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {skippedInvalidRecipients.length > 0 && (
                <div className="bg-amber-950/30 border border-amber-500/30 rounded-xl px-3 py-2 text-[11px] text-amber-200">
                  <button
                    type="button"
                    onClick={() => setShowSkippedList((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      {skippedInvalidRecipients.length} customer
                      {skippedInvalidRecipients.length === 1 ? '' : 's'} skipped (blank or invalid number)
                    </span>
                    <span className="text-[10px] underline shrink-0">
                      {showSkippedList ? 'Hide' : 'View'}
                    </span>
                  </button>
                  {showSkippedList && (
                    <div className="mt-2 pt-2 border-t border-amber-500/20 max-h-24 overflow-y-auto space-y-1 text-[10px] text-amber-100/80">
                      {skippedInvalidRecipients.map((s) => (
                        <div key={s.customer.id} className="flex justify-between gap-2">
                          <span className="truncate">{s.customer.name}</span>
                          <span className="font-mono text-amber-300 shrink-0">
                            {s.rawPhone || 'No number'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Composer, Templates & Delivery Modes */}
            <div className="lg:col-span-7 space-y-4">
              {/* Step 2: Templates & Composer */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-sky-400" />
                    <h3 className="text-sm font-extrabold text-white">2. Compose Message</h3>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-mono">
                    <span
                      className={`px-2 py-0.5 rounded-lg border font-bold ${
                        smsStats.segments > 1
                          ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {smsStats.length} chars • {smsStats.segments} SMS (160/pg)
                    </span>
                  </div>
                </div>

                {/* Templates */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {BULK_SMS_TEMPLATES.map((tpl) => {
                    const active = selectedTemplateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplate(tpl.id)}
                        className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? 'bg-sky-600/20 border-sky-500 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-[11px] font-bold leading-tight">{tpl.label}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{tpl.badge}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Placeholders */}
                <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                  <span className="text-slate-400 font-semibold mr-1">Insert:</span>
                  <button
                    type="button"
                    onClick={() => insertToken('{customer_name}')}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-mono text-[11px] cursor-pointer"
                  >
                    + {'{customer_name}'}
                  </button>
                  <button
                    type="button"
                    onClick={() => insertToken('{shop_name}')}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-mono text-[11px] cursor-pointer"
                  >
                    + {'{shop_name}'}
                  </button>
                  <button
                    type="button"
                    onClick={() => insertToken('{balance_due}')}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-rose-300 font-mono text-[11px] cursor-pointer"
                  >
                    + {'{balance_due}'}
                  </button>
                  <button
                    type="button"
                    onClick={() => insertToken('{due_date}')}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-mono text-[11px] cursor-pointer"
                  >
                    + {'{due_date}'}
                  </button>
                </div>

                <textarea
                  value={messageTemplate}
                  onChange={(e) => setMessageTemplate(e.target.value)}
                  rows={4}
                  placeholder="Write your SMS or promo message..."
                  className="w-full bg-slate-900 border border-slate-700 focus:border-sky-500 rounded-xl p-3 text-xs sm:text-sm text-white placeholder-slate-500 outline-none resize-y"
                />

                {/* Live Personalized Preview */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Preview ({selectedRecipients[0]?.customer.name || 'Sample Customer'})
                  </div>
                  <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {previewSample || 'Type a message above to see live preview...'}
                  </p>
                </div>
              </div>

              {/* Mode A — Send via Phone SMS / WhatsApp Queue (Zero API Cost) */}
              <div className="bg-slate-950/70 border border-emerald-500/30 rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-emerald-400" />
                      <h3 className="text-sm font-extrabold text-white">
                        Mode A — Phone SMS &amp; WhatsApp Queue
                      </h3>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                        Zero API Cost
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Works immediately on your phone — open a small SMS batch or tap through personalized queue items.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={selectedRecipients.length === 0 || !messageTemplate.trim()}
                    onClick={handleOpenPhoneSmsBatch}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition shrink-0 cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>
                      Open in Phone SMS App ({Math.min(selectedRecipients.length, 10)})
                    </span>
                  </button>
                </div>

                {/* Quick-Send Queue Toolbar */}
                {selectedRecipients.length > 0 && (
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
                        <span>Quick-Send Queue</span>
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-800 text-emerald-300">
                          {queueSentCount} / {selectedRecipients.length} sent
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {nextPendingRecipient ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSendNextQueueItem('sms')}
                              className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Phone className="w-3 h-3" />
                              <span>Next SMS: {nextPendingRecipient.customer.name.split(' ')[0]}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendNextQueueItem('whatsapp')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>Next WhatsApp</span>
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Queue complete!
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                      {selectedRecipients.map((r) => {
                        const isSent = queueSentIds.has(r.customer.id);
                        const personalizedMsg = interpolateSmsTemplate(messageTemplate, {
                          customerName: r.customer.name,
                          shopName: effectiveShopName,
                          balanceDue: r.balanceDue,
                          currency: symbol,
                          dueDate: r.dueDateDisplay || undefined,
                        });
                        const smsHref = buildPhoneSmsUri([r.e164], personalizedMsg);
                        const waHref = buildWhatsAppLink({
                          phone: r.digits254,
                          message: personalizedMsg,
                        });

                        return (
                          <div
                            key={r.customer.id}
                            className={`px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                              isSent
                                ? 'bg-emerald-950/30 border-emerald-500/30 text-slate-300'
                                : 'bg-slate-950 border-slate-800 text-slate-200'
                            }`}
                          >
                            <div className="min-w-0 flex items-center gap-2">
                              {isSent ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                              ) : (
                                <span className="w-2 h-2 rounded-full bg-slate-600 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="font-bold truncate">{r.customer.name}</div>
                                <div className="text-[10px] font-mono text-slate-400">{r.e164}</div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <a
                                href={smsHref}
                                onClick={() => markRecipientSent(r.customer.id, 'phone_sms')}
                                className="px-2 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/40 border border-sky-500/30 text-sky-300 text-[11px] font-bold flex items-center gap-1"
                              >
                                <Phone className="w-3 h-3" />
                                <span>SMS</span>
                              </a>
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => markRecipientSent(r.customer.id, 'whatsapp_queue')}
                                className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/40 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  setQueueSentIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(r.customer.id)) next.delete(r.customer.id);
                                    else next.add(r.customer.id);
                                    return next;
                                  })
                                }
                                title={isSent ? 'Sent' : 'Mark Sent'}
                                className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                                  isSent
                                    ? 'bg-emerald-600 border-emerald-500 text-white'
                                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                                }`}
                              >
                                {isSent ? 'Sent' : 'Mark'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Mode B — Bulk SMS Gateway (/api/sms/bulk) */}
              <div className="bg-slate-950/70 border border-sky-500/30 rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Send className="w-4 h-4 text-sky-400" />
                      <h3 className="text-sm font-extrabold text-white">
                        Mode B — Kenyan Bulk SMS Gateway
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          gatewayStatus.configured
                            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                            : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                        }`}
                      >
                        {!gatewayStatus.checked
                          ? 'Checking Gateway...'
                          : gatewayStatus.configured
                          ? `${gatewayStatus.provider === 'advanta' ? 'Advanta SMS' : "Africa's Talking"} Ready`
                          : 'Needs Server Env Keys'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Dispatches personalized SMS directly via <span className="font-mono">/api/sms/bulk</span> (Africa&apos;s Talking or Advanta SMS).
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    maxLength={11}
                    value={senderIdOverride}
                    onChange={(e) => setSenderIdOverride(e.target.value)}
                    placeholder="Optional Sender ID (uses server default)"
                    className="flex-1 bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none"
                  />
                  <button
                    type="button"
                    disabled={
                      selectedRecipients.length === 0 ||
                      !messageTemplate.trim() ||
                      isSendingGateway
                    }
                    onClick={handleDispatchGatewayBulkSms}
                    className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition shrink-0 cursor-pointer"
                  >
                    {isSendingGateway ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending Bulk SMS...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Bulk SMS ({selectedRecipients.length})</span>
                      </>
                    )}
                  </button>
                </div>

                {gatewayResultBanner && (
                  <div
                    className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                      gatewayResultBanner.type === 'success'
                        ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                        : gatewayResultBanner.type === 'warning'
                        ? 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                        : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1.5">
                      {gatewayResultBanner.type === 'success' ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{gatewayResultBanner.title}</span>
                    </div>
                    <p className="text-[11px] opacity-90">{gatewayResultBanner.detail}</p>
                    {gatewayResultBanner.failedList && gatewayResultBanner.failedList.length > 0 && (
                      <div className="pt-1.5 border-t border-white/10 max-h-24 overflow-y-auto space-y-1 text-[10px] font-mono">
                        {gatewayResultBanner.failedList.map((f, idx) => (
                          <div key={`${f.phone}-${idx}`} className="flex justify-between gap-2">
                            <span className="truncate">
                              {f.name} ({f.phone})
                            </span>
                            <span className="shrink-0">{f.error}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-950/90 border-t border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-400">
            Phone numbers are automatically normalized to Kenyan <span className="font-mono text-slate-300">+254</span> format.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer"
          >
            Done &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};
