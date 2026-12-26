export const HERO_FOOD_ITEMS = [
  { name: 'Special Thali', image: '/food/thali.jpg' },
  { name: 'Paneer Burger', image: '/food/burger.jpg' },
  { name: 'Veg Momos', image: '/food/momos.jpg' },
  { name: 'Cold Coffee', image: '/food/coffee.jpg' },
  { name: 'Peri Peri Fries', image: '/food/fries.jpg' },
  { name: 'Chocolate Brownie', image: '/food/brownie.jpg' },
];

export function getFoodImage(item) {
  const name = String(item?.name || '').toLowerCase();
  if (name.includes('burger')) return '/food/burger.jpg';
  if (name.includes('momo') || name.includes('manchurian')) return '/food/momos.jpg';
  if (name.includes('coffee') || name.includes('shake') || name.includes('chai')) return '/food/coffee.jpg';
  if (name.includes('fries')) return '/food/fries.jpg';
  if (name.includes('brownie') || name.includes('lava') || name.includes('cake') || name.includes('jamun')) return '/food/brownie.jpg';
  return '/food/thali.jpg';
}
