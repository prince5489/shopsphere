import bcrypt from 'bcryptjs';
import slugify from 'slugify';
import {
  CouponType,
  DeliveryOption,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductStatus,
  SellerStatus,
  UserRole,
  UserStatus,
} from '@shopsphere/shared';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import {
  Address,
  Banner,
  Brand,
  Category,
  Coupon,
  Order,
  Payment,
  PlatformSettings,
  Product,
  Review,
  Seller,
  SellerLedger,
  SellerOrder,
  User,
} from '../models';
import { logger } from '../config/logger';

const IMG = {
  // Electronics & Watches
  headphones: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
  earbuds: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=900&q=80',
  phone: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80',
  laptop: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=80',
  camera: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80',
  speaker: 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=80',
  smartwatch: 'https://images.unsplash.com/photo-1579586337278-3befd40fd17a?auto=format&fit=crop&w=900&q=80',
  chronoWatch: 'https://images.unsplash.com/photo-1524592094714-0f0654e20314?auto=format&fit=crop&w=900&q=80',
  meshWatch: 'https://images.unsplash.com/photo-1522312346375-d1a52e2b99b3?auto=format&fit=crop&w=900&q=80',
  watchCat: 'https://images.unsplash.com/photo-1547996160-81dfa63595aa?auto=format&fit=crop&w=900&q=80',
  // Fashion
  sneakers1: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80',
  sneakers2: 'https://images.unsplash.com/photo-1600185365483-26d7a4cc7519?auto=format&fit=crop&w=900&q=80',
  sneakers3: 'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=900&q=80',
  jacket1: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=80',
  overshirt: 'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=80',
  tee: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=80',
  polo: 'https://images.unsplash.com/photo-1586790170083-2f9ceadc732d?auto=format&fit=crop&w=900&q=80',
  // Home & Living
  deskLamp: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80',
  floorLamp: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=900&q=80',
  armchair: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=900&q=80',
  throwBlanket: 'https://images.unsplash.com/photo-1583847268964-b28dc8f51f92?auto=format&fit=crop&w=900&q=80',
  frames: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=900&q=80',
  vase: 'https://images.unsplash.com/photo-1578500494198-246f612d3b3d?auto=format&fit=crop&w=900&q=80',
  // Beauty & Care
  serum: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=900&q=80',
  cream: 'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?auto=format&fit=crop&w=900&q=80',
  toner: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=900&q=80',
  perfume1: 'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=900&q=80',
  perfume2: 'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=900&q=80',
  perfume3: 'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=900&q=80',
  // Sports & Fitness
  dumbbells: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=900&q=80',
  yogaMat: 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?auto=format&fit=crop&w=900&q=80',
  bands: 'https://images.unsplash.com/photo-1598289431512-b97b0917affc?auto=format&fit=crop&w=900&q=80',
  jumpRope: 'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?auto=format&fit=crop&w=900&q=80',
  flask: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=900&q=80',
  bottle2: 'https://images.unsplash.com/photo-1523362628745-0c100150b504?auto=format&fit=crop&w=900&q=80',
  // Books & Stationery
  book1: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=900&q=80',
  book2: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=900&q=80',
  book3: 'https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=900&q=80',
  book4: 'https://images.unsplash.com/photo-1495446815901-a7297e633e8d?auto=format&fit=crop&w=900&q=80',
  planner: 'https://images.unsplash.com/photo-1506784983877-45594efa4cbe?auto=format&fit=crop&w=900&q=80',
  journal: 'https://images.unsplash.com/photo-1517842645767-c639042777db?auto=format&fit=crop&w=900&q=80',
  // Kitchen & Dining
  pourover: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=80',
  espresso: 'https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?auto=format&fit=crop&w=900&q=80',
  knife: 'https://images.unsplash.com/photo-1593618998160-e34014e67546?auto=format&fit=crop&w=900&q=80',
  mugs: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=900&q=80',
  skillet: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=900&q=80',
  scale: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=80',
  // Accessories
  duffel: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=900&q=80',
  wallet: 'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=900&q=80',
  sunglasses1: 'https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=900&q=80',
  sunglasses2: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=900&q=80',
};

const CATEGORIES = [
  { name: 'Electronics', icon: 'Smartphone', description: 'Audio, laptops, smartphones & smart wearables', imageUrl: IMG.headphones, displayOrder: 1 },
  { name: 'Fashion', icon: 'Shirt', description: 'Contemporary apparel, outerwear & footwear', imageUrl: IMG.jacket1, displayOrder: 2 },
  { name: 'Home & Living', icon: 'Home', description: 'Minimalist lighting, furniture & interior accents', imageUrl: IMG.deskLamp, displayOrder: 3 },
  { name: 'Beauty & Care', icon: 'Sparkles', description: 'Clean skincare, fragrances & grooming essentials', imageUrl: IMG.cream, displayOrder: 4 },
  { name: 'Sports & Fitness', icon: 'Dumbbell', description: 'Performance gear, hydration & training equipment', imageUrl: IMG.dumbbells, displayOrder: 5 },
  { name: 'Books & Stationery', icon: 'BookOpen', description: 'Bestsellers, design monographs & fine journals', imageUrl: IMG.book1, displayOrder: 6 },
  { name: 'Kitchen & Dining', icon: 'Coffee', description: 'Specialty coffee gear, cookware & tableware', imageUrl: IMG.pourover, displayOrder: 7 },
  { name: 'Accessories', icon: 'Watch', description: 'Watches, leather bags, eyewear & everyday carry', imageUrl: IMG.watchCat, displayOrder: 8 },
];

const BRANDS = [
  'AuraTech',
  'NordicWave',
  'VerveStyle',
  'Lumora',
  'Kinetix',
  'ApexGear',
  'BrewCraft',
  'Solstice',
  'Meridian',
  'UrbanLoom',
];

const PRODUCT_CATALOG: Array<{
  name: string;
  brand: string;
  cat: number;
  seller: number;
  mrp: number;
  price: number;
  stock: number;
  img: string;
  featured?: boolean;
  flash?: boolean;
  trending?: boolean;
  isNew?: boolean;
  short: string;
}> = [
  // Electronics (0)
  { name: 'AuraTech Studio ANC Wireless Headphones', brand: 'AuraTech', cat: 0, seller: 0, mrp: 14999, price: 9999, stock: 42, img: IMG.headphones, featured: true, flash: true, trending: true, short: 'Adaptive active noise cancellation with 40-hour battery life and spatial audio.' },
  { name: 'NordicWave Pro UltraBook 14" M-Series', brand: 'NordicWave', cat: 0, seller: 0, mrp: 89999, price: 76499, stock: 18, img: IMG.laptop, featured: true, trending: true, short: 'Featherlight aluminum chassis, 16GB RAM, 512GB NVMe SSD, 2.8K OLED display.' },
  { name: 'AuraTech Pulse 5G Smartphone 256GB', brand: 'AuraTech', cat: 0, seller: 0, mrp: 39999, price: 32999, stock: 34, img: IMG.phone, flash: true, trending: true, short: '120Hz AMOLED screen, 50MP OIS triple camera, 65W fast charging.' },
  { name: 'NordicWave SoundPod Mini Bluetooth Speaker', brand: 'NordicWave', cat: 0, seller: 0, mrp: 5999, price: 3799, stock: 65, img: IMG.speaker, isNew: true, short: '360-degree room-filling audio with IP67 waterproof woven shell.' },
  { name: 'ApexGear MirrorLens 4K Compact Camera', brand: 'ApexGear', cat: 0, seller: 0, mrp: 62999, price: 54999, stock: 11, img: IMG.camera, featured: true, short: '24MP APS-C sensor, dual-pixel autofocus, 4K60 video recording.' },
  { name: 'AuraTech AirBuds Pro Gen 3', brand: 'AuraTech', cat: 0, seller: 0, mrp: 8999, price: 5999, stock: 80, img: IMG.earbuds, flash: true, short: 'Crystal-clear ANC calls, wireless charging case, low-latency mode.' },
  { name: 'NordicWave SmartWatch Series X Titanium', brand: 'NordicWave', cat: 0, seller: 0, mrp: 24999, price: 18999, stock: 26, img: IMG.smartwatch, trending: true, isNew: true, short: 'Sapphire glass, ECG & SpO2 monitoring, 14-day battery endurance.' },

  // Fashion (1)
  { name: 'VerveStyle AeroStride Running Sneakers', brand: 'VerveStyle', cat: 1, seller: 1, mrp: 6999, price: 4299, stock: 54, img: IMG.sneakers1, featured: true, flash: true, trending: true, short: 'Responsive nitrogen foam midsole with breathable knit upper.' },
  { name: 'UrbanLoom Heritage Leather Moto Jacket', brand: 'UrbanLoom', cat: 1, seller: 1, mrp: 15999, price: 11499, stock: 15, img: IMG.jacket1, featured: true, short: 'Supple full-grain leather with brushed silver zippers and satin lining.' },
  { name: 'VerveStyle Organic Supima Cotton Tee', brand: 'VerveStyle', cat: 1, seller: 1, mrp: 1499, price: 999, stock: 120, img: IMG.tee, isNew: true, short: 'Ultra-soft heavyweight 220 GSM combed cotton crew neck t-shirt.' },
  { name: 'UrbanLoom CloudWalk Everyday Trainers', brand: 'UrbanLoom', cat: 1, seller: 1, mrp: 5499, price: 3499, stock: 45, img: IMG.sneakers2, short: 'Minimalist court silhouette crafted for all-day urban comfort.' },
  { name: 'VerveStyle Merino Blend Overshirt', brand: 'VerveStyle', cat: 1, seller: 1, mrp: 4999, price: 3799, stock: 31, img: IMG.overshirt, isNew: true, short: 'Relaxed tailoring for effortless layering across seasons.' },
  { name: 'UrbanLoom Essential Pique Polo', brand: 'UrbanLoom', cat: 1, seller: 1, mrp: 2299, price: 1499, stock: 88, img: IMG.polo, short: 'Breathable stretch-cotton weave with clean matte buttons.' },
  { name: 'VerveStyle Crimson Trail Runners', brand: 'VerveStyle', cat: 1, seller: 1, mrp: 7999, price: 5299, stock: 29, img: IMG.sneakers3, trending: true, short: 'Aggressive Vibram grip outsole engineered for wet mountain paths.' },

  // Home & Living (2)
  { name: 'Lumora Architectural Brass Desk Lamp', brand: 'Lumora', cat: 2, seller: 2, mrp: 7499, price: 4899, stock: 27, img: IMG.deskLamp, featured: true, isNew: true, short: 'Warm dimmable LED diffuser with solid brushed brass base.' },
  { name: 'Meridian Nordic Oak Lounge Armchair', brand: 'Meridian', cat: 2, seller: 2, mrp: 28999, price: 21999, stock: 9, img: IMG.armchair, featured: true, short: 'Sculpted white oak frame upholstered in stain-resistant bouclé.' },
  { name: 'Lumora Minimalist Gallery Frame Set (6pc)', brand: 'Lumora', cat: 2, seller: 2, mrp: 3999, price: 2499, stock: 48, img: IMG.frames, short: 'Museum-grade anti-glare acrylic frames with matte archival mats.' },
  { name: 'Meridian Woven Linen Throw Blanket', brand: 'Meridian', cat: 2, seller: 2, mrp: 3499, price: 2299, stock: 38, img: IMG.throwBlanket, isNew: true, short: 'Belgian flax linen throw pre-washed for effortless drape.' },
  { name: 'Lumora Halo Ambient Floor Lamp', brand: 'Lumora', cat: 2, seller: 2, mrp: 11999, price: 8499, stock: 16, img: IMG.floorLamp, flash: true, short: 'Touch-dimmable standing light with tunable 2700K–5000K warmth.' },
  { name: 'Meridian Ceramic Sculptural Vase Duo', brand: 'Meridian', cat: 2, seller: 2, mrp: 2999, price: 1899, stock: 55, img: IMG.vase, short: 'Hand-thrown stoneware vases finished in raw sand glaze.' },

  // Beauty & Care (3)
  { name: 'Solstice Botanical Vitamin C Glow Serum', brand: 'Solstice', cat: 3, seller: 3, mrp: 1899, price: 1299, stock: 74, img: IMG.serum, featured: true, trending: true, short: '15% stabilized Vitamin C with hyaluronic acid and ferulic extract.' },
  { name: 'Solstice Oud & Bergamot Eau de Parfum 100ml', brand: 'Solstice', cat: 3, seller: 3, mrp: 5499, price: 3899, stock: 32, img: IMG.perfume1, featured: true, flash: true, short: 'Long-lasting artisanal unisex fragrance crafted in small batches.' },
  { name: 'Solstice Ceramide Barrier Repair Cream', brand: 'Solstice', cat: 3, seller: 3, mrp: 1599, price: 1149, stock: 95, img: IMG.cream, isNew: true, short: 'Fragrance-free deep hydration for sensitive and dry skin.' },
  { name: 'Solstice Cedarwood Mist Cologne 50ml', brand: 'Solstice', cat: 3, seller: 3, mrp: 3299, price: 2399, stock: 41, img: IMG.perfume2, short: 'Crisp citrus opening settling into warm atlas cedarwood notes.' },
  { name: 'Solstice Niacinamide Clarifying Toner', brand: 'Solstice', cat: 3, seller: 3, mrp: 1199, price: 849, stock: 68, img: IMG.toner, short: 'Alcohol-free balancing toner for refined pores and radiance.' },
  { name: 'Solstice Amber Noir Reserve Parfum', brand: 'Solstice', cat: 3, seller: 3, mrp: 6999, price: 4999, stock: 22, img: IMG.perfume3, short: 'Velvety smoky amber, cardamom spice, and Madagascar vanilla.' },

  // Sports & Fitness (4)
  { name: 'Kinetix Adjustable Dumbbell Pair (24kg)', brand: 'Kinetix', cat: 4, seller: 4, mrp: 16999, price: 12499, stock: 20, img: IMG.dumbbells, featured: true, trending: true, short: 'Quick-dial selector replaces 15 traditional dumbbell sets.' },
  { name: 'Kinetix Vacuum Insulated Steel Flask 1L', brand: 'Kinetix', cat: 4, seller: 4, mrp: 1499, price: 999, stock: 140, img: IMG.flask, flash: true, short: 'Keeps beverages ice-cold for 24 hours or piping hot for 12 hours.' },
  { name: 'Kinetix Pro Grip Natural Cork Yoga Mat', brand: 'Kinetix', cat: 4, seller: 4, mrp: 3999, price: 2799, stock: 47, img: IMG.yogaMat, isNew: true, short: 'Antimicrobial high-density 6mm cushion with carrying strap.' },
  { name: 'Kinetix HydroPulse Matte Sports Bottle 750ml', brand: 'Kinetix', cat: 4, seller: 4, mrp: 1199, price: 799, stock: 105, img: IMG.bottle2, short: 'Leakproof sport spout crafted from food-grade 18/8 stainless steel.' },
  { name: 'Kinetix Resistance Loop Bands Kit (5pc)', brand: 'Kinetix', cat: 4, seller: 4, mrp: 1299, price: 799, stock: 90, img: IMG.bands, short: 'Heavy-duty woven fabric bands that never roll or snap.' },
  { name: 'Kinetix Smart Jump Rope with LED Counter', brand: 'Kinetix', cat: 4, seller: 4, mrp: 1999, price: 1299, stock: 63, img: IMG.jumpRope, short: 'Ball-bearing speed rope with built-in calorie and jump tracking.' },

  // Books & Stationery (5)
  { name: 'Minimalist Grid Hardcover Architect Journal', brand: 'Meridian', cat: 5, seller: 2, mrp: 1299, price: 899, stock: 85, img: IMG.journal, isNew: true, short: '192 lay-flat pages of 120gsm fountain-pen-friendly ivory paper.' },
  { name: 'Designing Calm Digital Products (Hardcover)', brand: 'Meridian', cat: 5, seller: 2, mrp: 1999, price: 1499, stock: 44, img: IMG.book2, trending: true, short: 'A practical handbook on clarity, typography, and humane interfaces.' },
  { name: 'Modern Architecture Monographs Anthology', brand: 'Lumora', cat: 5, seller: 2, mrp: 3499, price: 2599, stock: 21, img: IMG.book3, short: 'Collector coffee-table edition featuring 80 iconic residences.' },
  { name: 'The Art of Compounding Habit Systems', brand: 'Meridian', cat: 5, seller: 2, mrp: 899, price: 599, stock: 130, img: IMG.book1, short: 'Evidence-based frameworks for focus, creativity, and consistency.' },
  { name: 'Linen-Bound Annual Executive Planner 2027', brand: 'Meridian', cat: 5, seller: 2, mrp: 1499, price: 1099, stock: 58, img: IMG.planner, short: 'Dated weekly spreads with goal reflection checkpoints and ribbon markers.' },
  { name: 'Nordic Interiors: Light & Materiality', brand: 'Lumora', cat: 5, seller: 2, mrp: 2999, price: 2199, stock: 19, img: IMG.book4, short: 'Full-color photographic journey through serene Scandinavian homes.' },

  // Kitchen & Dining (6)
  { name: 'BrewCraft Precision Pour-Over Coffee Set', brand: 'BrewCraft', cat: 6, seller: 4, mrp: 4999, price: 3499, stock: 37, img: IMG.pourover, featured: true, isNew: true, short: 'Borosilicate carafe, ceramic dripper, and gooseneck kettle.' },
  { name: 'BrewCraft Artisan Matte Espresso Machine', brand: 'BrewCraft', cat: 6, seller: 4, mrp: 26999, price: 20999, stock: 12, img: IMG.espresso, flash: true, short: '15-bar Italian pump with commercial steam wand for microfoam.' },
  { name: 'BrewCraft Forged Steel Chef Knife 8"', brand: 'BrewCraft', cat: 6, seller: 4, mrp: 4499, price: 2999, stock: 40, img: IMG.knife, short: 'High-carbon German steel balanced with ergonomic walnut handle.' },
  { name: 'BrewCraft Ceramic Pour Mug Set (4pc)', brand: 'BrewCraft', cat: 6, seller: 4, mrp: 2299, price: 1599, stock: 64, img: IMG.mugs, short: 'Dishwasher-safe speckled stoneware mugs designed for heat retention.' },
  { name: 'BrewCraft Cast Iron Skillet 10" Pre-Seasoned', brand: 'BrewCraft', cat: 6, seller: 4, mrp: 3299, price: 2199, stock: 50, img: IMG.skillet, short: 'Heirloom-grade induction-ready pan for searing, baking, and roasting.' },
  { name: 'BrewCraft Digital Kitchen Scale with Timer', brand: 'BrewCraft', cat: 6, seller: 4, mrp: 1999, price: 1399, stock: 75, img: IMG.scale, short: '0.1g precision waterproof surface ideal for coffee brewing and baking.' },

  // Accessories (7)
  { name: 'UrbanLoom Full-Grain Weekender Duffel Bag', brand: 'UrbanLoom', cat: 7, seller: 1, mrp: 12999, price: 8999, stock: 24, img: IMG.duffel, featured: true, trending: true, short: 'Carry-on approved handcrafted leather travel bag with shoe sleeve.' },
  { name: 'ApexGear Chronograph Field Watch 40mm', brand: 'ApexGear', cat: 7, seller: 0, mrp: 11999, price: 7999, stock: 33, img: IMG.chronoWatch, flash: true, short: 'Japanese quartz movement, sapphire crystal, 100m water resistance.' },
  { name: 'VerveStyle Polarized Acetate Sunglasses', brand: 'VerveStyle', cat: 7, seller: 1, mrp: 3999, price: 2499, stock: 70, img: IMG.sunglasses1, isNew: true, short: 'UV400 optical lenses mounted in Italian plant-based acetate frames.' },
  { name: 'UrbanLoom Minimalist Slim RFID Wallet', brand: 'UrbanLoom', cat: 7, seller: 1, mrp: 2499, price: 1599, stock: 95, img: IMG.wallet, short: 'Holds up to 8 cards and folded bills without pocket bulk.' },
  { name: 'ApexGear Classic Silver Mesh Dress Watch', brand: 'ApexGear', cat: 7, seller: 0, mrp: 8999, price: 5999, stock: 41, img: IMG.meshWatch, short: 'Ultra-thin 7mm dial paired with Milanese stainless steel strap.' },
  { name: 'VerveStyle Aviator Titanium Sunframes', brand: 'VerveStyle', cat: 7, seller: 1, mrp: 5499, price: 3699, stock: 28, img: IMG.sunglasses2, short: 'Featherlight titanium temples with anti-reflective blue tint.' },
];

async function seed() {
  if (env.isProd && !env.ENABLE_DEMO_SEED) {
    logger.error('Refusing to seed demo data in production!');
    process.exit(1);
  }

  await connectDatabase();
  logger.info('🌱 Seeding ShopSphere database...');

  const pwHash = await bcrypt.hash('ShopSphere@2026', 10);
  const adminPwHash = await bcrypt.hash(env.ADMIN_SEED_PASSWORD || 'Admin@ShopSphere2026', 10);

  // Platform settings
  await PlatformSettings.findOneAndUpdate(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        platformName: 'ShopSphere',
        defaultCommissionRate: 10,
        standardShippingCost: 49,
        expressShippingCost: 129,
        freeShippingThreshold: 999,
        defaultTaxRate: 0.18,
        codEnabled: true,
        codMaxOrderAmount: 25000,
        requireProductApproval: true,
        announcementText: 'Free express shipping on orders over ₹999 • Use code WELCOME10 for 10% off your first order!',
        announcementActive: true,
      },
    },
    { upsert: true }
  );

  // Admin account
  const adminUser = await User.findOneAndUpdate(
    { email: env.ADMIN_SEED_EMAIL },
    {
      $setOnInsert: {
        name: 'ShopSphere Admin',
        email: env.ADMIN_SEED_EMAIL,
        passwordHash: adminPwHash,
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        isEmailVerified: true,
      },
    },
    { upsert: true, new: true }
  );

  // Demo customers
  const customerData = [
    { name: 'Aarav Sharma', email: 'customer@shopsphere.local', phone: '9876543210' },
    { name: 'Priya Nair', email: 'priya.nair@shopsphere.local', phone: '9820112233' },
    { name: 'Rohan Mehta', email: 'rohan.mehta@shopsphere.local', phone: '9811445566' },
  ];
  const customers = [];
  for (const c of customerData) {
    const u = await User.findOneAndUpdate(
      { email: c.email },
      {
        $setOnInsert: {
          ...c,
          passwordHash: pwHash,
          role: UserRole.CUSTOMER,
          status: UserStatus.ACTIVE,
          isEmailVerified: true,
        },
      },
      { upsert: true, new: true }
    );
    customers.push(u);
  }

  // Demo address for primary customer
  await Address.findOneAndUpdate(
    { userId: customers[0]._id, pinCode: '560038' },
    {
      $setOnInsert: {
        userId: customers[0]._id,
        fullName: 'Aarav Sharma',
        phone: '9876543210',
        addressLine1: '42, 12th Main Road, Indiranagar',
        addressLine2: 'Near Metro Station',
        city: 'Bengaluru',
        state: 'Karnataka',
        pinCode: '560038',
        country: 'India',
        addressType: 'home',
        isDefault: true,
      },
    },
    { upsert: true }
  );

  // Sellers (5 approved)
  const sellerConfigs = [
    { name: 'Vikram Patel', email: 'seller@shopsphere.local', store: 'AuraTech Official Store', city: 'Bengaluru', state: 'Karnataka', pin: '560001' },
    { name: 'Ananya Verma', email: 'vervestyle@shopsphere.local', store: 'VerveStyle Collective', city: 'Mumbai', state: 'Maharashtra', pin: '400001' },
    { name: 'Kabir Deshmukh', email: 'lumora@shopsphere.local', store: 'Lumora Home Studio', city: 'Pune', state: 'Maharashtra', pin: '411001' },
    { name: 'Meera Kapoor', email: 'solstice@shopsphere.local', store: 'Solstice Botanicals', city: 'New Delhi', state: 'Delhi', pin: '110001' },
    { name: 'Arjun Reddy', email: 'kinetix@shopsphere.local', store: 'Kinetix & BrewCraft', city: 'Hyderabad', state: 'Telangana', pin: '500001' },
  ];
  const sellers = [];
  for (const s of sellerConfigs) {
    const user = await User.findOneAndUpdate(
      { email: s.email },
      {
        $setOnInsert: {
          name: s.name,
          email: s.email,
          phone: '9845000111',
          passwordHash: pwHash,
          role: UserRole.SELLER,
          status: UserStatus.ACTIVE,
          isEmailVerified: true,
        },
      },
      { upsert: true, new: true }
    );
    const storeSlug = slugify(s.store, { lower: true, strict: true });
    const seller = await Seller.findOneAndUpdate(
      { userId: user._id },
      {
        $setOnInsert: {
          userId: user._id,
          storeName: s.store,
          storeSlug,
          description: `Verified ShopSphere merchant specializing in curated ${s.store.split(' ')[0]} products.`,
          businessEmail: s.email,
          businessPhone: '9845000111',
          businessAddress: {
            line1: '101 Commerce Plaza',
            city: s.city,
            state: s.state,
            pinCode: s.pin,
            country: 'India',
          },
          status: SellerStatus.APPROVED,
          commissionRate: 10,
          approvedAt: new Date(),
          approvedBy: adminUser._id,
          ratingAverage: 4.7,
          ratingCount: 120,
        },
      },
      { upsert: true, new: true }
    );
    sellers.push(seller);
  }

  // Categories
  const categories = [];
  for (const cat of CATEGORIES) {
    const slug = slugify(cat.name, { lower: true, strict: true });
    const doc = await Category.findOneAndUpdate(
      { slug },
      { $setOnInsert: { ...cat, slug, isFeatured: true, isActive: true } },
      { upsert: true, new: true }
    );
    categories.push(doc);
  }

  // Brands
  const brandMap = new Map<string, string>();
  for (const bName of BRANDS) {
    const slug = slugify(bName, { lower: true, strict: true });
    const doc = await Brand.findOneAndUpdate(
      { slug },
      { $setOnInsert: { name: bName, slug, isFeatured: true, isActive: true } },
      { upsert: true, new: true }
    );
    brandMap.set(bName, doc._id.toString());
  }

  // Products (50 realistic items)
  const createdProducts = [];
  const flashEnd = new Date(Date.now() + 36 * 60 * 60 * 1000);
  for (let i = 0; i < PRODUCT_CATALOG.length; i++) {
    const item = PRODUCT_CATALOG[i];
    const slug = slugify(item.name, { lower: true, strict: true });
    const sku = `SS-${String(i + 1).padStart(4, '0')}`;
    const doc = await Product.findOneAndUpdate(
      { slug },
      {
        $setOnInsert: {
          name: item.name,
          slug,
          sku,
          sellerId: sellers[item.seller]._id,
          categoryId: categories[item.cat]._id,
          brandId: brandMap.get(item.brand),
          brandName: item.brand,
          shortDescription: item.short,
          description: `${item.short}\n\nEngineered for lasting quality and everyday reliability, this ${item.brand} edition ships directly from verified ShopSphere partner ${sellers[item.seller].storeName} with full manufacturer warranty and 7-day easy returns.`,
          originalPrice: item.mrp,
          sellingPrice: item.price,
          taxRate: 0.18,
          stock: item.stock,
          lowStockThreshold: 5,
          images: [{ url: item.img, alt: item.name, isPrimary: true }],
          specifications: [
            { label: 'Brand', value: item.brand },
            { label: 'SKU', value: sku },
            { label: 'Warranty', value: '1 Year Manufacturer Warranty' },
            { label: 'Origin', value: 'Verified Official Partner' },
          ],
          tags: [item.brand.toLowerCase(), categories[item.cat].name.toLowerCase()],
          status: ProductStatus.PUBLISHED,
          isFeatured: Boolean(item.featured),
          isFlashSale: Boolean(item.flash),
          flashSaleEndsAt: item.flash ? flashEnd : undefined,
          isNewArrival: Boolean(item.isNew),
          isTrending: Boolean(item.trending),
          ratingAverage: Number((4.2 + ((i * 7) % 8) * 0.1).toFixed(1)),
          ratingCount: 15 + ((i * 13) % 90),
          salesCount: 25 + ((i * 19) % 260),
          viewCount: 120 + ((i * 47) % 1400),
          shippingInfo: {
            estimatedDaysMin: 2,
            estimatedDaysMax: 5,
            isExpressAvailable: true,
            freeShipping: item.price >= 999,
          },
        },
      },
      { upsert: true, new: true }
    );
    createdProducts.push(doc);
  }

  // Banners
  const existingBanners = await Banner.countDocuments();
  if (existingBanners === 0) {
    await Banner.insertMany([
      {
        title: 'Elevate Your Everyday Essentials',
        subtitle: 'Discover curated electronics, minimalist living, and modern fashion from verified sellers across India.',
        ctaLabel: 'Explore Collection',
        ctaLink: '/products',
        imageUrl: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1600&q=80',
        badgeText: 'Season Edit 2026',
        placement: 'hero',
        displayOrder: 1,
        isActive: true,
      },
      {
        title: 'Precision Audio & Smart Gear',
        subtitle: 'Up to 35% off flagship headphones, laptops, and titanium wearables during our flash sale.',
        ctaLabel: 'Shop Flash Sale',
        ctaLink: '/products?flashSale=true',
        imageUrl: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1600&q=80',
        badgeText: 'Limited Time Deals',
        placement: 'hero',
        displayOrder: 2,
        isActive: true,
      },
      {
        title: 'Calm Spaces, Crafted Well',
        subtitle: 'Warm architectural lighting, oak lounge pieces, and specialty coffee gear built to last.',
        ctaLabel: 'Browse Home & Living',
        ctaLink: '/products?category=home-living',
        imageUrl: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1600&q=80',
        badgeText: 'New Arrivals',
        placement: 'hero',
        displayOrder: 3,
        isActive: true,
      },
    ]);
  }

  // Coupons (WELCOME10 is publicly visible; PRINCE30 stays active as a hidden promo code)
  const couponDefs = [
    { code: 'PRINCE30', title: '30% Off Everything', description: 'Flat 30% discount on every product sitewide with no minimum order value.', type: CouponType.PERCENTAGE, value: 30, minOrderValue: 0, isFirstOrderOnly: false, isPublic: false, perCustomerLimit: 100, usageLimit: 10000 },
    { code: 'WELCOME10', title: '10% Off First Order', description: 'Get 10% off on your first order (up to ₹1,500).', type: CouponType.PERCENTAGE, value: 10, minOrderValue: 500, maxDiscount: 1500, isFirstOrderOnly: true, isPublic: true },
    { code: 'SAVE500', title: 'Flat ₹500 Off on ₹3,999+', type: CouponType.FIXED, value: 500, minOrderValue: 3999, isPublic: false },
    { code: 'FREESHIP', title: 'Free Standard Shipping', type: CouponType.FREE_SHIPPING, value: 0, minOrderValue: 299, isPublic: false },
  ];
  for (const c of couponDefs) {
    await Coupon.findOneAndUpdate(
      { code: c.code },
      {
        $setOnInsert: {
          ...c,
          expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          usageLimit: c.usageLimit ?? 1000,
          perCustomerLimit: c.perCustomerLimit ?? 2,
          isActive: true,
          createdBy: adminUser._id,
        },
      },
      { upsert: true }
    );
  }

  // Sample delivered order + verified review + ledger entry
  const existingOrder = await Order.findOne({ orderNumber: 'SS-DEMO-0001' });
  if (!existingOrder && createdProducts.length >= 2) {
    const p0 = createdProducts[0];
    const order = await Order.create({
      orderNumber: 'SS-DEMO-0001',
      userId: customers[0]._id,
      customerEmail: customers[0].email,
      customerName: customers[0].name,
      items: [
        {
          productId: p0._id,
          sellerId: p0.sellerId,
          sellerStoreName: sellers[0].storeName,
          name: p0.name,
          slug: p0.slug,
          sku: p0.sku,
          imageUrl: p0.images[0]?.url || '',
          unitOriginalPrice: p0.originalPrice,
          unitPrice: p0.sellingPrice,
          quantity: 1,
          lineSubtotal: p0.sellingPrice,
          taxRate: 0.18,
          taxAmount: Math.round(p0.sellingPrice * 0.18),
          discountShare: 0,
          commissionRate: 10,
          commissionAmount: Math.round(p0.sellingPrice * 0.1),
          sellerNetAmount: Math.round(p0.sellingPrice * 0.9),
        },
      ],
      shippingAddress: {
        fullName: 'Aarav Sharma',
        phone: '9876543210',
        addressLine1: '42, 12th Main Road, Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        pinCode: '560038',
        country: 'India',
      },
      deliveryOption: DeliveryOption.STANDARD,
      estimatedDeliveryDate: new Date(),
      paymentMethod: PaymentMethod.COD,
      paymentStatus: PaymentStatus.CAPTURED,
      orderStatus: OrderStatus.DELIVERED,
      pricing: {
        subtotal: p0.sellingPrice,
        discount: 0,
        shippingCost: 0,
        taxAmount: Math.round(p0.sellingPrice * 0.18),
        totalAmount: Math.round(p0.sellingPrice * 1.18),
      },
      statusHistory: [
        { status: OrderStatus.CONFIRMED, note: 'Demo order placed', timestamp: new Date(Date.now() - 5 * 86400000) },
        { status: OrderStatus.SHIPPED, note: 'Dispatched via BlueDart', timestamp: new Date(Date.now() - 3 * 86400000) },
        { status: OrderStatus.DELIVERED, note: 'Delivered to customer', timestamp: new Date(Date.now() - 86400000) },
      ],
      confirmedAt: new Date(Date.now() - 5 * 86400000),
      deliveredAt: new Date(Date.now() - 86400000),
    });

    const so = await SellerOrder.create({
      subOrderNumber: 'SS-DEMO-0001-S1',
      parentOrderId: order._id,
      orderNumber: order.orderNumber,
      sellerId: p0.sellerId,
      userId: customers[0]._id,
      items: order.items,
      shippingAddress: order.shippingAddress,
      subtotal: p0.sellingPrice,
      discountShare: 0,
      taxAmount: order.pricing.taxAmount,
      shippingShare: 0,
      commissionAmount: Math.round(p0.sellingPrice * 0.1),
      sellerNetAmount: Math.round(p0.sellingPrice * 0.9),
      totalAmount: order.pricing.totalAmount,
      status: OrderStatus.DELIVERED,
      trackingNumber: 'BD994827164IN',
      courierName: 'BlueDart Express',
    });

    await Payment.create({
      orderId: order._id,
      orderNumber: order.orderNumber,
      userId: customers[0]._id,
      method: PaymentMethod.COD,
      amount: order.pricing.totalAmount,
      currency: 'INR',
      status: PaymentStatus.CAPTURED,
    });

    await SellerLedger.create({
      sellerId: p0.sellerId,
      orderId: order._id,
      sellerOrderId: so._id,
      type: 'sale_credit',
      grossAmount: p0.sellingPrice,
      commissionRate: 10,
      commissionAmount: Math.round(p0.sellingPrice * 0.1),
      netAmount: Math.round(p0.sellingPrice * 0.9),
      status: 'available',
      description: 'Demo delivered order SS-DEMO-0001-S1',
      referenceId: so.subOrderNumber,
    });

    await Seller.findByIdAndUpdate(p0.sellerId, {
      $inc: { totalSalesCount: 1, totalRevenue: p0.sellingPrice },
    });

    await Review.findOneAndUpdate(
      { productId: p0._id, userId: customers[0]._id },
      {
        $setOnInsert: {
          productId: p0._id,
          userId: customers[0]._id,
          orderId: order._id,
          rating: 5,
          title: 'Remarkable sound isolation & build quality',
          comment: 'Used these on two long flights and daily commutes. Battery easily lasts a full work week and comfort is outstanding.',
          isVerifiedPurchase: true,
          status: 'approved',
        },
      },
      { upsert: true }
    );
  }

  logger.info(
    `✅ Seed complete: ${categories.length} categories, ${BRANDS.length} brands, ${sellers.length} sellers, ${createdProducts.length} products.`
  );
  logger.info('Demo credentials (DEV ONLY):');
  logger.info('  Customer: customer@shopsphere.local / ShopSphere@2026');
  logger.info('  Seller:   seller@shopsphere.local / ShopSphere@2026');
  logger.info(`  Admin:    ${env.ADMIN_SEED_EMAIL} / ${env.ADMIN_SEED_PASSWORD || 'Admin@ShopSphere2026'}`);

  await disconnectDatabase();
}

seed().catch((err) => {
  logger.error({ err }, 'Seed failed');
  process.exit(1);
});
