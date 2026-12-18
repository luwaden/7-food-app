import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/database';
import { User } from '../src/features/auth/user.model';
import { RefreshToken } from '../src/features/auth/refreshToken.model';
import { Category } from '../src/features/catalogue/category.model';
import { Product } from '../src/features/catalogue/product.model';
import { Cart } from '../src/features/cart/cart.model';
import { Order } from '../src/features/orders/order.model';
import { Payment } from '../src/features/payments/payment.model';

// Run with:  npm run seed     (it ERASES everything first, then adds demo data)
async function seed() {
  await connectDatabase();
  await Promise.all([User.deleteMany({}), RefreshToken.deleteMany({})]);
  await Promise.all([Category.deleteMany({}), Product.deleteMany({})]);
  await Cart.deleteMany({});
  await Order.deleteMany({});
  await Payment.deleteMany({});

  const password = await bcrypt.hash('Password123', 10);
  const [, seller] = await User.create([
    { name: 'Admin', email: 'admin@7foods.test', password, role: 'admin' },
    { name: "Mama Nkechi's Kitchen", email: 'seller@7foods.test', password, role: 'seller' },
    { name: 'Bola Customer', email: 'customer@7foods.test', password, role: 'customer' },
  ]);

  const [rice, soup, grill, drinks] = await Category.create([
    { name: 'Rice Dishes', slug: 'rice-dishes' },
    { name: 'Soups', slug: 'soups' },
    { name: 'Grills', slug: 'grills' },
    { name: 'Drinks', slug: 'drinks' },
  ]);

  await Product.create([
    { name: 'Smoky Party Jollof', description: 'Jollof rice with fried plantain', price: 2500, stock: 40, category: rice!._id, seller: seller!._id },
    { name: 'Fried Rice & Chicken', description: 'Vegetable fried rice with chicken', price: 3200, stock: 30, category: rice!._id, seller: seller!._id },
    { name: 'Egusi Soup & Pounded Yam', description: 'Melon seed soup with goat meat', price: 4000, stock: 25, category: soup!._id, seller: seller!._id },
    { name: 'Beef Suya', description: 'Grilled beef with yaji spice', price: 3000, stock: 50, category: grill!._id, seller: seller!._id },
    { name: 'Zobo (50cl)', description: 'Chilled hibiscus drink', price: 700, stock: 100, category: drinks!._id, seller: seller!._id },
  ]);

  console.log('Done. Log in with admin@7foods.test, seller@7foods.test or customer@7foods.test (password: Password123)');
  await mongoose.disconnect();
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
