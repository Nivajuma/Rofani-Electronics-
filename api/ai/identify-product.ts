import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const DEFAULT_STORE_CATEGORIES = [
  'Electronics',
  'Phones & Accessories',
  'Household',
  'Clothes (Men, Women & Kids Wear)',
  'Shoes',
  'Beauty Products',
  'Hardware Products',
];

function mapGeminiError(err: any, fallbackMessage: string): { status: number; error: string } {
  let errMsg = String(err?.message || '').trim();
  const rawStatus = Number(err?.status || err?.code || 0);
  const name = String(err?.name || '');

  if (errMsg.startsWith('{') && errMsg.endsWith('}')) {
    try {
      const parsed = JSON.parse(errMsg);
      const innerMsg = parsed?.error?.message || parsed?.message;
      if (typeof innerMsg === 'string' && innerMsg.trim()) {
        errMsg = innerMsg.trim();
      }
    } catch {
      // Keep original errMsg
    }
  }

  if (
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    /timeout|timed out|aborted|deadline|DEADLINE_EXCEEDED/i.test(errMsg)
  ) {
    return {
      status: 504,
      error: 'The AI scan took too long to respond. Please tap Retry or enter item details manually.',
    };
  }

  if (rawStatus === 403 || /PERMISSION_DENIED/i.test(errMsg)) {
    return {
      status: 403,
      error: 'Gemini API permission denied. Please verify GEMINI_API_KEY in Vercel Environment Variables or AI Studio Secrets.',
    };
  }

  if (rawStatus === 400 || /INVALID_ARGUMENT|API_KEY_INVALID|API key not valid/i.test(errMsg)) {
    if (/API_KEY_INVALID|API key not valid/i.test(errMsg)) {
      return {
        status: 400,
        error: 'The configured GEMINI_API_KEY appears invalid. Please update it in Vercel Environment Variables or AI Studio Secrets.',
      };
    }
    return {
      status: 400,
      error: 'Could not process this image request cleanly. Please try a clearer photo or tap Retry.',
    };
  }

  if (
    rawStatus === 429 ||
    /RESOURCE_EXHAUSTED|ResourceExhausted|rate[\s_-]*exceeded|rate[\s_-]*limit|too many requests|quota/i.test(errMsg)
  ) {
    return {
      status: 429,
      error: 'AI assistant is busy right now due to high traffic/rate limits. Please wait a moment and tap Retry—or enter item details manually.',
    };
  }

  if (rawStatus === 404 || /NOT_FOUND|is not found/i.test(errMsg)) {
    return {
      status: 404,
      error: 'Requested AI vision model is temporarily unavailable. Please tap Retry.',
    };
  }

  if (rawStatus === 503 || /UNAVAILABLE|high demand/i.test(errMsg)) {
    return {
      status: 503,
      error: 'AI service is temporarily busy. Please wait a moment and tap Retry.',
    };
  }

  return {
    status: 502,
    error: !errMsg || errMsg.startsWith('{') ? fallbackMessage : errMsg,
  };
}

function sanitizeDetectedCode(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .replace(/[^0-9A-Za-z\-_]/g, '')
    .trim();
  if (!cleaned) return '';
  if (
    /^(n\/?a|none|null|undefined|unknown|auto|auto[-_]?gen|auto[-_]?sku|placeholder|sample|tbd|not[-_]?visible|no[-_]?barcode|no[-_]?sku|sku|barcode|0+|-+|_+)$/i.test(
      cleaned
    )
  ) {
    return '';
  }
  return cleaned;
}

async function generateWithFallback(
  ai: GoogleGenAI,
  requestParams: { contents: any; config?: any }
) {
  const candidateModels = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
  let lastError: any = null;

  for (const model of candidateModels) {
    const attemptTimeoutMs = 30000;
    try {
      const config: any = {
        ...(requestParams.config || {}),
        abortSignal: AbortSignal.timeout(attemptTimeoutMs),
      };
      if (model === 'gemini-4-hydrogen' && !config.thinkingConfig) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }
      return await ai.models.generateContent({
        model,
        contents: requestParams.contents,
        config,
      });
    } catch (err: any) {
      lastError = err;
      const errMsg = String(err?.message || '');
      const name = String(err?.name || '');
      const status =
        err?.status ||
        err?.code ||
        (errMsg.includes('503') ? 503 : errMsg.includes('429') ? 429 : errMsg.includes('404') ? 404 : 0);

      const isRetryable =
        name === 'TimeoutError' ||
        name === 'AbortError' ||
        status === 503 ||
        status === 429 ||
        status === 404 ||
        /timeout|timed out|aborted|deadline|DEADLINE_EXCEEDED|high demand|UNAVAILABLE|RESOURCE_EXHAUSTED|temporarily unavailable|not found|is not supported/i.test(
          errMsg
        );

      if (isRetryable) {
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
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
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const {
      imageBase64,
      existingProducts,
      fileName,
      storeCategories,
      allowPartialOnUnclear = false,
    } = body;

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'imageBase64 is required' });
      return;
    }

    const apiKey =
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      process.env.API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on this server. Add GEMINI_API_KEY in AI Studio Secrets or Vercel Environment Variables to identify products from photos.',
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 30000,
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    let mimeType = 'image/jpeg';
    let cleanData = imageBase64;

    if (imageBase64.startsWith('http://') || imageBase64.startsWith('https://')) {
      const imgFetch = await fetch(imageBase64);
      if (!imgFetch.ok) {
        res.status(400).json({ error: `Could not fetch image URL (HTTP ${imgFetch.status}).` });
        return;
      }
      const buffer = await imgFetch.arrayBuffer();
      mimeType = imgFetch.headers.get('content-type') || 'image/jpeg';
      cleanData = Buffer.from(buffer).toString('base64');
    } else if (imageBase64.includes(';base64,')) {
      const parts = imageBase64.split(';base64,');
      mimeType = parts[0].replace('data:', '') || 'image/jpeg';
      cleanData = (parts[1] || '').trim();
    } else {
      cleanData = imageBase64.trim();
    }

    if (!cleanData || cleanData.length < 32) {
      res.status(400).json({ error: 'Uploaded image data is empty or invalid.' });
      return;
    }

    const allowedCategories: string[] =
      Array.isArray(storeCategories) && storeCategories.length > 0
        ? storeCategories.map((c: any) => String(c)).filter(Boolean)
        : DEFAULT_STORE_CATEGORIES;

    let catalogContextStr = '';
    if (Array.isArray(existingProducts) && existingProducts.length > 0) {
      const sample = existingProducts
        .slice(0, 60)
        .map(
          (p: any) =>
            `- ID: ${p.id} | Name: "${p.name}" | Category: ${p.category} | SKU: ${p.sku} | Barcode: ${p.barcode || 'N/A'} | Price: KSh ${p.sellingPrice}`
        )
        .join('\n');
      catalogContextStr = `\nExisting Local Product Catalog (Total: ${existingProducts.length} items):\n${sample}\n\nIf the photographed item clearly matches an existing item above, set "isExistingMatch": true, "matchedProductId" to its ID, and match its exact name/price unless a new price sticker is visible.\n`;
    }

    const prompt = `Inspect this image carefully for a retail shop in Kenya ("Rofani POS").
It may be either:
(A) a SINGLE product/packaging photo, OR
(B) a printed thermal/handwritten supplier RECEIPT, invoice, delivery note, or multi-item shelf photo containing multiple items.

Read EVERY visible word, brand logo, model number, size/volume/wattage/capacity label, barcode/QR digits, SKU codes, quantities, and unit prices.

Choose "category" strictly from this store category list:
${allowedCategories.map((c) => `- ${c}`).join('\n')}
${catalogContextStr}
${fileName && !/^(Camera_Product|IMG|PXL|PHOTO|Screenshot)/i.test(fileName) ? `Filename hint: "${fileName}"\n` : ''}
OUTPUT REQUIREMENTS:
1. "lineItems": Array of ALL distinct purchasable product line items visible in the image (up to 40 items — keep entries concise so long thermal receipts never truncate).
   For each line item include:
   - "name": Exact product name (concise, specific, no generic labels like "Item" or "Scanned Item").
   - "qty": Quantity purchased/shown (positive number, default 1 if not shown).
   - "unitCost": Unit buying cost in KSh as shown on receipt (if only line total is shown, divide by qty). Use 0 if not visible.
   - "skuHint": Printed item code / SKU / barcode / model code ONLY if clearly visible on that line; otherwise empty string "". NEVER write "N/A", "none", "auto", or placeholders.
   - "barcode": Exact barcode/QR digits ONLY if clearly printed and readable; otherwise "".
   - "unit": Retail selling unit (e.g. "pcs", "box", "pack", "kg", "m", "liters", "pair", "bottle").
   - "category": Best matching category from the store category list above.
   - "suggestedPriceKSh": Visible retail price tag if shown, else 0.
   Ignore subtotal, VAT, tax, cash tendered, change, discount, phone number, and receipt footer lines.
   If the image is a single product photo, put that single item as the sole entry in "lineItems".
2. Top-level summary fields (populate from the primary/first clearly readable item):
   - "name": Exact, specific product name (NEVER vague labels like "Household Product", "New Product", "Scanned Item", or "Unknown Product"). If image is unreadable/blurry, leave "" and set "isUnclearImage": true.
   - "category": One exact category from the list above matching what is shown.
   - "subcategory": Specific subcategory (e.g. "Audio & Earbuds", "Chargers & Cables", "Skincare & Lotions", "Kitchen Appliances", "Footwear").
   - "sizeCapacity": Exact size, capacity, wattage, storage, volume, or apparel/shoe size visible, else "Standard".
   - "unit": Retail selling unit ("pcs", "pack", "bottle", "pair", "box", "kg", "m", "liters").
   - "suggestedPriceKSh": Visible price tag/sticker if shown, otherwise realistic Kenyan retail selling price in KSh (or 0 if unclear).
   - "suggestedCostKSh": On a receipt use the item's unit cost; otherwise realistic wholesale buying cost in KSh (~65-75% of suggestedPriceKSh, or 0 if unclear).
   - "description": 1-2 short sentences describing the visible product specifications or receipt context (e.g. supplier/date if readable on receipt).
   - "suggestedSku": Printed SKU/item code if visible, otherwise clean uppercase hint like "ROF-SAM-25W", or "" if unclear.
   - "suggestedBarcode": Exact numeric barcode/QR digits ONLY if clearly readable in the photo, otherwise "". NEVER invent placeholder text.
   - "confidenceScore": Number from 0.0 to 1.0.
   - "isExistingMatch": Boolean.
   - "matchedProductId": Matched product ID string if isExistingMatch is true, otherwise "".
   - "isUnclearImage": Boolean true if the image is too blurry, dark, cropped, or unreadable.
   - "clarityMessage": Friendly 1-sentence guidance if isUnclearImage is true, otherwise "".`;

    const response = await generateWithFallback(ai, {
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: cleanData,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            category: { type: Type.STRING },
            subcategory: { type: Type.STRING },
            sizeCapacity: { type: Type.STRING },
            unit: { type: Type.STRING },
            suggestedPriceKSh: { type: Type.NUMBER },
            suggestedCostKSh: { type: Type.NUMBER },
            description: { type: Type.STRING },
            suggestedSku: { type: Type.STRING },
            suggestedBarcode: { type: Type.STRING },
            confidenceScore: { type: Type.NUMBER },
            isExistingMatch: { type: Type.BOOLEAN },
            matchedProductId: { type: Type.STRING },
            isUnclearImage: { type: Type.BOOLEAN },
            clarityMessage: { type: Type.STRING },
            lineItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  qty: { type: Type.NUMBER },
                  unitCost: { type: Type.NUMBER },
                  skuHint: { type: Type.STRING },
                  barcode: { type: Type.STRING },
                  unit: { type: Type.STRING },
                  category: { type: Type.STRING },
                  suggestedPriceKSh: { type: Type.NUMBER },
                },
                required: ['name', 'qty', 'unitCost', 'skuHint'],
              },
            },
          },
          required: [
            'name',
            'category',
            'subcategory',
            'suggestedPriceKSh',
            'suggestedCostKSh',
            'description',
            'lineItems',
          ],
        },
      },
    });

    const replyText = (response.text || '').trim();
    if (!replyText) {
      if (allowPartialOnUnclear) {
        res.status(200).json({
          isUnclearImage: true,
          clarityMessage: 'Photo could not be read clearly. Fill in the item fields manually or retake the photo.',
          name: '',
          suggestedName: '',
          category: allowedCategories[0] || 'Electronics',
          suggestedCategory: allowedCategories[0] || 'Electronics',
          subcategory: 'General',
          unit: 'pcs',
          suggestedUnit: 'pcs',
          suggestedBarcode: '',
          suggestedSku: '',
          suggestedPriceKSh: 0,
          suggestedCostKSh: 0,
          description: '',
          suggestedNotes: '',
          lineItems: [],
          needsNameReview: true,
        });
        return;
      }
      res.status(502).json({ error: 'Gemini AI returned an empty response. Please try a clearer photo.' });
      return;
    }

    const parsed = JSON.parse(replyText);

    const normalizedLineItems = (Array.isArray(parsed.lineItems) ? parsed.lineItems : [])
      .map((item: any) => {
        const itemName = String(item?.name || '').trim();
        if (
          !itemName ||
          /^(new\s+household\s+product|scanned\s+item|unknown\s+product|unknown|item|subtotal|total|tax|vat|cash|change|discount)$/i.test(
            itemName
          )
        ) {
          return null;
        }
        const qtyRaw = Number(item?.qty);
        const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.round(qtyRaw * 100) / 100 : 1;
        const unitCostRaw = Number(item?.unitCost);
        const unitCost = Number.isFinite(unitCostRaw) && unitCostRaw > 0 ? Math.round(unitCostRaw * 100) / 100 : 0;
        const priceRaw = Number(item?.suggestedPriceKSh);
        const suggestedPrice =
          Number.isFinite(priceRaw) && priceRaw > 0 ? Math.round(priceRaw * 100) / 100 : 0;
        const skuHint = sanitizeDetectedCode(item?.skuHint);
        const barcode = sanitizeDetectedCode(item?.barcode);
        return {
          name: itemName,
          qty,
          unitCost,
          skuHint,
          barcode,
          unit: String(item?.unit || parsed.unit || 'pcs').trim().toLowerCase() || 'pcs',
          category: String(item?.category || parsed.category || allowedCategories[0] || 'Electronics').trim(),
          suggestedPriceKSh: suggestedPrice,
        };
      })
      .filter(Boolean);

    const rawName = String(parsed.name || normalizedLineItems[0]?.name || '').trim();
    const isVague =
      !rawName ||
      /^(new\s+household\s+product|scanned\s+item|unknown\s+product|unknown|item)$/i.test(rawName);
    const isUnclear = Boolean(parsed.isUnclearImage) || (isVague && normalizedLineItems.length === 0);

    if (isVague && normalizedLineItems.length === 0 && !allowPartialOnUnclear) {
      res.status(422).json({
        error: 'Could not clearly identify the product from this image. Please capture a sharper photo showing the item or receipt.',
      });
      return;
    }

    const finalName = isVague ? '' : rawName;
    const finalBarcode = sanitizeDetectedCode(parsed.suggestedBarcode || normalizedLineItems[0]?.barcode);
    const finalSku = sanitizeDetectedCode(parsed.suggestedSku || normalizedLineItems[0]?.skuHint);
    const rawSelling = Number(parsed.suggestedPriceKSh);
    const sellingPrice =
      Number.isFinite(rawSelling) && rawSelling > 0
        ? Math.round(rawSelling)
        : isUnclear
        ? 0
        : 0;
    const rawCost = Number(parsed.suggestedCostKSh || normalizedLineItems[0]?.unitCost);
    const costPrice =
      Number.isFinite(rawCost) && rawCost > 0
        ? Math.round(rawCost)
        : sellingPrice > 0
        ? Math.round(sellingPrice * 0.7)
        : 0;

    res.status(200).json({
      ...parsed,
      name: finalName,
      suggestedName: finalName,
      category: String(parsed.category || '').trim() || allowedCategories[0] || 'Electronics',
      suggestedCategory: String(parsed.category || '').trim() || allowedCategories[0] || 'Electronics',
      unit: String(parsed.unit || normalizedLineItems[0]?.unit || 'pcs').trim().toLowerCase() || 'pcs',
      suggestedUnit: String(parsed.unit || normalizedLineItems[0]?.unit || 'pcs').trim().toLowerCase() || 'pcs',
      suggestedBarcode: finalBarcode,
      suggestedSku: finalSku,
      suggestedPriceKSh: sellingPrice,
      suggestedCostKSh: costPrice,
      lineItems: normalizedLineItems,
      matchedProductId: parsed.isExistingMatch && parsed.matchedProductId ? parsed.matchedProductId : null,
      isUnclearImage: isUnclear,
      clarityMessage: isUnclear
        ? String(parsed.clarityMessage || '').trim() ||
          'Photo looks blurry or obscured. Review or type any missing fields below before applying.'
        : '',
      needsNameReview: isUnclear,
    });
  } catch (err: any) {
    console.error('Product identification error:', err?.message || err);
    const mapped = mapGeminiError(
      err,
      'AI vision service failed to analyze the photo or receipt. Please retry.'
    );
    res.status(mapped.status).json({ error: mapped.error });
  }
}
