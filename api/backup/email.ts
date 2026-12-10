const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIREBASE_PROJECT_ID = 'gen-lang-client-0043475796';
const FIRESTORE_DATABASE_ID = 'ai-studio-retailstockmanag-35779e9e-08d0-4311-8158-8be055847014';

const getServerEnv = (parts: string[]): string => {
  const proc = (globalThis as any)['process'];
  const env = proc && typeof proc === 'object' ? proc['env'] : undefined;
  if (!env || typeof env !== 'object') return '';
  return String(env[parts.join('_')] || '').trim();
};

const wrapBase6476 = (b64: string): string => {
  if (!b64) return '';
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += 76) {
    lines.push(b64.slice(i, i + 76));
  }
  return lines.join('\r\n');
};

const encodeMimeSubject = (subject: string): string => {
  const b64 = Buffer.from(subject, 'utf8').toString('base64');
  return `=?UTF-8?B?${b64}?=`;
};

const base64UrlEncode = (str: string): string =>
  Buffer.from(str, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const decodeFirestoreValue = (val: any): any => {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(decodeFirestoreValue)
      : [];
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return null;
};

const decodeFirestoreDocument = (doc: any): Record<string, any> => {
  const out: Record<string, any> = {};
  if (typeof doc?.name === 'string') {
    const parts = doc.name.split('/');
    out.id = parts[parts.length - 1];
  }
  const fields = doc?.fields || {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
};

const fetchStoreSubcollectionRest = async (
  storeId: string,
  subcollection: string,
  idToken: string
): Promise<any[]> => {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents/stores/${encodeURIComponent(storeId)}/${encodeURIComponent(subcollection)}?pageSize=500`;
  const res = await fetch(baseUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const data: any = await res.json().catch(() => ({}));
  const docs = Array.isArray(data?.documents) ? data.documents : [];
  return docs.map(decodeFirestoreDocument);
};

const fetchServerStoreSnapshotFromFirestoreRest = async (
  storeId: string,
  idToken: string
): Promise<Record<string, any> | null> => {
  if (!storeId || !idToken) return null;
  const storeUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents/stores/${encodeURIComponent(storeId)}`;
  const storeRes = await fetch(storeUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!storeRes.ok) return null;
  const rawStoreDoc: any = await storeRes.json().catch(() => null);
  const storeDoc = rawStoreDoc ? decodeFirestoreDocument(rawStoreDoc) : null;

  const [products, transactions, customers, suppliers, expenses] = await Promise.all([
    fetchStoreSubcollectionRest(storeId, 'products', idToken),
    fetchStoreSubcollectionRest(storeId, 'transactions', idToken),
    fetchStoreSubcollectionRest(storeId, 'customers', idToken),
    fetchStoreSubcollectionRest(storeId, 'suppliers', idToken),
    fetchStoreSubcollectionRest(storeId, 'expenses', idToken),
  ]);

  return {
    format: 'ROFANI_POS_STORE_BACKUP_V2',
    version: '2.0.0',
    exportedAt: new Date().toISOString(),
    storeId,
    firestoreDatabaseId: FIRESTORE_DATABASE_ID,
    storeInfo: {
      storeName: String(storeDoc?.storeName || 'Rofani POS'),
      phone: String(storeDoc?.phone || ''),
      kraPin: String(storeDoc?.kraPin || ''),
    },
    summary: {
      totalProducts: products.length,
      totalTransactions: transactions.length,
      totalCustomers: customers.length,
      totalSuppliers: suppliers.length,
      totalExpenses: expenses.length,
    },
    data: {
      products,
      transactions,
      customers,
      suppliers,
      expenses,
    },
  };
};

const buildCompactSummaryCsv = (params: {
  storeName: string;
  storeId: string;
  summary: Record<string, any>;
  lowStockItems: any[];
  recentTransactions: any[];
}): string => {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines: string[] = [
    'SECTION,ROFANI POS BACKUP SUMMARY',
    ['Store Name', params.storeName].map(esc).join(','),
    ['Store ID', params.storeId || 'active-store'].map(esc).join(','),
    ['Generated At', new Date().toISOString()].map(esc).join(','),
    ['Total Products', Number(params.summary.totalProducts || 0)].map(esc).join(','),
    ['Total Transactions', Number(params.summary.totalTransactions || 0)].map(esc).join(','),
    ['Total Customers', Number(params.summary.totalCustomers || 0)].map(esc).join(','),
    ['Total Suppliers', Number(params.summary.totalSuppliers || 0)].map(esc).join(','),
    ['Total Expenses', Number(params.summary.totalExpenses || 0)].map(esc).join(','),
    ['Stock Valuation', Number(params.summary.totalInventoryValueKSh || 0)].map(esc).join(','),
    ['Cumulative Sales', Number(params.summary.totalGrossSalesKSh || 0)].map(esc).join(','),
  ];

  if (params.lowStockItems.length > 0) {
    lines.push('', 'SECTION,LOW STOCK ITEMS', 'Name,Category,SKU,StockQuantity,MinStockAlert,SellingPrice');
    params.lowStockItems.forEach((p) => {
      lines.push(
        [
          p?.name || '',
          p?.category || '',
          p?.sku || '',
          Number(p?.stockQuantity ?? 0),
          Number(p?.minStockAlert ?? 0),
          Number(p?.sellingPrice ?? 0),
        ]
          .map(esc)
          .join(',')
      );
    });
  }

  if (params.recentTransactions.length > 0) {
    lines.push('', 'SECTION,RECENT SALES RECEIPTS', 'ReceiptNumber,Date,Customer,GrandTotal,Status');
    params.recentTransactions.forEach((tx) => {
      lines.push(
        [
          tx?.receiptNumber || '',
          tx?.date || '',
          tx?.customerName || 'Walk-in Customer',
          Number(tx?.grandTotal ?? 0),
          tx?.paymentStatus || 'Paid',
        ]
          .map(esc)
          .join(',')
      );
    });
  }

  return lines.join('\n');
};

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, X-Firebase-Id-Token, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, success: false, error: 'Method Not Allowed' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const requestedRecipient = String(
      body.recipientEmail || body.storeBackupEmail || ''
    ).trim();
    const defaultRecipient =
      getServerEnv(['BACKUP', 'DEFAULT', 'RECIPIENT']) || 'nivajuma@gmail.com';
    const recipientEmail = EMAIL_REGEX.test(requestedRecipient)
      ? requestedRecipient
      : defaultRecipient;

    if (!EMAIL_REGEX.test(recipientEmail)) {
      res.status(400).json({
        ok: false,
        success: false,
        error: 'Please provide a valid recipient email address',
      });
      return;
    }

    const storeId = String(body.storeId || '').trim();
    const storeName = String(body.storeName || 'Rofani POS').trim() || 'Rofani POS';
    const subject = String(body.subject || `${storeName} Store Backup`).trim();
    const summaryObj = body.summary && typeof body.summary === 'object' ? body.summary : {};
    const lowStockItems = Array.isArray(body.lowStockItems) ? body.lowStockItems.slice(0, 50) : [];
    const recentTransactions = Array.isArray(body.recentTransactions)
      ? body.recentTransactions.slice(0, 50)
      : [];

    const emailApiKey =
      getServerEnv(['RESEND', 'API', 'KEY']) ||
      getServerEnv(['BACKUP', 'EMAIL', 'API', 'KEY']);
    const fromEmail =
      getServerEnv(['BACKUP', 'FROM', 'EMAIL']) ||
      'Rofani POS Backups <onboarding@resend.dev>';

    if (!emailApiKey) {
      res.status(503).json({
        ok: false,
        success: false,
        configured: false,
        error: 'Direct server email relay is not configured yet',
      });
      return;
    }

    const backupFileName = String(body.backupFileName || 'RofaniPOS_Backup.json').trim();
    const backupCsvFileName =
      typeof body.backupCsvFileName === 'string' ? body.backupCsvFileName.trim() : '';

    let backupJsonString =
      typeof body.backupJsonString === 'string' && body.backupJsonString
        ? body.backupJsonString
        : body.snapshot
        ? JSON.stringify(body.snapshot, null, 2)
        : '';

    if (!backupJsonString) {
      const firebaseIdToken = String(
        req.headers?.['x-firebase-id-token'] || body.firebaseIdToken || ''
      ).trim();

      const firestoreSnapshot =
        storeId && firebaseIdToken
          ? await fetchServerStoreSnapshotFromFirestoreRest(storeId, firebaseIdToken).catch(
              () => null
            )
          : null;

      if (firestoreSnapshot) {
        backupJsonString = JSON.stringify(firestoreSnapshot, null, 2);
      } else if (Object.keys(summaryObj).length > 0 || lowStockItems.length > 0 || recentTransactions.length > 0 || storeId) {
        backupJsonString = JSON.stringify(
          {
            format: 'ROFANI_POS_STORE_SUMMARY_V2',
            version: '2.0.0',
            exportedAt: new Date().toISOString(),
            storeId: storeId || 'active-store',
            firestoreDatabaseId: FIRESTORE_DATABASE_ID,
            storeName,
            summary: summaryObj,
            lowStockItems,
            recentTransactions,
          },
          null,
          2
        );
      }
    }

    if (!backupJsonString) {
      res.status(400).json({
        ok: false,
        success: false,
        error: 'Backup summary or snapshot payload is required',
      });
      return;
    }

    const backupCsvString =
      typeof body.backupCsvString === 'string' && body.backupCsvString
        ? body.backupCsvString
        : backupCsvFileName
        ? buildCompactSummaryCsv({
            storeName,
            storeId,
            summary: summaryObj,
            lowStockItems,
            recentTransactions,
          })
        : '';

    const defaultHtmlSummary =
      Object.keys(summaryObj).length > 0
        ? `<div style="font-family:sans-serif;background:#0f172a;color:#f8fafc;padding:20px;border-radius:12px;"><h2 style="color:#38bdf8;margin:0 0 8px;">${storeName} Backup</h2><p style="margin:0 0 12px;">Products: <b>${Number(summaryObj.totalProducts || 0)}</b> • Sales: <b>${Number(summaryObj.totalTransactions || 0)}</b> • Customers: <b>${Number(summaryObj.totalCustomers || 0)}</b> • Suppliers: <b>${Number(summaryObj.totalSuppliers || 0)}</b></p><p style="color:#94a3b8;font-size:12px;margin:0;">Attached is your Rofani POS store backup (${backupFileName}).</p></div>`
        : `<p>Attached is your ${storeName} Rofani POS store backup (${backupFileName}).</p>`;
    const htmlContent = String(body.htmlContent || defaultHtmlSummary);

    if (emailApiKey.startsWith('SG.')) {
      const attachments: Array<{
        content: string;
        filename: string;
        type: string;
        disposition: string;
      }> = [
        {
          content: Buffer.from(backupJsonString, 'utf8').toString('base64'),
          filename: backupFileName,
          type: 'application/json',
          disposition: 'attachment',
        },
      ];
      if (backupCsvFileName && backupCsvString) {
        attachments.push({
          content: Buffer.from(backupCsvString, 'utf8').toString('base64'),
          filename: backupCsvFileName,
          type: 'text/csv',
          disposition: 'attachment',
        });
      }

      const sgRes = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${emailApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: recipientEmail }] }],
          from: {
            email: fromEmail.includes('<') ? fromEmail.replace(/.*<([^>]+)>.*/, '$1') : fromEmail,
            name: 'Rofani POS Backups',
          },
          subject,
          content: [{ type: 'text/html', value: htmlContent }],
          attachments,
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (sgRes.ok) {
        const sentAt = new Date().toISOString();
        res.status(200).json({
          ok: true,
          success: true,
          sentAt,
          provider: 'sendgrid',
          messageId: sgRes.headers.get('x-message-id') || `sg_${Date.now()}`,
          recipientEmail,
        });
        return;
      }

      const sgErr = await sgRes.text().catch(() => '');
      res.status(sgRes.status || 502).json({
        ok: false,
        success: false,
        configured: true,
        error: sgErr || `SendGrid returned HTTP ${sgRes.status}`,
      });
      return;
    }

    const attachments: Array<{ filename: string; content: string }> = [
      {
        filename: backupFileName,
        content: Buffer.from(backupJsonString, 'utf8').toString('base64'),
      },
    ];
    if (backupCsvFileName && backupCsvString) {
      attachments.push({
        filename: backupCsvFileName,
        content: Buffer.from(backupCsvString, 'utf8').toString('base64'),
      });
    }

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${emailApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipientEmail],
        subject,
        html: htmlContent,
        attachments,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const resendData: any = await resendRes.json().catch(() => ({}));
    if (resendRes.ok && resendData?.id) {
      const sentAt = new Date().toISOString();
      res.status(200).json({
        ok: true,
        success: true,
        sentAt,
        provider: 'resend',
        messageId: resendData.id,
        recipientEmail,
      });
      return;
    }

    res.status(resendRes.status || 502).json({
      ok: false,
      success: false,
      configured: true,
      error:
        resendData?.message ||
        resendData?.error?.message ||
        `Email relay returned HTTP ${resendRes.status}`,
    });
  } catch (err: any) {
    res.status(500).json({
      ok: false,
      success: false,
      error: err?.message || 'Unexpected server error while sending backup email',
    });
  }
}
