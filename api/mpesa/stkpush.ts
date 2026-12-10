export default async function handler(req: any, res: any) {
  // Enable CORS for Vercel deployments and custom domains
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const {
      phone,
      phoneNumber,
      amount,
      accountReference = 'POS-SALE',
      storeId = '',
    } = req.body || {};

    const rawPhone = phone || phoneNumber;
    if (!rawPhone || !amount) {
      res.status(400).json({ error: 'phone and amount are required' });
      return;
    }

    // Normalize phone number to 254...
    let cleanPhone = String(rawPhone).replace(/[\s\-\(\)\+]/g, '');
    if (cleanPhone.startsWith('0')) {
      cleanPhone = '254' + cleanPhone.slice(1);
    } else if (cleanPhone.startsWith('7') || cleanPhone.startsWith('1')) {
      cleanPhone = '254' + cleanPhone;
    }

    // Server-only Daraja configuration
    const consumerKey = String(
      process.env.MPESA_CONSUMER_KEY || process.env.DARAJA_CONSUMER_KEY || ''
    ).trim();
    const consumerSecret = String(
      process.env.MPESA_CONSUMER_SECRET || process.env.DARAJA_CONSUMER_SECRET || ''
    ).trim();
    const passkey = String(
      process.env.MPESA_PASSKEY || process.env.DARAJA_PASSKEY || ''
    ).trim();
    const shortcode = String(
      process.env.MPESA_SHORTCODE || process.env.MPESA_TILL || ''
    ).trim();
    const businessShortCode = String(
      process.env.MPESA_STORE || process.env.MPESA_STORE_NUMBER || shortcode
    ).trim();
    const environment = String(process.env.MPESA_ENV || 'production').trim().toLowerCase();
    const callBackURL = String(
      process.env.MPESA_CALLBACK_URL || 'https://rofani-electronics.vercel.app/api/mpesa/callback'
    ).trim();
    const shortcodeType = String(process.env.MPESA_SHORTCODE_TYPE || 'till').trim().toLowerCase();

    if (!consumerKey || !consumerSecret || !passkey || !shortcode || !businessShortCode) {
      res.status(400).json({
        success: false,
        error: 'M-Pesa server credentials are not configured yet. Please use manual M-Pesa code confirmation or configure server environment variables.',
      });
      return;
    }

    const isProd =
      environment === 'production' ||
      (environment !== 'sandbox' && !consumerKey.toLowerCase().includes('sandbox'));
    const baseUrl = isProd ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';

    // 1. Get OAuth Bearer Token from Safaricom
    const authBuffer = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    const tokenRes = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: { Authorization: `Basic ${authBuffer}` },
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      console.error('[Daraja OAuth Error]:', tokenRes.status);
      res.status(401).json({
        success: false,
        error: 'Safaricom Daraja authentication failed. Please verify your server Daraja credentials.',
        details: errText,
      });
      return;
    }

    const tokenData = (await tokenRes.json()) as any;
    const accessToken = tokenData.access_token;

    // 2. Compute EAT (UTC+3) Timestamp & Base64 Password
    const eatNow = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const timestamp = eatNow
      .toISOString()
      .replace(/[^0-9]/g, '')
      .slice(0, 14); // YYYYMMDDHHmmss

    const password = Buffer.from(`${businessShortCode}${passkey}${timestamp}`).toString('base64');

    // 3. Dispatch STK Push processrequest
    const transactionType =
      shortcodeType === 'paybill' ? 'CustomerPayBillOnline' : 'CustomerBuyGoodsOnline';

    const sanitizedRef = String(accountReference || 'ROFANI')
      .replace(/[^a-zA-Z0-9\-]/g, '')
      .slice(0, 12) || 'ROFANI';

    const stkPayload = {
      BusinessShortCode: businessShortCode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: transactionType,
      Amount: Math.round(Number(amount)),
      PartyA: cleanPhone,
      PartyB: shortcode,
      PhoneNumber: cleanPhone,
      CallBackURL: callBackURL,
      AccountReference: sanitizedRef,
      TransactionDesc: storeId ? `POS ${String(storeId).slice(0, 9)}` : 'POS Purchase',
    };

    const stkRes = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(stkPayload),
    });

    const stkData = (await stkRes.json()) as any;

    if (stkRes.ok && stkData.ResponseCode === '0') {
      const actualCheckoutId = stkData.CheckoutRequestID;
      const actualMerchantId = stkData.MerchantRequestID;
      res.status(200).json({
        success: true,
        checkoutRequestId: actualCheckoutId,
        CheckoutRequestID: actualCheckoutId,
        merchantRequestId: actualMerchantId,
        MerchantRequestID: actualMerchantId,
        responseCode: stkData.ResponseCode,
        responseDescription: stkData.ResponseDescription,
        customerMessage: stkData.CustomerMessage || `Lipa Na M-PESA STK Push prompt sent to ${cleanPhone}.`,
      });
      return;
    }

    console.warn('[Safaricom STK Response Error]:', stkData);
    res.status(400).json({
      success: false,
      error: stkData.errorMessage || stkData.ResponseDescription || 'Safaricom STK Push rejected.',
      responseCode: stkData.ResponseCode,
      responseDescription: stkData.ResponseDescription,
      details: stkData,
    });
  } catch (err: any) {
    console.error('[STK Push Handler Error]:', err);
    res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
}
