export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  try {
    const stkCallback = req.body?.Body?.stkCallback;
    if (stkCallback) {
      const checkoutRequestId = String(stkCallback.CheckoutRequestID || '');
      const resultCode = Number(stkCallback.ResultCode);
      const resultDesc = String(stkCallback.ResultDesc || '');
      const items: Array<{ Name?: string; Value?: any }> = stkCallback.CallbackMetadata?.Item || [];
      const receiptNumber = String(
        items.find((i) => i.Name === 'MpesaReceiptNumber')?.Value || ''
      ).trim();
      const amount = items.find((i) => i.Name === 'Amount')?.Value;
      const phone = items.find((i) => i.Name === 'PhoneNumber')?.Value;

      console.info(
        `[M-PESA Callback] CheckoutRequestID=${checkoutRequestId} ResultCode=${resultCode} Receipt=${receiptNumber || 'N/A'} Amount=${amount ?? 'N/A'} Phone=${phone ?? 'N/A'} Desc=${resultDesc}`
      );
    }
  } catch (err) {
    console.warn('[M-PESA Callback Parse Warning]:', err);
  }

  // Always acknowledge Safaricom Daraja webhook with ResultCode 0
  res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
}
