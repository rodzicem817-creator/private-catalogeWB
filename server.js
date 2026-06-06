import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';

const app = express();
const PORT = 5000;

// Enable CORS and increase body limit for base64 uploads (important for PDF/images!)
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Connect to MongoDB
const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/private-catalog';
mongoose.connect(mongoURI)
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('MongoDB connection error:', err));

// --- MONGOOSE MODELS ---
const User = mongoose.model('User', new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true }
}));

const Category = mongoose.model('Category', new mongoose.Schema({
  userId: { type: String, required: true },
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  cover: { type: String, default: '' }
}));

const Product = mongoose.model('Product', new mongoose.Schema({
  userId: { type: String, required: true },
  id: { type: String, required: true, unique: true },
  categoryId: { type: String, required: true },
  title: { type: String, required: true },
  article: { type: String, required: true },
  photo: { type: String, default: '' },      // Base64 image
  barcode: { type: String, default: '' }   // Base64 PDF or barcode details
}));

const DeletedCategory = mongoose.model('DeletedCategory', new mongoose.Schema({
  userId: { type: String, required: true },
  id: { type: String, required: true }
}));

const DeletedProduct = mongoose.model('DeletedProduct', new mongoose.Schema({
  userId: { type: String, required: true },
  id: { type: String, required: true }
}));

// Initial default categories for new users
const DEFAULT_CATEGORIES = [
  { id: 'cat-default-1', name: 'Бижутерия', cover: '' },
  { id: 'cat-default-2', name: 'Серьги', cover: '' },
  { id: 'cat-default-3', name: 'Кольца', cover: '' }
];

// --- AUTHENTICATION API ---
app.post('/api/auth/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Имя пользователя и пароль обязательны' });
  }

  try {
    const existingUser = await User.findOne({ username: { $regex: new RegExp('^' + username + '$', 'i') } });
    if (existingUser) {
      return res.status(400).json({ error: 'Пользователь с таким именем уже существует' });
    }

    const newUser = new User({
      id: 'user-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
      username,
      password // Simple plain-text for prototype
    });

    await newUser.save();

    // Initialize default categories for this user in DB
    const userCategories = DEFAULT_CATEGORIES.map(cat => ({
      userId: newUser.id,
      id: `cat-${newUser.id}-${cat.id.split('-').pop()}`, // Unique category ID
      name: cat.name,
      cover: cat.cover
    }));
    await Category.insertMany(userCategories);

    res.status(201).json({ id: newUser.id, username: newUser.username });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Имя пользователя и пароль обязательны' });
  }

  try {
    const user = await User.findOne({
      username: { $regex: new RegExp('^' + username + '$', 'i') },
      password
    });

    if (!user) {
      return res.status(401).json({ error: 'Неверное имя пользователя или пароль' });
    }

    res.json({ id: user.id, username: user.username });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

// --- CATEGORIES API ---
app.get('/api/categories', async (req, res) => {
  const { userId } = req.query;
  if (!userId) return res.status(400).json({ error: 'userId обязателен' });

  try {
    const userCats = await Category.find({ userId });
    res.json(userCats);
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

app.post('/api/categories', async (req, res) => {
  const { userId, id, name, cover } = req.body;
  if (!userId || !name) {
    return res.status(400).json({ error: 'userId и name обязательны' });
  }

  try {
    const newCategory = new Category({
      userId,
      id: id || ('cat-' + Date.now()),
      name,
      cover: cover || ''
    });

    // Remove from deleted list if present
    await DeletedCategory.deleteOne({ userId, id: newCategory.id });

    await newCategory.save();
    res.status(201).json(newCategory);
  } catch (error) {
    console.error('Create category error:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

app.delete('/api/categories/:id', async (req, res) => {
  const { id } = req.params;
  const { userId } = req.query;
  if (!userId) return res.status(400).json({ error: 'userId обязателен' });

  try {
    // Add to deleted categories list
    await DeletedCategory.updateOne(
      { userId, id },
      { $setOnInsert: { userId, id } },
      { upsert: true }
    );

    // Get all products in this category and record them as deleted
    const prods = await Product.find({ userId, categoryId: id });
    if (prods.length > 0) {
      const deletionOps = prods.map(p => ({
        updateOne: {
          filter: { userId, id: p.id },
          update: { $setOnInsert: { userId, id: p.id } },
          upsert: true
        }
      }));
      await DeletedProduct.bulkWrite(deletionOps);
    }

    // Delete category and its products
    await Category.deleteOne({ userId, id });
    await Product.deleteMany({ userId, categoryId: id });

    res.json({ success: true, message: 'Категория и её товары удалены' });
  } catch (error) {
    console.error('Delete category error:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

// --- PRODUCTS API ---
app.get('/api/products', async (req, res) => {
  const { userId, categoryId } = req.query;
  if (!userId) return res.status(400).json({ error: 'userId обязателен' });

  try {
    const query = { userId };
    if (categoryId) {
      query.categoryId = categoryId;
    }
    const userProds = await Product.find(query);
    res.json(userProds);
  } catch (error) {
    console.error('Get products error:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

app.post('/api/products', async (req, res) => {
  const { userId, id, categoryId, title, article, photo, barcode } = req.body;
  if (!userId || !categoryId || !title || !article) {
    return res.status(400).json({ error: 'Обязательные поля отсутствуют' });
  }

  try {
    const newProduct = new Product({
      userId,
      id: id || ('prod-' + Date.now()),
      categoryId,
      title,
      article,
      photo: photo || '',
      barcode: barcode || ''
    });

    // Remove from deleted list if present
    await DeletedProduct.deleteOne({ userId, id: newProduct.id });

    await newProduct.save();
    res.status(201).json(newProduct);
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  const { id } = req.params;
  const { userId } = req.query;
  if (!userId) return res.status(400).json({ error: 'userId обязателен' });

  try {
    // Add to deleted products list
    await DeletedProduct.updateOne(
      { userId, id },
      { $setOnInsert: { userId, id } },
      { upsert: true }
    );

    await Product.deleteOne({ userId, id });
    res.json({ success: true, message: 'Товар удален' });
  } catch (error) {
    console.error('Delete product error:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

// --- BATCH SYNC ENDPOINT (HYBRID MODE) ---
// Syncs local data to the cloud and handles deletion tombstones for reliable synchronization
app.post('/api/sync/batch', async (req, res) => {
  const { userId, categories, products, deletedCategoryIds, deletedProductIds } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId обязателен' });

  try {
    // 1. Record incoming deletions
    if (deletedCategoryIds && Array.isArray(deletedCategoryIds) && deletedCategoryIds.length > 0) {
      const catOps = deletedCategoryIds.map(id => ({
        updateOne: {
          filter: { userId, id },
          update: { $setOnInsert: { userId, id } },
          upsert: true
        }
      }));
      await DeletedCategory.bulkWrite(catOps);
    }
    if (deletedProductIds && Array.isArray(deletedProductIds) && deletedProductIds.length > 0) {
      const prodOps = deletedProductIds.map(id => ({
        updateOne: {
          filter: { userId, id },
          update: { $setOnInsert: { userId, id } },
          upsert: true
        }
      }));
      await DeletedProduct.bulkWrite(prodOps);
    }

    // 2. Fetch server-side deletion lists
    const delCats = (await DeletedCategory.find({ userId })).map(d => d.id);
    const delProds = (await DeletedProduct.find({ userId })).map(d => d.id);

    // 3. Delete any categories matching deletion list
    await Category.deleteMany({ userId, id: { $in: delCats } });

    // Filter incoming categories
    let clientCats = categories || [];
    clientCats = clientCats.filter(c => !delCats.includes(c.id));

    // Process incoming categories (merge/insert)
    for (const localCat of clientCats) {
      const existing = await Category.findOne({
        userId,
        $or: [
          { id: localCat.id },
          { name: { $regex: new RegExp('^' + localCat.name + '$', 'i') } }
        ]
      });

      if (existing) {
        // If local has a cover but database doesn't, update cover
        if (localCat.cover && !existing.cover) {
          existing.cover = localCat.cover;
          await existing.save();
        }
      } else {
        // Create new category
        await new Category({
          userId,
          id: localCat.id,
          name: localCat.name,
          cover: localCat.cover || ''
        }).save();
      }
    }

    // 4. Cascade category deletions to products in database
    const dbProdsInDeletedCats = await Product.find({ userId, categoryId: { $in: delCats } });
    if (dbProdsInDeletedCats.length > 0) {
      const prodOps = dbProdsInDeletedCats.map(p => ({
        updateOne: {
          filter: { userId, id: p.id },
          update: { $setOnInsert: { userId, id: p.id } },
          upsert: true
        }
      }));
      await DeletedProduct.bulkWrite(prodOps);
      // Update our local delProds array with these cascaded IDs
      dbProdsInDeletedCats.forEach(p => {
        if (!delProds.includes(p.id)) {
          delProds.push(p.id);
        }
      });
      await Product.deleteMany({ userId, categoryId: { $in: delCats } });
    }

    // Delete any products matching deletion list
    await Product.deleteMany({ userId, id: { $in: delProds } });

    // Filter incoming products
    let clientProds = products || [];
    clientProds = clientProds.filter(p => !delProds.includes(p.id) && !delCats.includes(p.categoryId));

    // Process incoming products (merge/insert)
    for (const localProd of clientProds) {
      const existing = await Product.findOne({
        userId,
        $or: [
          { id: localProd.id },
          { categoryId: localProd.categoryId, article: localProd.article }
        ]
      });

      if (existing) {
        let updated = false;
        if (localProd.photo && !existing.photo) {
          existing.photo = localProd.photo;
          updated = true;
        }
        if (localProd.barcode && !existing.barcode) {
          existing.barcode = localProd.barcode;
          updated = true;
        }
        if (updated) {
          await existing.save();
        }
      } else {
        // Create new product
        await new Product({
          userId,
          id: localProd.id,
          categoryId: localProd.categoryId,
          title: localProd.title,
          article: localProd.article,
          photo: localProd.photo || '',
          barcode: localProd.barcode || ''
        }).save();
      }
    }

    // 5. Fetch final merged state from DB
    const finalCats = await Category.find({ userId });
    const finalProds = await Product.find({ userId });

    res.json({
      success: true,
      categories: finalCats,
      products: finalProds
    });
  } catch (error) {
    console.error('Batch sync endpoint error:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера при синхронизации' });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Synchronization Server running at http://0.0.0.0:${PORT}`);
});
