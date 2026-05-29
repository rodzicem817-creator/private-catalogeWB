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
    const initialDB = { users: [], categories: {}, products: {} };
    fs.writeFileSync(DB_FILE, JSON.stringify(initialDB, null, 2), 'utf8');
    return initialDB;
  }
  try {
    const data = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading database, resetting...', error);
    return { users: [], categories: {}, products: {} };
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
  const { userId, name, cover } = req.body;
  if (!userId || !name) {
    return res.status(400).json({ error: 'userId и name обязательны' });
  }

  const db = readDB();
  if (!db.categories[userId]) db.categories[userId] = [];

  const newCategory = {
    id: 'cat-' + Date.now(),
    name,
    cover: cover || ''
  };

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

  // Remove category
  db.categories[userId] = db.categories[userId].filter(cat => cat.id !== id);

  // Remove products associated with this category
  if (db.products[userId]) {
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
  const { userId, categoryId, title, article, photo, barcode } = req.body;
  if (!userId || !categoryId || !title || !article) {
    return res.status(400).json({ error: 'Обязательные поля отсутствуют' });
  }

  const db = readDB();
  if (!db.products[userId]) db.products[userId] = [];

  const newProduct = {
    id: 'prod-' + Date.now(),
    categoryId,
    title,
    article,
    photo: photo || '',      // Base64 image
    barcode: barcode || ''   // Base64 PDF or barcode details
  };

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

  db.products[userId] = db.products[userId].filter(p => p.id !== id);
  writeDB(db);
  res.json({ success: true, message: 'Товар удален' });
});

// --- BATCH SYNC ENDPOINT (HYBRID MODE) ---
// Syncs local data to the cloud when switching from Local-only to Cloud sync
app.post('/api/sync/batch', (req, res) => {
  const { userId, categories, products } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId обязателен' });

  const db = readDB();
  
  // Merge categories
  if (categories && Array.isArray(categories)) {
    const existingCats = db.categories[userId] || [];
    const mergedCats = [...existingCats];
    
    categories.forEach(localCat => {
      const matchIndex = mergedCats.findIndex(c => c.id === localCat.id || c.name.toLowerCase() === localCat.name.toLowerCase());
      if (matchIndex > -1) {
        // Update cover if local has cover
        if (localCat.cover && !mergedCats[matchIndex].cover) {
          mergedCats[matchIndex].cover = localCat.cover;
        }
      } else {
        mergedCats.push(localCat);
      }
    });
    db.categories[userId] = mergedCats;
  }

  // Merge products
  if (products && Array.isArray(products)) {
    const existingProds = db.products[userId] || [];
    const mergedProds = [...existingProds];

    products.forEach(localProd => {
      if (!mergedProds.some(p => p.id === localProd.id || (p.categoryId === localProd.categoryId && p.article === localProd.article))) {
        mergedProds.push(localProd);
      }
    });
    db.products[userId] = mergedProds;
  }

  writeDB(db);
  res.json({
    success: true,
    categories: db.categories[userId] || [],
    products: db.products[userId] || []
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Synchronization Server running at http://0.0.0.0:${PORT}`);
});
