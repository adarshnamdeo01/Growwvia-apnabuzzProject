import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { data, resetDB, saveNow, newId, load } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

export const CAFE = {
  name: 'ApnaBuzz',
  tagline: 'Har Thali Mein Buzz',
  slug: 'apnabuzz',
  address: 'Shop No. 6, Home Science College Rd, near Royal Fitness, Napier Town, Jabalpur, Madhya Pradesh 482002',
  phone: '+91 86027 70494',
  whatsapp: '918602770494',
  mapsUrl: 'https://www.google.com/maps/place/Apnabuzz/@23.1606417,79.9219968,17z/data=!3m1!4b1!4m6!3m5!1s0x3981afa17678010d:0x205dea4d8bd9bb35!8m2!3d23.1606417!4d79.9245771!16s%2Fg%2F11rrpy_qyp',
  hours: '11:00 AM – 11:00 PM · Open all days',
  currency: 'INR',
};

const MENU = [
  ['Buzz Specials', [
    ['ApnaBuzz Special Thali', 'Dal tadka, paneer sabzi, 4 tawa roti, jeera rice, salad & gulab jamun', 249, '🍛', true],
    ['Tandoori Paneer Platter', 'Char-grilled paneer tikka with mint chutney & onion salad', 229, '🍢', true],
    ['Buzz Loaded Nachos', 'Crispy nachos with cheese sauce, salsa, jalapeños & olives', 179, '🧀', false],
    ['Cheese Chilli Toast', 'Toasted bread loaded with cheese, chilli flakes & herbs', 129, '🍞', false],
  ]],
  ['Thali & Meals', [
    ['Veg Thali', 'Dal, seasonal sabzi, 4 roti, rice, salad & papad', 179, '🍽️', false],
    ['Paneer Butter Masala + Rice', 'Creamy paneer gravy with jeera rice', 199, '🍛', false],
    ['Chole Bhature', 'Two fluffy bhature with spicy chole & onion', 149, '🫓', true],
    ['Dal Khichdi', 'Comforting moong dal khichdi with ghee & pickle', 139, '🥘', false],
  ]],
  ['Burger & Sandwich', [
    ['ApnaBuzz Aloo Tikki Burger', 'Crispy aloo tikki, cheese, onion & tangy sauces', 99, '🍔', true],
    ['Paneer Makhani Burger', 'Grilled paneer patty with makhani mayo', 139, '🍔', false],
    ['Grilled Veg Sandwich', 'Loaded veggies, cheese & green chutney', 109, '🥪', false],
    ['Cheese Corn Sandwich', 'Sweet corn, cheese & herbs on toasted bread', 129, '🥪', false],
  ]],
  ['Momos & Snacks', [
    ['Steam Veg Momos (8 pcs)', 'Soft veg momos with spicy chutney', 99, '🥟', true],
    ['Tandoori Momos (8 pcs)', 'Charred momos tossed in tandoori masala', 149, '🥟', false],
    ['Peri Peri Fries', 'Crispy fries with peri peri seasoning', 119, '🍟', false],
    ['Masala Maggi', 'Street-style masala maggi with veggies', 79, '🍜', false],
  ]],
  ['Chinese', [
    ['Veg Manchurian Dry', 'Crispy veg balls in spicy manchurian sauce', 139, '🥡', false],
    ['Hakka Noodles', 'Wok-tossed noodles with crunchy veggies', 129, '🍝', false],
    ['Paneer Chilli Dry', 'Paneer cubes with capsicum & chilli sauce', 169, '🌶️', false],
    ['Veg Fried Rice', 'Wok-fried rice with seasonal vegetables', 129, '🍚', false],
  ]],
  ['Shakes & Coffee', [
    ['Oreo Cold Coffee', 'Thick cold coffee blended with Oreo & ice cream', 129, '🥤', true],
    ['KitKat Shake', 'Chocolate shake topped with KitKat chunks', 139, '🍫', false],
    ['Classic Cold Coffee', 'Chilled coffee with creamy milk & ice cream', 99, '☕', false],
    ['Masala Chai', 'Cutting chai with ginger & cardamom', 39, '🫖', false],
  ]],
  ['Desserts', [
    ['Sizzling Brownie', 'Warm brownie with vanilla ice cream & chocolate sauce', 169, '🍫', true],
    ['Chocolate Lava Cake', 'Molten chocolate cake with a vanilla scoop', 129, '🎂', false],
    ['Gulab Jamun (2 pcs)', 'Soft jamuns soaked in rose syrup', 59, '🍮', false],
  ]],
];

const OFFERS = [
  ['Thali Combo Offer', '20% OFF', 'Get 20% off on every Veg Thali between 12 PM – 3 PM.', 'BUZZ20'],
  ['Shakes Happy Hour', 'BUY 1 GET 1', 'Buy 1 Get 1 free on all shakes, 5 PM – 7 PM daily.', 'SHAKEBOGO'],
  ['Student Special', '10% OFF', 'Show your student ID and save 10% on the full menu.', 'STUDENT10'],
];

export async function seedAll() {
  const db = resetDB();
  db.cafe = { id: newId(), ...CAFE };
  db.users.push({
    id: newId(),
    name: 'ApnaBuzz Owner',
    email: String(process.env.ADMIN_EMAIL || 'owner@apnabuzz.cafe').toLowerCase(),
    passwordHash: bcrypt.hashSync(String(process.env.ADMIN_PASSWORD || 'ApnaBuzz@123'), 10),
    role: 'owner',
    createdAt: new Date().toISOString(),
  });
  for (let i = 1; i <= 10; i++) {
    db.tables.push({
      id: newId(),
      code: `T${String(i).padStart(2, '0')}`,
      label: `Table ${i}`,
      seats: 4,
      active: true,
      createdAt: new Date().toISOString(),
    });
  }
  MENU.forEach(([categoryName, items], ci) => {
    const cat = { id: newId(), name: categoryName, sortOrder: ci, active: true };
    db.categories.push(cat);
    for (const [name, description, price, emoji, featured] of items) {
      db.items.push({ id: newId(), categoryId: cat.id, name, description, price, emoji: '', veg: true, available: true, featured });
    }
  });
  for (const [title, badge, description, code] of OFFERS) {
    db.offers.push({ id: newId(), title, badge, description, code, active: true, createdAt: new Date().toISOString() });
  }
  await saveNow();
  return db;
}

export async function seedIfEmpty() {
  const db = data();
  if (db.cafe && db.users.length > 0) return false;
  await seedAll();
  return true;
}

// Allow `npm run seed` from the terminal.
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('seed.js')) {
  await load();
  const db = await seedAll();
  console.log('[mongo] ApnaBuzz data reset.');
  console.log(`[mongo] Admin login: ${db.users[0].email} / ${process.env.ADMIN_PASSWORD || 'ApnaBuzz@123'}`);
  console.log(`[mongo] Seeded ${db.tables.length} tables, ${db.items.length} menu items, ${db.offers.length} offers.`);
  process.exit(0);
}
