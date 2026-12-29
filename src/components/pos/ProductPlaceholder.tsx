import {
  CakeSlice,
  CupSoda,
  Package,
  Sandwich,
  Snowflake,
  Wheat,
  type LucideIcon,
} from 'lucide-react';
import { CATEGORY_PLACEHOLDER_STYLES, type ProductCategory } from '../../types/pos';

const FALLBACK_PLACEHOLDER_STYLE = {
  bg: 'bg-[#F3E8FF]',
  iconColor: 'text-[#6D28D9]',
};

const CATEGORY_ICONS: Record<ProductCategory, LucideIcon> = {
  Brownies: CakeSlice,
  'Frozen Food': Snowflake,
  'Bahan Makanan': Wheat,
  'Burger & Kebab': Sandwich,
  Minuman: CupSoda,
};

interface ProductPlaceholderProps {
  name: string;
  category: ProductCategory;
  imageUrl?: string;
  size?: 'card' | 'thumb';
  className?: string;
}

export function ProductPlaceholder({
  name,
  category,
  imageUrl,
  size = 'card',
  className = '',
}: ProductPlaceholderProps) {
  const style = CATEGORY_PLACEHOLDER_STYLES[category] ?? FALLBACK_PLACEHOLDER_STYLE;
  const Icon = CATEGORY_ICONS[category] ?? Package;

  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={name}
        className={`w-full h-full object-cover ${className}`}
        loading="lazy"
      />
    );
  }

  return (
    <div
      className={`w-full h-full flex items-center justify-center ${style.bg} ${className}`}
      aria-hidden="true"
    >
      <Icon
        className={`${style.iconColor} ${size === 'thumb' ? 'w-5 h-5' : 'w-11 h-11 opacity-85'}`}
        strokeWidth={1.75}
      />
    </div>
  );
}
