'use server';

import { FieldValue } from 'firebase-admin/firestore';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import type { BusinessInventoryItem } from '@/lib/types';

export interface InventoryCsvRow {
  upc: string;
  name?: string;
  brand?: string;
  description?: string;
  price: number;
  quantity?: number;
}

function normalizeUpc(upc: string): string {
  return upc.replace(/[^0-9]/g, '').trim();
}

async function assertBusinessOwnership(ownerId: string, businessId: string): Promise<void> {
  const db = await getAdminFirestore();
  const businessSnap = await db.collection(COLLECTIONS.BUSINESSES).doc(businessId).get();

  if (!businessSnap.exists) {
    throw new Error('Business profile not found.');
  }

  const businessOwnerId = businessSnap.data()?.ownerId;
  if (typeof businessOwnerId === 'string' && businessOwnerId !== ownerId) {
    throw new Error('You can only manage inventory for your own businesses.');
  }
}

async function lookupUpcMetadata(upc: string): Promise<{
  name?: string;
  brand?: string;
  description?: string;
}> {
  try {
    const response = await fetch(`https://world.openfoodfacts.org/api/v0/product/${upc}.json`, {
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    });

    if (!response.ok) {
      return {};
    }

    const payload = (await response.json()) as {
      status?: number;
      product?: {
        product_name?: string;
        brands?: string;
        generic_name?: string;
      };
    };

    if (payload.status !== 1 || !payload.product) {
      return {};
    }

    return {
      name: payload.product.product_name?.trim() || undefined,
      brand: payload.product.brands?.trim() || undefined,
      description: payload.product.generic_name?.trim() || undefined,
    };
  } catch {
    // Non-fatal: UPC lookups should gracefully fall back to manual fields.
    return {};
  }
}

function mapInventoryDoc(
  doc: FirebaseFirestore.QueryDocumentSnapshot<FirebaseFirestore.DocumentData>
): BusinessInventoryItem {
  return {
    id: doc.id,
    ...doc.data(),
  } as BusinessInventoryItem;
}

export async function getInventoryForBusiness(
  ownerId: string,
  businessId: string
): Promise<BusinessInventoryItem[]> {
  if (!ownerId) {
    throw new Error('User is not authenticated.');
  }
  if (!businessId) {
    return [];
  }

  await assertBusinessOwnership(ownerId, businessId);

  const db = await getAdminFirestore();
  const snapshot = await db
    .collection(COLLECTIONS.BUSINESSES)
    .doc(businessId)
    .collection(SUBCOLLECTIONS.INVENTORY)
    .get();

  return snapshot.docs.map(mapInventoryDoc);
}

export async function upsertInventoryItemByUpc(
  ownerId: string,
  businessId: string,
  input: {
    upc: string;
    price: number;
    quantity?: number;
    nameOverride?: string;
    description?: string;
    brand?: string;
  }
): Promise<BusinessInventoryItem> {
  if (!ownerId) {
    throw new Error('User is not authenticated.');
  }
  if (!businessId) {
    throw new Error('Business ID is required.');
  }

  const upc = normalizeUpc(input.upc);
  if (upc.length < 4) {
    throw new Error('UPC must contain at least 4 digits.');
  }

  await assertBusinessOwnership(ownerId, businessId);

  const db = await getAdminFirestore();
  const inventoryRef = db
    .collection(COLLECTIONS.BUSINESSES)
    .doc(businessId)
    .collection(SUBCOLLECTIONS.INVENTORY)
    .doc(upc);

  const upcMetadata = await lookupUpcMetadata(upc);
  const now = new Date().toISOString();
  let saved: BusinessInventoryItem | null = null;

  await db.runTransaction(async (transaction) => {
    const docSnap = await transaction.get(inventoryRef);
    const existingData = docSnap.data() || {};

    const record: Omit<BusinessInventoryItem, 'createdAt' | 'updatedAt'> & {
      createdAt: unknown;
      updatedAt: unknown;
    } = {
      id: upc,
      upc,
      name:
        input.nameOverride?.trim() ||
        upcMetadata.name ||
        (typeof existingData.name === 'string' ? existingData.name : '') ||
        `Product ${upc}`,
      brand:
        input.brand?.trim() ||
        upcMetadata.brand ||
        (typeof existingData.brand === 'string' ? existingData.brand : undefined),
      description:
        input.description?.trim() ||
        upcMetadata.description ||
        (typeof existingData.description === 'string' ? existingData.description : undefined),
      price: Number(input.price),
      currency: (typeof existingData.currency === 'string' && existingData.currency) || 'USD',
      quantity: Math.max(0, Number(input.quantity ?? existingData.quantity ?? 0)),
      source: docSnap.exists ? (existingData.source as BusinessInventoryItem['source']) || 'manual' : 'upc_lookup',
      createdAt: docSnap.exists ? existingData.createdAt || FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    transaction.set(inventoryRef, sanitizeForFirestore(record), { merge: true });

    saved = {
      id: upc,
      upc,
      name: record.name,
      brand: record.brand,
      description: record.description,
      price: record.price,
      currency: record.currency,
      quantity: record.quantity,
      source: record.source,
      createdAt: docSnap.exists ? record.createdAt : now,
      updatedAt: now,
    } as BusinessInventoryItem;
  });

  if (!saved) {
    throw new Error('Failed to save inventory item.');
  }

  return saved;
}

export async function importInventoryCsv(
  ownerId: string,
  businessId: string,
  rows: InventoryCsvRow[]
): Promise<{ imported: number; failed: number; errors: string[] }> {
  if (!ownerId) {
    throw new Error('User is not authenticated.');
  }
  if (!businessId) {
    throw new Error('Business ID is required.');
  }

  await assertBusinessOwnership(ownerId, businessId);

  const errors: string[] = [];
  let imported = 0;

  for (const [index, row] of rows.entries()) {
    try {
      await upsertInventoryItemByUpc(ownerId, businessId, {
        upc: row.upc,
        price: row.price,
        quantity: row.quantity,
        nameOverride: row.name,
        brand: row.brand,
        description: row.description,
      });
      imported += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      errors.push(`Row ${index + 1}: ${message}`);
    }
  }

  return {
    imported,
    failed: rows.length - imported,
    errors,
  };
}

