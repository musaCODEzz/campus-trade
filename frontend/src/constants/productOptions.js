export const PRODUCT_CATEGORIES = [
  { code: 'textbooks', label: 'Textbooks & Notes', badge: 'TEXTBOOKS & NOTES', icon: 'bi-book' },
  { code: 'electronics', label: 'Laptops & Electronics', badge: 'LAPTOPS & ELECTRONICS', icon: 'bi-laptop' },
  { code: 'hostel', label: 'Hostel & Furnishings', badge: 'HOSTEL & FURNISHINGS', icon: 'bi-lamp' },
  { code: 'appliances', label: 'Kitchen & Appliances', badge: 'KITCHEN & APPLIANCES', icon: 'bi-cup-hot' },
  { code: 'fashion', label: 'Fashion & Wearables', badge: 'FASHION & WEARABLES', icon: 'bi-bag' },
  { code: 'other', label: 'Other Items', badge: 'OTHER ITEMS', icon: 'bi-box-seam' },
];

export const PRODUCT_CONDITIONS = [
  { code: 'brand_new', label: 'Brand New' },
  { code: 'like_new', label: 'Like New / Barely Used' },
  { code: 'fair', label: 'Good / Fair Condition' },
];

export function getCategoryLabel(code) {
  const found = PRODUCT_CATEGORIES.find((c) => c.code === code);
  return found ? found.badge : code?.toUpperCase();
}

export function getConditionLabel(code) {
  const found = PRODUCT_CONDITIONS.find((c) => c.code === code);
  return found ? found.label : code;
}
