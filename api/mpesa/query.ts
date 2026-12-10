export default async function handler(req: any, res: any) {
  // Enable CORS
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

  try {
    const rawUrlId = req.url?.split('?')[0]?.split('/').pop();
    const checkoutRequestId = String(
      req.body?.CheckoutRequestID ||
        req.body?.checkoutRequestId ||
        req.query?.CheckoutRequestID ||
        req.query?.checkoutRequestId ||
        (rawUrlId && rawUrlId !== 'query' ? rawUrlId : '') ||
        ''
    ).trim();

    if (!checkoutRequestId) {
      res.status(400).json({ error: 'checkoutRequestId is required' });
      return;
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

    if (!consumerKey || !consumerSecret || !passkey || !businessShortCode) {
      res.status(200).json({
        checkoutRequestId,
        CheckoutRequestID: checkoutRequestId,
        paid: false,
        status: 'FAILED',
        ResultCode: 'CONFIG_ERROR',
        ResultDesc: 'M-Pesa server credentials are not configured.',
        errorMessage:
          'M-Pesa server credentials are not configured. Enter the M-Pesa receipt code manually below to complete the sale.',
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
      res.status(200).json({
        checkoutRequestId,
        CheckoutRequestID: checkoutRequestId,
        paid: false,
        status: 'PENDING',
        message: `Checking Safaricom status (OAuth ${tokenRes.status})...`,
      });
      return;
    }

    const tokenData = (await tokenRes.json()) as any;
    const accessToken = tokenData.access_token;

    // 2. Compute EAT (UTC+3) Timestamp & Password
    const eatNow = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const timestamp = eatNow
      .toISOString()
      .replace(/[^0-9]/g, '')
      .slice(0, 14);

    const password = Buffer.from(`${businessShortCode}${passkey}${timestamp}`).toString('base64');

    // 3. Query STK push status via Safaricom Daraja Query API
    const queryRes = await fetch(`${baseUrl}/mpesa/stkpushquery/v1/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        BusinessShortCode: businessShortCode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: checkoutRequestId,
      }),
    });

    const queryData = (await queryRes.json()) as any;
    const hasResultCode =
      queryData?.ResultCode !== undefined &&
      queryData?.ResultCode !== null &&
      String(queryData.ResultCode).trim() !== '';
    const resultCode = hasResultCode ? String(queryData.ResultCode).trim() : '';
    const errorCode = String(queryData?.errorCode || '').trim();
    const resultDesc = String(
      queryData?.ResultDesc || queryData?.errorMessage || queryData?.ResponseDescription || ''
    ).trim();
    const lowerDesc = resultDesc.toLowerCase();

    // 1. ResultCode === "0" -> Confirmed Paid!
    if (resultCode === '0') {
      const mpesaReceipt = String(queryData?.MpesaReceiptNumber || '').trim();
      const refLabel = mpesaReceipt || `STK-${checkoutRequestId.slice(-8).toUpperCase()}`;

      res.status(200).json({
        checkoutRequestId,
        CheckoutRequestID: checkoutRequestId,
        paid: true,
        status: 'COMPLETED',
        ResultCode: '0',
        ResultDesc: queryData?.ResultDesc || 'The service request is processed successfully.',
        resultDesc: queryData?.ResultDesc || 'The service request is processed successfully.',
        ...(mpesaReceipt ? { MpesaReceiptNumber: mpesaReceipt, mpesaReceiptNumber: mpesaReceipt } : {}),
        smsNotification: `${refLabel} Confirmed via Safaricom M-PESA.`,
      });
      return;
    }

    // 2. In-Progress / Customer Entering PIN (49, 4999, 26, missing ResultCode, or 500.001.1001)
    const isPending =
      !hasResultCode ||
      resultCode === '49' ||
      resultCode === '4999' ||
      resultCode === '26' ||
      errorCode === '500.001.1001' ||
      lowerDesc.includes('being processed') ||
      lowerDesc.includes('under processing') ||
      lowerDesc.includes('in progress') ||
      lowerDesc.includes('pending') ||
      lowerDesc.includes('wait');

    if (isPending) {
      res.status(200).json({
        checkoutRequestId,
        CheckoutRequestID: checkoutRequestId,
        paid: false,
        status: 'PENDING',
        ResultCode: resultCode || errorCode,
        ResultDesc: resultDesc || 'The transaction is being processed',
        resultDesc: resultDesc || 'The transaction is being processed',
        message: 'Waiting for customer to enter PIN on Safaricom M-PESA...',
      });
      return;
    }

    // 3. ResultCode 1032 = Cancelled by customer
    if (resultCode === '1032' || lowerDesc.includes('cancel')) {
      res.status(200).json({
        checkoutRequestId,
        CheckoutRequestID: checkoutRequestId,
        paid: false,
        status: 'CANCELLED',
        ResultCode: resultCode,
        ResultDesc: queryData?.ResultDesc || resultDesc,
        resultDesc: queryData?.ResultDesc || resultDesc,
        errorMessage: 'Customer cancelled the M-PESA PIN prompt on their phone.',
      });
      return;
    }

    // 4. ResultCode 1037 = Timeout on handset
    if (resultCode === '1037' || lowerDesc.includes('timed out') || lowerDesc.includes('timeout')) {
      res.status(200).json({
        checkoutRequestId,
        CheckoutRequestID: checkoutRequestId,
        paid: false,
        status: 'TIMEOUT',
        ResultCode: resultCode,
        ResultDesc: queryData?.ResultDesc || resultDesc,
        resultDesc: queryData?.ResultDesc || resultDesc,
        errorMessage: 'Customer did not enter PIN in time (M-PESA request timed out).',
      });
      return;
    }

    // 5. ResultCode 1 = Insufficient balance
    if (resultCode === '1' || lowerDesc.includes('insufficient')) {
      res.status(200).json({
        checkoutRequestId,
        CheckoutRequestID: checkoutRequestId,
        paid: false,
        status: 'FAILED',
        ResultCode: resultCode,
        ResultDesc: queryData?.ResultDesc || resultDesc,
        resultDesc: queryData?.ResultDesc || resultDesc,
        errorMessage: 'Customer M-PESA balance is insufficient for this payment.',
      });
      return;
    }

    // 6. ResultCode 2001 = Wrong PIN
    if (resultCode === '2001' || lowerDesc.includes('wrong pin') || lowerDesc.includes('invalid pin') || lowerDesc.includes('initiator')) {
      res.status(200).json({
        checkoutRequestId,
        CheckoutRequestID: checkoutRequestId,
        paid: false,
        status: 'FAILED',
        ResultCode: resultCode,
        ResultDesc: queryData?.ResultDesc || resultDesc,
        resultDesc: queryData?.ResultDesc || resultDesc,
        errorMessage: 'Customer entered an incorrect M-PESA PIN.',
      });
      return;
    }

    // 7. Any other non-zero Safaricom ResultCode
    res.status(200).json({
      checkoutRequestId,
      CheckoutRequestID: checkoutRequestId,
      paid: false,
      status: 'FAILED',
      ResultCode: resultCode,
      ResultDesc: queryData?.ResultDesc || resultDesc,
      resultDesc: queryData?.ResultDesc || resultDesc,
      errorMessage: queryData?.ResultDesc || resultDesc || `M-PESA transaction failed (Code ${resultCode}).`,
    });
  } catch (err: any) {
    console.error('[M-PESA Query Handler Error]:', err);
    res.status(200).json({
      paid: false,
      status: 'PENDING',
      message: 'Checking Safaricom transaction status...',
    });
  }
}
