import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_FILE = path.join(__dirname, 'server_db.json');

const app = express();
const PORT = 5000;

// Enable CORS and increase body limit for base64 uploads (important for PDF/images!)
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Helper functions for reading/writing DB
function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    const initialDB = { users: [], categories: {}, products: {}, deletedCategories: {}, deletedProducts: {} };
    fs.writeFileSync(DB_FILE, JSON.stringify(initialDB, null, 2), 'utf8');
    return initialDB;
  }
  try {
    const data = fs.readFileSync(DB_FILE, 'utf8');
    const db = JSON.parse(data);
    if (!db.deletedCategories) db.deletedCategories = {};
    if (!db.deletedProducts) db.deletedProducts = {};
    return db;
  } catch (error) {
    console.error('Error reading database, resetting...', error);
    return { users: [], categories: {}, products: {}, deletedCategories: {}, deletedProducts: {} };
  }
}

function writeDB(data) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (error) {
    console.error('Error writing database:', error);
  }
}

// Initial default categories for new users
const DEFAULT_CATEGORIES = [
  { id: 'cat-default-1', name: 'Бижутерия', cover: '' },
  { id: 'cat-default-2', name: 'Серьги', cover: '' },
  { id: 'cat-default-3', name: 'Кольца', cover: '' }
];

// --- AUTHENTICATION API ---
app.post('/api/auth/register', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Имя пользователя и пароль обязательны' });
  }

  const db = readDB();
  const existingUser = db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
  if (existingUser) {
    return res.status(400).json({ error: 'Пользователь с таким именем уже существует' });
  }

  const newUser = {
    id: 'user-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
    username,
    password // Simple plain-text for prototype
  };

  db.users.push(newUser);
  
  // Initialize default categories for this user
  db.categories[newUser.id] = DEFAULT_CATEGORIES.map(cat => ({
    ...cat,
    id: `cat-${newUser.id}-${cat.id.split('-').pop()}` // Unique category ID
  }));
  db.products[newUser.id] = [];

  writeDB(db);
  res.status(201).json({ id: newUser.id, username: newUser.username });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Имя пользователя и пароль обязательны' });
  }

  const db = readDB();
  const user = db.users.find(
    u => u.username.toLowerCase() === username.toLowerCase() && u.password === password
  );

  if (!user) {
    return res.status(401).json({ error: 'Неверное имя пользователя или пароль' });
  }

  res.json({ id: user.id, username: user.username });
});

// --- CATEGORIES API ---
app.get('/api/categories', (req, res) => {
  const { userId } = req.query;
  if (!userId) return res.status(400).json({ error: 'userId обязателен' });

  const db = readDB();
  const userCats = db.categories[userId] || [];
  res.json(userCats);
});

app.post('/api/categories', (req, res) => {
  const { userId, id, name, cover } = req.body;
  if (!userId || !name) {
    return res.status(400).json({ error: 'userId и name обязательны' });
  }

  const db = readDB();
  if (!db.categories[userId]) db.categories[userId] = [];

  const newCategory = {
    id: id || ('cat-' + Date.now()),
    name,
    cover: cover || ''
  };

  // Remove from deleted list if present
  if (db.deletedCategories[userId]) {
    db.deletedCategories[userId] = db.deletedCategories[userId].filter(cid => cid !== newCategory.id);
  }

  db.categories[userId].push(newCategory);
  writeDB(db);
  res.status(201).json(newCategory);
});

app.delete('/api/categories/:id', (req, res) => {
  const { id } = req.params;
  const { userId } = req.query;
  if (!userId) return res.status(400).json({ error: 'userId обязателен' });

  const db = readDB();
  if (!db.categories[userId]) return res.status(404).json({ error: 'Категории не найдены' });

  // Record deleted category
  if (!db.deletedCategories[userId]) db.deletedCategories[userId] = [];
  if (!db.deletedCategories[userId].includes(id)) {
    db.deletedCategories[userId].push(id);
  }

  // Remove category
  db.categories[userId] = db.categories[userId].filter(cat => cat.id !== id);

  // Record deleted products and remove products associated with this category
  if (!db.deletedProducts[userId]) db.deletedProducts[userId] = [];
  if (db.products[userId]) {
    db.products[userId].forEach(p => {
      if (p.categoryId === id && !db.deletedProducts[userId].includes(p.id)) {
        db.deletedProducts[userId].push(p.id);
      }
    });
    db.products[userId] = db.products[userId].filter(p => p.categoryId !== id);
  }

  writeDB(db);
  res.json({ success: true, message: 'Категория и её товары удалены' });
});

// --- PRODUCTS API ---
app.get('/api/products', (req, res) => {
  const { userId, categoryId } = req.query;
  if (!userId) return res.status(400).json({ error: 'userId обязателен' });

  const db = readDB();
  let userProds = db.products[userId] || [];

  if (categoryId) {
    userProds = userProds.filter(p => p.categoryId === categoryId);
  }

  res.json(userProds);
});

app.post('/api/products', (req, res) => {
  const { userId, id, categoryId, title, article, photo, barcode } = req.body;
  if (!userId || !categoryId || !title || !article) {
    return res.status(400).json({ error: 'Обязательные поля отсутствуют' });
  }

  const db = readDB();
  if (!db.products[userId]) db.products[userId] = [];

  const newProduct = {
    id: id || ('prod-' + Date.now()),
    categoryId,
    title,
    article,
    photo: photo || '',      // Base64 image
    barcode: barcode || ''   // Base64 PDF or barcode details
  };

  // Remove from deleted list if present
  if (db.deletedProducts[userId]) {
    db.deletedProducts[userId] = db.deletedProducts[userId].filter(pid => pid !== newProduct.id);
  }

  db.products[userId].push(newProduct);
  writeDB(db);
  res.status(201).json(newProduct);
});

app.delete('/api/products/:id', (req, res) => {
  const { id } = req.params;
  const { userId } = req.query;
  if (!userId) return res.status(400).json({ error: 'userId обязателен' });

  const db = readDB();
  if (!db.products[userId]) return res.status(404).json({ error: 'Товары не найдены' });

  // Record deleted product
  if (!db.deletedProducts[userId]) db.deletedProducts[userId] = [];
  if (!db.deletedProducts[userId].includes(id)) {
    db.deletedProducts[userId].push(id);
  }

  db.products[userId] = db.products[userId].filter(p => p.id !== id);
  writeDB(db);
  res.json({ success: true, message: 'Товар удален' });
});

// --- BATCH SYNC ENDPOINT (HYBRID MODE) ---
// Syncs local data to the cloud and handles deletion tombstones for reliable synchronization
app.post('/api/sync/batch', (req, res) => {
  const { userId, categories, products, deletedCategoryIds, deletedProductIds } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId обязателен' });

  const db = readDB();

  // Initialize deleted collections if they don't exist
  if (!db.deletedCategories) db.deletedCategories = {};
  if (!db.deletedProducts) db.deletedProducts = {};
  if (!db.deletedCategories[userId]) db.deletedCategories[userId] = [];
  if (!db.deletedProducts[userId]) db.deletedProducts[userId] = [];

  // 1. Record incoming deletions
  if (deletedCategoryIds && Array.isArray(deletedCategoryIds)) {
    deletedCategoryIds.forEach(id => {
      if (!db.deletedCategories[userId].includes(id)) {
        db.deletedCategories[userId].push(id);
      }
    });
  }
  if (deletedProductIds && Array.isArray(deletedProductIds)) {
    deletedProductIds.forEach(id => {
      if (!db.deletedProducts[userId].includes(id)) {
        db.deletedProducts[userId].push(id);
      }
    });
  }

  const delCats = db.deletedCategories[userId];
  const delProds = db.deletedProducts[userId];

  // 2. Load and filter server categories
  let serverCats = db.categories[userId] || [];
  serverCats = serverCats.filter(c => !delCats.includes(c.id));

  // Filter client categories
  let clientCats = categories || [];
  clientCats = clientCats.filter(c => !delCats.includes(c.id));

  // Merge client categories into server categories
  const mergedCats = [...serverCats];
  clientCats.forEach(localCat => {
    const matchIndex = mergedCats.findIndex(c => c.id === localCat.id || c.name.toLowerCase() === localCat.name.toLowerCase());
    if (matchIndex > -1) {
      // If local category has a cover but server doesn't, update it
      if (localCat.cover && !mergedCats[matchIndex].cover) {
        mergedCats[matchIndex].cover = localCat.cover;
      }
    } else {
      mergedCats.push(localCat);
    }
  });
  db.categories[userId] = mergedCats;

  // 3. Cascade category deletions to products (add product IDs to deleted list)
  let serverProds = db.products[userId] || [];
  serverProds.forEach(p => {
    if (delCats.includes(p.categoryId) && !delProds.includes(p.id)) {
      delProds.push(p.id);
    }
  });

  // Filter server products (remove deleted ones or ones belonging to deleted categories)
  serverProds = serverProds.filter(p => !delProds.includes(p.id) && !delCats.includes(p.categoryId));

  // Filter client products
  let clientProds = products || [];
  clientProds = clientProds.filter(p => !delProds.includes(p.id) && !delCats.includes(p.categoryId));

  // Merge client products into server products
  const mergedProds = [...serverProds];
  clientProds.forEach(localProd => {
    const matchIndex = mergedProds.findIndex(p => p.id === localProd.id || (p.categoryId === localProd.categoryId && p.article === localProd.article));
    if (matchIndex > -1) {
      if (localProd.photo && !mergedProds[matchIndex].photo) {
        mergedProds[matchIndex].photo = localProd.photo;
      }
      if (localProd.barcode && !mergedProds[matchIndex].barcode) {
        mergedProds[matchIndex].barcode = localProd.barcode;
      }
    } else {
      mergedProds.push(localProd);
    }
  });
  db.products[userId] = mergedProds;

  writeDB(db);

  res.json({
    success: true,
    categories: db.categories[userId],
    products: db.products[userId]
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Synchronization Server running at http://0.0.0.0:${PORT}`);
});
