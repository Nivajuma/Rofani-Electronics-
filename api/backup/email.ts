const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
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
        error: 'Please provide a valid recipient email address.',
      });
      return;
    }

    const storeName = String(body.storeName || 'Rofani POS').trim() || 'Rofani POS';
    const subject = String(body.subject || `${storeName} Store Backup`).trim();
    const summaryObj = body.summary && typeof body.summary === 'object' ? body.summary : null;
    const defaultHtmlSummary = summaryObj
      ? `<div style="font-family:sans-serif;background:#0f172a;color:#f8fafc;padding:20px;border-radius:12px;"><h2 style="color:#38bdf8;margin:0 0 8px;">${storeName} Backup</h2><p style="margin:0 0 12px;">Products: <b>${Number(summaryObj.totalProducts || 0)}</b> • Sales: <b>${Number(summaryObj.totalTransactions || 0)}</b> • Customers: <b>${Number(summaryObj.totalCustomers || 0)}</b></p><p style="color:#94a3b8;font-size:12px;margin:0;">Attached is your complete Rofani POS store backup.</p></div>`
      : `<p>Attached is your ${storeName} Rofani POS store backup.</p>`;
    const htmlContent = String(body.htmlContent || defaultHtmlSummary);
    const backupFileName = String(body.backupFileName || 'RofaniPOS_Backup.json').trim();
    const backupJsonString =
      typeof body.backupJsonString === 'string' && body.backupJsonString
        ? body.backupJsonString
        : body.snapshot
        ? JSON.stringify(body.snapshot, null, 2)
        : '';
    const backupCsvFileName =
      typeof body.backupCsvFileName === 'string' ? body.backupCsvFileName.trim() : '';
    const backupCsvString =
      typeof body.backupCsvString === 'string' ? body.backupCsvString : '';

    if (!backupJsonString) {
      res.status(400).json({
        ok: false,
        success: false,
        error: 'Backup JSON payload is required.',
      });
      return;
    }

    const emailApiKey =
      getServerEnv(['RESEND', 'API', 'KEY']) ||
      getServerEnv(['BACKUP', 'EMAIL', 'API', 'KEY']);
    const fromEmail =
      getServerEnv(['BACKUP', 'FROM', 'EMAIL']) ||
      'Rofani POS Backups <onboarding@resend.dev>';

    if (emailApiKey) {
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
            from: { email: fromEmail.includes('<') ? fromEmail.replace(/.*<([^>]+)>.*/, '$1') : fromEmail, name: 'Rofani POS Backups' },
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
          error: sgErr || `SendGrid returned HTTP ${sgRes.status}.`,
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
          `Email relay returned HTTP ${resendRes.status}.`,
      });
      return;
    }

    const authHeader = String(req.headers?.authorization || '').trim();
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const gmailToken = String(bearerToken || body.accessToken || '').trim();

    if (gmailToken) {
      const boundary = 'rofani_backup_' + Date.now();
      const jsonB64 = wrapBase6476(Buffer.from(backupJsonString, 'utf8').toString('base64'));
      const htmlB64 = wrapBase6476(Buffer.from(htmlContent, 'utf8').toString('base64'));

      const messageParts = [
        `To: ${recipientEmail}`,
        `Subject: ${encodeMimeSubject(subject)}`,
        'MIME-Version: 1.0',
        `Content-Type: multipart/mixed; boundary="${boundary}"`,
        '',
        `--${boundary}`,
        'Content-Type: text/html; charset="UTF-8"',
        'Content-Transfer-Encoding: base64',
        '',
        htmlB64,
        '',
        `--${boundary}`,
        `Content-Type: application/json; name="${backupFileName}"`,
        `Content-Disposition: attachment; filename="${backupFileName}"`,
        'Content-Transfer-Encoding: base64',
        '',
        jsonB64,
      ];

      if (backupCsvFileName && backupCsvString) {
        const csvB64 = wrapBase6476(Buffer.from(backupCsvString, 'utf8').toString('base64'));
        messageParts.push(
          '',
          `--${boundary}`,
          `Content-Type: text/csv; name="${backupCsvFileName}"`,
          `Content-Disposition: attachment; filename="${backupCsvFileName}"`,
          'Content-Transfer-Encoding: base64',
          '',
          csvB64
        );
      }

      messageParts.push('', `--${boundary}--`, '');
      const rawMessage = base64UrlEncode(messageParts.join('\r\n'));

      const gmailRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${gmailToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw: rawMessage }),
        signal: AbortSignal.timeout(15000),
      });

      const gmailData: any = await gmailRes.json().catch(() => ({}));
      if (gmailRes.ok) {
        const sentAt = new Date().toISOString();
        res.status(200).json({
          ok: true,
          success: true,
          sentAt,
          provider: 'gmail',
          messageId: gmailData?.id || 'sent',
          recipientEmail,
        });
        return;
      }

      const isAuthExpired = gmailRes.status === 401 || gmailRes.status === 403;
      res.status(gmailRes.status || 502).json({
        ok: false,
        success: false,
        configured: true,
        isAuthExpired,
        error: isAuthExpired
          ? 'Email relay authorization could not be verified. Use Download .JSON or Share / Send via Gmail App instead.'
          : gmailData?.error?.message || `Email relay returned HTTP ${gmailRes.status}.`,
      });
      return;
    }

    res.status(503).json({
      ok: false,
      success: false,
      configured: false,
      error:
        'Direct server email relay is not configured yet. Using local .JSON download and Share / Gmail App fallback.',
    });
  } catch (err: any) {
    res.status(500).json({
      ok: false,
      success: false,
      error: err?.message || 'Unexpected server error while sending backup email.',
    });
  }
}
