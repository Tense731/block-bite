/* =========================================
   Mock Data - will be replaced by API calls
   in Phase 2 (Backend) and Phase 3 (Blockchain)
   ========================================= */

const FOOD_ITEMS = [
  {
    id: 1,
    name: 'Jollof Rice Special',
    category: 'Rice',
    description: 'Classic Nigerian jollof rice with chicken and plantain.',
    price: 2500,
    icon: 'utensils',
    image: 'assets/images/jollof-rice.jpg',
    available: true
  },
  {
    id: 2,
    name: 'Beef Suya Plate',
    category: 'Grills',
    description: 'Spicy grilled beef with onions and yaji pepper.',
    price: 3000,
    icon: 'drumstick',
    image: 'assets/images/beef-suya.jpg',
    available: true
  },
  {
    id: 3,
    name: 'Pepperoni Pizza',
    category: 'Pizza',
    description: 'Hand-tossed pizza loaded with pepperoni and mozzarella.',
    price: 4500,
    icon: 'pizza',
    image: 'assets/images/pepperoni-pizza.jpg',
    available: true
  },
  {
    id: 4,
    name: 'Classic Cheeseburger',
    category: 'Burgers',
    description: 'Juicy beef patty, cheddar, lettuce, tomato, house sauce.',
    price: 3500,
    icon: 'hamburger',
    image: 'assets/images/cheeseburger.jpg',
    available: true
  },
  {
    id: 5,
    name: 'Fried Rice Combo',
    category: 'Rice',
    description: 'Veggie fried rice with grilled chicken and coleslaw.',
    price: 2800,
    icon: 'utensils',
    image: 'assets/images/fried-rice.jpg',
    available: true
  },
  {
    id: 6,
    name: 'Shawarma Wrap',
    category: 'Wraps',
    description: 'Chicken shawarma with garlic sauce and fresh veggies.',
    price: 2200,
    icon: 'sandwich',
    image: 'assets/images/shawarma.svg',
    available: true
  },
  {
    id: 7,
    name: 'Pounded Yam & Egusi',
    category: 'Swallow',
    description: 'Smooth pounded yam with rich egusi soup and assorted meat.',
    price: 3200,
    icon: 'soup',
    image: 'assets/images/pounded-yam.jpg',
    available: true
  },
  {
    id: 8,
    name: 'Chocolate Milkshake',
    category: 'Drinks',
    description: 'Thick chocolate shake topped with whipped cream.',
    price: 1500,
    icon: 'cup-soda',
    image: 'assets/images/chocolate-milkshake.jpg',
    available: true
  },
  {
    id: 9,
    name: 'Crispy Chicken Wings',
    category: 'Grills',
    description: '6 pieces of crispy hot wings with BBQ dip.',
    price: 2700,
    icon: 'drumstick',
    image: 'assets/images/chicken-wings.svg',
    available: true
  },
  {
    id: 10,
    name: 'Vanilla Ice Cream',
    category: 'Dessert',
    description: 'Two scoops of creamy vanilla with chocolate drizzle.',
    price: 1200,
    icon: 'ice-cream-cone',
    image: 'assets/images/vanilla-ice-cream.svg',
    available: true
  },
  {
    id: 11,
    name: 'Pasta Alfredo',
    category: 'Pasta',
    description: 'Creamy alfredo pasta with grilled chicken strips.',
    price: 3800,
    icon: 'utensils',
    image: 'assets/images/pasta-alfredo.jpg',
    available: true
  },
  {
    id: 12,
    name: 'Fresh Fruit Bowl',
    category: 'Dessert',
    description: 'Seasonal fruits: watermelon, pineapple, mango, grapes.',
    price: 1800,
    icon: 'salad',
    image: 'assets/images/fruit-bowl.svg',
    available: true
  }
];

const MOCK_ORDERS = [
  {
    id: 'ORD-2026-0042',
    date: '2026-04-22',
    items: [
      { name: 'Jollof Rice Special', qty: 2 },
      { name: 'Chocolate Milkshake', qty: 1 }
    ],
    total: 6500,
    status: 'delivered',
    txHash: '0x8f3a...9b2c'
  },
  {
    id: 'ORD-2026-0041',
    date: '2026-04-20',
    items: [
      { name: 'Pepperoni Pizza', qty: 1 }
    ],
    total: 4500,
    status: 'delivered',
    txHash: '0x2e1d...4a7f'
  },
  {
    id: 'ORD-2026-0040',
    date: '2026-04-18',
    items: [
      { name: 'Beef Suya Plate', qty: 1 },
      { name: 'Shawarma Wrap', qty: 2 }
    ],
    total: 7400,
    status: 'preparing',
    txHash: '0xc4b2...1e8d'
  }
];

// Mock ETH rate (1 NGN = 0.00000015 ETH approx, placeholder for Phase 3)
const ETH_RATE = 0.00000015;

const CATEGORIES = ['All', 'Rice', 'Grills', 'Pizza', 'Burgers', 'Wraps', 'Swallow', 'Pasta', 'Drinks', 'Dessert'];
