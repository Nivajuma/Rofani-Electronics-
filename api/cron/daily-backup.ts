const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIREBASE_PROJECT_ID = 'gen-lang-client-0043475796';
const FIRESTORE_DATABASE_ID = 'ai-studio-retailstockmanag-35779e9e-08d0-4311-8158-8be055847014';

const getServerEnv = (parts: string[]): string => {
  const proc = (globalThis as any)['process'];
  const env = proc && typeof proc === 'object' ? proc['env'] : undefined;
  if (!env || typeof env !== 'object') return '';
  return String(env[parts.join('_')] || '').trim();
};

const getEatDateString = (date: Date = new Date()): string => {
  const eatMs = date.getTime() + 3 * 60 * 60 * 1000;
  const eatDate = new Date(eatMs);
  const y = eatDate.getUTCFullYear();
  const m = String(eatDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(eatDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const sanitizeSlug = (val: string): string => {
  const clean = (val || 'Rofani_POS')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return clean || 'Rofani_POS';
};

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
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return [];
  const data: any = await res.json().catch(() => ({}));
  const docs = Array.isArray(data?.documents) ? data.documents : [];
  return docs.map(decodeFirestoreDocument);
};

const fetchStoreSnapshotFromFirestoreRest = async (
  storeId: string,
  idToken: string
): Promise<{ storeDoc: Record<string, any> | null; collections: Record<string, any[]> } | null> => {
  if (!idToken) return null;
  const storeUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents/stores/${encodeURIComponent(storeId)}`;
  const storeRes = await fetch(storeUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!storeRes.ok) {
    return null;
  }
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
    storeDoc,
    collections: { products, transactions, customers, suppliers, expenses },
  };
};

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, X-Firebase-Id-Token, X-CSRF-Token, X-Requested-With, Accept, Content-Type'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  try {
    const cronSecret = getServerEnv(['CRON', 'SECRET']);
    if (cronSecret) {
      const authHeader = String(req.headers?.authorization || '').trim();
      if (authHeader !== `Bearer ${cronSecret}`) {
        res.status(401).json({ ok: false, error: 'Unauthorized cron request.' });
        return;
      }
    }

    const body =
      req.method === 'POST'
        ? typeof req.body === 'string'
          ? JSON.parse(req.body || '{}')
          : req.body || {}
        : {};

    const storeId = String(
      req.query?.storeId ||
        body?.storeId ||
        getServerEnv(['BACKUP', 'STORE', 'ID']) ||
        'rofani-pos'
    ).trim();

    const idToken = String(
      req.headers?.['x-firebase-id-token'] ||
        body?.firebaseIdToken ||
        getServerEnv(['BACKUP', 'FIREBASE', 'ID', 'TOKEN']) ||
        ''
    ).trim();

    let snapshotPayload: any = body?.snapshot || null;
    let storeName = String(body?.storeName || 'Rofani POS').trim() || 'Rofani POS';
    let storeBackupEmail = String(body?.recipientEmail || '').trim();

    if (!snapshotPayload && idToken) {
      const firestoreData = await fetchStoreSnapshotFromFirestoreRest(storeId, idToken).catch(
        () => null
      );
      if (firestoreData) {
        const sDoc = firestoreData.storeDoc || {};
        storeName = String(sDoc.storeName || storeName).trim() || 'Rofani POS';
        if (!storeBackupEmail) {
          storeBackupEmail = String(
            sDoc.backupEmail || sDoc.ownerEmail || sDoc.email || ''
          ).trim();
        }
        const prods = firestoreData.collections.products || [];
        const txs = firestoreData.collections.transactions || [];
        const custs = firestoreData.collections.customers || [];
        const supps = firestoreData.collections.suppliers || [];
        const exps = firestoreData.collections.expenses || [];
        snapshotPayload = {
          format: 'ROFANI_POS_STORE_BACKUP_V2',
          version: '2.0.0',
          exportedAt: new Date().toISOString(),
          storeId,
          firestoreDatabaseId: FIRESTORE_DATABASE_ID,
          storeInfo: {
            storeName,
            phone: String(sDoc.phone || ''),
            kraPin: String(sDoc.kraPin || ''),
          },
          summary: {
            totalProducts: prods.length,
            totalTransactions: txs.length,
            totalCustomers: custs.length,
            totalSuppliers: supps.length,
            totalExpenses: exps.length,
          },
          data: {
            products: prods,
            transactions: txs,
            customers: custs,
            suppliers: supps,
            expenses: exps,
          },
        };
      }
    }

    if (!snapshotPayload) {
      snapshotPayload = {
        format: 'ROFANI_POS_DAILY_CRON_SNAPSHOT',
        version: '2.0.0',
        exportedAt: new Date().toISOString(),
        storeId,
        firestoreDatabaseId: FIRESTORE_DATABASE_ID,
        storePath: `stores/${storeId}`,
        storeInfo: { storeName },
        summary: {
          note: 'Scheduled 9:00 PM EAT cron check completed. Full live data export runs from Store Settings or when authenticated sync token is supplied.',
        },
      };
    }

    const defaultRecipient =
      getServerEnv(['BACKUP', 'DEFAULT', 'RECIPIENT']) || 'nivajuma@gmail.com';
    const recipientEmail = EMAIL_REGEX.test(storeBackupEmail)
      ? storeBackupEmail
      : defaultRecipient;

    const emailApiKey =
      getServerEnv(['BACKUP', 'EMAIL', 'API', 'KEY']) ||
      getServerEnv(['RESEND', 'API', 'KEY']);
    const fromEmail =
      getServerEnv(['BACKUP', 'FROM', 'EMAIL']) ||
      'Rofani POS Backups <onboarding@resend.dev>';

    if (!emailApiKey) {
      res.status(503).json({
        ok: false,
        configured: false,
        storeId,
        databaseId: FIRESTORE_DATABASE_ID,
        recipientEmail,
        error:
          'Scheduled backup snapshot compiled, but no server email API key is configured yet.',
      });
      return;
    }

    const eatDate = getEatDateString();
    const fileName = `RofaniPOS_Backup_${sanitizeSlug(storeName)}_${eatDate}.json`;
    const jsonString = JSON.stringify(snapshotPayload, null, 2);
    const subject = `ROFANI POS Scheduled Daily Backup • ${eatDate} (${storeName})`;
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#0f172a; color:#f8fafc; padding:24px; border-radius:12px;">
        <h2 style="color:#38bdf8; margin:0 0 8px;">${storeName} — Scheduled Daily Backup</h2>
        <p style="color:#cbd5e1; font-size:13px; margin:0 0 12px;">
          Automated daily snapshot generated on <strong>${eatDate}</strong> (9:00 PM EAT schedule) for store <code>${storeId}</code>.
        </p>
        <p style="color:#94a3b8; font-size:12px; margin:0;">
          Attached file: <strong>${fileName}</strong>
        </p>
      </div>
    `;

    if (emailApiKey.startsWith('SG.')) {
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
          content: [{ type: 'text/html', value: html }],
          attachments: [
            {
              content: Buffer.from(jsonString, 'utf8').toString('base64'),
              filename: fileName,
              type: 'application/json',
              disposition: 'attachment',
            },
          ],
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!sgRes.ok) {
        const sgErr = await sgRes.text().catch(() => '');
        res.status(sgRes.status || 502).json({
          ok: false,
          configured: true,
          storeId,
          databaseId: FIRESTORE_DATABASE_ID,
          error: sgErr || `SendGrid returned HTTP ${sgRes.status}.`,
        });
        return;
      }

      res.status(200).json({
        ok: true,
        sentAt: new Date().toISOString(),
        provider: 'sendgrid',
        storeId,
        databaseId: FIRESTORE_DATABASE_ID,
        recipientEmail,
        fileName,
        messageId: sgRes.headers.get('x-message-id') || `sg_${Date.now()}`,
      });
      return;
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
        html,
        attachments: [
          {
            filename: fileName,
            content: Buffer.from(jsonString, 'utf8').toString('base64'),
          },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });

    const resendData: any = await resendRes.json().catch(() => ({}));
    if (!resendRes.ok || !resendData?.id) {
      res.status(resendRes.status || 502).json({
        ok: false,
        configured: true,
        storeId,
        databaseId: FIRESTORE_DATABASE_ID,
        error:
          resendData?.message ||
          resendData?.error?.message ||
          `Email relay returned HTTP ${resendRes.status}.`,
      });
      return;
    }

    res.status(200).json({
      ok: true,
      sentAt: new Date().toISOString(),
      provider: 'resend',
      storeId,
      databaseId: FIRESTORE_DATABASE_ID,
      recipientEmail,
      fileName,
      messageId: resendData.id,
    });
  } catch (err: any) {
    res.status(500).json({
      ok: false,
      error: err?.message || 'Daily backup cron failed.',
    });
  }
}
