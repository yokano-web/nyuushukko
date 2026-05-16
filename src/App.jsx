import React, { useState, useEffect, useRef } from 'react';
import { 
  Package, Truck, Factory, ClipboardCheck, Plus, Minus, 
  CheckCircle2, AlertCircle, X, Settings, Trash2, 
  Calendar, Search, Edit2, BarChart2, ChevronDown, Printer, Upload, Utensils, RefreshCw, ListChecks
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, onSnapshot, deleteDoc } from 'firebase/firestore';

// ★ デザイン(Tailwind)の強制読み込みスクリプト
if (typeof window !== 'undefined' && !document.getElementById('tailwind-cdn-script')) {
  const script = document.createElement('script');
  script.id = 'tailwind-cdn-script';
  script.src = 'https://cdn.tailwindcss.com';
  document.head.appendChild(script);
}

// --- 1. Firebase 本番接続設定 ---
const firebaseConfig = {
  apiKey: "AIzaSyA9FdIptCSrl6ix7_ILqGE8GjIkTGUX-34", 
  authDomain: "cofk-ck-zaiko.firebaseapp.com",
  projectId: "cofk-ck-zaiko",
  storageBucket: "cofk-ck-zaiko.firebasestorage.app",
  messagingSenderId: "37145642258",
  appId: "1:37145642258:web:ef28a36a96c774f8571fcb"
};

let db = null;
let auth = null;

try {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch (error) {
  console.error("Firebase Initialization Error:", error);
}

const sysAppId = 'cofk-ck-zaiko-v1';

// --- 初期データ ---
const DEFAULT_INVENTORY = [
  { id: 'item-101', name: '特製カルビ', stock: 50, unit: 'パック', threshold: 10, category: '肉類', location: '7' },
  { id: 'item-102', name: '上タン塩', stock: 35, unit: 'パック', threshold: 10, category: '肉類', location: '7' },
  { id: 'item-103', name: '特製タレ', stock: 100, unit: '本', threshold: 20, category: 'タレ・ドレ', location: '棚A' },
  { id: 'item-104', name: '自家製キムチ', stock: 20, unit: 'kg', threshold: 5, category: 'キムチ類', location: '8' }
];

// --- 2. ユーティリティ ---
const formatDate = (dateObj) => {
  if (!(dateObj instanceof Date)) return '';
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
};

const formatTime = (timestamp) => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
};

const normalizeString = (s) => {
  if (!s || typeof s !== 'string') return '';
  let str = s.replace(/[Ａ-Ｚａ-ｚ０-９]/g, m => String.fromCharCode(m.charCodeAt(0) - 0xFEE0)).replace(/[\s　]/g, '').toLowerCase();
  return str.replace(/[\u3041-\u3096]/g, match => String.fromCharCode(match.charCodeAt(0) + 0x60));
};

const todayStr = formatDate(new Date());

const STORES = ['熊谷店', '深谷店', '川口店', '大宮店', '樹モール店', '鷲宮店', 'ヒョンチャンプルコギ', '高麗房'];
const UNIT_OPTIONS = ['パック', '本', 'kg', '個', 'セット', '玉', '束', '袋', 'ケース'];
const CATEGORIES = ['肉類', 'キムチ類', 'タレ・ドレ', 'その他'];

const playSuccessSound = () => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1000, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(2000, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    }
  } catch(e) { console.error("Sound Error:", e); }
};

// ★ リッチなアクションボタン コンポーネント
const ActionButton = ({ onClick, disabled, icon: Icon, text, className = "", variant = "primary" }) => {
  let bgClass = "";
  let iconColor = "";

  if (variant === "primary") {
    bgClass = "bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-red-500 via-red-800 to-slate-900 shadow-lg";
    iconColor = "text-red-200";
  } else if (variant === "secondary") {
    bgClass = "bg-gradient-to-br from-slate-700 to-slate-900 shadow-md";
    iconColor = "text-slate-300";
  } else if (variant === "indigo") {
    bgClass = "bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-400 via-indigo-700 to-slate-900 shadow-lg";
    iconColor = "text-indigo-200";
  } else if (variant === "danger") {
    bgClass = "bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-500 via-rose-700 to-rose-900 shadow-lg";
    iconColor = "text-rose-200";
  }

  return (
    <button 
      onClick={onClick} 
      disabled={disabled}
      className={`relative overflow-hidden ${bgClass} text-white rounded-2xl font-black active:scale-[0.98] transition-all group tracking-widest font-sans disabled:opacity-50 flex items-center justify-center ${className}`}
    >
      <span className="relative z-10 flex items-center justify-center gap-2 drop-shadow-md">
        {Icon && <Icon size={20} className={iconColor} />} 
        {text}
      </span>
    </button>
  );
};

const App = () => {
  const [bootState, setBootState] = useState('splash');
  const [view, setView] = useState('stock'); 
  const [inventory, setInventory] = useState([]);
  const [history, setHistory] = useState([]); 
  const [auditLogs, setAuditLogs] = useState([]);
  const [dailyOrders, setDailyOrders] = useState({}); 
  const [user, setUser] = useState(null);
  const [toast, setToast] = useState(null);

  const [currentOperator, setCurrentOperator] = useState('岡野');
  const [activeCategory, setActiveCategory] = useState('すべて');
  
  const [shipmentQueue, setShipmentQueue] = useState([]);
  const [shipmentSearchQuery, setShipmentSearchQuery] = useState(''); 
  const [shipmentCategory, setShipmentCategory] = useState('すべて'); 
  const [showShipmentModal, setShowShipmentModal] = useState(null);
  const [shipmentModalQty, setShipmentModalQty] = useState('');

  const [selectedProductionItem, setSelectedProductionItem] = useState(null);
  const [productionQty, setProductionQty] = useState('');
  const [productionSearchQuery, setProductionSearchQuery] = useState(''); 
  const [productionCategory, setProductionCategory] = useState('すべて'); 

  const [auditResults, setAuditResults] = useState([]);
  const [auditMode, setAuditMode] = useState('input');
  const [auditSelectedDate, setAuditSelectedDate] = useState(todayStr);
  const [auditLocationFilter, setAuditLocationFilter] = useState('すべて');
  
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [newProduct, setNewProduct] = useState({ name: '', unit: 'パック', stock: '', threshold: '10', category: '肉類', location: '' });
  const [editingId, setEditingId] = useState(null); 
  const [showHistoryModal, setShowHistoryModal] = useState(null);
  const [showInboundModal, setShowInboundModal] = useState(false);
  const [inboundSelectedDate, setInboundSelectedDate] = useState(todayStr);

  const [operators, setOperators] = useState(['岡野', '河', 'ズイ']);
  const [newOperatorName, setNewOperatorName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [cancelLogTarget, setCancelLogTarget] = useState(null);
  const [cancelPassword, setCancelPassword] = useState('');
  const [operatorToDelete, setOperatorToDelete] = useState(null);

  const [showOrderImportModal, setShowOrderImportModal] = useState(false);
  const [orderImportText, setOrderImportText] = useState('');

  const [manualShipmentTarget, setManualShipmentTarget] = useState(null);
  const [manualShipmentQty, setManualShipmentQty] = useState('');
  
  // ★ マスタ用の商品検索ステートを追加
  const [masterSearchQuery, setMasterSearchQuery] = useState('');

  // 棚卸画面を開いた瞬間に、リストが空なら自動で最新の在庫と庫番をセットする
  useEffect(() => {
    if (view === 'audit' && auditResults.length === 0 && inventory.length > 0) {
      setAuditResults(inventory.map(i => ({ ...i, actualStock: '', stock: i.stock, location: i.location })));
    }
  }, [view, inventory, auditResults.length]);

  // 起動時の初期化
  useEffect(() => {
    let unsubscribeFunctions = [];
    const setupAuthAndData = async () => {
      // 0.5秒の最低表示時間を確保
      const minSplashPromise = new Promise(resolve => setTimeout(resolve, 500));
      if (auth && db) {
        try {
          await signInAnonymously(auth);
          onAuthStateChanged(auth, (authUser) => {
            setUser(authUser);
            if (authUser) {
              unsubscribeFunctions.push(onSnapshot(collection(db, 'systemData', sysAppId, 'inventory'), (s) => {
                  if (!s.empty) setInventory(s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a,b) => (a.name || '').localeCompare(b.name || '')));
                  else DEFAULT_INVENTORY.forEach(item => saveToFirebase('inventory', item.id, item));
              }));
              unsubscribeFunctions.push(onSnapshot(collection(db, 'systemData', sysAppId, 'history'), (s) => setHistory(s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a,b) => b.timestamp - a.timestamp))));
              unsubscribeFunctions.push(onSnapshot(collection(db, 'systemData', sysAppId, 'auditLogs'), (s) => setAuditLogs(s.docs.map(d => d.data()).sort((a,b) => b.id - a.id))));
              unsubscribeFunctions.push(onSnapshot(doc(db, 'systemData', sysAppId, 'settings', 'master'), (docSnap) => { if (docSnap.exists() && docSnap.data().operators) setOperators(docSnap.data().operators); }));
              unsubscribeFunctions.push(onSnapshot(collection(db, 'systemData', sysAppId, 'dailyOrders'), (s) => { const map = {}; s.docs.forEach(d => { map[d.id] = d.data().items || {}; }); setDailyOrders(map); }));
            }
          });
        } catch (err) { console.error("Sync Error:", err); }
      }
      await minSplashPromise;
      setBootState('ready');
      setTimeout(() => { setBootState('done'); }, 1000); 
    };
    setupAuthAndData();
    return () => unsubscribeFunctions.forEach(f => f());
  }, []);

  const showMessage = (text, type = 'success', duration = 3000) => {
    setToast({ text: String(text), type });
    setTimeout(() => setToast(null), duration);
  };

  // ★ 追加：確実に画面の一番上にスクロールさせる関数
  const scrollToTop = () => {
    const mainEl = document.getElementById('main-content-scroll');
    if (mainEl) {
      mainEl.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const saveToFirebase = async (collectionName, id, data) => {
    if (!user || !db) return;
    try { await setDoc(doc(db, 'systemData', sysAppId, collectionName, id), data); } catch (e) { console.error("DB Error:", e); }
  };

  const cleanInputText = (text) => text.replace(/[^\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF0-9０-９A-Za-zＡ-Ｚａ-ｚ]/g, '');

  const handleCsvFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => { setOrderImportText(ev.target.result); showMessage(`CSV「${file.name}」をセットしました`); };
    reader.readAsText(file, 'Shift_JIS'); 
  };

  const handleImportOrders = async () => {
    if (!orderImportText) {
      showMessage("データが入力されていません", "error");
      return;
    }
    
    const lines = orderImportText.trim().split(/\r?\n/);
    if (lines.length < 2) return;
    
    const newItems = {};
    let targetDate = '';
    
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
      if (cols.length < 9) continue;
      
      if (!targetDate && cols[0]) {
        const parts = cols[0].split('/');
        if(parts.length === 3) targetDate = `${parts[0]}/${parts[1].padStart(2,'0')}/${parts[2].padStart(2,'0')}`;
      }
      
      const rawItemName = cols[4];
      const qty = Number(cols[5]) || 0;
      const rawStoreName = cols[8];
      
      if (!rawItemName || qty === 0 || !rawStoreName) continue;

      // 1. 商品名の表記ゆれを吸収（名寄せ）
      let item = inventory.find(inv => normalizeString(inv.name) === normalizeString(rawItemName));
      if (!item) {
        const sortedInventory = [...inventory].sort((a, b) => b.name.length - a.name.length);
        item = sortedInventory.find(inv => {
            const invNorm = normalizeString(inv.name);
            const rawNorm = normalizeString(rawItemName);
            return rawNorm.includes(invNorm) || invNorm.includes(rawNorm);
        });
      }

      if (item) {
        // 2. 店舗名の表記ゆれを吸収（名寄せ）
        let storeName = '';
        const normRawStore = normalizeString(rawStoreName);
        for (const s of STORES) {
          if (normRawStore.includes(normalizeString(s.replace('店',''))) || normalizeString(s).includes(normRawStore)) {
            storeName = s; break;
          }
        }
        if (!storeName && normRawStore.includes('ヒョンチャン')) storeName = 'ヒョンチャンプルコギ';
        if (!storeName && normRawStore.includes('樹モール')) storeName = '樹モール店';
        
        if (storeName) {
          const key = `${item.id}_${storeName}`;
          newItems[key] = (newItems[key] || 0) + qty;
        }
      }
    }
    
    if (targetDate) {
      const docId = `order-${targetDate.replace(/\//g, '-')}`;
      await saveToFirebase('dailyOrders', docId, { date: targetDate, items: newItems, timestamp: Date.now() });
      
      // ローカルの画面にも即座に反映させる
      setDailyOrders(prev => ({ ...prev, [docId]: newItems }));
      
      // ★ エラーアラートを出さず、成功メッセージのみを表示する
      showMessage(`${targetDate}の注文を取込みました`);

      setShowOrderImportModal(false);
      setSelectedDate(targetDate);
      setOrderImportText(''); // 読み込み完了後にテキストエリアをクリア
    } else {
      showMessage("CSVから日付を読み取れませんでした", "error");
    }
  };

  // --- 画面レンダリング用関数 ---

  const renderStockView = () => {
    const filteredInventory = activeCategory === 'すべて' 
      ? inventory 
      : inventory.filter(item => (item.category || 'その他') === activeCategory);

    const latestAuditDate = auditLogs.length > 0 ? auditLogs[0].date : null;
    let isAuditNeeded = false;
    if (latestAuditDate) {
      const parts = latestAuditDate.split('/');
      const lastDate = new Date(parts[0], parts[1] - 1, parts[2]);
      const todayDate = new Date(); todayDate.setHours(0,0,0,0);
      isAuditNeeded = Math.floor((todayDate - lastDate) / (1000*60*60*24)) >= 7;
    } else { isAuditNeeded = true; }

    return (
      <div className="p-3 animate-in fade-in pb-16 print:p-0 max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-4 border-b border-red-100 pb-2 flex-wrap gap-y-3">
          <div className="flex items-center gap-2">
            <div className="bg-gradient-to-br from-red-700 to-red-900 text-white p-1.5 rounded-lg shadow-md"><Package size={18} /></div>
            <h2 className="text-lg font-black tracking-wide text-slate-800 uppercase">現在庫確認表</h2>
          </div>
          <div className="flex items-center gap-2">
            {isAuditNeeded && (
              <div className="flex items-center gap-1.5 text-[10px] font-black text-rose-600 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl shadow-sm print:hidden">
                <AlertCircle size={14} />
                <span>棚卸から1週間経過しています。</span>
              </div>
            )}
            <button onClick={() => setShowInboundModal(true)} className="print:hidden flex items-center gap-1.5 text-xs font-black text-red-800 bg-red-50 border border-red-200 px-3 py-2 rounded-xl shadow-sm active:scale-95 transition-all">
              <ListChecks size={16} /> 入庫履歴
            </button>
            <button onClick={() => window.print()} className="print:hidden flex items-center gap-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 px-3 py-2 rounded-xl active:scale-95">
              <Printer size={16} />
            </button>
          </div>
        </div>

        <div className="flex gap-2 mb-4 overflow-x-auto hide-scrollbar print:hidden">
          {['すべて', ...CATEGORIES].map(cat => (
            <button key={cat} onClick={() => setActiveCategory(cat)} className={`px-4 py-2 rounded-full text-xs font-black whitespace-nowrap border transition-colors ${activeCategory === cat ? 'bg-red-800 text-white border-red-800 shadow-md' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'}`}>
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
          {filteredInventory.map(item => {
            const isLow = item.threshold !== undefined && Number(item.stock) <= Number(item.threshold);
            return (
              <div key={item.id} onClick={() => setShowHistoryModal(item)} className={`relative p-3 rounded-2xl border flex flex-col justify-between h-24 active:scale-95 transition-all cursor-pointer shadow-sm ${isLow ? 'bg-rose-50 border-rose-300' : 'bg-white border-slate-200/80 hover:border-red-200'}`}>
                {/* ★ アラート商品の緑ランプ点滅 */}
                {isLow && (
                  <div className="absolute top-2.5 right-2.5 flex h-2.5 w-2.5 flex-shrink-0 items-center justify-center">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-[0_0_4px_rgba(16,185,129,0.8)]"></span>
                  </div>
                )}
                <p className={`text-[11px] leading-tight line-clamp-2 font-black uppercase pr-3 ${isLow ? 'text-rose-900' : 'text-slate-700'}`}>{item.name}</p>
                <div className="text-right border-t pt-1">
                  <span className={`text-2xl font-black font-sans ${isLow ? 'text-rose-700' : 'text-slate-800'}`}>{item.stock || 0}</span>
                  <span className="text-[9px] ml-0.5 font-bold text-slate-400">{item.unit}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    );
  };

  const renderShipmentView = () => {
    const filtered = inventory.filter(item => {
      const matchSearch = normalizeString(item.name).includes(normalizeString(shipmentSearchQuery));
      const matchCategory = shipmentCategory === 'すべて' || (item.category || 'その他') === shipmentCategory;
      return matchSearch && matchCategory;
    });
    return (
      <div className="p-3 animate-in fade-in max-w-5xl mx-auto pb-16">
        <div className="flex items-center gap-2 mb-4 text-red-800 border-b border-red-100 pb-2 font-black uppercase"><Utensils size={20} /><h2>投入処理</h2></div>
        <div className="mb-4 flex flex-col px-1 text-left font-serif">
          <label className="text-[9px] text-slate-400 uppercase tracking-widest mb-1.5 font-bold">担当者</label>
          <div className="flex flex-wrap gap-2">
            {operators.map(name => (
              <button key={name} onClick={() => setCurrentOperator(name)} className={`px-4 py-2 rounded-xl border text-xs transition-all font-black ${currentOperator === name ? 'bg-red-800 text-white border-red-900 shadow-md scale-105' : 'bg-white text-slate-500 border-slate-200'}`}>{name}</button>
            ))}
          </div>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-slate-100 mb-5 relative shadow-sm">
          <div className="flex flex-col md:flex-row gap-3 mb-4 items-start md:items-center">
            <div className="flex gap-2 overflow-x-auto hide-scrollbar flex-1 w-full">
              {['すべて', ...CATEGORIES].map(cat => (
                <button key={cat} onClick={() => setShipmentCategory(cat)} className={`px-4 py-2 rounded-full text-[10px] font-black whitespace-nowrap border ${shipmentCategory === cat ? 'bg-red-800 text-white border-red-800 shadow-sm' : 'bg-white text-slate-500 border-slate-200'}`}>{cat}</button>
              ))}
            </div>
            <div className="relative w-full md:w-64">
               <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
               <input type="text" placeholder="商品検索..." value={shipmentSearchQuery} onChange={e => setShipmentSearchQuery(cleanInputText(e.target.value))} className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black text-sm outline-none focus:border-red-600 focus:bg-white transition-all font-serif" />
            </div>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2 max-h-[30vh] overflow-y-auto hide-scrollbar">
            {filtered.map(item => (
              <button key={item.id} onClick={() => { setShowShipmentModal(item); setShipmentModalQty(''); }} className="bg-red-800 text-white rounded-xl h-[4.5rem] flex items-center justify-center p-2 active:scale-95 transition-all text-center border-b-4 border-red-950">
                <p className="text-[10px] sm:text-[11px] font-black leading-tight uppercase line-clamp-2">{item.name}</p>
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          {shipmentQueue.map((item, idx) => (
            <div key={idx} className="bg-white p-4 rounded-2xl flex justify-between items-center shadow-sm border border-slate-200 animate-in slide-in-from-left-2">
              <p className="text-sm font-black uppercase truncate pr-2 flex-1">{item.name}</p>
              <div className="flex items-center gap-1.5">
                <input type="number" step="0.01" value={item.qty} onChange={(e) => { const n = [...shipmentQueue]; n[idx].qty = e.target.value; setShipmentQueue(n); }} className="w-20 text-right p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black text-red-800 outline-none focus:bg-white" />
                <button onClick={() => setShipmentQueue(q => q.filter((_, i) => i !== idx))} className="p-2.5 text-rose-400 active:bg-rose-50 rounded-xl"><Trash2 size={18}/></button>
              </div>
            </div>
          ))}
        </div>
        {shipmentQueue.length > 0 && (
          <div className="flex gap-3 mt-6">
            <button onClick={() => setShipmentQueue([])} className="flex-1 py-4 bg-slate-100 text-slate-500 rounded-2xl font-black text-sm active:bg-slate-200">全削除</button>
            <ActionButton icon={CheckCircle2} text="投入を確定" className="flex-[2.5] py-4 text-xl" onClick={async () => {
              for (const q of shipmentQueue) {
                const item = inventory.find(i => i.id === q.id);
                if (item && Number(q.qty) > 0) {
                  const newStock = Math.max(0, Math.round((Number(item.stock) - Number(q.qty)) * 100) / 100);
                  await saveToFirebase('inventory', item.id, { ...item, stock: newStock });
                  await saveToFirebase('history', `h-${Date.now() + Math.random()}`, { itemId: q.id, type: '投入', qty: Number(q.qty), operator: currentOperator, date: todayStr, timestamp: Date.now() });
                }
              }
              setShipmentQueue([]); playSuccessSound(); showMessage("投入しました");
            }} />
          </div>
        )}
      </div>
    );
  };

  const renderProductionView = () => {
    const filtered = inventory.filter(item => {
      const matchSearch = normalizeString(item.name).includes(normalizeString(productionSearchQuery));
      const matchCategory = productionCategory === 'すべて' || (item.category || 'その他') === productionCategory;
      return matchSearch && matchCategory;
    });
    return (
      <div className="p-3 animate-in fade-in max-w-5xl mx-auto pb-16">
        <div className="flex items-center gap-2 mb-4 text-red-800 border-b border-red-100 pb-2 font-black uppercase"><Factory size={20} /><h2>製造・入庫</h2></div>
        <div className="mb-4 flex flex-col px-1 text-left font-serif">
          <label className="text-[9px] text-slate-400 uppercase tracking-widest mb-1.5 font-bold">担当者</label>
          <div className="flex flex-wrap gap-2">
            {operators.map(name => (
              <button key={name} onClick={() => setCurrentOperator(name)} className={`px-4 py-2 rounded-xl border text-xs transition-all font-black ${currentOperator === name ? 'bg-red-800 text-white border-red-900 shadow-md scale-105' : 'bg-white text-slate-500 border-slate-200'}`}>{name}</button>
            ))}
          </div>
        </div>
        {!selectedProductionItem ? (
          <div className="bg-white p-5 rounded-3xl border border-slate-100 mb-5 relative shadow-sm">
            <div className="flex flex-col md:flex-row gap-3 mb-4 items-start md:items-center">
              <div className="flex gap-2 overflow-x-auto hide-scrollbar flex-1 w-full">
                {['すべて', ...CATEGORIES].map(cat => (
                  <button key={cat} onClick={() => setProductionCategory(cat)} className={`px-4 py-2 rounded-full text-[10px] font-black whitespace-nowrap border transition-all ${productionCategory === cat ? 'bg-red-800 text-white border-red-800 shadow-md' : 'bg-white text-slate-500 border-slate-200'}`}>{cat}</button>
                ))}
              </div>
              <div className="relative w-full md:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input type="text" placeholder="商品名で検索..." value={productionSearchQuery} onChange={e => setProductionSearchQuery(cleanInputText(e.target.value))} className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black text-sm outline-none focus:border-red-600 focus:bg-white transition-all font-serif" />
              </div>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2">
              {filtered.map(item => (
                <button key={item.id} onClick={() => { setSelectedProductionItem(item); setProductionQty(''); }} className="bg-slate-800 text-white rounded-xl h-[4.5rem] flex flex-col items-center justify-center p-2 active:scale-95 transition-all text-center border-b-4 border-slate-950">
                  <p className="text-[10px] font-black leading-tight uppercase line-clamp-2">{item.name}</p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-white border rounded-[3rem] p-8 shadow-2xl text-center max-w-sm mx-auto animate-in zoom-in-95 mt-4 font-serif">
            <div className="flex justify-between items-start mb-8 border-b pb-4">
              <h3 className="text-2xl font-black text-slate-800 underline decoration-red-800 decoration-4 uppercase">{selectedProductionItem.name}</h3>
              <button onClick={() => setSelectedProductionItem(null)} className="p-2.5 bg-slate-50 rounded-full text-slate-400"><X size={20} /></button>
            </div>
            <div className="flex items-center justify-center gap-6 mb-8">
              <button onClick={() => setProductionQty(q => Math.max(0, (Number(q)||0)-1))} className="w-14 h-14 bg-slate-50 border rounded-full font-black text-2xl active:scale-90 shadow-sm">-</button>
              <input type="number" step="0.01" value={productionQty} placeholder="0" onChange={e => setProductionQty(e.target.value)} className="w-28 text-center text-6xl font-black bg-transparent outline-none text-red-800 font-sans tracking-tighter" />
              <button onClick={() => setProductionQty(q => (Number(q)||0)+1)} className="w-14 h-14 bg-slate-50 border rounded-full font-black text-2xl active:scale-90 shadow-sm">+</button>
            </div>
            <ActionButton icon={Factory} text="入庫を確定" className="w-full py-5 text-xl shadow-red-200" onClick={async () => {
              const q = Number(productionQty);
              if(!q || q <= 0) return showMessage("数量を入力してください","error");
              const item = inventory.find(i => i.id === selectedProductionItem.id);
              const newStock = Math.round(((Number(item.stock) || 0) + q) * 100) / 100;
              await saveToFirebase('inventory', item.id, { ...item, stock: newStock });
              await saveToFirebase('history', `h-${Date.now()}`, { itemId: item.id, type: '入庫', qty: q, operator: currentOperator, date: todayStr, timestamp: Date.now() });
              playSuccessSound(); showMessage("入庫しました"); setSelectedProductionItem(null);
            }} />
          </div>
        )}
      </div>
    );
  };

  const renderPerformanceView = () => {
    const totals = {};
    history.forEach(log => {
      if (log.date === selectedDate) {
        if (log.type === '出荷' || log.type === '投入') {
          const key = `${log.itemId}_${log.store || '投入'}`;
          totals[key] = Math.round(((totals[key] || 0) + Number(log.qty)) * 100) / 100;
        } else if (log.type === '出荷取消' || log.type === '投入取消') {
          const key = `${log.itemId}_${log.store || '投入'}`;
          totals[key] = Math.round(((totals[key] || 0) - Number(log.qty)) * 100) / 100;
        }
      }
    });
    const currentOrders = dailyOrders[`order-${selectedDate.replace(/\//g, '-')}`] || {};

    return (
      <div className="p-3 animate-in fade-in max-w-5xl mx-auto pb-16 min-w-max">
        <div className="flex justify-between items-center mb-4 border-b border-red-100 pb-2">
          <div className="flex items-center gap-2 text-red-800 font-black uppercase"><BarChart2 size={20} /><h2>実績・注文表</h2></div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowOrderImportModal(true)} className="print:hidden flex items-center gap-1 text-[10px] sm:text-xs font-black text-red-800 bg-red-50 border border-red-100 px-3 py-2 rounded-xl active:scale-95"><Upload size={14} /> 注文取込</button>
            <button onClick={() => window.print()} className="print:hidden flex items-center gap-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 px-3 py-2 rounded-xl active:scale-95"><Printer size={16} /></button>
          </div>
        </div>
        <div className="mb-4">
          <input type="date" value={selectedDate.replace(/\//g, '-')} onChange={e => setSelectedDate(e.target.value.replace(/-/g, '/'))} className="p-3 border-2 border-slate-100 rounded-xl font-black text-slate-800 outline-none focus:border-red-500 font-serif" />
        </div>
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm relative overflow-y-auto overflow-x-auto max-h-[65vh] hide-scrollbar">
          <table className="w-full text-left border-collapse font-serif text-xs min-w-[500px]">
            <thead className="sticky top-0 z-30 shadow-sm">
              <tr className="font-black uppercase text-slate-500 bg-slate-100 border-b-2 border-slate-200">
                <th className="p-3 pl-4 border-r border-slate-200 bg-slate-100 sticky left-0 z-40 shadow-[1px_0_0_#e2e8f0]">商品名</th>
                {STORES.map(s => <th key={s} className="p-3 text-center bg-slate-100">{s.replace('店','')}</th>)}
                <th className="p-3 text-center bg-slate-100 border-l border-slate-200">合計</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-black">
              {inventory.map(item => {
                let rowShipTotal = 0;
                let rowOrderTotal = 0;
                return (
                <tr key={item.id} className="hover:bg-slate-50 uppercase">
                  <td className="p-3 pl-4 border-r border-slate-100 text-slate-800 bg-slate-50/90 sticky left-0 z-20 shadow-[1px_0_0_#f1f5f9]">{item.name}</td>
                  {STORES.map(store => {
                    const ship = totals[`${item.id}_${store}`] || 0;
                    const order = currentOrders[`${item.id}_${store}`] || 0;
                    rowShipTotal += ship;
                    rowOrderTotal += order;
                    let color = 'text-slate-300';
                    let content = '-';
                    if (ship > 0 || order > 0) {
                      content = ship === order ? `${ship}` : `${ship} / ${order}`;
                      color = ship === order ? 'text-emerald-600' : 'text-amber-600';
                      if (order > 0 && ship === 0) color = 'text-rose-600';
                    }
                    return (
                      <td 
                        key={store} 
                        onClick={() => { setManualShipmentTarget({ id: item.id, name: item.name, store: store, unit: item.unit }); setManualShipmentQty(''); }}
                        className={`p-3 text-center ${color} cursor-pointer hover:bg-red-50/50 transition-colors active:scale-90`}
                      >
                        {content}
                      </td>
                    );
                  })}
                  {(() => {
                    let color = 'text-slate-300';
                    let content = '-';
                    if (rowShipTotal > 0 || rowOrderTotal > 0) {
                      content = rowShipTotal === rowOrderTotal ? `${rowShipTotal}` : `${rowShipTotal} / ${rowOrderTotal}`;
                      color = rowShipTotal === rowOrderTotal ? 'text-emerald-600' : 'text-amber-600';
                      if (rowOrderTotal > 0 && rowShipTotal === 0) color = 'text-rose-600';
                    }
                    return (
                      <td className={`p-3 text-center border-l border-slate-100 bg-slate-50/50 ${color}`}>{content}</td>
                    );
                  })()}
                </tr>
              )})}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderAuditView = () => {
    const locations = ['すべて', ...Array.from(new Set(inventory.map(i => i.location || '未設定'))).sort()];
    // ★ 庫番フィルターを適用した商品のリスト
    const filteredResults = auditResults.filter(item => auditLocationFilter === 'すべて' || (item.location || '未設定') === auditLocationFilter);
    const targetResults = auditResults.filter(r => r.actualStock !== '');

    return (
      <div className="max-w-md mx-auto p-3 text-left animate-in fade-in pb-16">
        <div className="flex items-center gap-2 mb-4 text-red-800 border-b border-red-100 pb-2 font-black uppercase"><ClipboardCheck size={20} /><h2>棚卸報告</h2></div>
        
        {/* ★ 担当者 & 庫番プルダウン (横並び) */}
        <div className="mb-5 flex gap-3 px-1 font-serif">
          <div className="flex-1 text-left">
            <label className="text-[9px] text-slate-400 uppercase tracking-widest mb-1.5 pl-1 block font-bold">担当者</label>
            <div className="relative group">
              <select value={currentOperator} onChange={(e) => setCurrentOperator(e.target.value)} className="w-full pl-4 pr-12 py-3 bg-gradient-to-b from-white to-slate-50 border-2 border-slate-100 rounded-xl font-black text-sm text-slate-700 outline-none focus:border-red-500 appearance-none shadow-sm">
                {operators.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
              <div className="absolute inset-y-0 right-1.5 flex items-center pointer-events-none">
                <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400"><ChevronDown size={16} strokeWidth={2.5} /></div>
              </div>
            </div>
          </div>
          <div className="flex-1 text-left">
            <label className="text-[9px] text-slate-400 uppercase tracking-widest mb-1.5 pl-1 block font-bold">庫番</label>
            <div className="relative group">
              <select value={auditLocationFilter} onChange={(e) => setAuditLocationFilter(e.target.value)} disabled={auditMode !== 'input'} className="w-full pl-4 pr-12 py-3 bg-gradient-to-b from-white to-slate-50 border-2 border-slate-100 rounded-xl font-black text-sm text-slate-700 outline-none appearance-none shadow-sm disabled:opacity-50">
                {locations.map(loc => <option key={loc} value={loc}>{loc === 'すべて' ? 'すべて表示' : (loc === '未設定' ? '未設定' : `${loc}番`)}</option>)}
              </select>
              <div className="absolute inset-y-0 right-1.5 flex items-center pointer-events-none">
                <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400"><ChevronDown size={16} strokeWidth={2.5} /></div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex bg-slate-100 p-1.5 rounded-2xl mb-5 shadow-inner">
          {/* ★ ここの `setAuditResults` に `location: i.location` を追加済み */}
          <button onClick={() => { setAuditMode('input'); if(auditResults.length===0) setAuditResults(inventory.map(i=>({...i, actualStock: '', stock: i.stock, location: i.location}))); }} className={`flex-1 py-2.5 rounded-xl font-black text-xs transition-all ${auditMode === 'input' || auditMode==='confirm' ? 'bg-white text-red-800 shadow-sm' : 'text-slate-400'}`}>棚卸を入力</button>
          <button onClick={() => setAuditMode('history')} className={`flex-1 py-2.5 rounded-xl font-black text-xs transition-all ${auditMode === 'history' ? 'bg-white text-red-800 shadow-sm' : 'text-slate-400'}`}>履歴確認</button>
        </div>

        {auditMode === 'input' && (
          <div className="space-y-3">
            {filteredResults.map((item) => {
              const idx = auditResults.findIndex(r => r.id === item.id);
              return (
              <div key={item.id} className="bg-white p-4 rounded-2xl flex justify-between items-center shadow-sm border border-slate-200 focus-within:border-red-600 transition-all font-serif">
                <div className="flex-1 pr-2 leading-tight">
                  <p className="text-sm sm:text-base font-black uppercase text-slate-800">{item.name}</p>
                  <p className="text-[9px] font-bold text-slate-400 mt-1 uppercase tracking-widest font-sans">庫番: {item.location && item.location !== '未設定' ? `${item.location}番` : '未設定'}</p>
                </div>
                <div className="flex items-center gap-2">
                  <input type="number" step="0.01" value={auditResults[idx]?.actualStock || ''} onChange={e => { const r = [...auditResults]; r[idx].actualStock = e.target.value; setAuditResults(r); }} placeholder="未" className="w-20 p-2.5 text-center font-black text-xl text-red-800 bg-slate-50 border-2 border-slate-200 rounded-xl outline-none focus:bg-white focus:border-red-600" />
                  <span className="text-[10px] font-bold text-slate-400 w-6 uppercase font-sans">{item.unit}</span>
                </div>
              </div>
            )})}
            <ActionButton onClick={() => { if (!auditResults.some(r => r.actualStock !== '')) return showMessage("入力を開始してください", "error"); setAuditMode('confirm'); }} icon={ClipboardCheck} text="入力した商品だけを報告" className="w-full mt-5 py-4 text-lg" />
          </div>
        )}
        
        {auditMode === 'confirm' && (
          <div className="space-y-3 animate-in slide-in-from-right-8 pb-6 font-serif text-left">
             <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl mb-4 text-left"><p className="text-[10px] font-bold text-amber-800 leading-relaxed">実数を確認してください。未入力品は更新されません。</p></div>
             <div className="space-y-1 max-h-[40vh] overflow-y-auto hide-scrollbar">
               {targetResults.map(res => {
                 const diff = Math.round((Number(res.actualStock) - Number(res.stock)) * 100) / 100;
                 return (
                   <div key={res.id} className="flex justify-between items-center py-2.5 border-b border-slate-100 bg-white/60 px-2 rounded-lg font-black uppercase text-xs">
                     <span className="flex-1 truncate">{res.name}</span>
                     <span className="text-slate-400 font-sans mx-2">{res.stock} → {res.actualStock}</span>
                     <span className={`w-12 text-right ${diff>0?'text-emerald-600':diff<0?'text-rose-600':'text-slate-300'}`}>{diff > 0 ? `+${diff}` : diff}</span>
                   </div>
                 );
               })}
             </div>
             <div className="flex flex-col gap-2.5 mt-6">
                <ActionButton icon={RefreshCw} text="在庫を同期して報告" className="w-full py-4 text-base" onClick={async () => {
                  const now = new Date(); const logId = Date.now().toString();
                  for (const r of targetResults) {
                    const item = inventory.find(i => i.id === r.id);
                    if (item) await saveToFirebase('inventory', item.id, { ...item, stock: Number(r.actualStock) });
                  }
                  await saveToFirebase('auditLogs', logId, { id: logId, date: formatDate(now), time: formatTime(now.getTime()), results: targetResults.map(r=>({...r, diff: Math.round((Number(r.actualStock)-Number(r.stock))*100)/100})), operator: currentOperator, isStockUpdated: true });
                  showMessage("同期しました"); setAuditResults([]); setAuditMode('history');
                }} />
                <ActionButton variant="secondary" icon={CheckCircle2} text="報告のみ保存" className="w-full py-3.5 text-sm" onClick={async () => {
                   const now = new Date(); const logId = Date.now().toString();
                   await saveToFirebase('auditLogs', logId, { id: logId, date: formatDate(now), time: formatTime(now.getTime()), results: targetResults.map(r=>({...r, diff: Math.round((Number(r.actualStock)-Number(r.stock))*100)/100})), operator: currentOperator, isStockUpdated: false });
                   showMessage("保存しました"); setAuditResults([]); setAuditMode('history');
                }} />
                <button onClick={()=>setAuditMode('input')} className="w-full py-3 text-slate-400 font-bold uppercase text-xs">戻る</button>
             </div>
          </div>
        )}

        {auditMode === 'history' && (
          <div className="space-y-3 animate-in fade-in pb-8 font-serif text-left font-black uppercase">
            <input type="date" value={auditSelectedDate.replace(/\//g, '-')} onChange={e => setAuditSelectedDate(e.target.value.replace(/-/g, '/'))} className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl font-black text-slate-700 outline-none mb-4" />
            {auditLogs.filter(log => log.date === auditSelectedDate).map(log => (
              <div key={log.id} className="bg-white border rounded-2xl overflow-hidden shadow-sm mb-4 p-3 text-[10px] font-black uppercase text-left leading-tight">
                <div className="flex justify-between items-center border-b pb-2 mb-2">
                  <div className="flex flex-col text-left">
                    <span className="text-slate-800 text-sm">{log.date} {log.time}</span>
                    {!log.isStockUpdated && <span className="text-rose-500 text-[8px] font-black italic">REPORT ONLY</span>}
                  </div>
                  <span className="bg-slate-50 px-2 py-1 rounded text-slate-500 border border-slate-100">担当者: {log.operator}</span>
                </div>
                {log.results.map(res => (
                  <div key={res.id} className="flex justify-between py-1.5 border-b border-slate-50 last:border-0 text-left">
                    <span className="flex-1 truncate">{res.name}</span>
                    <span className="font-sans text-slate-400">{res.stock}→{res.actualStock} ({res.diff>0?'+'+res.diff:res.diff})</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderMasterView = () => {
    // ★ マスタ用の商品検索フィルタリング
    const filteredMasterInventory = inventory.filter(item => 
      normalizeString(item.name).includes(normalizeString(masterSearchQuery))
    );

    return (
      <div className="max-w-md mx-auto p-3 text-left uppercase animate-in fade-in pb-16 font-serif font-black uppercase">
        <div className="flex items-center gap-2 mb-4 text-red-800 border-b border-red-100 pb-2 font-black uppercase"><Settings size={20} /><h2>マスタ管理</h2></div>
        
        <div className={`bg-gradient-to-br from-white to-slate-50 border p-5 rounded-3xl shadow-sm mb-6 transition-all ${editingId ? 'border-indigo-400 ring-4 ring-indigo-50' : 'border-slate-200/80'} relative overflow-hidden text-left`}>
          <div className="space-y-4 relative z-10 font-black uppercase">
            <input type="text" placeholder="商品名を入力" value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} className="w-full p-4 bg-white border-2 border-slate-100 rounded-2xl text-lg font-black outline-none focus:border-red-600 transition-all uppercase shadow-inner" />
            <div className="flex gap-2 text-left font-black uppercase">
              <div className="w-1/3 relative group">
                <select value={newProduct.category} onChange={e => setNewProduct({...newProduct, category: e.target.value})} className="w-full py-4 pl-3 pr-10 bg-white border-2 border-slate-100 rounded-2xl text-sm font-black appearance-none focus:border-red-500 shadow-inner">
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <div className="absolute inset-y-0 right-1.5 flex items-center pointer-events-none"><ChevronDown size={14} strokeWidth={2.5} className="text-slate-300" /></div>
              </div>
              <div className="w-1/3 relative group">
                <select value={newProduct.unit} onChange={e => setNewProduct({...newProduct, unit: e.target.value})} className="w-full py-4 pl-3 pr-10 bg-white border-2 border-slate-100 rounded-2xl text-sm font-black appearance-none focus:border-red-500 shadow-inner">
                  {UNIT_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
                <div className="absolute inset-y-0 right-1.5 flex items-center pointer-events-none"><ChevronDown size={14} strokeWidth={2.5} className="text-slate-300" /></div>
              </div>
              <input type="text" placeholder="庫番" value={newProduct.location || ''} onChange={e => setNewProduct({...newProduct, location: e.target.value})} className="w-1/3 p-4 bg-white border-2 border-slate-100 rounded-2xl text-sm font-black outline-none text-center shadow-inner" />
            </div>
            <div className="flex gap-2 items-end">
              {!editingId && <input type="number" step="0.01" placeholder="初期在庫" value={newProduct.stock} onChange={e => setNewProduct({...newProduct, stock: e.target.value})} className="w-1/3 p-4 bg-white border-2 border-slate-100 rounded-2xl font-black text-right text-lg shadow-inner" />}
              <div className="w-1/3 relative"><label className="absolute -top-2 left-2 bg-white px-1.5 text-[8px] font-black text-rose-500 border-2 border-rose-100 rounded-full shadow-sm">アラート</label><input type="number" step="0.01" value={newProduct.threshold} onChange={e => setNewProduct({...newProduct, threshold: e.target.value})} className="w-full p-4 bg-rose-50/20 border-2 border-rose-200 rounded-2xl font-black text-center text-rose-700 outline-none shadow-inner" /></div>
              <ActionButton variant={editingId ? "indigo" : "primary"} text={editingId ? '更新' : '登録'} className="flex-1 py-4 h-[64px] text-lg font-black uppercase" onClick={async () => {
                if(!newProduct.name) return showMessage("商品名を入力してください", "error");
                const id = editingId || `item-${Date.now()}`;
                await saveToFirebase('inventory', id, { id, ...newProduct, stock: Number(newProduct.stock) || 0, threshold: Number(newProduct.threshold) || 0 });
                showMessage("登録しました"); setEditingId(null); setNewProduct({name:'', unit:'パック', stock:'', threshold: '10', category: '肉類', location: ''});
              }} />
            </div>
          </div>
        </div>

        {/* ★ マスタ検索バー */}
        <div className="mb-6 relative">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-300">
            <Search size={18} />
          </div>
          <input 
            type="text" 
            placeholder="マスタから商品を検索..." 
            value={masterSearchQuery} 
            onChange={e => setMasterSearchQuery(cleanInputText(e.target.value))} 
            className="w-full pl-12 pr-4 py-4 bg-white border-2 border-slate-100 rounded-full font-black text-sm text-slate-800 outline-none shadow-sm focus:border-red-800 font-serif" 
          />
        </div>

        <div className="space-y-3 font-serif font-black uppercase text-left leading-tight">
          {filteredMasterInventory.map(item => (
            <div key={item.id} className="bg-white p-5 border-2 border-slate-50 rounded-3xl flex justify-between items-center shadow-sm text-left group hover:border-red-200 transition-all">
              <div className="flex-1 pr-4 text-left leading-tight">
                <p className="text-lg text-slate-800 mb-1 font-black uppercase text-left">{item.name}</p>
                <div className="flex gap-4 text-[10px] text-slate-400 font-sans tracking-widest leading-none text-left">
                  <span className="text-red-800 bg-red-50/50 px-2 py-0.5 rounded">庫番: {item.location || '-'}</span>
                  <span>{item.category}</span>
                  <span className="text-slate-800">在庫: {item.stock}</span>
                </div>
              </div>
              <div className="flex gap-2 flex-col sm:flex-row">
                <button onClick={() => { 
                  setEditingId(item.id); 
                  setNewProduct({...item}); 
                  scrollToTop(); // ★ 編集ボタンタップ時に一番上までスクロール
                }} className="p-3 text-slate-300 border-2 border-slate-50 rounded-full hover:bg-indigo-50 hover:text-indigo-600 transition-colors shadow-sm active:scale-90"><Edit2 size={16}/></button>
                <button onClick={async () => { setDeleteTarget(item); setDeletePassword(''); }} className="p-3 text-slate-200 border-2 border-slate-50 rounded-full hover:bg-rose-50 hover:text-rose-600 transition-colors shadow-sm active:scale-90"><Trash2 size={16}/></button>
              </div>
            </div>
          ))}
          {filteredMasterInventory.length === 0 && (
            <div className="py-10 text-center opacity-30 font-black uppercase text-xs flex flex-col items-center gap-3">
              <Search size={32} />
              <p>商品が見つかりません</p>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderInboundModal = () => {
    if (!showInboundModal) return null;
    const inboundLogs = history.filter(h => h.date === inboundSelectedDate && h.type === '入庫');
    return (
      <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-md print:hidden">
        <div className="bg-white w-full max-w-lg rounded-[2rem] p-6 shadow-2xl flex flex-col max-h-[90vh] animate-in zoom-in-95 font-serif font-black uppercase text-left">
          
          <div className="flex justify-between items-start mb-4 border-b pb-3 text-left">
            <div className="flex flex-col">
              <div className="flex items-center gap-2 flex-wrap mb-1.5">
                <h3 className="text-lg font-black text-slate-800 flex items-center gap-1.5"><ListChecks size={20} className="text-red-800"/> 日別入庫一覧</h3>
                
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg shadow-inner relative font-sans">
                  <Calendar size={14} className="text-red-800" />
                  <input type="date" value={inboundSelectedDate.replace(/\//g, '-')} onChange={(e) => setInboundSelectedDate(e.target.value.replace(/-/g, '/'))} className="bg-transparent font-bold text-slate-700 outline-none text-[11px] appearance-none" />
                </div>
              </div>
              <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest font-sans">製造・入庫実績</p>
            </div>
            <button onClick={() => setShowInboundModal(false)} className="p-2 bg-slate-50 rounded-full text-slate-400 active:bg-slate-200 transition-colors flex-shrink-0 mt-0.5"><X size={18} /></button>
          </div>

          <div className="flex-1 overflow-y-auto pb-2 hide-scrollbar">
            {inboundLogs.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {inboundLogs.map((log, idx) => {
                  const item = inventory.find(i => i.id === log.itemId);
                  return (
                    <div key={idx} className="p-2.5 bg-gradient-to-br from-white to-red-50/30 border border-red-200 rounded-xl flex flex-col justify-between shadow-sm text-left relative overflow-hidden">
                      <div className="text-left leading-tight relative z-10 w-full">
                        <p className="text-[11px] sm:text-xs font-black text-slate-800 leading-tight mb-1.5 uppercase truncate text-left">{item?.name || '不明'}</p>
                        <div className="flex items-center gap-1 text-slate-500 font-sans font-bold text-[10px] uppercase text-left">
                          <span className="text-red-700 bg-red-50 px-1 py-0.5 rounded border border-red-100 leading-none">{formatTime(log.timestamp)}</span>
                          <span className="leading-none truncate">担: {log.operator}</span>
                        </div>
                      </div>
                      <div className="text-right relative z-10 w-full flex items-end justify-end mt-1">
                        <span className="text-xl sm:text-2xl font-black text-slate-900 font-sans drop-shadow-sm tracking-tighter leading-none">+{log.qty}</span>
                        <span className="text-[8px] font-bold text-slate-400 ml-0.5 uppercase leading-none pb-0.5">{item?.unit}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : <div className="py-20 text-center opacity-30 font-black uppercase text-xs flex flex-col items-center gap-3"><AlertCircle size={32} /><p>実績なし</p></div>}
          </div>
          <ActionButton variant="secondary" onClick={() => setShowInboundModal(false)} icon={X} text="閉じる" className="w-full mt-4 py-3 text-sm" />
        </div>
      </div>
    );
  };

  return (
    <div className="h-dvh flex flex-col bg-slate-50 overflow-hidden font-serif print:h-auto print:bg-white" style={{ touchAction: 'pan-x pan-y' }}>
      
      {/* 1. リッチなスプラッシュ画面 */}
      {bootState !== 'done' && (
      <div 
        className="print:hidden"
        style={{
          position: 'fixed', top: 0, right: 0, bottom: 0, left: 0,
          background: 'linear-gradient(to bottom, #991b1b, #450a0a)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          zIndex: 1000, color: 'white',
          transition: 'opacity 1s ease-in-out',
          opacity: (bootState === 'ready') ? 0 : 1,
          pointerEvents: 'none'
        }}
      >
        <style>{`@keyframes customPing { 75%, 100% { transform: scale(2); opacity: 0; } }`}</style>
        <div style={{ position: 'relative', width: '6.5rem', height: '6.5rem', marginBottom: '2.5rem' }}>
          <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'white', borderRadius: '2.2rem', opacity: 0.2, animation: 'customPing 1.2s cubic-bezier(0, 0, 0.2, 1) infinite' }}></div>
          <div style={{ position: 'relative', width: '100%', height: '100%', backgroundColor: 'white', borderRadius: '2.2rem', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 20px 50px rgba(0,0,0,0.3)' }}>
            <span style={{ color: '#991b1b', fontSize: '3.5rem', fontWeight: '900', fontStyle: 'italic', filter: 'drop-shadow(0 4px 3px rgba(0,0,0,0.1))' }}>S</span>
          </div>
        </div>
        <h1 className="font-serif" style={{ fontSize: '2rem', fontWeight: '900', letterSpacing: '0.15em', marginBottom: '0.75rem', textShadow: '0 10px 20px rgba(0,0,0,0.2)', color: '#ffffff', fontFamily: '"Noto Serif JP", "Hiragino Mincho ProN", "Yu Mincho", serif' }}>（株）コーフク</h1>
        <p style={{ fontSize: '0.75rem', fontWeight: 'bold', letterSpacing: '0.6em', opacity: 0.8, textTransform: 'uppercase', color: '#ffffff' }}>在庫管理システム</p>
      </div>
      )}

      {/* 2. メインアプリ */}
      <div className={`flex flex-col h-full transition-opacity duration-1000 ${bootState === 'ready' || bootState === 'done' ? 'opacity-100' : 'opacity-0'}`}>
        <header className="flex-none bg-red-900 text-white shadow-lg z-40 border-b border-red-950 py-3 relative print:hidden">
          <div className="max-w-5xl mx-auto px-4 flex justify-between items-center relative z-10 text-left">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 bg-white rounded-xl flex items-center justify-center shadow-md"><span className="text-red-800 text-2xl font-black italic">S</span></div>
              <div className="flex flex-col text-left leading-none">
                <h1 className="text-[15px] font-black tracking-widest mb-1.5 uppercase leading-none">CK在庫管理</h1>
                <span className="text-[8px] font-black opacity-60 uppercase tracking-widest text-red-100 font-sans italic">Cloud Connected</span>
              </div>
            </div>
            <div className="bg-white/10 p-2.5 rounded-full border border-white/20"><CheckCircle2 size={18} className="text-white drop-shadow-sm" /></div>
          </div>
        </header>

        <main id="main-content-scroll" className="flex-1 overflow-auto w-full hide-scrollbar text-left relative z-0 print:overflow-visible">
          {view === 'stock' && renderStockView()}
          {view === 'shipment' && renderShipmentView()}
          {view === 'production' && renderProductionView()}
          {view === 'performance' && renderPerformanceView()}
          {view === 'audit' && renderAuditView()}
          {view === 'master' && renderMasterView()}
        </main>

        <nav className="flex-none bg-white/95 backdrop-blur-2xl border-t h-16 fixed bottom-0 left-0 right-0 z-50 shadow-md pb-safe print:hidden">
          <div className="max-w-5xl mx-auto flex justify-around items-center h-full px-1">
            {[
              {v: 'performance', i: BarChart2, t: '実績'},
              {v: 'production', i: Factory, t: '製造'},
              {v: 'shipment', i: Utensils, t: '投入'},
              {v: 'stock', i: Package, t: '在庫'},
              {v: 'audit', i: ClipboardCheck, t: '棚卸'},
              {v: 'master', i: Settings, t: 'マスタ'}
            ].map(item => {
              const Icon = item.i;
              return (
              <button key={item.v} onClick={() => { setView(item.v); scrollToTop(); }} className="flex flex-col items-center justify-center w-full h-full">
                <div className={`flex flex-col items-center justify-center w-[3.25rem] h-[3.25rem] rounded-2xl transition-all ${view === item.v ? 'bg-red-50 text-red-800 shadow-sm border border-red-100' : 'text-slate-400'}`}>
                  <Icon size={20} /><span className="text-[8px] font-black uppercase mt-0.5 font-sans">{item.t}</span>
                </div>
              </button>
            )})}
          </div>
        </nav>

        {renderInboundModal()}

        {/* 手動出荷（実績表からのダイレクト出荷）モーダル */}
        {manualShipmentTarget && (
          <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm print:hidden text-left">
            <div className="bg-white w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl animate-in zoom-in-95 text-left font-serif font-black uppercase">
              <div className="flex justify-between items-start mb-6 border-b pb-4 text-left">
                <div>
                  <h3 className="text-xl font-black text-slate-800 uppercase leading-tight">{manualShipmentTarget.name}</h3>
                  <p className="text-[11px] font-bold text-slate-400 mt-1 uppercase tracking-widest font-sans">出荷先: {manualShipmentTarget.store}</p>
                </div>
                <button onClick={() => setManualShipmentTarget(null)} className="p-2.5 bg-slate-50 rounded-full text-slate-400 active:bg-slate-200 transition-colors"><X size={20} /></button>
              </div>
              <div className="flex items-center justify-center gap-6 mb-10 font-sans">
                <button onClick={() => setManualShipmentQty(q => Math.max(0, (Number(q)||0)-1))} className="w-14 h-14 bg-slate-50 border-2 border-slate-100 rounded-full font-black text-2xl active:scale-90 shadow-sm">-</button>
                <input type="number" step="0.01" value={manualShipmentQty} placeholder="0" onChange={e => setManualShipmentQty(e.target.value)} className="w-28 text-center text-5xl font-black bg-transparent outline-none text-red-800 tracking-tighter" />
                <button onClick={() => setManualShipmentQty(q => (Number(q)||0)+1)} className="w-14 h-14 bg-slate-50 border-2 border-slate-100 rounded-full font-black text-2xl active:scale-90 shadow-sm">+</button>
              </div>
              <div className="flex flex-col gap-3 font-sans">
                <ActionButton icon={Truck} text="出荷を追加" className="w-full py-4 text-lg" onClick={async () => {
                  if(!Number(manualShipmentQty) || Number(manualShipmentQty) <= 0) return showMessage("数量を入れてください","error");
                  const qty = Number(manualShipmentQty);
                  const item = inventory.find(i => i.id === manualShipmentTarget.id);
                  if(item) {
                    const newStock = Math.max(0, Math.round((Number(item.stock) - qty) * 100) / 100);
                    await saveToFirebase('inventory', item.id, { ...item, stock: newStock });
                    await saveToFirebase('history', `h-${Date.now() + Math.random()}`, { itemId: item.id, type: '出荷', store: manualShipmentTarget.store, qty: qty, operator: currentOperator, date: todayStr, timestamp: Date.now() });
                    playSuccessSound(); showMessage("出荷しました");
                  }
                  setManualShipmentTarget(null); setManualShipmentQty('');
                }} />
                <ActionButton variant="secondary" icon={RefreshCw} text="出荷を取り消す（戻す）" className="w-full py-3.5 text-sm" onClick={async () => {
                  if(!Number(manualShipmentQty) || Number(manualShipmentQty) <= 0) return showMessage("数量を入れてください","error");
                  const qty = Number(manualShipmentQty);
                  const item = inventory.find(i => i.id === manualShipmentTarget.id);
                  if(item) {
                    const newStock = Math.round((Number(item.stock) + qty) * 100) / 100;
                    await saveToFirebase('inventory', item.id, { ...item, stock: newStock });
                    await saveToFirebase('history', `h-${Date.now() + Math.random()}`, { itemId: item.id, type: '出荷取消', store: manualShipmentTarget.store, qty: qty, operator: currentOperator, date: todayStr, timestamp: Date.now() });
                    playSuccessSound(); showMessage("出荷を取り消しました");
                  }
                  setManualShipmentTarget(null); setManualShipmentQty('');
                }} />
              </div>
            </div>
          </div>
        )}

        {/* 投入数量モーダル */}
        {showShipmentModal && (
          <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm print:hidden text-left">
            <div className="bg-white w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl animate-in zoom-in-95 text-left font-serif font-black uppercase">
              <h3 className="text-xl font-black text-slate-800 uppercase border-b pb-4 mb-8 text-left underline decoration-red-800 decoration-2 underline-offset-4">{showShipmentModal.name}</h3>
              <div className="flex items-center justify-center gap-6 mb-10 font-sans">
                <button onClick={() => setShipmentModalQty(q => Math.max(0, (Number(q)||0)-1))} className="w-14 h-14 bg-slate-50 border-2 border-slate-100 rounded-full font-black text-2xl active:scale-90 shadow-sm">-</button>
                <input type="number" step="0.01" value={shipmentModalQty} placeholder="0" onChange={e => setShipmentModalQty(e.target.value)} className="w-28 text-center text-5xl font-black bg-transparent outline-none text-red-800 tracking-tighter" />
                <button onClick={() => setShipmentModalQty(q => (Number(q)||0)+1)} className="w-14 h-14 bg-slate-50 border-2 border-slate-100 rounded-full font-black text-2xl active:scale-90 shadow-sm">+</button>
              </div>
              <ActionButton icon={Plus} text="リストに追加" className="w-full py-5 text-xl" onClick={() => {
                if(!Number(shipmentModalQty)) return showMessage("数量を入れてください","error");
                const exists = shipmentQueue.find(q => q.id === showShipmentModal.id);
                if(exists) setShipmentQueue(shipmentQueue.map(q => q.id === showShipmentModal.id ? {...q, qty: Math.round((Number(q.qty)+Number(shipmentModalQty))*100)/100} : q));
                else setShipmentQueue([{...showShipmentModal, qty: shipmentModalQty}, ...shipmentQueue]);
                setShowShipmentModal(null); showMessage("追加しました");
              }} />
            </div>
          </div>
        )}

        {/* 履歴詳細モーダル */}
        {showHistoryModal && (
          <div className="fixed inset-0 z-[210] flex items-center justify-center p-4 print:hidden text-left">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowHistoryModal(null)}></div>
            <div className="relative bg-white w-full max-w-lg rounded-[2.5rem] p-8 shadow-2xl animate-in zoom-in-95 text-left font-serif font-black uppercase">
               <h3 className="text-2xl font-black mb-1 uppercase underline decoration-red-800 decoration-4 underline-offset-8 text-left">{showHistoryModal.name}</h3>
               <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest mb-8 pb-4 border-b font-sans text-left leading-none">History Log Data</p>
               <div className="max-h-[50vh] overflow-y-auto space-y-3 hide-scrollbar">
                  {history.filter(h => h.itemId === showHistoryModal.id).map((log, idx) => (
                    <div key={idx} className="p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl flex justify-between items-center text-left">
                      <div className="text-left leading-tight">
                        <p className="text-[10px] text-slate-400 mb-1 font-black uppercase tracking-tight text-left">{log.type}{log.store ? ` (${log.store})` : ''}</p>
                        <p className="text-xs text-slate-800 font-bold flex items-center gap-2 font-sans text-left leading-none">
                          {log.date} <span className="text-red-700">{formatTime(log.timestamp)}</span> 
                          <span className="opacity-60 bg-slate-200/50 px-1.5 py-0.5 rounded text-[9px] font-black leading-none">担当者: {log.operator}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <p className={`text-2xl font-black font-sans ${log.type === '入庫' || log.type.includes('取消') ? 'text-emerald-600' : 'text-red-800'}`}>{log.type === '入庫' || log.type.includes('取消') ? '+' : '-'}{log.qty}</p>
                        <button onClick={() => { setCancelLogTarget(log); setCancelPassword(''); }} className="p-2.5 text-rose-400 bg-white border border-rose-100 rounded-xl active:bg-rose-50 shadow-sm transition-all"><Trash2 size={16}/></button>
                      </div>
                    </div>
                  ))}
                  {history.filter(h => h.itemId === showHistoryModal.id).length === 0 && <p className="py-20 text-center opacity-20 font-black uppercase tracking-widest text-xs">実績なし</p>}
               </div>
               <ActionButton variant="secondary" onClick={() => setShowHistoryModal(null)} icon={X} text="閉じる" className="w-full mt-6 py-4" />
            </div>
          </div>
        )}

        {/* 注文取込モーダル */}
        {showOrderImportModal && (
          <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm print:hidden text-left">
            <div className="bg-white w-full max-w-lg rounded-[2.5rem] p-8 shadow-2xl flex flex-col max-h-[90vh] animate-in zoom-in-95 font-serif font-black uppercase text-left">
              <h3 className="text-xl font-black uppercase mb-6 border-b pb-4 text-slate-800 text-left leading-none">注文CSVデータ取込</h3>
              <div className="flex-1 overflow-y-auto space-y-5 hide-scrollbar text-left">
                <div onClick={() => document.getElementById('csv-input-direct').click()} className="border-2 border-dashed border-red-200 p-10 rounded-[2rem] text-center cursor-pointer hover:bg-red-50 transition-all group active:scale-95"><Upload size={32} className="mx-auto mb-3 text-red-400 group-hover:scale-110 transition-transform font-black"/><p className="text-sm font-bold text-slate-600">CSVを選択</p><input type="file" id="csv-input-direct" accept=".csv" className="hidden" onChange={e=>handleCsvFile(e.target.files[0])}/></div>
                <div className="text-left leading-none"><label className="text-[10px] font-black text-slate-300 uppercase tracking-widest ml-1 mb-2 block font-sans text-left leading-none">Or Paste Content</label><textarea value={orderImportText} onChange={e=>setOrderImportText(e.target.value)} className="w-full h-40 p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-xs font-sans outline-none focus:border-red-500 focus:bg-white transition-all shadow-inner font-black" /></div>
              </div>
              <div className="mt-6 pt-4 border-t flex gap-3 leading-none"><button onClick={()=>setShowOrderImportModal(false)} className="flex-1 py-4 font-black text-slate-400 text-sm">キャンセル</button><ActionButton icon={Upload} text="取込開始" className="flex-[2] py-4 text-lg" onClick={handleImportOrders}/></div>
            </div>
          </div>
        )}

        {/* 認証確認モーダル（削除・取消） */}
        {(cancelLogTarget || deleteTarget) && (
          <div className="fixed inset-0 z-[700] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm print:hidden text-left">
            <div className="bg-white w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl animate-in zoom-in-95 font-serif text-center font-black uppercase">
              <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center mx-auto mb-6 text-rose-600 shadow-inner border-2 border-rose-100"><AlertCircle size={32} /></div>
              <h3 className="text-xl font-black text-slate-800 mb-2 uppercase leading-tight text-center">{deleteTarget ? '商品を削除しますか？' : '履歴を取り消しますか？'}</h3>
              <p className="text-xs text-slate-400 font-bold mb-8 text-center">{deleteTarget ? `「${deleteTarget.name}」を完全に消去します。` : `「${cancelLogTarget.qty}」の操作を無効にします。`}</p>
              <input type="password" value={deletePassword || cancelPassword} onChange={e=>{setDeletePassword(e.target.value); setCancelPassword(e.target.value);}} placeholder="Pass" className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-center mb-8 outline-none focus:border-rose-500 font-black tracking-[0.5em] text-2xl shadow-inner font-sans"/>
              <div className="flex gap-3 leading-none font-black">
                <button onClick={()=>{setDeleteTarget(null);setCancelLogTarget(null);setDeletePassword('');setCancelPassword('');}} className="flex-1 py-4 text-slate-400 font-bold uppercase text-sm">Cancel</button>
                <ActionButton variant="danger" text="Execute" className="flex-1 py-4 text-sm" onClick={async ()=>{
                  const pwd = deleteTarget ? deletePassword : cancelPassword;
                  if(pwd!=="1129") return showMessage("違います","error");
                  if(deleteTarget){
                     await deleteDoc(doc(db,'systemData',sysAppId,'inventory',deleteTarget.id));
                     setDeleteTarget(null); setDeletePassword(''); showMessage("削除しました","error");
                  } else {
                     await deleteDoc(doc(db,'systemData',sysAppId,'history',cancelLogTarget.id));
                     const item = inventory.find(i=>i.id===cancelLogTarget.itemId);
                     if(item){
                        let ns = Number(item.stock)||0;
                        if(cancelLogTarget.type==='入庫') ns -= Number(cancelLogTarget.qty);
                        else ns += Number(cancelLogTarget.qty);
                        await saveToFirebase('inventory',item.id,{...item,stock:Math.max(0,Math.round(ns*100)/100)});
                     }
                     setCancelLogTarget(null); setCancelPassword(''); showMessage("履歴を消去し在庫を戻しました");
                  }
                }}/>
              </div>
            </div>
          </div>
        )}

        {/* トースト通知 */}
        {toast && (
          <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[9999] w-[90%] max-w-md animate-in slide-in-from-top-4 fade-in">
            <div className={`p-4 rounded-3xl shadow-2xl text-white font-black text-xs flex items-start gap-3 font-sans border-b-4 ${toast.type === 'error' ? 'bg-rose-700 border-rose-950' : 'bg-slate-800 border-slate-950'}`}>
              <div className="mt-0.5 flex-shrink-0">{toast.type === 'error' ? <AlertCircle size={18}/> : <CheckCircle2 size={18} className="text-emerald-400"/>}</div>
              <span className="whitespace-pre-wrap break-words text-left leading-relaxed">{toast.text}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;