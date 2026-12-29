import type { Product, VariantGroup } from '../types/pos';

const BURGER_KEBAB_VARIANT_GROUPS: VariantGroup[] = [
  {
    id: 'level-pedas',
    title: 'Pilih Level Pedas',
    required: true,
    maxSelect: 1,
    defaultOptionId: 'sedang',
    options: [
      { id: 'tidak-pedas', label: 'Tidak Pedas', priceDelta: 0 },
      { id: 'sedang', label: 'Sedang', priceDelta: 0 },
      { id: 'pedas', label: 'Pedas', priceDelta: 0 },
      { id: 'ekstra-pedas', label: 'Ekstra Pedas', priceDelta: 0 },
    ],
  },
  {
    id: 'tambah-topping',
    title: 'Tambah Topping',
    required: false,
    options: [
      { id: 'ekstra-cheddar', label: 'Ekstra Keju Cheddar', priceDelta: 5000 },
      { id: 'mozzarella-leleh', label: 'Keju Mozzarella Leleh', priceDelta: 8000 },
      { id: 'telur-mata-sapi', label: 'Telur Mata Sapi', priceDelta: 5000 },
      { id: 'daging-patty', label: 'Daging Patty Tambahan', priceDelta: 15000 },
    ],
  },
];

function getRelativeDate(daysFromToday: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const MOCK_PRODUCTS: readonly Product[] = [
  {
    id: 'prod-1',
    sku: 'BRW-001',
    name: 'Fudgy Brownies Sekat',
    category: 'Brownies',
    tagLabel: 'Brownies',
    price: 65000,
    unit: 'pcs',
    stock: 14,
    minStock: 5,
    expiredAt: getRelativeDate(2),
  },
  {
    id: 'prod-2',
    sku: 'FRZ-001',
    name: 'Nugget Ayam Crispy 500g',
    category: 'Frozen Food',
    tagLabel: 'Frozen Food',
    price: 42000,
    unit: 'pcs',
    stock: 28,
    minStock: 5,
  },
  {
    id: 'prod-3',
    sku: 'FRZ-002',
    name: 'Sosis Sapi Bratwurst',
    category: 'Frozen Food',
    tagLabel: 'Frozen Food',
    price: 55000,
    unit: 'pcs',
    stock: 12,
    minStock: 5,
  },
  {
    id: 'prod-4',
    sku: 'BHN-001',
    name: 'Keju Mozzarella 250g',
    category: 'Bahan Makanan',
    tagLabel: 'Bahan',
    price: 38000,
    unit: 'pcs',
    stock: 9,
    minStock: 5,
    expiredAt: getRelativeDate(3),
  },
  {
    id: 'prod-5',
    sku: 'BHN-002',
    name: 'Tepung Terigu Premium 1kg',
    category: 'Bahan Makanan',
    tagLabel: 'Bahan',
    price: 16000,
    unit: 'pcs',
    stock: 40,
    minStock: 5,
  },
  {
    id: 'prod-6',
    sku: 'FOD-001',
    name: 'Double Beef Cheese Burger',
    category: 'Burger & Kebab',
    tagLabel: 'Burger & Kebab',
    price: 35000,
    unit: 'pcs',
    stock: 16,
    minStock: 5,
    isBestSeller: true,
    variantGroups: BURGER_KEBAB_VARIANT_GROUPS,
  },
  {
    id: 'prod-7',
    sku: 'FOD-002',
    name: 'Kebab Daging Sapi Jumbo',
    category: 'Burger & Kebab',
    tagLabel: 'Burger & Kebab',
    price: 28000,
    unit: 'pcs',
    stock: 18,
    minStock: 5,
    variantGroups: BURGER_KEBAB_VARIANT_GROUPS,
  },
  {
    id: 'prod-8',
    sku: 'FRZ-003',
    name: 'Kentang Goreng Shoestring 1kg',
    category: 'Frozen Food',
    tagLabel: 'Frozen Food',
    price: 34000,
    unit: 'pcs',
    stock: 3,
    minStock: 5,
  },
];
