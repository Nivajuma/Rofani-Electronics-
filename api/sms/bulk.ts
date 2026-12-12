const getServerEnv = (parts: string[]): string => {
  const proc = (globalThis as any)['process'];
  const env = proc && typeof proc === 'object' ? proc['env'] : undefined;
  if (!env || typeof env !== 'object') return '';
  return String(env[parts.join('_')] || '').trim();
};

export interface BulkSmsRecipientInput {
  customerId?: string;
  name?: string;
  phone: string;
  message: string;
}

export interface BulkSmsRecipientResult {
  customerId?: string;
  name: string;
  phone: string;
  status: 'SENT' | 'FAILED' | 'SKIPPED';
  messageId?: string;
  cost?: string;
  error?: string;
}

export const normalizeKenyanPhoneServer = (
  raw?: string | null
): { e164: string; digits254: string; valid: boolean } => {
  if (!raw || typeof raw !== 'string') {
    return { e164: '', digits254: '', valid: false };
  }
  const stripped = raw.trim().replace(/[^\d+]/g, '');
  if (!stripped) {
    return { e164: '', digits254: '', valid: false };
  }

  let digits = stripped.startsWith('+') ? stripped.slice(1) : stripped;
  digits = digits.replace(/\D/g, '');

  if (digits.startsWith('00254')) {
    digits = digits.slice(2);
  }

  if (/^0[71]\d{8}$/.test(digits)) {
    digits = `254${digits.slice(1)}`;
  } else if (/^[71]\d{8}$/.test(digits)) {
    digits = `254${digits}`;
  } else if (/^254[71]\d{8}$/.test(digits)) {
    // Already normalized 2547xxxxxxxx / 2541xxxxxxxx
  } else {
    return { e164: '', digits254: '', valid: false };
  }

  return {
    e164: `+${digits}`,
    digits254: digits,
    valid: true,
  };
};

type GatewayProvider = 'africastalking' | 'advanta';

const resolveSmsGatewayConfig = (requestedSenderId?: string) => {
  const apiKey = getServerEnv(['SMS', 'API', 'KEY']);
  const username = getServerEnv(['SMS', 'USERNAME']);
  const envSenderId = getServerEnv(['SMS', 'SENDER', 'ID']);
  const partnerId = getServerEnv(['SMS', 'PARTNER', 'ID']);
  const explicitProvider = getServerEnv(['SMS', 'PROVIDER']).toLowerCase();

  const provider: GatewayProvider =
    explicitProvider === 'advanta' || (!username && Boolean(partnerId))
      ? 'advanta'
      : 'africastalking';

  const senderId = String(requestedSenderId || envSenderId || '')
    .trim()
    .slice(0, 11);

  const missingEnv: string[] = [];
  if (!apiKey) missingEnv.push('SMS_API_KEY');
  if (provider === 'africastalking' && !username) {
    missingEnv.push('SMS_USERNAME');
  }
  if (provider === 'advanta' && !partnerId) {
    missingEnv.push('SMS_PARTNER_ID');
  }

  return {
    provider,
    apiKey,
    username,
    partnerId,
    senderId,
    configured: missingEnv.length === 0,
    missingEnv,
  };
};

const sendSingleAfricasTalkingSms = async (params: {
  username: string;
  apiKey: string;
  senderId?: string;
  toE164: string;
  message: string;
}): Promise<{ ok: boolean; messageId?: string; cost?: string; error?: string }> => {
  const isSandbox = params.username.toLowerCase() === 'sandbox';
  const endpoint = isSandbox
    ? 'https://api.sandbox.africastalking.com/version1/messaging'
    : 'https://api.africastalking.com/version1/messaging';

  const form = new URLSearchParams();
  form.set('username', params.username);
  form.set('to', params.toE164);
  form.set('message', params.message);
  if (params.senderId) {
    form.set('from', params.senderId);
  }

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      apiKey: params.apiKey,
    },
    body: form.toString(),
  });

  const rawText = await resp.text();
  let parsed: any = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    parsed = null;
  }

  if (!resp.ok) {
    return {
      ok: false,
      error:
        parsed?.SMSMessageData?.Message ||
        parsed?.message ||
        parsed?.error ||
        rawText ||
        `HTTP ${resp.status}`,
    };
  }

  const recipientResult = parsed?.SMSMessageData?.Recipients?.[0];
  const statusCode = Number(recipientResult?.statusCode);
  const statusLabel = String(recipientResult?.status || '').toLowerCase();
  const succeeded =
    statusCode === 100 ||
    statusCode === 101 ||
    statusCode === 102 ||
    statusLabel === 'success' ||
    statusLabel === 'sent';

  if (recipientResult && !succeeded) {
    return {
      ok: false,
      error: recipientResult?.status || parsed?.SMSMessageData?.Message || 'Rejected by gateway',
    };
  }

  return {
    ok: true,
    messageId: recipientResult?.messageId,
    cost: recipientResult?.cost,
  };
};

const sendSingleAdvantaSms = async (params: {
  apiKey: string;
  partnerId: string;
  senderId: string;
  toDigits254: string;
  message: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> => {
  const resp = await fetch('https://quicksms.advantasms.com/api/services/sendsms/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      apikey: params.apiKey,
      partnerID: params.partnerId,
      shortcode: params.senderId || 'TextSMS',
      mobile: params.toDigits254,
      message: params.message,
    }),
  });

  const rawText = await resp.text();
  let parsed: any = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    parsed = null;
  }

  const firstResp = Array.isArray(parsed?.responses) ? parsed.responses[0] : parsed;
  const code = Number(firstResp?.['response-code'] ?? firstResp?.responseCode);

  if (!resp.ok || (Number.isFinite(code) && code !== 200)) {
    return {
      ok: false,
      error:
        firstResp?.['response-description'] ||
        firstResp?.message ||
        rawText ||
        `HTTP ${resp.status}`,
    };
  }

  return {
    ok: true,
    messageId: firstResp?.messageid ? String(firstResp.messageid) : undefined,
  };
};

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    const cfg = resolveSmsGatewayConfig();
    return res.status(200).json({
      ok: true,
      configured: cfg.configured,
      provider: cfg.provider,
      hasSenderId: Boolean(cfg.senderId),
      missingEnv: cfg.missingEnv,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const rawRecipients: BulkSmsRecipientInput[] = Array.isArray(body.recipients)
      ? body.recipients
      : [];
    const requestedSenderId = typeof body.senderId === 'string' ? body.senderId : undefined;

    if (rawRecipients.length === 0) {
      return res.status(400).json({
        ok: false,
        error: 'At least one customer recipient is required.',
      });
    }

    if (rawRecipients.length > 500) {
      return res.status(400).json({
        ok: false,
        error: 'Maximum 500 recipients per bulk SMS batch. Split larger lists into batches.',
      });
    }

    const cfg = resolveSmsGatewayConfig(requestedSenderId);
    if (!cfg.configured) {
      return res.status(503).json({
        ok: false,
        configured: false,
        provider: cfg.provider,
        missingEnv: cfg.missingEnv,
        error: `Bulk SMS gateway is not configured on the server (missing ${cfg.missingEnv.join(', ')}). Use the Phone SMS / WhatsApp Quick-Send Queue for zero-cost sending, or add your gateway variables in Vercel.`,
      });
    }

    const normalizedTargets: Array<{
      customerId?: string;
      name: string;
      e164: string;
      digits254: string;
      message: string;
    }> = [];
    const results: BulkSmsRecipientResult[] = [];
    const seenPhones = new Set<string>();

    for (const entry of rawRecipients) {
      const name = String(entry?.name || 'Customer').trim() || 'Customer';
      const message = String(entry?.message || '').trim();
      const norm = normalizeKenyanPhoneServer(entry?.phone);

      if (!norm.valid) {
        results.push({
          customerId: entry?.customerId,
          name,
          phone: String(entry?.phone || ''),
          status: 'SKIPPED',
          error: 'Invalid or non-Kenyan phone number',
        });
        continue;
      }

      if (!message) {
        results.push({
          customerId: entry?.customerId,
          name,
          phone: norm.e164,
          status: 'SKIPPED',
          error: 'Message text is empty',
        });
        continue;
      }

      if (seenPhones.has(norm.e164)) {
        results.push({
          customerId: entry?.customerId,
          name,
          phone: norm.e164,
          status: 'SKIPPED',
          error: 'Duplicate phone number in batch',
        });
        continue;
      }

      seenPhones.add(norm.e164);
      normalizedTargets.push({
        customerId: entry?.customerId,
        name,
        e164: norm.e164,
        digits254: norm.digits254,
        message: message.slice(0, 1600),
      });
    }

    if (normalizedTargets.length === 0) {
      return res.status(400).json({
        ok: false,
        configured: true,
        provider: cfg.provider,
        sentCount: 0,
        failedCount: 0,
        skippedCount: results.length,
        results,
        error: 'No valid Kenyan (+254) phone numbers or non-empty messages found in selection.',
      });
    }

    const BATCH_CONCURRENCY = 5;
    for (let i = 0; i < normalizedTargets.length; i += BATCH_CONCURRENCY) {
      const chunk = normalizedTargets.slice(i, i + BATCH_CONCURRENCY);
      const chunkResults = await Promise.all(
        chunk.map(async (target): Promise<BulkSmsRecipientResult> => {
          try {
            if (cfg.provider === 'advanta') {
              const out = await sendSingleAdvantaSms({
                apiKey: cfg.apiKey,
                partnerId: cfg.partnerId,
                senderId: cfg.senderId,
                toDigits254: target.digits254,
                message: target.message,
              });
              return out.ok
                ? {
                    customerId: target.customerId,
                    name: target.name,
                    phone: target.e164,
                    status: 'SENT',
                    messageId: out.messageId,
                  }
                : {
                    customerId: target.customerId,
                    name: target.name,
                    phone: target.e164,
                    status: 'FAILED',
                    error: out.error || 'Gateway dispatch failed',
                  };
            }

            const out = await sendSingleAfricasTalkingSms({
              username: cfg.username,
              apiKey: cfg.apiKey,
              senderId: cfg.senderId || undefined,
              toE164: target.e164,
              message: target.message,
            });
            return out.ok
              ? {
                  customerId: target.customerId,
                  name: target.name,
                  phone: target.e164,
                  status: 'SENT',
                  messageId: out.messageId,
                  cost: out.cost,
                }
              : {
                  customerId: target.customerId,
                  name: target.name,
                  phone: target.e164,
                  status: 'FAILED',
                  error: out.error || 'Gateway dispatch failed',
                };
          } catch (err: any) {
            return {
              customerId: target.customerId,
              name: target.name,
              phone: target.e164,
              status: 'FAILED',
              error: err?.message || 'Network error while reaching SMS gateway',
            };
          }
        })
      );
      results.push(...chunkResults);
    }

    const sentCount = results.filter((r) => r.status === 'SENT').length;
    const failedCount = results.filter((r) => r.status === 'FAILED').length;
    const skippedCount = results.filter((r) => r.status === 'SKIPPED').length;

    return res.status(sentCount > 0 ? 200 : 502).json({
      ok: sentCount > 0,
      configured: true,
      provider: cfg.provider,
      sentCount,
      failedCount,
      skippedCount,
      totalRequested: rawRecipients.length,
      sentAt: new Date().toISOString(),
      results,
      ...(sentCount === 0
        ? {
            error:
              results.find((r) => r.status === 'FAILED')?.error ||
              'Bulk SMS gateway rejected all messages.',
          }
        : {}),
    });
  } catch (err: any) {
    console.error('[/api/sms/bulk] Unexpected error:', err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Internal server error dispatching bulk SMS.',
    });
  }
}
