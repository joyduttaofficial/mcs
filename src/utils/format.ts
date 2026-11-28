import type { CategoryItem, ProductCategory } from '../types/store';

export function formatBDT(amount: number): string {
  return `৳${Math.round(amount).toLocaleString('en-US')}`;
}

export function formatCategoryLabel(
  category: ProductCategory | 'all',
  categories?: CategoryItem[]
): string {
  if (category === 'all') return 'All Collections';
  const match = categories?.find((c) => c.slug.toLowerCase() === category.toLowerCase());
  if (match) return match.name;

  switch (category.toLowerCase()) {
    case 'suiting':
      return 'Suiting';
    case 'shirting':
      return 'Shirting';
    case 'readymades':
      return "Readymade's";
    case 'accessories':
      return 'Accessories';
    default:
      return category.charAt(0).toUpperCase() + category.slice(1);
  }
}

export function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}
