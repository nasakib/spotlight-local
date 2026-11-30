import { z } from 'zod';

/**
 * Zod schema defining an offering, which can be a product, deal, or event sold/promoted by a user or business.
 */
export const OfferingSchema = z.object({
  /** The unique ID of the offering. */
  id: z.string(),
  /** The ID of the User or Business selling the offering. */
  sellerId: z.string().describe('ID of the Business or User selling this offering'),
  /** Whether the seller is a 'business' or 'user'. */
  sellerType: z.enum(['business', 'user']),
  /** The title of the offering. */
  title: z.string().min(1, 'Title is required.'),
  /** A description of the offering. */
  description: z.string().optional(),
  /** The price of the offering. */
  price: z.number().optional(),
  /** URL for an image representing the offering. */
  imageUrl: z.string().optional(),
  /** List of tags associated with the offering for searchability. */
  tags: z.array(z.string()).optional(),
  /** The geographic location associated with the offering. */
  location: z.object({
    latitude: z.number(),
    longitude: z.number(),
  }),
  /** The geohash string for location-based querying. */
  geohash: z.string(),
  /** Indicates if the offering is currently active and available. */
  isActive: z.boolean().default(true),
  /** Timestamp indicating when the offering was created. */
  createdAt: z.any(),
  /** Timestamp indicating when the offering was last updated. */
  updatedAt: z.any(),
});

/**
 * Type definition for an Offering.
 */
export type Offering = z.infer<typeof OfferingSchema>;

// =================================================================
// FINANCIAL TRANSACTIONS — receipts, ledger, and tax reporting
// =================================================================

/**
 * Zod schema defining a single line item within a financial transaction.
 */
export const FinancialTransactionLineItemSchema = z.object({
  /** The description of the item purchased. */
  description: z.string(),
  /** The quantity of the item purchased. */
  quantity: z.number().default(1),
  /** The cost per unit of the item. */
  unitAmount: z.number(),
  /** The total amount for this line item (quantity * unitAmount). */
  amount: z.number(),
});

/**
 * Type definition for a FinancialTransactionLineItem.
 */
export type FinancialTransactionLineItem = z.infer<typeof FinancialTransactionLineItemSchema>;

/**
 * Zod schema defining the billing details of a customer in a transaction.
 */
export const FinancialTransactionCustomerSchema = z.object({
  /** The name of the customer. */
  name: z.string().optional(),
  /** The email address of the customer. */
  email: z.string().optional(),
  /** The phone number of the customer. */
  phone: z.string().optional(),
  /** Address line 1. */
  addressLine1: z.string().optional(),
  /** Address line 2. */
  addressLine2: z.string().optional(),
  /** City. */
  city: z.string().optional(),
  /** State or province. */
  state: z.string().optional(),
  /** Postal or ZIP code. */
  postalCode: z.string().optional(),
  /** Country code. */
  country: z.string().optional(),
  /** Tax IDs (e.g., VAT number). */
  taxIds: z.array(z.string()).optional(),
});

/**
 * Type definition for a FinancialTransactionCustomer.
 */
export type FinancialTransactionCustomer = z.infer<typeof FinancialTransactionCustomerSchema>;

/**
 * Zod schema defining a tax breakdown snapshot for a transaction.
 */
export const FinancialTaxBreakdownSchema = z.object({
  /** Two-letter US state code used for calculation. */
  state: z.string(),
  /** State sales tax rate applied (0-1). */
  stateRate: z.number(),
  /** Local sales tax rate applied (0-1). */
  localRate: z.number().default(0),
  /** Service tax rate applied (0-1). */
  serviceRate: z.number().default(0),
  /** Optional green tax rate applied (0-1). */
  greenTaxRate: z.number().default(0),
  /** Indicates whether green tax was explicitly enabled. */
  greenTaxEnabled: z.boolean().default(false),
  /** Tax amount attributed to state sales tax. */
  stateTax: z.number(),
  /** Tax amount attributed to local sales tax. */
  localTax: z.number(),
  /** Tax amount attributed to services tax. */
  serviceTax: z.number(),
  /** Tax amount attributed to optional green tax. */
  greenTax: z.number().default(0),
  /** Total tax amount from all components. */
  totalTax: z.number(),

  // --- EXTENDED TAX FIELDS (future-proofing) ---
  /** County-level tax rate applied (0-1). */
  countyRate: z.number().default(0),
  /** Tax amount attributed to county-level tax. */
  countyTax: z.number().default(0),
  /** Special district tax rate applied (0-1). */
  specialDistrictRate: z.number().default(0),
  /** Tax amount attributed to special district tax. */
  specialDistrictTax: z.number().default(0),
  /** Whether a tax exemption was applied to this breakdown. */
  exemptionApplied: z.boolean().default(false),
});

/**
 * Type definition for a FinancialTaxBreakdown.
 */
export type FinancialTaxBreakdown = z.infer<typeof FinancialTaxBreakdownSchema>;

/**
 * Zod schema defining a comprehensive financial transaction, including payments, credits, and refunds.
 */
export const FinancialTransactionSchema = z.object({
  /** The unique ID of the transaction. */
  id: z.string(),
  /** The ID of the actor initiating the transaction. */
  userId: z.string(),
  /** The type of actor (USER or BUSINESS). */
  actorType: z.enum(['USER', 'BUSINESS']).default('USER'),
  /** The category of the transaction. */
  type: z.enum([
    'credit_purchase',
    'event_feature',
    'tribe_sponsorship',
    'inventory_sale',
    'service_invoice',
    'business_credit_topoff',
    'tax_remittance',
    'content_tip',
    'service_charge',
    'credit_grant',
    'credit_transfer',
  ]),
  /** The current status of the payment. */
  status: z.enum(['completed', 'failed', 'partially_refunded', 'refunded']),
  /** A general description of the transaction. */
  description: z.string(),
  /** The name of the product or service purchased. */
  productName: z.string(),
  /** The name of the specific package/tier purchased. */
  packageName: z.string().optional(),
  /** The currency code (default: 'usd'). */
  currency: z.string().default('usd'),
  /** The total amount of the transaction. */
  amount: z.number(),
  /** The subtotal amount before taxes. */
  subtotalAmount: z.number().optional(),
  /** The total tax amount. */
  taxAmount: z.number().optional(),
  /** Tax state captured at transaction time for compliance reporting. */
  taxState: z.string().optional(),
  /** Tax mode used for calculation. */
  taxMode: z.enum(['goods', 'services', 'mixed']).optional(),
  /** Detailed tax breakdown snapshot. */
  taxBreakdown: FinancialTaxBreakdownSchema.optional(),
  /** The amount refunded, if applicable. */
  refundAmount: z.number().optional(),
  /** The number of platform credits granted from this transaction. */
  creditsGranted: z.number().optional(),
  /** An internal reference ID connecting this transaction to another entity. */
  referenceId: z.string().optional(),
  /** The type of entity referenced by referenceId. */
  referenceType: z.enum(['business', 'event', 'tribe']).optional(),
  /** The platform's internal receipt number. */
  receiptNumber: z.string(),
  /** URL to the receipt document. */
  receiptUrl: z.string().optional(),
  /** URL to the Stripe hosted invoice page. */
  hostedInvoiceUrl: z.string().optional(),
  /** URL to download the Stripe invoice PDF. */
  invoicePdfUrl: z.string().optional(),
  /** The Stripe checkout session ID. */
  stripeSessionId: z.string().optional(),
  /** The Stripe invoice ID. */
  stripeInvoiceId: z.string().optional(),
  /** The Stripe payment intent ID. */
  stripePaymentIntentId: z.string().optional(),
  /** The Stripe charge ID. */
  stripeChargeId: z.string().optional(),
  /** Detailed customer billing information. */
  customer: FinancialTransactionCustomerSchema.optional(),
  /** Granular list of items in the transaction. */
  lineItems: z.array(FinancialTransactionLineItemSchema).optional(),
  /** Key-value pairs for custom data tracking. */
  metadata: z.record(z.string()).optional(),
  /** Timestamp indicating when the transaction record was created. */
  createdAt: z.string().optional(),
  /** Timestamp indicating when the transaction record was last updated. */
  updatedAt: z.string().optional(),
  /** Timestamp indicating when the payment succeeded. */
  completedAt: z.string().optional(),
  /** Timestamp indicating when a refund was issued. */
  refundedAt: z.string().optional(),

  // --- EXTENDED FINANCIAL FIELDS (future-proofing) ---
  /** Amount withheld for tax remittance. */
  withholdingAmount: z.number().optional(),
  /** Rate used for withholding calculation. */
  withholdingRate: z.number().optional(),
  /** Whether a tax exemption was applied to this transaction. */
  taxExempt: z.boolean().optional(),
  /** Reason for tax exemption (e.g., 'resale_certificate', 'non_profit'). */
  taxExemptReason: z.string().optional(),
  /** Platform-generated invoice number (distinct from receipt). */
  invoiceNumber: z.string().optional(),
  /** Fiscal year for accounting grouping (e.g., 2026). */
  fiscalYear: z.number().optional(),
  /** Fiscal quarter for quarterly reporting (Q1-Q4). */
  fiscalQuarter: z.enum(['Q1', 'Q2', 'Q3', 'Q4']).optional(),
});

/**
 * Type definition for a FinancialTransaction.
 */
export type FinancialTransaction = z.infer<typeof FinancialTransactionSchema>;

// =================================================================
// MICROTRANSACTION LEDGER — credit-based atomic operations
// =================================================================

/**
 * Zod schema defining a ledger entry for credit-based microtransactions.
 * Used for atomic debit/credit operations with HMAC integrity signatures.
 */
export const MicrotransactionLedgerEntrySchema = z.object({
  /** Unique ledger entry ID. */
  id: z.string(),
  /** The type of microtransaction. */
  type: z.enum([
    'CONNECTION',
    'SPONSORSHIP',
    'PWA_INSTALL_REWARD',
    'CONTENT_TIP',
    'SERVICE_CHARGE',
    'CREDIT_GRANT',
    'CREDIT_TRANSFER',
    'CREDIT_DEDUCTION',
  ]),
  /** The amount of credits involved. */
  amount: z.number(),
  /** The ID of the payer (actor debited). */
  payerId: z.string().optional(),
  /** The type of the payer actor. */
  payerType: z.enum(['USER', 'BUSINESS', 'SPOTLIGHT']).optional(),
  /** The ID of the receiver (actor credited). */
  receiverId: z.string().optional(),
  /** The type of the receiver actor. */
  receiverType: z.enum(['USER', 'BUSINESS']).optional(),
  /** Human-readable reason for the transaction. */
  reason: z.string(),
  /** HMAC signature for ledger integrity verification. */
  signature: z.string(),
  /** Rate-limit window key (e.g., 'actorId:minute:202604251530'). */
  rateWindowKey: z.string().optional(),
  /** Timestamp indicating when the entry was created. */
  createdAt: z.any(),
});

/**
 * Type definition for a MicrotransactionLedgerEntry.
 */
export type MicrotransactionLedgerEntry = z.infer<typeof MicrotransactionLedgerEntrySchema>;


