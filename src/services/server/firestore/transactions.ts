'use server';

import { FieldValue } from 'firebase-admin/firestore';
import { stripe } from '@/lib/stripe';
import { COLLECTIONS } from '@/lib/collections';
import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { serializeFirestoreValue, serializeTimestamp } from '@/services/server/db-helpers';
import type { FinancialTransaction, FinancialTransactionLineItem } from '@/lib/types';
import { encryptMessageContent } from '@/shared/utils/message-crypto';
import * as crypto from 'crypto';
import { calculateSalesTaxBreakdown, type TaxMode } from '@/services/server/finance';

type CheckoutMetadata = Record<string, string>;

type StripeExpandableId = {
  id: string;
};

type StripeCheckoutSessionLike = {
  id: string;
  metadata?: CheckoutMetadata | null;
  invoice?: string | StripeExpandableId | null;
  payment_intent?: string | StripeExpandableId | null;
  customer_details?: {
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: {
      line1?: string | null;
      line2?: string | null;
      city?: string | null;
      state?: string | null;
      postal_code?: string | null;
      country?: string | null;
    } | null;
    tax_ids?: Array<{ value?: string | null }> | null;
  } | null;
  amount_total?: number | null;
  amount_subtotal?: number | null;
  total_details?: {
    amount_tax?: number | null;
  } | null;
  currency?: string | null;
};

type StripeChargeLike = {
  id: string;
  amount: number;
  amount_refunded: number;
  receipt_url?: string | null;
};

function dollarsFromCents(value?: number | null): number {
  return Number(((value || 0) / 100).toFixed(2));
}

function parseNumber(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return undefined;
  return parsed;
}

function parseBoolean(value: string | undefined): boolean {
  return value === 'true';
}

function normalizeTaxMode(mode: string | undefined): TaxMode {
  if (mode === 'services' || mode === 'mixed') {
    return mode;
  }
  return 'goods';
}

function normalizeStripeId(
  value:
    | string
    | StripeExpandableId
    | null
    | undefined
): string | undefined {
  if (!value) return undefined;
  return typeof value === 'string' ? value : value.id;
}

function buildReceiptNumber(sessionId: string): string {
  return `SL-${sessionId.replace(/^cs_/, '').slice(-12).toUpperCase()}`;
}

function getReferenceType(type?: string): FinancialTransaction['referenceType'] {
  if (type === 'credit_purchase') return 'business';
  if (type === 'event_feature') return 'event';
  if (type === 'tribe_sponsorship') return 'tribe';
  return undefined;
}

function getReferenceId(type: string | undefined, metadata: CheckoutMetadata): string | undefined {
  if (type === 'credit_purchase') return metadata.businessId || metadata.userId;
  if (type === 'event_feature') return metadata.eventId;
  if (type === 'tribe_sponsorship') return metadata.tribeId;
  return undefined;
}

function getProductName(type: string | undefined, metadata: CheckoutMetadata): string {
  if (metadata.productName) return metadata.productName;
  if (type === 'credit_purchase') {
    const packageName = metadata.packageName || 'Business';
    return `${packageName} Ad Credits Package`;
  }
  if (type === 'event_feature') return 'Feature Event';
  if (type === 'tribe_sponsorship') return 'Tribe Sponsorship Contribution';
  return 'Spotlight Local Purchase';
}

function getDescription(type: string | undefined, metadata: CheckoutMetadata): string {
  if (metadata.description) return metadata.description;
  if (type === 'credit_purchase') {
    return `${metadata.credits || '0'} advertising credits for Spotlight Local promotions.`;
  }
  if (type === 'event_feature') {
    return 'Boost your event visibility on the Spotlight Local events board.';
  }
  if (type === 'tribe_sponsorship') {
    return 'Sponsor a tribe to help it reach featured status.';
  }
  return 'Spotlight Local purchase';
}

function mapTransactionDoc(
  doc:
    | FirebaseFirestore.DocumentSnapshot<FirebaseFirestore.DocumentData>
    | FirebaseFirestore.QueryDocumentSnapshot<FirebaseFirestore.DocumentData>
): FinancialTransaction | null {
  if (!doc.exists) return null;

  const raw = serializeFirestoreValue(doc.data() || {}) as Record<string, unknown>;
  return {
    id: doc.id,
    ...raw,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : serializeTimestamp(raw.createdAt),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : serializeTimestamp(raw.updatedAt),
    completedAt: typeof raw.completedAt === 'string' ? raw.completedAt : undefined,
    refundedAt: typeof raw.refundedAt === 'string' ? raw.refundedAt : undefined,
  } as FinancialTransaction;
}

async function getPaymentIntentDetails(paymentIntentId?: string): Promise<{
  stripeChargeId?: string;
  chargeReceiptUrl?: string;
}> {
  if (!paymentIntentId) return {};

  try {
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId, {
      expand: ['latest_charge'],
    });

    const latestCharge = paymentIntent.latest_charge;
    if (!latestCharge || typeof latestCharge === 'string') {
      return {};
    }

    return {
      stripeChargeId: latestCharge.id,
      chargeReceiptUrl: latestCharge.receipt_url || undefined,
    };
  } catch (error) {
    console.error('[Transactions] Failed to load payment intent details:', error);
    return {};
  }
}

async function getInvoiceDetails(invoiceId?: string): Promise<{
  hostedInvoiceUrl?: string;
  invoicePdfUrl?: string;
}> {
  if (!invoiceId) return {};

  try {
    const invoice = await stripe.invoices.retrieve(invoiceId);
    return {
      hostedInvoiceUrl: invoice.hosted_invoice_url || undefined,
      invoicePdfUrl: invoice.invoice_pdf || undefined,
    };
  } catch (error) {
    console.error('[Transactions] Failed to load invoice details:', error);
    return {};
  }
}

async function getCheckoutLineItems(sessionId: string): Promise<FinancialTransactionLineItem[]> {
  try {
    const lineItems = await stripe.checkout.sessions.listLineItems(sessionId, { limit: 10 });
    return lineItems.data.map((item) => ({
      description: item.description || 'Spotlight Local purchase',
      quantity: item.quantity || 1,
      unitAmount: dollarsFromCents(item.price?.unit_amount),
      amount: dollarsFromCents(item.amount_total),
    }));
  } catch (error) {
    console.error('[Transactions] Failed to load checkout line items:', error);
    return [];
  }
}

export async function getTransactionById(transactionId: string): Promise<FinancialTransaction | null> {
  const db = await getAdminFirestore();
  if (!transactionId) return null;

  const doc = await db.collection(COLLECTIONS.TRANSACTIONS).doc(transactionId).get();
  return mapTransactionDoc(doc);
}

export async function getTransactionByIdForUser(
  userId: string,
  transactionId: string
): Promise<FinancialTransaction | null> {
  const transaction = await getTransactionById(transactionId);
  if (!transaction || transaction.userId !== userId) {
    return null;
  }
  return transaction;
}

export async function getTransactionsForUser(
  userId: string,
  limit: number = 100
): Promise<FinancialTransaction[]> {
  const db = await getAdminFirestore();
  if (!userId) return [];

  const snap = await db
    .collection(COLLECTIONS.TRANSACTIONS)
    .where('userId', '==', userId)
    .orderBy('createdAt', 'desc')
    .limit(limit)
    .get();

  return snap.docs.map(mapTransactionDoc).filter(Boolean) as FinancialTransaction[];
}

export async function upsertCompletedCheckoutTransaction(
  session: StripeCheckoutSessionLike
): Promise<FinancialTransaction> {
  const db = await getAdminFirestore();
  const metadata = (session.metadata || {}) as CheckoutMetadata;
  const transactionRef = db.collection(COLLECTIONS.TRANSACTIONS).doc(session.id);
  const existing = await transactionRef.get();

  const stripeInvoiceId = normalizeStripeId(session.invoice);
  const stripePaymentIntentId = normalizeStripeId(session.payment_intent);

  const [invoiceDetails, paymentIntentDetails, lineItems] = await Promise.all([
    getInvoiceDetails(stripeInvoiceId),
    getPaymentIntentDetails(stripePaymentIntentId),
    getCheckoutLineItems(session.id),
  ]);

  const type = metadata.type || 'credit_purchase';
  const customerDetails = session.customer_details;
  const amount = dollarsFromCents(session.amount_total);
  const rawSubtotalAmount = dollarsFromCents(session.amount_subtotal);
  const stripeTaxAmountCents = session.total_details?.amount_tax;
  const stripeTaxAmount = stripeTaxAmountCents == null ? undefined : dollarsFromCents(stripeTaxAmountCents);
  const taxState = (metadata.taxState || customerDetails?.address?.state || '').toUpperCase().slice(0, 2) || undefined;
  const taxMode = normalizeTaxMode(metadata.taxMode);
  const greenTaxEnabled = parseBoolean(metadata.greenTaxEnabled);
  const greenTaxRate = parseNumber(metadata.greenTaxRate);
  const greenTaxAmount = greenTaxEnabled ? parseNumber(metadata.greenTaxAmount) : undefined;
  const subtotalAmount = Number(Math.max(0, rawSubtotalAmount - (greenTaxAmount || 0)).toFixed(2));
  const taxBreakdown = taxState || greenTaxEnabled
    ? calculateSalesTaxBreakdown({
        state: taxState || 'NA',
        subtotalAmount,
        mode: taxMode,
        serviceAmount: parseNumber(metadata.serviceAmount),
        localRate: parseNumber(metadata.localTaxRate),
        applyGreenTax: greenTaxEnabled,
        greenTaxRate,
        greenTaxAmount,
      })
    : undefined;
  const taxAmount = stripeTaxAmount == null
    ? taxBreakdown?.totalTax
    : Number((stripeTaxAmount + (taxBreakdown?.greenTax || 0)).toFixed(2));
  const receiptUrl = invoiceDetails.invoicePdfUrl || invoiceDetails.hostedInvoiceUrl || paymentIntentDetails.chargeReceiptUrl;

  const payload = sanitizeForFirestore({
    userId: metadata.userId,
    actorType: metadata.actorType === 'BUSINESS' ? 'BUSINESS' : 'USER',
    type,
    status: 'completed',
    description: getDescription(type, metadata),
    productName: getProductName(type, metadata),
    packageName: metadata.packageName || undefined,
    currency: session.currency || 'usd',
    amount,
    subtotalAmount,
    taxAmount,
    taxState,
    taxMode,
    taxBreakdown,
    creditsGranted: metadata.credits ? Number(metadata.credits) : undefined,
    referenceId: getReferenceId(type, metadata),
    referenceType: getReferenceType(type),
    receiptNumber: buildReceiptNumber(session.id),
    receiptUrl,
    hostedInvoiceUrl: invoiceDetails.hostedInvoiceUrl,
    invoicePdfUrl: invoiceDetails.invoicePdfUrl,
    stripeSessionId: session.id,
    stripeInvoiceId,
    stripePaymentIntentId,
    stripeChargeId: paymentIntentDetails.stripeChargeId,
    customer: customerDetails
      ? {
          name: customerDetails.name ? await encryptMessageContent(customerDetails.name) : undefined,
          email: customerDetails.email ? await encryptMessageContent(customerDetails.email) : undefined,
          phone: customerDetails.phone ? await encryptMessageContent(customerDetails.phone) : undefined,
          addressLine1: customerDetails.address?.line1 ? await encryptMessageContent(customerDetails.address.line1) : undefined,
          addressLine2: customerDetails.address?.line2 ? await encryptMessageContent(customerDetails.address.line2) : undefined,
          city: customerDetails.address?.city || undefined,
          state: customerDetails.address?.state || undefined,
          postalCode: customerDetails.address?.postal_code || undefined,
          country: customerDetails.address?.country || undefined,
          taxIds: customerDetails.tax_ids?.map((taxId) => taxId.value).filter(Boolean),
        }
      : undefined,
    lineItems,
    metadata,
    completedAt: new Date().toISOString(),
    createdAt: existing.exists ? existing.data()?.createdAt : FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  // Create a ledger signature to make it tamper-evident
  const ledgerKey = process.env.STRIPE_SECRET_KEY || 'default-ledger-key';
  const dataToSign = JSON.stringify({
    userId: payload.userId,
    amount: payload.amount,
    currency: payload.currency,
    stripeSessionId: payload.stripeSessionId,
    status: payload.status,
    completedAt: payload.completedAt,
  });
  (payload as Record<string, unknown>).signature = crypto.createHmac('sha256', ledgerKey).update(dataToSign).digest('hex');

  await transactionRef.set(payload, { merge: true });

  const saved = await transactionRef.get();
  const transaction = mapTransactionDoc(saved);
  if (!transaction) {
    throw new Error('Failed to save completed transaction.');
  }
  return transaction;
}

export async function upsertFailedCheckoutTransaction(
  session: StripeCheckoutSessionLike
): Promise<void> {
  const db = await getAdminFirestore();
  const metadata = (session.metadata || {}) as CheckoutMetadata;
  if (!metadata.userId) return;

  const transactionRef = db.collection(COLLECTIONS.TRANSACTIONS).doc(session.id);
  const existing = await transactionRef.get();
  const existingStatus = existing.data()?.status;

  if (existing.exists && existingStatus === 'completed') {
    return;
  }

  const payload = sanitizeForFirestore({
    userId: metadata.userId,
    actorType: metadata.actorType === 'BUSINESS' ? 'BUSINESS' : 'USER',
    type: metadata.type || 'credit_purchase',
    status: 'failed',
    description: getDescription(metadata.type, metadata),
    productName: getProductName(metadata.type, metadata),
    packageName: metadata.packageName || undefined,
    currency: session.currency || 'usd',
    amount: dollarsFromCents(session.amount_total),
    subtotalAmount: Number(
      Math.max(
        0,
        dollarsFromCents(session.amount_subtotal) - (parseBoolean(metadata.greenTaxEnabled) ? parseNumber(metadata.greenTaxAmount) || 0 : 0)
      ).toFixed(2)
    ),
    taxAmount: session.total_details?.amount_tax == null
      ? calculateSalesTaxBreakdown({
          state: metadata.taxState || 'NA',
          subtotalAmount: Number(
            Math.max(
              0,
              dollarsFromCents(session.amount_subtotal) - (parseBoolean(metadata.greenTaxEnabled) ? parseNumber(metadata.greenTaxAmount) || 0 : 0)
            ).toFixed(2)
          ),
          mode: normalizeTaxMode(metadata.taxMode),
          serviceAmount: parseNumber(metadata.serviceAmount),
          localRate: parseNumber(metadata.localTaxRate),
          applyGreenTax: parseBoolean(metadata.greenTaxEnabled),
          greenTaxRate: parseNumber(metadata.greenTaxRate),
          greenTaxAmount: parseBoolean(metadata.greenTaxEnabled) ? parseNumber(metadata.greenTaxAmount) : undefined,
        }).totalTax
      : Number(
          (
            dollarsFromCents(session.total_details.amount_tax) +
            (parseBoolean(metadata.greenTaxEnabled) ? parseNumber(metadata.greenTaxAmount) || 0 : 0)
          ).toFixed(2)
        ),
    taxState: (metadata.taxState || '').toUpperCase().slice(0, 2) || undefined,
    taxMode: normalizeTaxMode(metadata.taxMode),
    taxBreakdown: metadata.taxState || parseBoolean(metadata.greenTaxEnabled)
      ? calculateSalesTaxBreakdown({
          state: metadata.taxState || 'NA',
          subtotalAmount: Number(
            Math.max(
              0,
              dollarsFromCents(session.amount_subtotal) - (parseBoolean(metadata.greenTaxEnabled) ? parseNumber(metadata.greenTaxAmount) || 0 : 0)
            ).toFixed(2)
          ),
          mode: normalizeTaxMode(metadata.taxMode),
          serviceAmount: parseNumber(metadata.serviceAmount),
          localRate: parseNumber(metadata.localTaxRate),
          applyGreenTax: parseBoolean(metadata.greenTaxEnabled),
          greenTaxRate: parseNumber(metadata.greenTaxRate),
          greenTaxAmount: parseBoolean(metadata.greenTaxEnabled) ? parseNumber(metadata.greenTaxAmount) : undefined,
        })
      : undefined,
    creditsGranted: metadata.credits ? Number(metadata.credits) : undefined,
    referenceId: getReferenceId(metadata.type, metadata),
    referenceType: getReferenceType(metadata.type),
    receiptNumber: buildReceiptNumber(session.id),
    stripeSessionId: session.id,
    stripeInvoiceId: normalizeStripeId(session.invoice),
    stripePaymentIntentId: normalizeStripeId(session.payment_intent),
    metadata,
    createdAt: existing.exists ? existing.data()?.createdAt : FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  const ledgerKey = process.env.STRIPE_SECRET_KEY || 'default-ledger-key';
  const dataToSign = JSON.stringify({
    userId: payload.userId,
    amount: payload.amount,
    currency: payload.currency,
    stripeSessionId: payload.stripeSessionId,
    status: payload.status,
  });
  (payload as Record<string, unknown>).signature = crypto.createHmac('sha256', ledgerKey).update(dataToSign).digest('hex');

  await transactionRef.set(payload, { merge: true });
}

export async function markTransactionRefundedByCharge(charge: StripeChargeLike): Promise<void> {
  const db = await getAdminFirestore();
  if (!charge.id) return;

  const snap = await db
    .collection(COLLECTIONS.TRANSACTIONS)
    .where('stripeChargeId', '==', charge.id)
    .limit(1)
    .get();

  if (snap.empty) return;

  const refundAmount = dollarsFromCents(charge.amount_refunded);
  const isFullRefund = charge.amount_refunded >= charge.amount;
  const docRef = snap.docs[0].ref;
  const existingData = snap.docs[0].data();

  const payload = sanitizeForFirestore({
    status: isFullRefund ? 'refunded' : 'partially_refunded',
    refundAmount,
    refundedAt: new Date().toISOString(),
    receiptUrl: charge.receipt_url || undefined,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const ledgerKey = process.env.STRIPE_SECRET_KEY || 'default-ledger-key';
  const dataToSign = JSON.stringify({
    userId: existingData.userId,
    amount: existingData.amount,
    currency: existingData.currency,
    stripeSessionId: existingData.stripeSessionId,
    status: payload.status,
    refundAmount: payload.refundAmount,
  });
  (payload as Record<string, unknown>).signature = crypto.createHmac('sha256', ledgerKey).update(dataToSign).digest('hex');

  await docRef.set(payload, { merge: true });
}
