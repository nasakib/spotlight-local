export function sanitizeForFirestore<T extends object>(obj: T): T {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }

  // Preserve Dates and other non-plain objects (like Firestore FieldValues)
  if (obj instanceof Date || (obj.constructor !== Object && !Array.isArray(obj))) {
    return obj;
  }

  if (Array.isArray(obj)) {
    // @ts-expect-error We are recursively sanitizing the array.
    return obj.map((item) => sanitizeForFirestore(item));
  }

  const newObj = {} as T;
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      const value = obj[key as keyof T];
      if (value !== undefined) {
        // @ts-expect-error We are recursively sanitizing the object.
        newObj[key] =
          value !== null && typeof value === 'object'
            ? sanitizeForFirestore(value)
            : value;
      }
    }
  }
  return newObj;
}

