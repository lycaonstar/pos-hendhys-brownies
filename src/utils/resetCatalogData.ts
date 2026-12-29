const RESET_FLAG_KEY = 'hb_catalog_reset_v1';

const KEYS_TO_EMPTY_ARRAY: readonly string[] = [
  'hb_products',
  'hb_stock_mutations',
  'hb_ingredients',
  'hb_completed_orders',
  'hb_held_orders',
  'hb_approval_requests',
  'hb_shift_history',
];

const KEYS_TO_REMOVE: readonly string[] = ['hb_daily_order_counter'];

export function runOneTimeCatalogReset(): void {
  try {
    if (window.localStorage.getItem(RESET_FLAG_KEY) === 'done') {
      return;
    }

    for (const key of KEYS_TO_EMPTY_ARRAY) {
      window.localStorage.setItem(key, '[]');
    }

    for (const key of KEYS_TO_REMOVE) {
      window.localStorage.removeItem(key);
    }

    window.localStorage.setItem(RESET_FLAG_KEY, 'done');
  } catch {
    // Abaikan error akses localStorage
  }
}
