import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import {
  Fuel,
  LayoutDashboard,
  PlusCircle,
  History,
  BarChart3,
  Database,
  Car,
  Bike,
  Calendar,
  Clock,
  MapPin,
  Droplets,
  Gauge,
  FileText,
  Camera,
  Trash2,
  Edit3,
  Search,
  Download,
  FileSpreadsheet,
  LogIn,
  LogOut,
  User,
  CheckCircle2,
  AlertCircle,
  WifiOff,
  RefreshCw,
  X,
  Copy,
  Check,
  ArrowUpDown,
  Image as ImageIcon,
  ShieldCheck,
  KeyRound,
  Plus,
  TrendingUp,
  Wallet
} from 'lucide-react';

// ============================================================================
// 1. SUPABASE CONFIGURATION & LIGHTWEIGHT REST/AUTH CLIENT
// ============================================================================
const DEFAULT_SUPABASE_URL = 'https://lbjbsqwhnyvtslxhiedb.supabase.co';
// นำ Publishable key (sb_publishable_...) จาก Supabase > Project Settings > API Keys มาวางตรงนี้ หรือกรอกในแท็บ "Cloud" ของแอป
const DEFAULT_SUPABASE_KEY = 'sb_publishable_UHbYg_LN_SRgFnQj1UA7BQ_dql2au7t';

const CONFIG_STORAGE_KEY = 'fuel_tracker_supabase_config';
const SESSION_STORAGE_KEY = 'fuel_tracker_supabase_session';

const loadSavedConfig = () => {
  try {
    const raw = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        url: parsed.url || DEFAULT_SUPABASE_URL,
        key: parsed.key || DEFAULT_SUPABASE_KEY
      };
    }
  } catch {
    // ignore
  }
  return {
    url: DEFAULT_SUPABASE_URL,
    key: DEFAULT_SUPABASE_KEY
  };
};

const loadSavedSession = () => {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const saveSessionToStorage = (session) => {
  try {
    if (session) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
};

const createSupabaseRestClient = (baseUrl, apiKey) => {
  const cleanUrl = baseUrl.replace(/\/+$/, '');

  const request = async (path, options = {}, accessToken = null) => {
    const headers = {
      apikey: apiKey,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const res = await fetch(`${cleanUrl}${path}`, {
      ...options,
      headers
    });

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    if (!res.ok) {
      const message =
        json?.msg ||
        json?.error_description ||
        json?.message ||
        json?.error ||
        `HTTP ${res.status}`;
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }
    return json;
  };

  return {
    signUp: (email, password) =>
      request('/auth/v1/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      }),

    signIn: (email, password) =>
      request('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      }),

    refreshSession: (refreshToken) =>
      request('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: refreshToken })
      }),

    getUser: (accessToken) =>
      request('/auth/v1/user', { method: 'GET' }, accessToken),

    signOut: (accessToken) =>
      request('/auth/v1/logout', { method: 'POST' }, accessToken),

    select: (table, query, accessToken) =>
      request(`/rest/v1/${table}?${query}`, { method: 'GET' }, accessToken),

    insert: (table, payload, accessToken) =>
      request(
        `/rest/v1/${table}`,
        {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(payload)
        },
        accessToken
      ),

    update: (table, query, payload, accessToken) =>
      request(
        `/rest/v1/${table}?${query}`,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(payload)
        },
        accessToken
      ),

    remove: (table, query, accessToken) =>
      request(`/rest/v1/${table}?${query}`, { method: 'DELETE' }, accessToken)
  };
};

// ============================================================================
// 2. CONSTANTS & REFERENCE DATA
// ============================================================================
const FUEL_TYPES = [
  'แก๊สโซฮอล์ 95',
  'แก๊สโซฮอล์ 91',
  'แก๊สโซฮอล์ E20',
  'แก๊สโซฮอล์ E85',
  'เบนซิน 95',
  'ดีเซล B7',
  'ดีเซลพรีเมียม',
  'แก๊สโซฮอล์ 95 พรีเมียม'
];

const STATIONS = [
  'PTT Station (ปตท.)',
  'Bangchak (บางจาก)',
  'Shell (เชลล์)',
  'PT (พีที)',
  'Caltex (คาลเท็กซ์)',
  'Susco (ซัสโก้)',
  'Esso / Bangchak',
  'อื่นๆ'
];

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

const SUPABASE_SQL_SCHEMA = `-- ============================================================================
-- Fuel Tracker - Supabase Database Schema & Row Level Security (RLS)
-- วิธีใช้: คัดลอกทั้งหมดไปวางใน Supabase > SQL Editor > New query > กด Run
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. ตารางเก็บข้อมูลรถแต่ละคัน (แยกตามทะเบียน)
CREATE TABLE IF NOT EXISTS public.vehicles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  license_plate TEXT NOT NULL,
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('car', 'motorcycle')),
  default_fuel_type TEXT NOT NULL DEFAULT 'แก๊สโซฮอล์ 95',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. ตารางเก็บประวัติการเติมน้ำมัน
CREATE TABLE IF NOT EXISTS public.fuel_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  refuel_date DATE NOT NULL,
  refuel_time TIME NOT NULL DEFAULT '00:00',
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('car', 'motorcycle')),
  vehicle_name TEXT DEFAULT '',
  license_plate TEXT DEFAULT '',
  station TEXT NOT NULL,
  fuel_type TEXT NOT NULL,
  price_per_liter NUMERIC(10, 2) NOT NULL CHECK (price_per_liter > 0),
  liters NUMERIC(10, 3) NOT NULL CHECK (liters > 0),
  total_cost NUMERIC(12, 2) NOT NULL CHECK (total_cost >= 0),
  odometer NUMERIC(12, 1) DEFAULT 0,
  notes TEXT DEFAULT '',
  receipt_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Indexes สำหรับการค้นหาและเรียงลำดับที่รวดเร็ว
CREATE INDEX IF NOT EXISTS idx_vehicles_user_id ON public.vehicles(user_id);
CREATE INDEX IF NOT EXISTS idx_fuel_logs_user_date ON public.fuel_logs(user_id, refuel_date DESC, refuel_time DESC);
CREATE INDEX IF NOT EXISTS idx_fuel_logs_vehicle_id ON public.fuel_logs(vehicle_id);

-- 4. เปิดใช้งาน Row Level Security (RLS)
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fuel_logs ENABLE ROW LEVEL SECURITY;

-- 5. Policies สำหรับตาราง vehicles (เข้าถึงได้เฉพาะเจ้าของบัญชี)
DROP POLICY IF EXISTS "Users can view own vehicles" ON public.vehicles;
CREATE POLICY "Users can view own vehicles"
  ON public.vehicles FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own vehicles" ON public.vehicles;
CREATE POLICY "Users can insert own vehicles"
  ON public.vehicles FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own vehicles" ON public.vehicles;
CREATE POLICY "Users can update own vehicles"
  ON public.vehicles FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own vehicles" ON public.vehicles;
CREATE POLICY "Users can delete own vehicles"
  ON public.vehicles FOR DELETE USING (auth.uid() = user_id);

-- 6. Policies สำหรับตาราง fuel_logs (เข้าถึงได้เฉพาะเจ้าของบัญชี)
DROP POLICY IF EXISTS "Users can view own fuel_logs" ON public.fuel_logs;
CREATE POLICY "Users can view own fuel_logs"
  ON public.fuel_logs FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own fuel_logs" ON public.fuel_logs;
CREATE POLICY "Users can insert own fuel_logs"
  ON public.fuel_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own fuel_logs" ON public.fuel_logs;
CREATE POLICY "Users can update own fuel_logs"
  ON public.fuel_logs FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own fuel_logs" ON public.fuel_logs;
CREATE POLICY "Users can delete own fuel_logs"
  ON public.fuel_logs FOR DELETE USING (auth.uid() = user_id);`;

const PWA_MANIFEST_JSON = `{
  "name": "Fuel Tracker - บันทึกการเติมน้ำมัน",
  "short_name": "Fuel Tracker",
  "description": "ระบบจดบันทึกและวิเคราะห์ค่าใช้จ่ายน้ำมันรถยนต์และรถจักรยานยนต์",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#0f172a",
  "theme_color": "#0f172a",
  "orientation": "portrait-primary",
  "icons": [
    {
      "src": "/icon-192.png",
      "sizes": "192x192",
      "type": "image/png"
    },
    {
      "src": "/icon-512.png",
      "sizes": "512x512",
      "type": "image/png"
    }
  ]
}`;

// ============================================================================
// 3. HELPER FUNCTIONS
// ============================================================================
const getTodayDateString = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getCurrentTimeString = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

const formatCurrency = (val) =>
  Number(val || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const formatNumber = (val, digits = 2) =>
  Number(val || 0).toLocaleString('th-TH', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });

const formatDateThai = (dateStr) => {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = parseInt(parts[0], 10) + 543;
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  return `${day} ${THAI_MONTHS_SHORT[monthIdx] || ''} ${year}`;
};

const mapDbLogToApp = (row) => ({
  id: row.id,
  userId: row.user_id,
  vehicleId: row.vehicle_id || '',
  date: row.refuel_date || '',
  time: row.refuel_time ? String(row.refuel_time).slice(0, 5) : '00:00',
  vehicleType: row.vehicle_type || 'car',
  vehicleName: row.vehicle_name || '',
  licensePlate: row.license_plate || '',
  station: row.station || '',
  fuelType: row.fuel_type || '',
  pricePerLiter: Number(row.price_per_liter) || 0,
  liters: Number(row.liters) || 0,
  totalCost: Number(row.total_cost) || 0,
  odometer: Number(row.odometer) || 0,
  notes: row.notes || '',
  receiptImage: row.receipt_url || '',
  createdAt: row.created_at || '',
  updatedAt: row.updated_at || ''
});

const mapDbVehicleToApp = (row) => ({
  id: row.id,
  userId: row.user_id,
  name: row.name || '',
  licensePlate: row.license_plate || '',
  vehicleType: row.vehicle_type || 'car',
  defaultFuelType: row.default_fuel_type || 'แก๊สโซฮอล์ 95',
  createdAt: row.created_at || '',
  updatedAt: row.updated_at || ''
});

const getVehicleKey = (log) => {
  if (log.vehicleId) return `id:${log.vehicleId}`;
  if (log.licensePlate) return `plate:${log.licensePlate.trim().toUpperCase()}`;
  return `type:${log.vehicleType}`;
};

const compressImageFile = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_DIM = 900;
        let width = img.width;
        let height = img.height;
        if (width > height && width > MAX_DIM) {
          height = Math.round((height * MAX_DIM) / width);
          width = MAX_DIM;
        } else if (height > MAX_DIM) {
          width = Math.round((width * MAX_DIM) / height);
          height = MAX_DIM;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const initialFormState = {
  vehicleId: '',
  date: getTodayDateString(),
  time: getCurrentTimeString(),
  vehicleType: 'car',
  vehicleName: '',
  licensePlate: '',
  station: STATIONS[0],
  fuelType: FUEL_TYPES[0],
  pricePerLiter: '',
  totalCost: '',
  odometer: '',
  notes: '',
  receiptImage: ''
};

const initialVehicleForm = {
  name: '',
  licensePlate: '',
  vehicleType: 'car',
  defaultFuelType: FUEL_TYPES[0]
};

// ============================================================================
// 4. MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  const [sbConfig, setSbConfig] = useState(loadSavedConfig);
  const [configInputUrl, setConfigInputUrl] = useState(sbConfig.url);
  const [configInputKey, setConfigInputKey] = useState(sbConfig.key);

  const isSupabaseConfigured = useMemo(() => {
    return (
      Boolean(sbConfig.url) &&
      sbConfig.url.startsWith('https://') &&
      Boolean(sbConfig.key) &&
      !sbConfig.key.includes('วาง_PUBLISHABLE_KEY')
    );
  }, [sbConfig]);

  const supabase = useMemo(() => {
    if (!isSupabaseConfigured) return null;
    return createSupabaseRestClient(sbConfig.url.trim(), sbConfig.key.trim());
  }, [sbConfig, isSupabaseConfigured]);

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncStatus, setSyncStatus] = useState('idle');
  const [dataError, setDataError] = useState('');
  const [toast, setToast] = useState(null);

  // Auth Session state
  const [session, setSession] = useState(loadSavedSession);
  const user = session?.user || null;
  const accessToken = session?.access_token || null;

  const [authReady, setAuthReady] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Data state (loaded directly from Supabase Cloud)
  const [logs, setLogs] = useState([]);
  const [vehicles, setVehicles] = useState([]);

  // Fuel Record Form state
  const [formData, setFormData] = useState(initialFormState);
  const [formErrors, setFormErrors] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Vehicle Form state
  const [vehicleForm, setVehicleForm] = useState(initialVehicleForm);
  const [editingVehicleId, setEditingVehicleId] = useState(null);
  const [isSavingVehicle, setIsSavingVehicle] = useState(false);
  const [deleteVehicleTarget, setDeleteVehicleTarget] = useState(null);
  const [isDeletingVehicle, setIsDeletingVehicle] = useState(false);

  // History Filters & Modals
  const [searchQuery, setSearchQuery] = useState('');
  const [filterVehicleType, setFilterVehicleType] = useState('all');
  const [filterVehicleId, setFilterVehicleId] = useState('all');
  const [filterFuelType, setFilterFuelType] = useState('all');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);

  // Report & Cloud tab state
  const [reportPeriod, setReportPeriod] = useState('monthly');
  const [copiedType, setCopiedType] = useState('');

  const showToast = useCallback((type, message) => {
    setToast({ type, message, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      showToast('success', 'กลับมาเชื่อมต่ออินเทอร์เน็ตแล้ว');
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
      showToast('error', 'ขาดการเชื่อมต่ออินเทอร์เน็ต กรุณาตรวจสอบเครือข่าย');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showToast]);

  // ============================================================================
  // 5. VERIFY & REFRESH SUPABASE SESSION ON LOAD
  // ============================================================================
  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      setSyncStatus('error');
      setDataError(
        'กรุณากรอก Supabase Publishable Key ในแท็บ "Cloud" เพื่อเริ่มเชื่อมต่อฐานข้อมูลจริง'
      );
      return;
    }

    let isMounted = true;
    setDataError('');

    const verifySession = async () => {
      const saved = loadSavedSession();
      if (!saved?.access_token) {
        if (isMounted) setAuthReady(true);
        return;
      }

      try {
        const verifiedUser = await supabase.getUser(saved.access_token);
        if (!isMounted) return;
        const nextSession = { ...saved, user: verifiedUser };
        setSession(nextSession);
        saveSessionToStorage(nextSession);
      } catch {
        // Try refresh token if access token expired
        if (saved.refresh_token) {
          try {
            const refreshed = await supabase.refreshSession(saved.refresh_token);
            if (!isMounted) return;
            setSession(refreshed);
            saveSessionToStorage(refreshed);
          } catch {
            if (!isMounted) return;
            setSession(null);
            saveSessionToStorage(null);
          }
        } else {
          if (!isMounted) return;
          setSession(null);
          saveSessionToStorage(null);
        }
      } finally {
        if (isMounted) setAuthReady(true);
      }
    };

    verifySession();
    return () => {
      isMounted = false;
    };
  }, [supabase]);

  // ============================================================================
  // 6. CLOUD DATA FETCH & AUTO-SYNC
  // ============================================================================
  const fetchAllCloudData = useCallback(async () => {
    if (!user?.id || !accessToken || !supabase) return;
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    setSyncStatus('loading');
    try {
      const [logsData, vehiclesData] = await Promise.all([
        supabase.select(
          'fuel_logs',
          `select=*&user_id=eq.${encodeURIComponent(user.id)}&order=refuel_date.desc,refuel_time.desc`,
          accessToken
        ),
        supabase.select(
          'vehicles',
          `select=*&user_id=eq.${encodeURIComponent(user.id)}&order=created_at.desc`,
          accessToken
        )
      ]);

      setLogs((logsData || []).map(mapDbLogToApp));
      setVehicles((vehiclesData || []).map(mapDbVehicleToApp));
      setSyncStatus('synced');
      setDataError('');
    } catch (err) {
      console.error('Fetch cloud data error:', err);
      if (err?.status === 401) {
        setSession(null);
        saveSessionToStorage(null);
        setDataError('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
      } else {
        setDataError(
          'โหลดข้อมูลไม่สำเร็จ: กรุณาตรวจสอบว่าได้นำโค้ด SQL ในแท็บ "Cloud" ไปกด Run ใน Supabase SQL Editor แล้ว'
        );
      }
      setSyncStatus('error');
    }
  }, [user, accessToken, supabase]);

  useEffect(() => {
    if (!user?.id || !accessToken || !supabase) {
      setLogs([]);
      setVehicles([]);
      return;
    }

    fetchAllCloudData();

    const handleFocus = () => fetchAllCloudData();
    window.addEventListener('focus', handleFocus);
    const interval = setInterval(fetchAllCloudData, 30000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
    };
  }, [user, accessToken, supabase, fetchAllCloudData]);

  // ============================================================================
  // 7. COMPUTED METRICS: EFFICIENCY (KM/L & BAHT/KM)
  // ============================================================================
  const enrichedLogs = useMemo(() => {
    const chronological = [...logs].sort((a, b) => {
      const da = `${a.date} ${a.time}`;
      const db = `${b.date} ${b.time}`;
      return da.localeCompare(db);
    });

    const lastOdometerByVehicle = {};
    const statsById = {};

    chronological.forEach((log) => {
      const key = getVehicleKey(log);
      const currentOdo = Number(log.odometer) || 0;
      const prevOdo = lastOdometerByVehicle[key];

      let distance = null;
      let kmPerLiter = null;
      let costPerKm = null;

      if (currentOdo > 0 && prevOdo > 0 && currentOdo > prevOdo) {
        distance = Math.round((currentOdo - prevOdo) * 10) / 10;
        if (log.liters > 0) {
          kmPerLiter = Math.round((distance / log.liters) * 100) / 100;
        }
        if (distance > 0 && log.totalCost > 0) {
          costPerKm = Math.round((log.totalCost / distance) * 100) / 100;
        }
      }

      if (currentOdo > 0) {
        lastOdometerByVehicle[key] = currentOdo;
      }

      statsById[log.id] = { distance, kmPerLiter, costPerKm, prevOdo: prevOdo || null };
    });

    return logs.map((log) => ({
      ...log,
      ...(statsById[log.id] || { distance: null, kmPerLiter: null, costPerKm: null, prevOdo: null })
    }));
  }, [logs]);

  const formEfficiencyPreview = useMemo(() => {
    const key = formData.vehicleId
      ? `id:${formData.vehicleId}`
      : formData.licensePlate.trim()
      ? `plate:${formData.licensePlate.trim().toUpperCase()}`
      : `type:${formData.vehicleType}`;

    const candidateLogs = logs
      .filter((l) => l.id !== editingId && getVehicleKey(l) === key && Number(l.odometer) > 0)
      .filter((l) => `${l.date} ${l.time}` <= `${formData.date} ${formData.time}`)
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

    const prevOdo = candidateLogs.length > 0 ? Number(candidateLogs[0].odometer) : null;
    const currentOdo = parseFloat(formData.odometer);
    const totalCost = parseFloat(formData.totalCost);
    const price = parseFloat(formData.pricePerLiter);
    const liters = !isNaN(price) && price > 0 && !isNaN(totalCost) && totalCost > 0 ? totalCost / price : 0;

    if (prevOdo && !isNaN(currentOdo) && currentOdo > prevOdo) {
      const distance = currentOdo - prevOdo;
      const kmPerLiter = liters > 0 ? distance / liters : null;
      const costPerKm = !isNaN(totalCost) && totalCost > 0 ? totalCost / distance : null;
      return { prevOdo, distance, kmPerLiter, costPerKm };
    }

    return { prevOdo, distance: null, kmPerLiter: null, costPerKm: null };
  }, [logs, formData, editingId]);

  const dashboardStats = useMemo(() => {
    const now = new Date();
    const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    let totalCost = 0;
    let totalLiters = 0;
    let currentMonthCost = 0;
    let totalDistance = 0;
    let totalLitersWithDistance = 0;

    enrichedLogs.forEach((l) => {
      totalCost += Number(l.totalCost) || 0;
      totalLiters += Number(l.liters) || 0;
      if (l.date && l.date.startsWith(currentYearMonth)) {
        currentMonthCost += Number(l.totalCost) || 0;
      }
      if (l.distance && l.distance > 0 && l.liters > 0) {
        totalDistance += l.distance;
        totalLitersWithDistance += l.liters;
      }
    });

    const avgPricePerLiter = totalLiters > 0 ? totalCost / totalLiters : 0;
    const avgKmPerLiter = totalLitersWithDistance > 0 ? totalDistance / totalLitersWithDistance : 0;
    const avgCostPerKm = totalDistance > 0 ? totalCost / totalDistance : 0;

    return {
      totalCost,
      totalLiters,
      currentMonthCost,
      avgPricePerLiter,
      avgKmPerLiter,
      avgCostPerKm,
      totalRecords: enrichedLogs.length
    };
  }, [enrichedLogs]);

  const monthlyChartData = useMemo(() => {
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${THAI_MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear() + 543).slice(-2)}`;
      months.push({ ym, label, car: 0, motorcycle: 0, total: 0, liters: 0 });
    }

    enrichedLogs.forEach((l) => {
      if (!l.date) return;
      const ym = l.date.slice(0, 7);
      const bucket = months.find((m) => m.ym === ym);
      if (bucket) {
        const cost = Number(l.totalCost) || 0;
        if (l.vehicleType === 'motorcycle') {
          bucket.motorcycle = Math.round((bucket.motorcycle + cost) * 100) / 100;
        } else {
          bucket.car = Math.round((bucket.car + cost) * 100) / 100;
        }
        bucket.total = Math.round((bucket.total + cost) * 100) / 100;
        bucket.liters = Math.round((bucket.liters + (Number(l.liters) || 0)) * 100) / 100;
      }
    });

    return months;
  }, [enrichedLogs]);

  const vehicleSummaries = useMemo(() => {
    const map = {};

    vehicles.forEach((v) => {
      map[`id:${v.id}`] = {
        key: `id:${v.id}`,
        id: v.id,
        name: v.name,
        licensePlate: v.licensePlate,
        vehicleType: v.vehicleType,
        count: 0,
        totalCost: 0,
        totalLiters: 0,
        totalDistance: 0,
        litersForEfficiency: 0
      };
    });

    enrichedLogs.forEach((l) => {
      const key = getVehicleKey(l);
      if (!map[key]) {
        map[key] = {
          key,
          id: l.vehicleId || '',
          name: l.vehicleName || (l.vehicleType === 'motorcycle' ? 'รถจักรยานยนต์ทั่วไป' : 'รถยนต์ทั่วไป'),
          licensePlate: l.licensePlate || '-',
          vehicleType: l.vehicleType,
          count: 0,
          totalCost: 0,
          totalLiters: 0,
          totalDistance: 0,
          litersForEfficiency: 0
        };
      }
      map[key].count += 1;
      map[key].totalCost += Number(l.totalCost) || 0;
      map[key].totalLiters += Number(l.liters) || 0;
      if (l.distance && l.distance > 0 && l.liters > 0) {
        map[key].totalDistance += l.distance;
        map[key].litersForEfficiency += l.liters;
      }
    });

    return Object.values(map)
      .map((item) => ({
        ...item,
        avgKmPerLiter: item.litersForEfficiency > 0 ? item.totalDistance / item.litersForEfficiency : 0,
        avgCostPerKm: item.totalDistance > 0 ? item.totalCost / item.totalDistance : 0
      }))
      .sort((a, b) => b.totalCost - a.totalCost);
  }, [vehicles, enrichedLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedLogs
      .filter((l) => {
        if (filterVehicleType !== 'all' && l.vehicleType !== filterVehicleType) return false;
        if (filterVehicleId !== 'all' && l.vehicleId !== filterVehicleId) return false;
        if (filterFuelType !== 'all' && l.fuelType !== filterFuelType) return false;
        if (filterDateFrom && l.date < filterDateFrom) return false;
        if (filterDateTo && l.date > filterDateTo) return false;
        if (q) {
          const hay = `${l.station} ${l.fuelType} ${l.vehicleName} ${l.licensePlate} ${l.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const da = `${a.date} ${a.time}`;
        const db = `${b.date} ${b.time}`;
        return sortOrder === 'desc' ? db.localeCompare(da) : da.localeCompare(db);
      });
  }, [
    enrichedLogs,
    searchQuery,
    filterVehicleType,
    filterVehicleId,
    filterFuelType,
    filterDateFrom,
    filterDateTo,
    sortOrder
  ]);

  const reportRows = useMemo(() => {
    const groups = {};
    enrichedLogs.forEach((l) => {
      if (!l.date) return;
      let key = l.date;
      let label = formatDateThai(l.date);
      if (reportPeriod === 'monthly') {
        key = l.date.slice(0, 7);
        const [y, m] = key.split('-');
        label = `${THAI_MONTHS_SHORT[parseInt(m, 10) - 1] || ''} ${parseInt(y, 10) + 543}`;
      } else if (reportPeriod === 'yearly') {
        key = l.date.slice(0, 4);
        label = `ปี ${parseInt(key, 10) + 543}`;
      }

      if (!groups[key]) {
        groups[key] = { key, label, count: 0, totalCost: 0, totalLiters: 0 };
      }
      groups[key].count += 1;
      groups[key].totalCost += Number(l.totalCost) || 0;
      groups[key].totalLiters += Number(l.liters) || 0;
    });

    return Object.values(groups)
      .map((g) => ({
        ...g,
        avgPrice: g.totalLiters > 0 ? g.totalCost / g.totalLiters : 0
      }))
      .sort((a, b) => b.key.localeCompare(a.key));
  }, [enrichedLogs, reportPeriod]);

  // ============================================================================
  // 8. HANDLERS: CONFIG, AUTH, VEHICLES, FUEL LOGS, EXPORT
  // ============================================================================
  const handleSaveSupabaseConfig = (e) => {
    e.preventDefault();
    const cleanUrl = configInputUrl.trim();
    const cleanKey = configInputKey.trim();
    if (!cleanUrl.startsWith('https://') || !cleanKey) {
      showToast('error', 'กรุณากรอก Project URL (https://...) และ Publishable Key ให้ครบถ้วน');
      return;
    }
    const nextConfig = { url: cleanUrl, key: cleanKey };
    try {
      window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(nextConfig));
    } catch {
      // ignore
    }
    setSbConfig(nextConfig);
    showToast('success', 'บันทึกการตั้งค่า Supabase แล้ว พร้อมเข้าสู่ระบบ');
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!supabase) {
      setAuthError('กรุณาตั้งค่า Supabase Publishable Key ในแท็บ Cloud ก่อน');
      return;
    }
    setAuthError('');
    if (!authEmail.trim() || !authPassword.trim()) {
      setAuthError('กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน');
      return;
    }
    if (authPassword.length < 6) {
      setAuthError('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }

    setAuthSubmitting(true);
    try {
      if (authMode === 'register') {
        const res = await supabase.signUp(authEmail.trim(), authPassword);
        if (res?.access_token && res?.user) {
          setSession(res);
          saveSessionToStorage(res);
          showToast('success', 'สร้างบัญชีและเข้าสู่ระบบสำเร็จ');
          setShowAuthModal(false);
        } else {
          showToast('info', 'สมัครสมาชิกสำเร็จ กรุณายืนยันอีเมลในกล่องจดหมายก่อนเข้าสู่ระบบ');
          setAuthMode('login');
        }
      } else {
        const res = await supabase.signIn(authEmail.trim(), authPassword);
        if (res?.access_token && res?.user) {
          setSession(res);
          saveSessionToStorage(res);
          showToast('success', 'เข้าสู่ระบบสำเร็จ กำลังซิงค์ข้อมูลจาก Supabase...');
          setShowAuthModal(false);
        } else {
          throw new Error('ไม่ได้รับข้อมูลเซสชันจาก Supabase');
        }
      }
      setAuthEmail('');
      setAuthPassword('');
    } catch (err) {
      const msg = (err?.message || '').toLowerCase();
      if (msg.includes('already registered')) {
        setAuthError('อีเมลนี้ถูกใช้งานแล้ว กรุณาเข้าสู่ระบบ');
      } else if (msg.includes('invalid login credentials') || msg.includes('invalid_grant')) {
        setAuthError('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
      } else if (msg.includes('email not confirmed')) {
        setAuthError('กรุณายืนยันอีเมลในกล่องจดหมายของคุณก่อนเข้าสู่ระบบ (หรือปิด Confirm email ใน Supabase)');
      } else {
        setAuthError(err?.message || 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ กรุณาลองใหม่');
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      if (supabase && accessToken) {
        await supabase.signOut(accessToken);
      }
    } catch {
      // ignore network error on logout
    } finally {
      setSession(null);
      saveSessionToStorage(null);
      setLogs([]);
      setVehicles([]);
      showToast('info', 'ออกจากระบบแล้ว');
    }
  };

  const handleSaveVehicle = async (e) => {
    e.preventDefault();
    if (isSavingVehicle) return;
    if (!user || !accessToken || !supabase) {
      showToast('error', 'กรุณาเข้าสู่ระบบก่อนจัดการข้อมูลรถ');
      setShowAuthModal(true);
      return;
    }
    if (!isOnline) {
      showToast('error', 'ไม่สามารถบันทึกได้ขณะออฟไลน์');
      return;
    }

    const name = vehicleForm.name.trim();
    const plate = vehicleForm.licensePlate.trim().toUpperCase();
    if (!name || !plate) {
      showToast('error', 'กรุณาระบุชื่อ/รุ่นรถ และหมายเลขทะเบียนให้ครบถ้วน');
      return;
    }

    const duplicatePlate = vehicles.some(
      (v) => v.id !== editingVehicleId && (v.licensePlate || '').trim().toUpperCase() === plate
    );
    if (duplicatePlate) {
      showToast('error', `ทะเบียน "${plate}" มีอยู่ในระบบแล้ว`);
      return;
    }

    setIsSavingVehicle(true);
    setSyncStatus('saving');

    const payload = {
      user_id: user.id,
      name,
      license_plate: plate,
      vehicle_type: vehicleForm.vehicleType,
      default_fuel_type: vehicleForm.defaultFuelType
    };

    try {
      if (editingVehicleId) {
        await supabase.update(
          'vehicles',
          `id=eq.${encodeURIComponent(editingVehicleId)}&user_id=eq.${encodeURIComponent(user.id)}`,
          payload,
          accessToken
        );
        showToast('success', 'อัปเดตข้อมูลรถเรียบร้อยแล้ว');
        setEditingVehicleId(null);
      } else {
        await supabase.insert('vehicles', [payload], accessToken);
        showToast('success', `เพิ่มรถ "${name} (${plate})" ลง Supabase สำเร็จ`);
      }
      setVehicleForm(initialVehicleForm);
      await fetchAllCloudData();
    } catch (err) {
      console.error('Save vehicle error:', err);
      setSyncStatus('error');
      showToast('error', 'บันทึกข้อมูลรถไม่สำเร็จ กรุณาตรวจสอบตารางใน Supabase');
    } finally {
      setIsSavingVehicle(false);
    }
  };

  const handleConfirmDeleteVehicle = async () => {
    if (!deleteVehicleTarget || !user || !accessToken || !supabase || isDeletingVehicle) return;
    if (!isOnline) {
      showToast('error', 'ไม่สามารถลบได้ขณะออฟไลน์');
      return;
    }
    setIsDeletingVehicle(true);
    setSyncStatus('saving');
    try {
      await supabase.remove(
        'vehicles',
        `id=eq.${encodeURIComponent(deleteVehicleTarget.id)}&user_id=eq.${encodeURIComponent(user.id)}`,
        accessToken
      );
      showToast('success', 'ลบข้อมูลรถเรียบร้อยแล้ว');
      setDeleteVehicleTarget(null);
      await fetchAllCloudData();
    } catch {
      setSyncStatus('error');
      showToast('error', 'ไม่สามารถลบข้อมูลรถได้');
    } finally {
      setIsDeletingVehicle(false);
    }
  };

  const handleSelectRegisteredVehicle = (vehicleId) => {
    if (!vehicleId) {
      setFormData((prev) => ({ ...prev, vehicleId: '' }));
      return;
    }
    const found = vehicles.find((v) => v.id === vehicleId);
    if (found) {
      setFormData((prev) => ({
        ...prev,
        vehicleId: found.id,
        vehicleType: found.vehicleType,
        vehicleName: found.name,
        licensePlate: found.licensePlate,
        fuelType: found.defaultFuelType || prev.fuelType
      }));
    }
  };

  const handleReceiptChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('error', 'กรุณาเลือกไฟล์รูปภาพเท่านั้น');
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      setFormData((prev) => ({ ...prev, receiptImage: compressed }));
      showToast('success', 'แนบรูปใบเสร็จเรียบร้อยแล้ว');
    } catch {
      showToast('error', 'ไม่สามารถอ่านไฟล์รูปภาพได้');
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.date) errors.date = 'กรุณาระบุวันที่';
    if (!formData.time) errors.time = 'กรุณาระบุเวลา';
    if (!formData.station) errors.station = 'กรุณาเลือกสถานีบริการ';
    if (!formData.fuelType) errors.fuelType = 'กรุณาเลือกประเภทน้ำมัน';

    const price = parseFloat(formData.pricePerLiter);
    const totalCost = parseFloat(formData.totalCost);
    if (isNaN(price) || price <= 0) errors.pricePerLiter = 'กรุณากรอกราคาน้ำมันมากกว่า 0';
    if (isNaN(totalCost) || totalCost <= 0) errors.totalCost = 'กรุณากรอกยอดเงินที่จ่ายมากกว่า 0';
    if (formData.odometer !== '' && (isNaN(parseFloat(formData.odometer)) || parseFloat(formData.odometer) < 0)) {
      errors.odometer = 'เลขไมล์ต้องไม่ติดลบ';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveRecord = async (e) => {
    e.preventDefault();
    if (isSaving) return;

    if (!user || !accessToken || !supabase) {
      showToast('error', 'กรุณาเข้าสู่ระบบก่อนบันทึกข้อมูล');
      setShowAuthModal(true);
      return;
    }
    if (!isOnline) {
      showToast('error', 'ไม่มีการเชื่อมต่ออินเทอร์เน็ต ไม่สามารถบันทึกลง Cloud ได้');
      return;
    }
    if (!validateForm()) {
      showToast('error', 'กรุณาตรวจสอบข้อมูลให้ครบถ้วนและถูกต้อง');
      return;
    }

    const price = Math.round(parseFloat(formData.pricePerLiter) * 100) / 100;
    const totalCost = Math.round(parseFloat(formData.totalCost) * 100) / 100;
    const liters = Math.round((totalCost / price) * 1000) / 1000;
    const odometer = formData.odometer === '' ? 0 : parseFloat(formData.odometer);

    if (!editingId) {
      const isDuplicate = logs.some(
        (item) =>
          item.date === formData.date &&
          item.time === formData.time &&
          item.station === formData.station &&
          Math.abs(Number(item.totalCost) - totalCost) < 0.01 &&
          item.vehicleType === formData.vehicleType
      );
      if (isDuplicate) {
        showToast('error', 'พบรายการเติมน้ำมันที่วัน เวลา และยอดเงินซ้ำกันในระบบแล้ว');
        return;
      }
    }

    setIsSaving(true);
    setSyncStatus('saving');

    const payload = {
      user_id: user.id,
      vehicle_id: formData.vehicleId || null,
      refuel_date: formData.date,
      refuel_time: formData.time,
      vehicle_type: formData.vehicleType,
      vehicle_name: formData.vehicleName.trim(),
      license_plate: formData.licensePlate.trim().toUpperCase(),
      station: formData.station,
      fuel_type: formData.fuelType,
      price_per_liter: price,
      liters,
      total_cost: totalCost,
      odometer,
      notes: formData.notes.trim(),
      receipt_url: formData.receiptImage || ''
    };

    try {
      if (editingId) {
        await supabase.update(
          'fuel_logs',
          `id=eq.${encodeURIComponent(editingId)}&user_id=eq.${encodeURIComponent(user.id)}`,
          payload,
          accessToken
        );
        showToast('success', 'อัปเดตข้อมูลลง Supabase สำเร็จแล้ว');
        setEditingId(null);
      } else {
        await supabase.insert('fuel_logs', [payload], accessToken);
        showToast('success', 'บันทึกการเติมน้ำมันลง Supabase สำเร็จ');
      }

      setFormData({
        ...initialFormState,
        date: getTodayDateString(),
        time: getCurrentTimeString()
      });
      setFormErrors({});
      await fetchAllCloudData();
      setActiveTab('history');
    } catch (err) {
      console.error('Save log error:', err);
      setSyncStatus('error');
      showToast('error', 'บันทึกไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตและตาราง Supabase');
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartEdit = (record) => {
    setEditingId(record.id);
    setFormData({
      vehicleId: record.vehicleId || '',
      date: record.date || getTodayDateString(),
      time: record.time || getCurrentTimeString(),
      vehicleType: record.vehicleType || 'car',
      vehicleName: record.vehicleName || '',
      licensePlate: record.licensePlate || '',
      station: record.station || STATIONS[0],
      fuelType: record.fuelType || FUEL_TYPES[0],
      pricePerLiter: String(record.pricePerLiter || ''),
      totalCost: String(record.totalCost || ''),
      odometer: record.odometer ? String(record.odometer) : '',
      notes: record.notes || '',
      receiptImage: record.receiptImage || ''
    });
    setFormErrors({});
    setActiveTab('record');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !user || !accessToken || !supabase || isDeleting) return;
    if (!isOnline) {
      showToast('error', 'ไม่สามารถลบได้ขณะออฟไลน์');
      return;
    }
    setIsDeleting(true);
    setSyncStatus('saving');
    try {
      await supabase.remove(
        'fuel_logs',
        `id=eq.${encodeURIComponent(deleteTarget.id)}&user_id=eq.${encodeURIComponent(user.id)}`,
        accessToken
      );
      showToast('success', 'ลบรายการออกจาก Supabase เรียบร้อยแล้ว');
      setDeleteTarget(null);
      await fetchAllCloudData();
    } catch {
      setSyncStatus('error');
      showToast('error', 'ไม่สามารถลบรายการได้ กรุณาลองใหม่');
    } finally {
      setIsDeleting(false);
    }
  };

  const exportCSV = () => {
    if (enrichedLogs.length === 0) {
      showToast('info', 'ยังไม่มีข้อมูลสำหรับ Export');
      return;
    }
    const headers = [
      'วันที่', 'เวลา', 'ประเภทรถ', 'ชื่อรถ', 'ทะเบียน', 'สถานีบริการ',
      'ประเภทน้ำมัน', 'ราคา/ลิตร', 'จำนวนลิตร', 'ยอดเงินรวม (บาท)',
      'เลขไมล์', 'ระยะทางวิ่ง (กม.)', 'อัตราสิ้นเปลือง (กม./ลิตร)', 'ต้นทุน (บาท/กม.)', 'หมายเหตุ'
    ];
    const rows = enrichedLogs.map((l) => [
      l.date,
      l.time,
      l.vehicleType === 'motorcycle' ? 'รถจักรยานยนต์' : 'รถยนต์',
      l.vehicleName || '',
      l.licensePlate || '',
      l.station,
      l.fuelType,
      l.pricePerLiter,
      l.liters,
      l.totalCost,
      l.odometer || '',
      l.distance || '',
      l.kmPerLiter || '',
      l.costPerKm || '',
      (l.notes || '').replace(/[\r\n,]+/g, ' ')
    ]);
    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fuel-tracker-${getTodayDateString()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('success', 'ดาวน์โหลดไฟล์ CSV เรียบร้อยแล้ว');
  };

  const exportExcel = () => {
    if (enrichedLogs.length === 0) {
      showToast('info', 'ยังไม่มีข้อมูลสำหรับ Export');
      return;
    }
    const tableRows = enrichedLogs
      .map(
        (l) => `<tr>
          <td>${l.date}</td>
          <td>${l.time}</td>
          <td>${l.vehicleType === 'motorcycle' ? 'รถจักรยานยนต์' : 'รถยนต์'}</td>
          <td>${l.vehicleName || '-'}</td>
          <td>${l.licensePlate || '-'}</td>
          <td>${l.station}</td>
          <td>${l.fuelType}</td>
          <td>${l.pricePerLiter}</td>
          <td>${l.liters}</td>
          <td>${l.totalCost}</td>
          <td>${l.odometer || ''}</td>
          <td>${l.distance || ''}</td>
          <td>${l.kmPerLiter || ''}</td>
          <td>${l.costPerKm || ''}</td>
          <td>${l.notes || ''}</td>
        </tr>`
      )
      .join('');

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8" /></head>
      <body>
        <table border="1">
          <thead>
            <tr style="background:#0f172a;color:#ffffff;font-weight:bold;">
              <th>วันที่</th><th>เวลา</th><th>ประเภทรถ</th><th>ชื่อรถ</th><th>ทะเบียน</th>
              <th>สถานีบริการ</th><th>ประเภทน้ำมัน</th><th>ราคา/ลิตร</th><th>จำนวนลิตร</th>
              <th>ยอดเงินรวม</th><th>เลขไมล์</th><th>ระยะทาง (กม.)</th>
              <th>กม./ลิตร</th><th>บาท/กม.</th><th>หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
      </body>
      </html>`;

    const blob = new Blob(['\uFEFF', html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fuel-tracker-${getTodayDateString()}.xls`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('success', 'ดาวน์โหลดไฟล์ Excel เรียบร้อยแล้ว');
  };

  const handleCopyText = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(key);
      showToast('success', 'คัดลอกเรียบร้อยแล้ว');
      setTimeout(() => setCopiedType(''), 2000);
    } catch {
      showToast('error', 'ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาเลือกข้อความแล้วคัดลอกเอง');
    }
  };

  const calculatedLiters = useMemo(() => {
    const p = parseFloat(formData.pricePerLiter);
    const c = parseFloat(formData.totalCost);
    if (isNaN(p) || isNaN(c) || p <= 0 || c <= 0) return 0;
    return Math.round((c / p) * 1000) / 1000;
  }, [formData.pricePerLiter, formData.totalCost]);

  const navItems = [
    { id: 'dashboard', label: 'ภาพรวม', icon: LayoutDashboard },
    { id: 'record', label: editingId ? 'แก้ไข' : 'บันทึก', icon: PlusCircle },
    { id: 'history', label: 'ประวัติ', icon: History },
    { id: 'vehicles', label: 'รถของฉัน', icon: Car },
    { id: 'reports', label: 'รายงาน', icon: BarChart3 },
    { id: 'cloud', label: 'Cloud', icon: Database }
  ];

  // ============================================================================
  // 9. RENDER UI
  // ============================================================================
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col md:flex-row font-sans">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-64 bg-slate-900 text-white shrink-0 sticky top-0 h-screen">
        <div className="p-6 border-b border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/30">
            <Fuel className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-tight leading-none">Fuel Tracker</h1>
            <p className="text-xs text-slate-400 mt-1">Cloud Fuel Management</p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User / Sync Footer */}
        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="flex items-center justify-between text-xs px-2">
            <span className="text-slate-400">สถานะ Cloud</span>
            <button
              onClick={fetchAllCloudData}
              disabled={!user}
              title="กดเพื่อซิงค์ข้อมูลล่าสุด"
              className={`inline-flex items-center gap-1.5 font-medium ${
                syncStatus === 'synced'
                  ? 'text-emerald-400'
                  : syncStatus === 'saving' || syncStatus === 'loading'
                  ? 'text-blue-400'
                  : syncStatus === 'offline'
                  ? 'text-amber-400'
                  : 'text-rose-400'
              }`}
            >
              {syncStatus === 'synced' && <CheckCircle2 className="w-3.5 h-3.5" />}
              {(syncStatus === 'saving' || syncStatus === 'loading') && (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              )}
              {syncStatus === 'offline' && <WifiOff className="w-3.5 h-3.5" />}
              {(syncStatus === 'error' || syncStatus === 'idle') && (
                <AlertCircle className="w-3.5 h-3.5" />
              )}
              {syncStatus === 'synced'
                ? 'ซิงค์แล้ว'
                : syncStatus === 'saving'
                ? 'กำลังบันทึก...'
                : syncStatus === 'loading'
                ? 'กำลังโหลด...'
                : syncStatus === 'offline'
                ? 'ออฟไลน์'
                : isSupabaseConfigured
                ? 'ยังไม่เข้าสู่ระบบ'
                : 'รอตั้งค่า Key'}
            </button>
          </div>

          {user ? (
            <div className="bg-slate-800/80 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-blue-600/20 text-blue-400 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">{user.email}</p>
                  <p className="text-[10px] text-slate-400">Supabase Auth</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full py-2 px-3 rounded-lg bg-slate-700 hover:bg-rose-600 text-xs font-medium text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                ออกจากระบบ
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowAuthModal(true)}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              เข้าสู่ระบบ / สมัครสมาชิก
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden bg-slate-900 text-white px-4 py-3.5 flex items-center justify-between sticky top-0 z-30 shadow-md">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
            <Fuel className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-base leading-none">Fuel Tracker</h1>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {syncStatus === 'synced'
                ? 'ซิงค์ Supabase แล้ว'
                : syncStatus === 'saving'
                ? 'กำลังบันทึก...'
                : syncStatus === 'offline'
                ? 'ออฟไลน์'
                : 'Cloud Sync'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {user && (
            <button
              onClick={fetchAllCloudData}
              className="p-2 rounded-lg bg-slate-800 border border-slate-700 text-blue-400"
              title="ซิงค์ข้อมูล"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'loading' ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            onClick={() => (user ? handleLogout() : setShowAuthModal(true))}
            className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-medium flex items-center gap-1.5 border border-slate-700"
          >
            {user ? (
              <>
                <LogOut className="w-3.5 h-3.5 text-rose-400" />
                <span>ออก</span>
              </>
            ) : (
              <>
                <User className="w-3.5 h-3.5 text-blue-400" />
                <span>เข้าสู่ระบบ</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 pb-24 md:pb-8 px-4 md:px-8 py-6 max-w-6xl w-full mx-auto">
        {(!isSupabaseConfigured || dataError) && (
          <div className="mb-5 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold">
                  {!isSupabaseConfigured ? 'ยังไม่ได้ตั้งค่า Supabase Publishable Key' : 'แจ้งเตือนการเชื่อมต่อ'}
                </p>
                <p className="text-amber-800 text-xs mt-0.5">
                  {dataError ||
                    'กรุณานำ Publishable Key จากหน้า Supabase มาใส่ในแท็บ Cloud เพื่อเริ่มบันทึกข้อมูลลงฐานข้อมูลจริง'}
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('cloud')}
              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0"
            >
              ตั้งค่า Supabase
            </button>
          </div>
        )}

        {isSupabaseConfigured && authReady && !user && activeTab !== 'cloud' && (
          <div className="mb-6 p-6 rounded-2xl bg-gradient-to-r from-slate-900 to-blue-950 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg">
            <div>
              <h2 className="text-lg font-bold">เข้าสู่ระบบเพื่อซิงค์ข้อมูลการเติมน้ำมันของคุณ</h2>
              <p className="text-slate-300 text-sm mt-1">
                ข้อมูลทั้งหมดจะถูกเก็บแยกตามบัญชีของคุณอย่างปลอดภัยบน Supabase Cloud เปิดดูได้ทั้งมือถือและคอมพิวเตอร์
              </p>
            </div>
            <button
              onClick={() => setShowAuthModal(true)}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 font-semibold text-sm flex items-center gap-2 shrink-0 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              เข้าสู่ระบบ / สมัครสมาชิก
            </button>
          </div>
        )}

        {/* TAB 1: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">ภาพรวมการเติมน้ำมัน</h2>
                <p className="text-sm text-slate-500">สรุปค่าใช้จ่าย ปริมาณน้ำมัน และอัตราสิ้นเปลืองทั้งหมด</p>
              </div>
              <button
                onClick={() => {
                  setEditingId(null);
                  setFormData({ ...initialFormState, date: getTodayDateString(), time: getCurrentTimeString() });
                  setActiveTab('record');
                }}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <PlusCircle className="w-4 h-4" />
                บันทึกการเติมน้ำมัน
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>ยอดเติมทั้งหมด</span>
                  <Wallet className="w-4 h-4 text-blue-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  ฿{formatCurrency(dashboardStats.totalCost)}
                </p>
                <p className="text-xs text-slate-400 mt-1">{dashboardStats.totalRecords} รายการ</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>ค่าใช้จ่ายเดือนนี้</span>
                  <Calendar className="w-4 h-4 text-indigo-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  ฿{formatCurrency(dashboardStats.currentMonthCost)}
                </p>
                <p className="text-xs text-slate-400 mt-1">เดือนปัจจุบัน</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>จำนวนลิตรทั้งหมด</span>
                  <Droplets className="w-4 h-4 text-sky-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {formatNumber(dashboardStats.totalLiters, 2)}{' '}
                  <span className="text-sm font-normal text-slate-500">ลิตร</span>
                </p>
                <p className="text-xs text-slate-400 mt-1">สะสมทั้งหมด</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>ราคาเฉลี่ย/ลิตร</span>
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  ฿{formatCurrency(dashboardStats.avgPricePerLiter)}
                </p>
                <p className="text-xs text-slate-400 mt-1">บาท / ลิตร</p>
              </div>

              <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-sm">
                <div className="flex items-center justify-between text-slate-300 text-xs font-medium">
                  <span>อัตราสิ้นเปลืองเฉลี่ย</span>
                  <Gauge className="w-4 h-4 text-blue-400" />
                </div>
                <p className="text-2xl font-bold mt-2">
                  {dashboardStats.avgKmPerLiter > 0 ? formatNumber(dashboardStats.avgKmPerLiter, 2) : '-'}
                  <span className="text-xs font-normal text-slate-300 ml-1">กม./ลิตร</span>
                </p>
                <p className="text-xs text-blue-300 mt-1">
                  {dashboardStats.avgCostPerKm > 0
                    ? `เฉลี่ย ${formatNumber(dashboardStats.avgCostPerKm, 2)} บาท/กม.`
                    : 'กรอกเลขไมล์ 2 รอบขึ้นไป'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <h3 className="font-bold text-slate-900 mb-4">กราฟค่าใช้จ่ายรายเดือน (6 เดือนล่าสุด)</h3>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                      <Tooltip
                        formatter={(value) => [`฿${formatCurrency(value)}`, '']}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                      />
                      <Legend />
                      <Bar dataKey="car" name="รถยนต์" fill="#2563eb" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="motorcycle" name="รถจักรยานยนต์" fill="#0f172a" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-slate-900">สรุปรายคัน</h3>
                  <button
                    onClick={() => setActiveTab('vehicles')}
                    className="text-xs text-blue-600 font-semibold hover:underline"
                  >
                    จัดการรถ
                  </button>
                </div>
                {vehicleSummaries.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-slate-400">
                    <Car className="w-10 h-10 mb-2 opacity-40" />
                    <p className="text-sm">ยังไม่มีข้อมูลรถหรือประวัติเติมน้ำมัน</p>
                  </div>
                ) : (
                  <div className="space-y-3 overflow-y-auto max-h-72 pr-1">
                    {vehicleSummaries.map((v) => (
                      <div
                        key={v.key}
                        className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {v.vehicleType === 'motorcycle' ? (
                              <Bike className="w-4 h-4 text-slate-700 shrink-0" />
                            ) : (
                              <Car className="w-4 h-4 text-blue-600 shrink-0" />
                            )}
                            <p className="font-semibold text-sm text-slate-900 truncate">{v.name}</p>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            ทะเบียน: {v.licensePlate} • {v.count} ครั้ง
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-bold text-sm text-slate-900">฿{formatCurrency(v.totalCost)}</p>
                          <p className="text-xs text-blue-600 font-medium">
                            {v.avgKmPerLiter > 0 ? `${formatNumber(v.avgKmPerLiter, 1)} กม./ลิตร` : '- กม./ลิตร'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-slate-900">ประวัติการเติมน้ำมันล่าสุด</h3>
                <button
                  onClick={() => setActiveTab('history')}
                  className="text-xs text-blue-600 font-semibold hover:underline"
                >
                  ดูทั้งหมด
                </button>
              </div>
              {enrichedLogs.length === 0 ? (
                <div className="text-center py-10 text-slate-400">
                  <Fuel className="w-10 h-10 mx-auto mb-2 opacity-40" />
                  <p className="text-sm">ยังไม่มีประวัติการเติมน้ำมัน เริ่มบันทึกครั้งแรกได้เลย</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {enrichedLogs.slice(0, 5).map((item) => (
                    <div key={item.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            item.vehicleType === 'motorcycle'
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-blue-50 text-blue-600'
                          }`}
                        >
                          {item.vehicleType === 'motorcycle' ? (
                            <Bike className="w-5 h-5" />
                          ) : (
                            <Car className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-slate-900 truncate">
                            {item.station} • {item.fuelType}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {formatDateThai(item.date)} {item.time} น.
                            {item.licensePlate ? ` • ${item.licensePlate}` : ''}
                            {item.kmPerLiter ? ` • ${formatNumber(item.kmPerLiter, 2)} กม./ลิตร` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-slate-900">฿{formatCurrency(item.totalCost)}</p>
                        <p className="text-xs text-slate-500">{formatNumber(item.liters, 2)} ลิตร</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: RECORD / EDIT FUEL LOG */}
        {activeTab === 'record' && (
          <div className="max-w-3xl mx-auto">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">
                  {editingId ? 'แก้ไขรายการเติมน้ำมัน' : 'บันทึกการเติมน้ำมัน'}
                </h2>
                <p className="text-sm text-slate-500">ข้อมูลจะถูกบันทึกลง Supabase Cloud ทันที</p>
              </div>
              {editingId && (
                <button
                  onClick={() => {
                    setEditingId(null);
                    setFormData({ ...initialFormState, date: getTodayDateString(), time: getCurrentTimeString() });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold"
                >
                  ยกเลิกการแก้ไข
                </button>
              )}
            </div>

            <form
              onSubmit={handleSaveRecord}
              className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-5"
            >
              {vehicles.length > 0 && (
                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-100">
                  <label className="block text-xs font-semibold text-blue-900 mb-2">
                    เลือกรถที่ลงทะเบียนไว้ (เติมข้อมูลอัตโนมัติ)
                  </label>
                  <select
                    value={formData.vehicleId}
                    onChange={(e) => handleSelectRegisteredVehicle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-blue-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">-- กรอกข้อมูลรถเอง / ไม่ระบุคัน --</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vehicleType === 'motorcycle' ? '🏍️' : '🚗'} {v.name} ({v.licensePlate}) - {v.defaultFuelType}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">ประเภทรถ</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, vehicleType: 'car' }))}
                    className={`py-3 px-4 rounded-xl border-2 font-semibold text-sm flex items-center justify-center gap-2 transition-all ${
                      formData.vehicleType === 'car'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Car className="w-5 h-5" />
                    รถยนต์
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, vehicleType: 'motorcycle' }))}
                    className={`py-3 px-4 rounded-xl border-2 font-semibold text-sm flex items-center justify-center gap-2 transition-all ${
                      formData.vehicleType === 'motorcycle'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Bike className="w-5 h-5" />
                    รถจักรยานยนต์
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">ชื่อ/รุ่นรถ (ถ้ามี)</label>
                  <input
                    type="text"
                    value={formData.vehicleName}
                    onChange={(e) => setFormData((prev) => ({ ...prev, vehicleName: e.target.value }))}
                    placeholder="เช่น Honda City, Wave 125i"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">หมายเลขทะเบียน</label>
                  <input
                    type="text"
                    value={formData.licensePlate}
                    onChange={(e) => setFormData((prev) => ({ ...prev, licensePlate: e.target.value }))}
                    placeholder="เช่น กข 1234"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> วันที่เติมน้ำมัน *
                  </label>
                  <input
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData((prev) => ({ ...prev, date: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                  {formErrors.date && <p className="text-xs text-rose-600 mt-1">{formErrors.date}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> เวลาเติมน้ำมัน *
                  </label>
                  <input
                    type="time"
                    value={formData.time}
                    onChange={(e) => setFormData((prev) => ({ ...prev, time: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                  {formErrors.time && <p className="text-xs text-rose-600 mt-1">{formErrors.time}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> สถานีบริการน้ำมัน *
                  </label>
                  <select
                    value={formData.station}
                    onChange={(e) => setFormData((prev) => ({ ...prev, station: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {STATIONS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5" /> ประเภทน้ำมัน *
                  </label>
                  <select
                    value={formData.fuelType}
                    onChange={(e) => setFormData((prev) => ({ ...prev, fuelType: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {FUEL_TYPES.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">ราคาต่อลิตร (บาท) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.pricePerLiter}
                    onChange={(e) => setFormData((prev) => ({ ...prev, pricePerLiter: e.target.value }))}
                    placeholder="เช่น 37.93"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                  {formErrors.pricePerLiter && (
                    <p className="text-xs text-rose-600 mt-1">{formErrors.pricePerLiter}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">ยอดเงินที่จ่าย (บาท) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.totalCost}
                    onChange={(e) => setFormData((prev) => ({ ...prev, totalCost: e.target.value }))}
                    placeholder="เช่น 100, 500, 1000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                  {formErrors.totalCost && <p className="text-xs text-rose-600 mt-1">{formErrors.totalCost}</p>}
                </div>
                <div className="bg-slate-900 text-white rounded-xl p-3 flex flex-col justify-center">
                  <span className="text-[11px] text-slate-400">จำนวนลิตร (คำนวณอัตโนมัติ)</span>
                  <span className="text-xl font-bold text-blue-400 mt-0.5">
                    {formatNumber(calculatedLiters, 3)}{' '}
                    <span className="text-sm font-normal text-slate-300">ลิตร</span>
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                  <Gauge className="w-3.5 h-3.5" /> เลขไมล์ปัจจุบัน (กม.)
                  {formEfficiencyPreview.prevOdo && (
                    <span className="ml-2 text-blue-600 font-normal">
                      (รอบก่อนหน้า: {formatNumber(formEfficiencyPreview.prevOdo, 1)} กม.)
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={formData.odometer}
                  onChange={(e) => setFormData((prev) => ({ ...prev, odometer: e.target.value }))}
                  placeholder="กรอกเลขไมล์เพื่อคำนวณ กม./ลิตร อัตโนมัติ"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {formErrors.odometer && <p className="text-xs text-rose-600 mt-1">{formErrors.odometer}</p>}

                {formEfficiencyPreview.distance && (
                  <div className="mt-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center gap-4 text-xs text-emerald-900">
                    <span>
                      ระยะทางวิ่ง: <strong>{formatNumber(formEfficiencyPreview.distance, 1)} กม.</strong>
                    </span>
                    {formEfficiencyPreview.kmPerLiter && (
                      <span>
                        อัตราสิ้นเปลือง:{' '}
                        <strong>{formatNumber(formEfficiencyPreview.kmPerLiter, 2)} กม./ลิตร</strong>
                      </span>
                    )}
                    {formEfficiencyPreview.costPerKm && (
                      <span>
                        ต้นทุน: <strong>{formatNumber(formEfficiencyPreview.costPerKm, 2)} บาท/กม.</strong>
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" /> หมายเหตุ
                </label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="เช่น เติมเต็มถัง, เดินทางต่างจังหวัด"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5" /> แนบรูปใบเสร็จ (ถ้ามี)
                </label>
                <div className="flex items-center gap-4">
                  <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/50 text-xs font-semibold text-slate-600 flex items-center gap-2 transition-colors">
                    <ImageIcon className="w-4 h-4 text-blue-600" />
                    เลือกรูปใบเสร็จ
                    <input type="file" accept="image/*" onChange={handleReceiptChange} className="hidden" />
                  </label>
                  {formData.receiptImage && (
                    <div className="relative">
                      <img
                        src={formData.receiptImage}
                        alt="Receipt preview"
                        onClick={() => setPreviewImage(formData.receiptImage)}
                        className="w-14 h-14 object-cover rounded-xl border border-slate-200 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, receiptImage: '' }))}
                        className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 transition-all"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    กำลังบันทึกลง Cloud...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    {editingId ? 'บันทึกการแก้ไข' : 'บันทึกการเติมน้ำมันลง Cloud'}
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: HISTORY & MANAGEMENT */}
        {activeTab === 'history' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">ประวัติการเติมน้ำมัน</h2>
                <p className="text-sm text-slate-500">ทั้งหมด {filteredLogs.length} รายการ</p>
              </div>
              <button
                onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 hover:bg-slate-50"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                {sortOrder === 'desc' ? 'ใหม่สุด → เก่าสุด' : 'เก่าสุด → ใหม่สุด'}
              </button>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาปั๊ม, ทะเบียนรถ, ชื่อรถ, หมายเหตุ..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <select
                  value={filterVehicleType}
                  onChange={(e) => setFilterVehicleType(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  <option value="all">รถทุกประเภท</option>
                  <option value="car">รถยนต์</option>
                  <option value="motorcycle">รถจักรยานยนต์</option>
                </select>

                <select
                  value={filterVehicleId}
                  onChange={(e) => setFilterVehicleId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  <option value="all">ทุกทะเบียนรถ</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.licensePlate})
                    </option>
                  ))}
                </select>

                <select
                  value={filterFuelType}
                  onChange={(e) => setFilterFuelType(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  <option value="all">น้ำมันทุกประเภท</option>
                  {FUEL_TYPES.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>

                <input
                  type="date"
                  value={filterDateFrom}
                  onChange={(e) => setFilterDateFrom(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  title="ตั้งแต่วันที่"
                />
                <input
                  type="date"
                  value={filterDateTo}
                  onChange={(e) => setFilterDateTo(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  title="ถึงวันที่"
                />
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="bg-white p-12 rounded-2xl border border-slate-200/80 text-center text-slate-400">
                <History className="w-10 h-10 mx-auto mb-2 opacity-40" />
                <p className="text-sm">ไม่พบรายการเติมน้ำมันที่ตรงกับเงื่อนไข</p>
              </div>
            ) : (
              <>
                <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                        <th className="py-3.5 px-4 font-semibold">วัน / เวลา</th>
                        <th className="py-3.5 px-4 font-semibold">รถ / ทะเบียน</th>
                        <th className="py-3.5 px-4 font-semibold">ปั๊ม / น้ำมัน</th>
                        <th className="py-3.5 px-4 font-semibold text-right">ลิตร / ราคา</th>
                        <th className="py-3.5 px-4 font-semibold text-right">ยอดรวม</th>
                        <th className="py-3.5 px-4 font-semibold text-right">ไมล์ / กม.ต่อลิตร</th>
                        <th className="py-3.5 px-4 font-semibold text-center">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredLogs.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <p className="font-medium text-slate-900">{formatDateThai(item.date)}</p>
                            <p className="text-xs text-slate-400">{item.time} น.</p>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5">
                              {item.vehicleType === 'motorcycle' ? (
                                <Bike className="w-4 h-4 text-slate-700" />
                              ) : (
                                <Car className="w-4 h-4 text-blue-600" />
                              )}
                              <span className="font-medium text-slate-900">
                                {item.vehicleName || (item.vehicleType === 'motorcycle' ? 'มอเตอร์ไซค์' : 'รถยนต์')}
                              </span>
                            </div>
                            {item.licensePlate && (
                              <span className="text-xs text-slate-500">{item.licensePlate}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-slate-900">{item.station}</p>
                            <p className="text-xs text-slate-500">{item.fuelType}</p>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <p className="font-medium text-slate-900">{formatNumber(item.liters, 2)} ลิตร</p>
                            <p className="text-xs text-slate-400">฿{formatCurrency(item.pricePerLiter)}/ล.</p>
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-slate-900 whitespace-nowrap">
                            ฿{formatCurrency(item.totalCost)}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <p className="text-slate-700">
                              {item.odometer ? `${formatNumber(item.odometer, 0)} กม.` : '-'}
                            </p>
                            {item.kmPerLiter && (
                              <p className="text-xs font-semibold text-emerald-600">
                                {formatNumber(item.kmPerLiter, 2)} กม./ลิตร
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-center gap-1.5">
                              {item.receiptImage && (
                                <button
                                  onClick={() => setPreviewImage(item.receiptImage)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                                  title="ดูใบเสร็จ"
                                >
                                  <ImageIcon className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                onClick={() => handleStartEdit(item)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                                title="แก้ไข"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => setDeleteTarget(item)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                                title="ลบ"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden space-y-3">
                  {filteredLogs.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                              item.vehicleType === 'motorcycle'
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-blue-50 text-blue-600'
                            }`}
                          >
                            {item.vehicleType === 'motorcycle' ? (
                              <Bike className="w-4 h-4" />
                            ) : (
                              <Car className="w-4 h-4" />
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-sm text-slate-900">{item.station}</p>
                            <p className="text-xs text-slate-500">
                              {formatDateThai(item.date)} • {item.time} น.
                            </p>
                          </div>
                        </div>
                        <p className="font-bold text-base text-blue-600">฿{formatCurrency(item.totalCost)}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl">
                        <div>
                          <span className="text-slate-400">น้ำมัน:</span>{' '}
                          <span className="font-medium text-slate-800">{item.fuelType}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">ปริมาณ:</span>{' '}
                          <span className="font-medium text-slate-800">
                            {formatNumber(item.liters, 2)} ล. (฿{formatCurrency(item.pricePerLiter)})
                          </span>
                        </div>
                        {(item.vehicleName || item.licensePlate) && (
                          <div>
                            <span className="text-slate-400">รถ:</span>{' '}
                            <span className="font-medium text-slate-800">
                              {item.vehicleName} {item.licensePlate}
                            </span>
                          </div>
                        )}
                        {item.kmPerLiter && (
                          <div>
                            <span className="text-slate-400">สิ้นเปลือง:</span>{' '}
                            <span className="font-semibold text-emerald-600">
                              {formatNumber(item.kmPerLiter, 2)} กม./ลิตร
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        {item.receiptImage && (
                          <button
                            onClick={() => setPreviewImage(item.receiptImage)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-medium text-slate-700 flex items-center gap-1"
                          >
                            <ImageIcon className="w-3.5 h-3.5" /> ใบเสร็จ
                          </button>
                        )}
                        <button
                          onClick={() => handleStartEdit(item)}
                          className="px-3 py-1.5 rounded-lg bg-blue-50 text-xs font-medium text-blue-700 flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> แก้ไข
                        </button>
                        <button
                          onClick={() => setDeleteTarget(item)}
                          className="px-3 py-1.5 rounded-lg bg-rose-50 text-xs font-medium text-rose-700 flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> ลบ
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: MY VEHICLES */}
        {activeTab === 'vehicles' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1">
              <form
                onSubmit={handleSaveVehicle}
                className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-lg text-slate-900">
                    {editingVehicleId ? 'แก้ไขข้อมูลรถ' : 'เพิ่มรถคันใหม่'}
                  </h2>
                  {editingVehicleId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingVehicleId(null);
                        setVehicleForm(initialVehicleForm);
                      }}
                      className="text-xs text-slate-500 hover:underline"
                    >
                      ยกเลิก
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setVehicleForm((p) => ({ ...p, vehicleType: 'car' }))}
                    className={`py-2.5 rounded-xl border-2 text-xs font-semibold flex items-center justify-center gap-1.5 ${
                      vehicleForm.vehicleType === 'car'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Car className="w-4 h-4" /> รถยนต์
                  </button>
                  <button
                    type="button"
                    onClick={() => setVehicleForm((p) => ({ ...p, vehicleType: 'motorcycle' }))}
                    className={`py-2.5 rounded-xl border-2 text-xs font-semibold flex items-center justify-center gap-1.5 ${
                      vehicleForm.vehicleType === 'motorcycle'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Bike className="w-4 h-4" /> จักรยานยนต์
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">ชื่อ / รุ่นรถ *</label>
                  <input
                    type="text"
                    value={vehicleForm.name}
                    onChange={(e) => setVehicleForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="เช่น Toyota Yaris, Honda PCX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">หมายเลขทะเบียน *</label>
                  <input
                    type="text"
                    value={vehicleForm.licensePlate}
                    onChange={(e) => setVehicleForm((p) => ({ ...p, licensePlate: e.target.value }))}
                    placeholder="เช่น 1กข 9999"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">น้ำมันที่ใช้ประจำ</label>
                  <select
                    value={vehicleForm.defaultFuelType}
                    onChange={(e) => setVehicleForm((p) => ({ ...p, defaultFuelType: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {FUEL_TYPES.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={isSavingVehicle}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  {isSavingVehicle ? 'กำลังบันทึก...' : editingVehicleId ? 'บันทึกการแก้ไข' : 'เพิ่มรถลง Cloud'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 space-y-4">
              <h2 className="font-bold text-xl text-slate-900">รถที่ลงทะเบียนไว้ ({vehicles.length} คัน)</h2>
              {vehicles.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl border border-slate-200/80 text-center text-slate-400">
                  <Car className="w-10 h-10 mx-auto mb-2 opacity-40" />
                  <p className="text-sm">ยังไม่มีรถที่ลงทะเบียน เพิ่มรถของคุณเพื่อแยกคำนวณ กม./ลิตร รายคัน</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {vehicles.map((v) => {
                    const summary = vehicleSummaries.find((s) => s.id === v.id);
                    return (
                      <div
                        key={v.id}
                        className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                                v.vehicleType === 'motorcycle'
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-blue-600 text-white'
                              }`}
                            >
                              {v.vehicleType === 'motorcycle' ? (
                                <Bike className="w-5 h-5" />
                              ) : (
                                <Car className="w-5 h-5" />
                              )}
                            </div>
                            <div>
                              <h3 className="font-bold text-slate-900">{v.name}</h3>
                              <p className="text-xs font-semibold text-blue-600">{v.licensePlate}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => {
                                setEditingVehicleId(v.id);
                                setVehicleForm({
                                  name: v.name,
                                  licensePlate: v.licensePlate,
                                  vehicleType: v.vehicleType,
                                  defaultFuelType: v.defaultFuelType
                                });
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setDeleteVehicleTarget(v)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl">
                          <div>
                            <p className="text-slate-400">น้ำมันประจำ</p>
                            <p className="font-semibold text-slate-800">{v.defaultFuelType}</p>
                          </div>
                          <div>
                            <p className="text-slate-400">ยอดเติมรวม</p>
                            <p className="font-semibold text-slate-800">
                              ฿{formatCurrency(summary?.totalCost || 0)}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-400">อัตราสิ้นเปลือง</p>
                            <p className="font-semibold text-emerald-600">
                              {summary?.avgKmPerLiter
                                ? `${formatNumber(summary.avgKmPerLiter, 2)} กม./ลิตร`
                                : '-'}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-400">ต้นทุน/กม.</p>
                            <p className="font-semibold text-slate-800">
                              {summary?.avgCostPerKm ? `${formatNumber(summary.avgCostPerKm, 2)} บาท` : '-'}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: REPORTS & EXPORT */}
        {activeTab === 'reports' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">รายงานและส่งออกข้อมูล</h2>
                <p className="text-sm text-slate-500">สรุปรายวัน รายเดือน รายปี และ Export เป็น Excel / CSV</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={exportExcel}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Export Excel
                </button>
                <button
                  onClick={exportCSV}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  Export CSV
                </button>
              </div>
            </div>

            <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200">
              {[
                { id: 'daily', label: 'รายวัน' },
                { id: 'monthly', label: 'รายเดือน' },
                { id: 'yearly', label: 'รายปี' }
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setReportPeriod(p.id)}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    reportPeriod === p.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3.5 px-4 font-semibold">ช่วงเวลา</th>
                    <th className="py-3.5 px-4 font-semibold text-right">จำนวนครั้ง</th>
                    <th className="py-3.5 px-4 font-semibold text-right">จำนวนลิตรรวม</th>
                    <th className="py-3.5 px-4 font-semibold text-right">ราคาเฉลี่ย/ลิตร</th>
                    <th className="py-3.5 px-4 font-semibold text-right">ค่าใช้จ่ายรวม</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {reportRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        ยังไม่มีข้อมูลสำหรับสร้างรายงาน
                      </td>
                    </tr>
                  ) : (
                    reportRows.map((row) => (
                      <tr key={row.key}>
                        <td className="py-3.5 px-4 font-semibold text-slate-900">{row.label}</td>
                        <td className="py-3.5 px-4 text-right text-slate-600">{row.count}</td>
                        <td className="py-3.5 px-4 text-right text-slate-600">
                          {formatNumber(row.totalLiters, 2)} ลิตร
                        </td>
                        <td className="py-3.5 px-4 text-right text-slate-600">
                          ฿{formatCurrency(row.avgPrice)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-blue-600">
                          ฿{formatCurrency(row.totalCost)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: CLOUD & SQL SETUP */}
        {activeTab === 'cloud' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">ตั้งค่า Supabase Cloud & SQL Schema</h2>
              <p className="text-sm text-slate-500">
                จัดการการเชื่อมต่อฐานข้อมูล Supabase, คัดลอก SQL Schema + RLS และ PWA Manifest
              </p>
            </div>

            <form
              onSubmit={handleSaveSupabaseConfig}
              className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-2 text-slate-900 font-bold">
                <KeyRound className="w-5 h-5 text-blue-600" />
                <h3>การเชื่อมต่อ Supabase Project</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Project URL</label>
                  <input
                    type="url"
                    value={configInputUrl}
                    onChange={(e) => setConfigInputUrl(e.target.value)}
                    placeholder="https://xxxxx.supabase.co"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Publishable Key (sb_publishable_...)
                  </label>
                  <input
                    type="text"
                    value={configInputKey}
                    onChange={(e) => setConfigInputKey(e.target.value)}
                    placeholder="sb_publishable_..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                    required
                  />
                </div>
              </div>
              <div className="flex items-center justify-between flex-wrap gap-3">
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Publishable Key ปลอดภัยสำหรับใช้งานบนหน้าเว็บเมื่อเปิดใช้ RLS แล้ว
                </p>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  บันทึกและเชื่อมต่อ Supabase
                </button>
              </div>
            </form>

            <div className="bg-slate-900 text-slate-100 rounded-2xl overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <span className="text-sm font-semibold">Supabase SQL Schema + Row Level Security (RLS)</span>
                <button
                  onClick={() => handleCopyText(SUPABASE_SQL_SCHEMA, 'sql')}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold flex items-center gap-1.5"
                >
                  {copiedType === 'sql' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedType === 'sql' ? 'คัดลอกแล้ว' : 'คัดลอก SQL'}
                </button>
              </div>
              <pre className="p-5 text-xs font-mono overflow-x-auto max-h-80 text-slate-300 leading-relaxed">
                {SUPABASE_SQL_SCHEMA}
              </pre>
            </div>

            <div className="bg-slate-900 text-slate-100 rounded-2xl overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <span className="text-sm font-semibold">PWA Manifest (public/manifest.json)</span>
                <button
                  onClick={() => handleCopyText(PWA_MANIFEST_JSON, 'pwa')}
                  className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-semibold flex items-center gap-1.5"
                >
                  {copiedType === 'pwa' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedType === 'pwa' ? 'คัดลอกแล้ว' : 'คัดลอก JSON'}
                </button>
              </div>
              <pre className="p-5 text-xs font-mono overflow-x-auto text-slate-300 leading-relaxed">
                {PWA_MANIFEST_JSON}
              </pre>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-30 px-1 py-1.5 grid grid-cols-6">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1 rounded-lg text-[10px] font-medium ${
                active ? 'text-blue-600' : 'text-slate-500'
              }`}
            >
              <Icon className={`w-5 h-5 mb-0.5 ${active ? 'stroke-[2.5]' : ''}`} />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium text-white flex items-center gap-2.5 max-w-sm ${
            toast.type === 'success'
              ? 'bg-emerald-600'
              : toast.type === 'error'
              ? 'bg-rose-600'
              : 'bg-slate-900'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Auth Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl relative">
            <button
              onClick={() => setShowAuthModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                <Fuel className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-slate-900">
                  {authMode === 'login' ? 'เข้าสู่ระบบ Fuel Tracker' : 'สมัครสมาชิกใหม่'}
                </h3>
                <p className="text-xs text-slate-500">ซิงค์ข้อมูลการเติมน้ำมันผ่าน Supabase Cloud</p>
              </div>
            </div>

            {authError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">อีเมล</label>
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)
                </label>
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm"
              >
                {authSubmitting
                  ? 'กำลังดำเนินการ...'
                  : authMode === 'login'
                  ? 'เข้าสู่ระบบ'
                  : 'สร้างบัญชีผู้ใช้'}
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode(authMode === 'login' ? 'register' : 'login');
                    setAuthError('');
                  }}
                  className="text-xs text-blue-600 font-semibold hover:underline"
                >
                  {authMode === 'login' ? 'ยังไม่มีบัญชี? สมัครสมาชิก' : 'มีบัญชีแล้ว? เข้าสู่ระบบ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Fuel Log Confirm Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-xl space-y-4">
            <h3 className="font-bold text-lg text-slate-900">ยืนยันการลบรายการ</h3>
            <p className="text-sm text-slate-600">
              คุณต้องการลบรายการเติมน้ำมันที่ <strong>{deleteTarget.station}</strong> วันที่{' '}
              <strong>{formatDateThai(deleteTarget.date)}</strong> ยอด{' '}
              <strong>฿{formatCurrency(deleteTarget.totalCost)}</strong> ใช่หรือไม่?
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-medium"
              >
                ยกเลิก
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold"
              >
                {isDeleting ? 'กำลังลบ...' : 'ยืนยันลบ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Vehicle Confirm Modal */}
      {deleteVehicleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-xl space-y-4">
            <h3 className="font-bold text-lg text-slate-900">ยืนยันการลบข้อมูลรถ</h3>
            <p className="text-sm text-slate-600">
              คุณต้องการลบรถ <strong>{deleteVehicleTarget.name}</strong> ({deleteVehicleTarget.licensePlate})
              ใช่หรือไม่? (ประวัติการเติมน้ำมันเดิมจะยังคงอยู่)
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setDeleteVehicleTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-medium"
              >
                ยกเลิก
              </button>
              <button
                onClick={handleConfirmDeleteVehicle}
                disabled={isDeletingVehicle}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold"
              >
                {isDeletingVehicle ? 'กำลังลบ...' : 'ยืนยันลบ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Receipt Preview Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 cursor-pointer"
        >
          <div className="relative max-w-2xl max-h-[90vh]">
            <img
              src={previewImage}
              alt="Receipt Fullscreen"
              className="max-w-full max-h-[85vh] rounded-xl object-contain"
            />
            <button
              onClick={() => setPreviewImage(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}