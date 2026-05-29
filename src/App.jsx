import React, { useState, useEffect, useRef } from 'react';
import { 
  LogOut, 
  Plus, 
  Trash2, 
  Search, 
  ArrowLeft, 
  Printer, 
  FileText, 
  Cloud, 
  CloudOff, 
  RefreshCw, 
  Upload, 
  Image as ImageIcon, 
  X, 
  CheckCircle, 
  AlertTriangle,
  FolderOpen,
  User,
  ExternalLink,
  ChevronRight,
  Sparkles,
  Share2
} from 'lucide-react';

// Default gradient assets for categories (rendered using Tailwind CSS)
const DEFAULT_GRADIENTS = [
  'from-slate-100 via-zinc-150 to-neutral-200',
  'from-neutral-200 via-gray-100 to-slate-200',
  'from-zinc-100 via-neutral-200 to-slate-100'
];

function App() {
  // --- AUTH STATES ---
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem('currentUser');
    return saved ? JSON.parse(saved) : null;
  });
  const [isRegistering, setIsRegistering] = useState(false);
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // --- SYNC & SERVER STATES ---
  const [cloudSync, setCloudSync] = useState(() => {
    return localStorage.getItem('cloudSyncEnabled') === 'true';
  });
  const [syncServerUrl, setSyncServerUrl] = useState(() => {
    const saved = localStorage.getItem('syncServerUrl');
    if (saved) return saved;
    // Auto-detect computer's hostname and point to port 5000 for seamless local network testing
    const detected = `${window.location.protocol}//${window.location.hostname}:5000`;
    return detected;
  });
  const [syncStatus, setSyncStatus] = useState('local'); // 'local', 'synced', 'error'
  const [syncingNow, setSyncingNow] = useState(false);
  const [showSyncPanel, setShowSyncPanel] = useState(false);

  // --- DATA STATES ---
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [activeCategoryId, setActiveCategoryId] = useState(null);
  
  // --- UI & SEARCH ---
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingData, setLoadingData] = useState(false);

  // --- MODALS ---
  const [showAddCatModal, setShowAddCatModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatCover, setNewCatCover] = useState('');
  
  const [showAddProdModal, setShowAddProdModal] = useState(false);
  const [newProdTitle, setNewProdTitle] = useState('');
  const [newProdArticle, setNewProdArticle] = useState('');
  const [newProdPhoto, setNewProdPhoto] = useState('');
  const [newProdBarcode, setNewProdBarcode] = useState(''); // Base64 PDF
  const [newProdBarcodeName, setNewProdBarcodeName] = useState('');

  // --- CUSTOM DELETE MODALS ---
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'category'|'product', id, name }

  // Invisible printer iframe reference
  const printIframeRef = useRef(null);

  // Default Categories initialization
  const defaultCategoriesList = [
    { id: 'cat-default-1', name: 'Бижутерия', cover: '' },
    { id: 'cat-default-2', name: 'Серьги', cover: '' },
    { id: 'cat-default-3', name: 'Кольца', cover: '' }
  ];

  // --- CORE EFFECT: Load data and check server status ---
  useEffect(() => {
    if (!currentUser) return;
    
    // Save settings to localStorage
    localStorage.setItem('cloudSyncEnabled', cloudSync.toString());
    localStorage.setItem('syncServerUrl', syncServerUrl);

    if (cloudSync) {
      fetchDataFromServer();
    } else {
      setSyncStatus('local');
      loadDataFromLocalStorage();
    }
  }, [currentUser, cloudSync, syncServerUrl]);

  // Load from local storage
  const loadDataFromLocalStorage = () => {
    const userId = currentUser?.id;
    if (!userId) return;

    // Load categories
    const savedCats = localStorage.getItem(`categories_${userId}`);
    if (savedCats) {
      setCategories(JSON.parse(savedCats));
    } else {
      // Set defaults for new user
      const userDefaults = defaultCategoriesList.map(cat => ({
        ...cat,
        id: `cat-${userId}-${cat.id.split('-').pop()}`
      }));
      setCategories(userDefaults);
      localStorage.setItem(`categories_${userId}`, JSON.stringify(userDefaults));
    }

    // Load products
    const savedProds = localStorage.getItem(`products_${userId}`);
    if (savedProds) {
      setProducts(JSON.parse(savedProds));
    } else {
      setProducts([]);
      localStorage.setItem(`products_${userId}`, JSON.stringify([]));
    }
  };

  // Fetch data from backend server
  const fetchDataFromServer = async () => {
    if (!currentUser) return;
    setLoadingData(true);
    try {
      // Heartbeat / ping to verify server connection
      const response = await fetch(`${syncServerUrl}/api/categories?userId=${currentUser.id}`);
      if (!response.ok) throw new Error('Server returned error');
      const cats = await response.json();
      setCategories(cats);

      const prodsResponse = await fetch(`${syncServerUrl}/api/products?userId=${currentUser.id}`);
      if (!prodsResponse.ok) throw new Error('Server returned error');
      const prods = await prodsResponse.json();
      setProducts(prods);

      setSyncStatus('synced');
    } catch (error) {
      console.error('Failed to sync with server:', error);
      setSyncStatus('error');
      // Fallback to local storage in case of server failure
      loadDataFromLocalStorage();
    } finally {
      setLoadingData(false);
    }
  };

  // Synchronize local data to the server (Batch sync)
  const handleBatchSync = async () => {
    if (!currentUser) return;
    setSyncingNow(true);
    setSyncStatus('local');
    
    // Load what's currently in localStorage to push
    const userId = currentUser.id;
    const localCats = JSON.parse(localStorage.getItem(`categories_${userId}`)) || defaultCategoriesList;
    const localProds = JSON.parse(localStorage.getItem(`products_${userId}`)) || [];

    try {
      const response = await fetch(`${syncServerUrl}/api/sync/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          categories: localCats,
          products: localProds
        })
      });

      if (!response.ok) throw new Error('Sync failed');
      const data = await response.json();
      
      // Update state with server merged data
      setCategories(data.categories);
      setProducts(data.products);
      
      // Sync local storage as well
      localStorage.setItem(`categories_${userId}`, JSON.stringify(data.categories));
      localStorage.setItem(`products_${userId}`, JSON.stringify(data.products));
      
      setSyncStatus('synced');
      setCloudSync(true);
      setShowSyncPanel(false);
    } catch (error) {
      console.error('Batch sync error:', error);
      setSyncStatus('error');
      alert('Не удалось связаться с сервером для синхронизации. Проверьте адрес и сеть.');
    } finally {
      setSyncingNow(false);
    }
  };

  // --- STATE HANDLERS ---
  const saveCategories = async (newCats) => {
    setCategories(newCats);
    const userId = currentUser.id;
    localStorage.setItem(`categories_${userId}`, JSON.stringify(newCats));

    if (cloudSync && syncStatus === 'synced') {
      try {
        // Since categories are lightweight, we can fetch fresh or update
      } catch (e) {
        setSyncStatus('error');
      }
    }
  };

  const saveProducts = async (newProds) => {
    setProducts(newProds);
    const userId = currentUser.id;
    localStorage.setItem(`products_${userId}`, JSON.stringify(newProds));
  };

  // --- AUTH OPERATIONS ---
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!authUsername || !authPassword) {
      setAuthError('Заполните все поля');
      return;
    }
    
    setAuthLoading(true);
    setAuthError('');

    if (cloudSync) {
      // Connect to server auth
      try {
        const endpoint = isRegistering ? 'register' : 'login';
        const response = await fetch(`${syncServerUrl}/api/auth/${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: authUsername, password: authPassword })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
          throw new Error(data.error || 'Произошла ошибка авторизации');
        }

        const userObj = { id: data.id, username: data.username };
        setCurrentUser(userObj);
        localStorage.setItem('currentUser', JSON.stringify(userObj));
        setSyncStatus('synced');
      } catch (err) {
        setAuthError(err.message || 'Ошибка подключения к серверу. Будет запущен локальный режим.');
        // Enable option to switch to local
        setSyncStatus('error');
      } finally {
        setAuthLoading(false);
      }
    } else {
      // Local Authentication via localStorage
      setTimeout(() => {
        try {
          const savedUsers = JSON.parse(localStorage.getItem('registered_users') || '[]');
          
          if (isRegistering) {
            const exists = savedUsers.some(u => u.username.toLowerCase() === authUsername.toLowerCase());
            if (exists) {
              setAuthError('Пользователь с таким именем уже зарегистрирован');
              setAuthLoading(false);
              return;
            }

            const newUser = {
              id: 'local-' + Date.now(),
              username: authUsername,
              password: authPassword
            };
            
            savedUsers.push(newUser);
            localStorage.setItem('registered_users', JSON.stringify(savedUsers));
            
            // Set current session
            const session = { id: newUser.id, username: newUser.username };
            setCurrentUser(session);
            localStorage.setItem('currentUser', JSON.stringify(session));
          } else {
            const user = savedUsers.find(
              u => u.username.toLowerCase() === authUsername.toLowerCase() && u.password === authPassword
            );

            if (!user) {
              setAuthError('Неверный логин или пароль');
              setAuthLoading(false);
              return;
            }

            const session = { id: user.id, username: user.username };
            setCurrentUser(session);
            localStorage.setItem('currentUser', JSON.stringify(session));
          }
          setSyncStatus('local');
        } catch (err) {
          setAuthError('Не удалось выполнить вход');
        } finally {
          setAuthLoading(false);
        }
      }, 500);
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('currentUser');
    setCategories([]);
    setProducts([]);
    setActiveCategoryId(null);
  };

  // --- FILE LOADERS (Base64) ---
  const handleFileChange = (e, setter, nameSetter = null) => {
    const file = e.target.files[0];
    if (!file) return;

    if (nameSetter) nameSetter(file.name);

    const reader = new FileReader();
    reader.onloadend = () => {
      setter(reader.result); // Base64 data URL
    };
    reader.readAsDataURL(file);
  };

  // --- CATEGORIES OPERATIONS ---
  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) return;

    if (cloudSync && syncStatus === 'synced') {
      try {
        const response = await fetch(`${syncServerUrl}/api/categories`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.id,
            name: newCatName,
            cover: newCatCover
          })
        });
        if (!response.ok) throw new Error('Failed to create category on server');
        const createdCat = await response.json();
        setCategories([...categories, createdCat]);
      } catch (err) {
        alert('Ошибка при сохранении на сервере. Категория добавлена локально.');
        // Add locally
        const localNew = { id: 'cat-' + Date.now(), name: newCatName, cover: newCatCover };
        saveCategories([...categories, localNew]);
        setSyncStatus('error');
      }
    } else {
      const localNew = { id: 'cat-' + Date.now(), name: newCatName, cover: newCatCover };
      saveCategories([...categories, localNew]);
    }

    setNewCatName('');
    setNewCatCover('');
    setShowAddCatModal(false);
  };

  const handleDeleteCategory = async (id) => {
    if (cloudSync && syncStatus === 'synced') {
      try {
        const response = await fetch(`${syncServerUrl}/api/categories/${id}?userId=${currentUser.id}`, {
          method: 'DELETE'
        });
        if (!response.ok) throw new Error('Delete failed');
      } catch (err) {
        console.error('Delete on server failed, removing locally:', err);
        setSyncStatus('error');
      }
    }

    // Delete locally
    const filteredCats = categories.filter(c => c.id !== id);
    saveCategories(filteredCats);

    const filteredProds = products.filter(p => p.categoryId !== id);
    saveProducts(filteredProds);

    if (activeCategoryId === id) {
      setActiveCategoryId(null);
    }
  };

  // --- PRODUCTS OPERATIONS ---
  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!newProdTitle.trim() || !newProdArticle.trim() || !activeCategoryId) return;

    const newProdItem = {
      id: 'prod-' + Date.now(),
      categoryId: activeCategoryId,
      title: newProdTitle,
      article: newProdArticle,
      photo: newProdPhoto,
      barcode: newProdBarcode // Base64 PDF
    };

    if (cloudSync && syncStatus === 'synced') {
      try {
        const response = await fetch(`${syncServerUrl}/api/products`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.id,
            ...newProdItem
          })
        });
        if (!response.ok) throw new Error('Server product save failed');
        const createdProd = await response.json();
        setProducts([...products, createdProd]);
      } catch (err) {
        alert('Ошибка связи с сервером. Товар добавлен локально.');
        saveProducts([...products, newProdItem]);
        setSyncStatus('error');
      }
    } else {
      saveProducts([...products, newProdItem]);
    }

    // Reset Form
    setNewProdTitle('');
    setNewProdArticle('');
    setNewProdPhoto('');
    setNewProdBarcode('');
    setNewProdBarcodeName('');
    setShowAddProdModal(false);
  };

  const handleDeleteProduct = async (id) => {
    if (cloudSync && syncStatus === 'synced') {
      try {
        const response = await fetch(`${syncServerUrl}/api/products/${id}?userId=${currentUser.id}`, {
          method: 'DELETE'
        });
        if (!response.ok) throw new Error('Product delete failed');
      } catch (err) {
        console.error('Server product delete failed:', err);
        setSyncStatus('error');
      }
    }

    const filteredProds = products.filter(p => p.id !== id);
    saveProducts(filteredProds);
  };

  // --- PRINTING & BLOB HANDLING (Openlabel integration) ---
  const handlePrintBarcode = (base64String, title, isDownloadOnly = false) => {
    if (!base64String) {
      alert('Штрихкод отсутствует для этого товара.');
      return;
    }

    try {
      // Convert base64 PDF into binary array
      const base64Data = base64String.split(',')[1] || base64String;
      const binaryString = window.atob(base64Data);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // Create PDF Blob
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);

      if (isDownloadOnly) {
        // Standard download utility
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = `${title || 'barcode'}_barcode.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return;
      }

      // 1. Open PDF Blob in a new tab:
      // On mobile devices, this opens the PDF natively, which prompts the "Open in..." 
      // dialog allowing direct import into Openlabel or standard thermal printer utilities!
      const newWindow = window.open(blobUrl, '_blank');
      if (!newWindow) {
        // Fallback if popups are blocked: Download the file and notify the user
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = `${title}_barcode.pdf`;
        link.click();
        alert('Всплывающее окно заблокировано браузером. Штрихкод PDF скачан. Вы можете вручную открыть его в Openlabel.');
        return;
      }

      // 2. Desktop instant print fallback using invisible iframe
      if (printIframeRef.current) {
        printIframeRef.current.src = blobUrl;
        printIframeRef.current.onload = () => {
          try {
            printIframeRef.current.contentWindow.focus();
            printIframeRef.current.contentWindow.print();
          } catch (e) {
            console.warn('Iframe printing failed, using new tab fallback:', e);
          }
        };
      }
    } catch (err) {
      console.error('Error handling PDF printing:', err);
      alert('Ошибка при обработке штрихкода. Убедитесь, что загружен валидный PDF файл.');
    }
  };

  const handleShareBarcode = async (base64String, title) => {
    if (!base64String) {
      alert('Штрихкод отсутствует для этого товара.');
      return;
    }

    try {
      const base64Data = base64String.split(',')[1] || base64String;
      const binaryString = window.atob(base64Data);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      const blob = new Blob([bytes], { type: 'application/pdf' });
      const file = new File([blob], `${title}_barcode.pdf`, { type: 'application/pdf' });
      
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Штрихкод: ${title}`,
          text: `Штрихкод товара "${title}"`
        });
      } else {
        const blobUrl = URL.createObjectURL(blob);
        const newWindow = window.open(blobUrl, '_blank');
        if (!newWindow) {
          handlePrintBarcode(base64String, title, true);
        }
      }
    } catch (err) {
      console.error('Sharing failed, falling back to download:', err);
      handlePrintBarcode(base64String, title, true);
    }
  };

  // --- RENDER PIECES ---
  const activeCategory = categories.find(c => c.id === activeCategoryId);
  const filteredProducts = products.filter(
    p => p.categoryId === activeCategoryId && 
    (p.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
     p.article.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Auth Screen
  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 px-4">
        {/* Decorative elements */}
        <div className="absolute top-10 left-10 w-32 h-32 bg-blue-100 rounded-full blur-3xl opacity-60"></div>
        <div className="absolute bottom-10 right-10 w-40 h-40 bg-zinc-200 rounded-full blur-3xl opacity-80"></div>

        <div className="w-full max-w-md bg-white border border-gray-200 shadow-sm rounded-2xl p-8 animate-scale-in relative z-10">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center p-3.5 bg-neutral-900 text-white rounded-xl shadow-md mb-4">
              <Sparkles className="w-7 h-7" />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-neutral-900 mb-1">private-catalogeWB</h1>
            <p className="text-sm text-gray-500">Система приватного каталога и штрихкодов</p>
          </div>

          {/* Sync mode switcher inside Login */}
          <div className="mb-6 bg-gray-50 p-3.5 rounded-xl border border-gray-150 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-600 flex items-center gap-1.5">
                {cloudSync ? <Cloud className="w-3.5 h-3.5 text-blue-500" /> : <CloudOff className="w-3.5 h-3.5 text-gray-400" />}
                Режим работы:
              </span>
              <button 
                type="button"
                onClick={() => setCloudSync(!cloudSync)}
                className={`text-xs px-2.5 py-1 rounded-lg font-semibold transition-all ${
                  cloudSync 
                  ? 'bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100' 
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                {cloudSync ? 'Облачный (Синхронизация)' : 'Локальный'}
              </button>
            </div>
            {cloudSync && (
              <div className="mt-1 transition-all animate-fade-in">
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Адрес сервера синхронизации:</label>
                <input 
                  type="text"
                  value={syncServerUrl}
                  onChange={(e) => setSyncServerUrl(e.target.value)}
                  className="w-full text-xs px-2.5 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white"
                  placeholder="http://localhost:5000"
                />
              </div>
            )}
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Имя пользователя</label>
              <input 
                type="text"
                required
                value={authUsername}
                onChange={(e) => setAuthUsername(e.target.value)}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-250 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-neutral-900 transition-all text-sm"
                placeholder="Например, ivan_wb"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Пароль</label>
              <input 
                type="password"
                required
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-250 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-neutral-900 transition-all text-sm"
                placeholder="••••••••"
              />
            </div>

            {authError && (
              <div className="p-3 bg-rose-50 border border-rose-150 text-rose-600 rounded-xl text-xs flex items-start gap-2 animate-fade-in">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <button 
              type="submit"
              disabled={authLoading}
              className="w-full bg-neutral-950 hover:bg-neutral-850 text-white font-medium py-2.5 px-4 rounded-xl shadow-sm hover:shadow transition-all text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {authLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : isRegistering ? (
                'Создать аккаунт'
              ) : (
                'Войти'
              )}
            </button>
          </form>

          {/* Form Switcher */}
          <div className="mt-6 text-center border-t border-gray-100 pt-5">
            <button 
              type="button"
              onClick={() => {
                setIsRegistering(!isRegistering);
                setAuthError('');
              }}
              className="text-xs font-semibold text-neutral-600 hover:text-neutral-900 transition-colors"
            >
              {isRegistering ? 'Уже есть аккаунт? Войти' : 'Ещё нет аккаунта? Зарегистрироваться'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Main Dashboard / App Screen
  return (
    <div className="min-h-screen bg-gray-100 text-neutral-900 font-sans pb-20 animate-fade-in">
      {/* Hidden print iframe */}
      <iframe ref={printIframeRef} style={{ display: 'none' }} title="hidden-print-iframe" />

      {/* --- DASHBOARD HEADER --- */}
      <header className="sticky top-0 bg-white/80 backdrop-blur-md border-b border-gray-200 z-30 transition-all">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-neutral-950 text-white rounded-lg">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold tracking-tight text-neutral-900 text-lg">private-catalogeWB</span>
              <span className="hidden sm:inline-block ml-2 text-[10px] uppercase font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded">прототип</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Server sync status trigger */}
            <button 
              onClick={() => setShowSyncPanel(!showSyncPanel)}
              className={`flex items-center gap-1.5 text-xs py-1.5 px-3 rounded-lg border font-semibold transition-all cursor-pointer ${
                syncStatus === 'synced'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : syncStatus === 'local'
                ? 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
                : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 animate-pulse'
              }`}
            >
              {syncStatus === 'synced' ? (
                <>
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Синхронизировано</span>
                </>
              ) : syncStatus === 'local' ? (
                <>
                  <CloudOff className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Локально</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Ошибка сети</span>
                </>
              )}
            </button>

            {/* Current user & Logout */}
            <div className="flex items-center gap-2 pl-2 border-l border-gray-200">
              <div className="w-8 h-8 rounded-full bg-gray-200 border border-gray-300 flex items-center justify-center font-bold text-xs text-neutral-700">
                {currentUser.username[0].toUpperCase()}
              </div>
              <button 
                onClick={handleLogout}
                className="p-2 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                title="Выйти из системы"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* --- CLOUD SYNC CONFIGURATION SLIDE PANEL --- */}
      {showSyncPanel && (
        <div className="fixed inset-0 z-40 flex justify-end bg-neutral-900/30 backdrop-blur-xs animate-fade-in" onClick={() => setShowSyncPanel(false)}>
          <div className="w-full max-w-sm bg-white h-full p-6 shadow-2xl relative flex flex-col justify-between border-l border-gray-200 animate-slide-over" onClick={e => e.stopPropagation()}>
            <div>
              <div className="flex items-center justify-between border-b border-gray-150 pb-4 mb-6">
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <Cloud className="w-5 h-5 text-neutral-700" />
                  Облачная синхронизация
                </h3>
                <button onClick={() => setShowSyncPanel(false)} className="p-1.5 hover:bg-gray-150 rounded-lg">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-gray-500 mb-6 leading-relaxed">
                Синхронизация позволяет объединять и просматривать каталог товаров с нескольких устройств (например, с ПК и смартфона) одновременно под одним аккаунтом.
              </p>

              <div className="space-y-4">
                {/* Connection switch */}
                <div className="p-4 bg-gray-50 rounded-xl border border-gray-150">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-neutral-700">Статус сети</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded font-extrabold uppercase ${
                      syncStatus === 'synced' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'
                    }`}>
                      {syncStatus === 'synced' ? 'Подключено' : 'Офлайн'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input 
                      type="checkbox"
                      id="enable-cloud-sync"
                      checked={cloudSync}
                      onChange={(e) => setCloudSync(e.target.checked)}
                      className="w-4 h-4 accent-neutral-900"
                    />
                    <label htmlFor="enable-cloud-sync" className="text-xs font-semibold text-neutral-600 select-none cursor-pointer">
                      Включить облачный режим
                    </label>
                  </div>
                </div>

                {/* Server URL Input */}
                <div>
                  <label className="block text-xs font-bold text-neutral-600 mb-1.5">Адрес сервера на ПК:</label>
                  <input 
                    type="text"
                    value={syncServerUrl}
                    onChange={(e) => setSyncServerUrl(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-250 rounded-xl focus:bg-white text-xs focus:outline-none focus:ring-1 focus:ring-neutral-900 transition-all"
                    placeholder="http://192.168.1.50:5000"
                  />
                  <span className="block text-[10px] text-gray-400 mt-1 leading-normal">
                    Укажите локальный IP вашего компьютера (например, 192.168.X.X), чтобы ваш мобильный телефон мог подключиться в одной Wi-Fi сети.
                  </span>
                </div>
              </div>
            </div>

            <div className="border-t border-gray-100 pt-5 flex flex-col gap-2.5">
              <button
                onClick={handleBatchSync}
                disabled={syncingNow}
                className="w-full bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-xs py-2.5 px-4 rounded-xl shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {syncingNow ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                Синхронизировать сейчас
              </button>
              <button 
                onClick={() => setShowSyncPanel(false)}
                className="w-full border border-gray-250 hover:bg-gray-50 text-neutral-700 font-semibold text-xs py-2.5 px-4 rounded-xl transition-all cursor-pointer text-center"
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- DASHBOARD CONTENT --- */}
      <main className="max-w-6xl mx-auto px-4 mt-8">
        
        {/* --- VIEW 1: CATEGORY GRID --- */}
        {activeCategoryId === null ? (
          <div>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-neutral-900">Управление категориями</h2>
                <p className="text-xs text-gray-500">Выберите категорию, чтобы управлять товарами и штрихкодами</p>
              </div>
              <button 
                onClick={() => setShowAddCatModal(true)}
                className="bg-neutral-950 hover:bg-neutral-850 text-white text-xs font-semibold py-2 px-3.5 rounded-xl shadow-sm hover:shadow transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Создать категорию</span>
              </button>
            </div>

            {loadingData ? (
              <div className="py-20 text-center">
                <RefreshCw className="w-8 h-8 text-neutral-400 animate-spin mx-auto mb-3" />
                <span className="text-sm text-gray-500 font-medium">Загрузка данных каталога...</span>
              </div>
            ) : categories.length === 0 ? (
              <div className="text-center py-20 bg-white rounded-2xl border border-gray-200 shadow-xs">
                <FolderOpen className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <h3 className="font-bold text-neutral-700 mb-1">Нет категорий</h3>
                <p className="text-xs text-gray-400 max-w-xs mx-auto mb-6">Создайте первую категорию товаров, чтобы начать наполнение каталога</p>
                <button 
                  onClick={() => setShowAddCatModal(true)}
                  className="bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold py-2 px-4 rounded-xl cursor-pointer"
                >
                  Создать категорию
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                {categories.map((cat, index) => {
                  const productCount = products.filter(p => p.categoryId === cat.id).length;
                  return (
                    <div 
                      key={cat.id} 
                      onClick={() => setActiveCategoryId(cat.id)}
                      className="category-card bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs cursor-pointer flex flex-col relative group"
                    >
                      {/* Image cover */}
                      <div className="h-32 w-full relative overflow-hidden bg-gray-150">
                        {cat.cover ? (
                          <img 
                            src={cat.cover} 
                            alt={cat.name} 
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className={`w-full h-full bg-gradient-to-tr ${DEFAULT_GRADIENTS[index % DEFAULT_GRADIENTS.length]} flex items-center justify-center`}>
                            <FolderOpen className="w-8 h-8 text-neutral-400 opacity-60" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-neutral-950/5 group-hover:bg-neutral-950/0 transition-colors"></div>
                      </div>

                      {/* Header/Info */}
                      <div className="p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <h3 className="font-bold text-neutral-900 group-hover:text-neutral-850 text-base mb-1 truncate flex items-center justify-between">
                            {cat.name}
                            <ChevronRight className="w-4 h-4 text-gray-400 group-hover:translate-x-0.5 transition-transform" />
                          </h3>
                          <span className="text-xs text-gray-400 font-medium">Товаров: {productCount}</span>
                        </div>
                      </div>

                      {/* Trash Delete Action */}
                      <button 
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget({ type: 'category', id: cat.id, name: cat.name });
                        }}
                        className="absolute top-2.5 right-2.5 p-2 bg-white/90 backdrop-blur-xs text-gray-500 hover:text-rose-600 hover:bg-white rounded-lg shadow-sm border border-gray-100 opacity-0 group-hover:opacity-100 transition-opacity duration-200 cursor-pointer"
                        title="Удалить категорию"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}

                {/* Dashed create card */}
                <div 
                  onClick={() => setShowAddCatModal(true)}
                  className="border-2 border-dashed border-gray-300 hover:border-gray-400 rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer min-h-[12.5rem] bg-white/40 hover:bg-white/70 transition-all"
                >
                  <div className="p-3 bg-gray-200/80 rounded-xl text-neutral-600 mb-3">
                    <Plus className="w-5 h-5" />
                  </div>
                  <span className="font-bold text-neutral-700 text-sm mb-1">Создать категорию</span>
                  <span className="text-[11px] text-gray-400">Нажмите, чтобы ввести название и добавить обложку</span>
                </div>
              </div>
            )}
          </div>
        ) : (
          
          // --- VIEW 2: PRODUCT LIST GRID ---
          <div>
            {/* Breadcrumb Navigation */}
            <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-400 mb-4">
              <button onClick={() => setActiveCategoryId(null)} className="hover:text-neutral-700 transition-colors">Каталог</button>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-neutral-800 font-medium truncate">{activeCategory?.name}</span>
            </div>

            {/* Custom Category Header Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 border-b border-gray-200 pb-5">
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setActiveCategoryId(null)}
                  className="p-2 hover:bg-white border border-gray-200 shadow-xs rounded-xl transition-all cursor-pointer"
                  title="Назад к категориям"
                >
                  <ArrowLeft className="w-4 h-4 text-neutral-850" />
                </button>
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-neutral-900">{activeCategory?.name}</h2>
                  <p className="text-xs text-gray-500">Всего товаров в категории: {filteredProducts.length}</p>
                </div>
              </div>

              {/* Search and Action grid */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {/* Search Bar */}
                <div className="relative flex-1 sm:w-64">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <Search className="w-4 h-4 text-gray-400" />
                  </span>
                  <input 
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-white border border-gray-250 shadow-xs rounded-xl focus:bg-white text-xs focus:outline-none focus:ring-1 focus:ring-neutral-900 transition-all"
                    placeholder="Поиск по названию или артикулу..."
                  />
                  {searchQuery && (
                    <button 
                      onClick={() => setSearchQuery('')}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-neutral-900"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Add Product Button */}
                <button 
                  onClick={() => setShowAddProdModal(true)}
                  className="bg-neutral-950 hover:bg-neutral-850 text-white text-xs font-semibold py-2 px-3.5 rounded-xl shadow-sm hover:shadow transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Добавить товар</span>
                </button>
              </div>
            </div>

            {/* Product Cards Tiles */}
            {filteredProducts.length === 0 ? (
              <div className="text-center py-20 bg-white rounded-2xl border border-gray-200 shadow-xs">
                <ImageIcon className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <h3 className="font-bold text-neutral-700 mb-1">Товары не найдены</h3>
                <p className="text-xs text-gray-400 max-w-xs mx-auto mb-6">
                  {searchQuery ? 'Попробуйте изменить поисковый запрос' : 'Добавьте первый товар с фото и PDF штрихкодом'}
                </p>
                {!searchQuery && (
                  <button 
                    onClick={() => setShowAddProdModal(true)}
                    className="bg-neutral-900 hover:bg-neutral-850 text-white text-xs font-semibold py-2 px-4 rounded-xl cursor-pointer"
                  >
                    Добавить товар
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {filteredProducts.map((prod) => (
                  <div 
                    key={prod.id} 
                    className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs relative flex flex-col group transition-all hover:shadow-sm"
                  >
                    {/* Image Area */}
                    <div className="aspect-square bg-gray-50 border-b border-gray-150 overflow-hidden relative">
                      {prod.photo ? (
                        <img 
                          src={prod.photo} 
                          alt={prod.title} 
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-103"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-gray-300 bg-gray-50">
                          <ImageIcon className="w-8 h-8 opacity-40 mb-1" />
                          <span className="text-[10px] font-semibold text-gray-400">Без фото</span>
                        </div>
                      )}

                      {/* Attached Barcode indicator badge */}
                      {prod.barcode ? (
                        <div className="absolute top-2.5 left-2.5 bg-blue-50/95 backdrop-blur-xs border border-blue-200 text-blue-700 px-2 py-0.5 rounded-lg text-[10px] font-extrabold flex items-center gap-1 shadow-xs">
                          <FileText className="w-3 h-3" />
                          <span>PDF</span>
                        </div>
                      ) : (
                        <div className="absolute top-2.5 left-2.5 bg-gray-200/90 backdrop-blur-xs text-gray-500 px-2 py-0.5 rounded-lg text-[10px] font-bold">
                          Без штрихкода
                        </div>
                      )}

                      {/* Deletion trigger top right */}
                      <button 
                        type="button"
                        onClick={() => setDeleteTarget({ type: 'product', id: prod.id, name: prod.title })}
                        className="absolute top-2.5 right-2.5 p-2 bg-white/95 backdrop-blur-xs text-gray-500 hover:text-rose-600 hover:bg-white rounded-lg shadow-sm border border-gray-100 opacity-0 group-hover:opacity-100 transition-opacity duration-200 cursor-pointer"
                        title="Удалить товар"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Product Info */}
                    <div className="p-3.5 flex-1 flex flex-col justify-between">
                      <div className="mb-2">
                        <h4 className="font-bold text-neutral-900 text-sm leading-snug line-clamp-2" title={prod.title}>
                          {prod.title}
                        </h4>
                        <span className="text-[11px] font-semibold text-gray-400 mt-1 block">
                          Арт: <span className="text-neutral-700">{prod.article}</span>
                        </span>
                      </div>

                      {/* Printing triggers */}
                      {prod.barcode ? (
                        <div className="flex gap-1.5 border-t border-gray-100 pt-3 mt-2">
                          <button
                            onClick={() => handlePrintBarcode(prod.barcode, prod.title)}
                            className="flex-1 bg-neutral-900 hover:bg-neutral-800 text-white font-bold text-[10px] py-2 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                            title="Открыть и запустить печать"
                          >
                            <Printer className="w-3 h-3" />
                            Печать
                          </button>
                          <button
                            onClick={() => handleShareBarcode(prod.barcode, prod.title)}
                            className="px-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-150 py-1.5 rounded-lg transition-colors flex items-center justify-center cursor-pointer"
                            title="Отправить в Openlabel / Поделиться"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handlePrintBarcode(prod.barcode, prod.title, true)}
                            className="px-2 border border-gray-250 hover:bg-gray-50 text-neutral-700 py-1.5 rounded-lg transition-colors flex items-center justify-center cursor-pointer"
                            title="Скачать PDF файл штрихкода"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="border-t border-gray-100 pt-2.5 mt-2 text-center">
                          <span className="text-[10px] font-semibold text-gray-400 italic">Штрихкод отсутствует</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* --- MODAL 1: ADD CATEGORY --- */}
      {showAddCatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/40 backdrop-blur-md animate-fade-in">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden p-6 animate-scale-in">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3.5 mb-5">
              <h3 className="text-base font-bold text-neutral-900">Создание категории</h3>
              <button 
                onClick={() => {
                  setShowAddCatModal(false);
                  setNewCatName('');
                  setNewCatCover('');
                }}
                className="p-1 text-gray-400 hover:text-neutral-900 rounded-lg hover:bg-gray-100"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <form onSubmit={handleAddCategory} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Название категории *</label>
                <input 
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-250 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-neutral-900 transition-all text-xs"
                  placeholder="Например, Подвески"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Обложка категории (Опционально)</label>
                <div className="flex items-center gap-3">
                  <label className="flex flex-col items-center justify-center px-4 py-4 bg-gray-50 hover:bg-gray-100 text-gray-500 rounded-xl border border-gray-250 border-dashed cursor-pointer transition-all flex-1 text-center">
                    <ImageIcon className="w-5 h-5 mb-1.5 text-gray-400" />
                    <span className="text-[10px] font-bold text-neutral-700">Загрузить файл</span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={(e) => handleFileChange(e, setNewCatCover)}
                      className="hidden" 
                    />
                  </label>

                  {newCatCover && (
                    <div className="w-16 h-16 rounded-xl border border-gray-200 overflow-hidden relative shrink-0">
                      <img src={newCatCover} alt="Preview" className="w-full h-full object-cover" />
                      <button 
                        type="button"
                        onClick={() => setNewCatCover('')}
                        className="absolute inset-0 bg-neutral-950/40 text-white flex items-center justify-center hover:bg-neutral-950/60"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-2.5 border-t border-gray-100 pt-4 mt-5">
                <button 
                  type="button" 
                  onClick={() => {
                    setShowAddCatModal(false);
                    setNewCatName('');
                    setNewCatCover('');
                  }}
                  className="flex-1 border border-gray-250 hover:bg-gray-50 text-neutral-700 font-semibold py-2 rounded-xl transition-all text-xs cursor-pointer text-center"
                >
                  Отмена
                </button>
                <button 
                  type="submit" 
                  className="flex-1 bg-neutral-950 hover:bg-neutral-850 text-white font-medium py-2 rounded-xl shadow-xs transition-all text-xs cursor-pointer"
                >
                  Создать
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL 2: ADD PRODUCT --- */}
      {showAddProdModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/40 backdrop-blur-md animate-fade-in">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden p-6 animate-scale-in">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3.5 mb-5">
              <h3 className="text-base font-bold text-neutral-900">Добавление товара</h3>
              <button 
                onClick={() => {
                  setShowAddProdModal(false);
                  setNewProdTitle('');
                  setNewProdArticle('');
                  setNewProdPhoto('');
                  setNewProdBarcode('');
                  setNewProdBarcodeName('');
                }}
                className="p-1 text-gray-400 hover:text-neutral-900 rounded-lg hover:bg-gray-100"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <form onSubmit={handleAddProduct} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Название товара *</label>
                <input 
                  type="text"
                  required
                  value={newProdTitle}
                  onChange={(e) => setNewProdTitle(e.target.value)}
                  className="w-full px-3.5 py-2 bg-gray-50 border border-gray-250 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-neutral-900 transition-all text-xs"
                  placeholder="Например, Кольцо с топазом"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Артикул товара *</label>
                <input 
                  type="text"
                  required
                  value={newProdArticle}
                  onChange={(e) => setNewProdArticle(e.target.value)}
                  className="w-full px-3.5 py-2 bg-gray-50 border border-gray-250 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-neutral-900 transition-all text-xs"
                  placeholder="Например, WB-9821-E"
                />
              </div>

              {/* Photo Upload */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Фото товара (Опционально)</label>
                <div className="flex items-center gap-3">
                  <label className="flex flex-col items-center justify-center p-3 bg-gray-50 hover:bg-gray-100 text-gray-500 rounded-xl border border-gray-250 border-dashed cursor-pointer transition-all flex-1 text-center">
                    <ImageIcon className="w-4 h-4 mb-1 text-gray-400" />
                    <span className="text-[10px] font-bold text-neutral-700">Загрузить фото</span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={(e) => handleFileChange(e, setNewProdPhoto)}
                      className="hidden" 
                    />
                  </label>

                  {newProdPhoto && (
                    <div className="w-14 h-14 rounded-xl border border-gray-200 overflow-hidden relative shrink-0">
                      <img src={newProdPhoto} alt="Preview" className="w-full h-full object-cover" />
                      <button 
                        type="button"
                        onClick={() => setNewProdPhoto('')}
                        className="absolute inset-0 bg-neutral-950/40 text-white flex items-center justify-center hover:bg-neutral-950/60"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Barcode Upload */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Штрихкод (PDF файл) *</label>
                <div className="flex items-center gap-3">
                  <label className="flex flex-col items-center justify-center p-3.5 bg-gray-50 hover:bg-gray-100 text-gray-500 rounded-xl border border-gray-250 border-dashed cursor-pointer transition-all flex-1 text-center">
                    <Upload className="w-4.5 h-4.5 mb-1 text-gray-400" />
                    <span className="text-[10px] font-bold text-neutral-700">Выбрать PDF файл</span>
                    <input 
                      type="file" 
                      accept=".pdf,application/pdf"
                      required
                      onChange={(e) => handleFileChange(e, setNewProdBarcode, setNewProdBarcodeName)}
                      className="hidden" 
                    />
                  </label>

                  {newProdBarcode && (
                    <div className="bg-blue-50 border border-blue-200 text-blue-700 px-3 py-2 rounded-xl text-xs flex items-center gap-2 max-w-[50%] shrink-0">
                      <FileText className="w-4.5 h-4.5 shrink-0" />
                      <div className="truncate text-[10px] font-bold text-left">
                        <span className="block text-neutral-900 truncate">{newProdBarcodeName || 'barcode.pdf'}</span>
                        <span className="text-blue-500 font-extrabold">Загружен</span>
                      </div>
                      <button 
                        type="button" 
                        onClick={() => { setNewProdBarcode(''); setNewProdBarcodeName(''); }}
                        className="p-1 hover:bg-blue-100 rounded-full text-blue-800 ml-auto shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-2.5 border-t border-gray-100 pt-4 mt-5">
                <button 
                  type="button" 
                  onClick={() => {
                    setShowAddProdModal(false);
                    setNewProdTitle('');
                    setNewProdArticle('');
                    setNewProdPhoto('');
                    setNewProdBarcode('');
                    setNewProdBarcodeName('');
                  }}
                  className="flex-1 border border-gray-250 hover:bg-gray-50 text-neutral-700 font-semibold py-2 rounded-xl transition-all text-xs cursor-pointer text-center"
                >
                  Отмена
                </button>
                <button 
                  type="submit" 
                  className="flex-1 bg-neutral-950 hover:bg-neutral-850 text-white font-medium py-2 rounded-xl shadow-xs transition-all text-xs cursor-pointer"
                >
                  Создать товар
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL 3: CUSTOM CONFIRM DELETE --- */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/40 backdrop-blur-md animate-fade-in">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-sm shadow-2xl p-6 text-center animate-scale-in">
            <div className="inline-flex p-3.5 bg-rose-50 text-rose-600 rounded-2xl border border-rose-100 mb-4 animate-bounce">
              <AlertTriangle className="w-6 h-6" />
            </div>
            
            <h3 className="text-base font-bold text-neutral-950 mb-1.5">Вы действительно уверены?</h3>
            <p className="text-xs text-gray-500 px-2 leading-relaxed mb-6">
              Вы хотите безвозвратно удалить {deleteTarget.type === 'category' ? 'категорию' : 'товар'} <strong className="text-neutral-900">«{deleteTarget.name}»</strong>? 
              {deleteTarget.type === 'category' && ' Все находящиеся в ней товары будут стёрты навсегда.'}
            </p>

            <div className="flex gap-2.5">
              <button 
                type="button" 
                onClick={() => setDeleteTarget(null)}
                className="flex-1 border border-gray-250 hover:bg-gray-50 text-neutral-700 font-semibold py-2 rounded-xl transition-all text-xs cursor-pointer"
              >
                Отмена
              </button>
              <button 
                type="button" 
                onClick={() => {
                  if (deleteTarget.type === 'category') {
                    handleDeleteCategory(deleteTarget.id);
                  } else {
                    handleDeleteProduct(deleteTarget.id);
                  }
                  setDeleteTarget(null);
                }}
                className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-medium py-2 rounded-xl shadow-xs hover:shadow transition-all text-xs cursor-pointer"
              >
                Удалить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
