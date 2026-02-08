
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { AppTab, CarStats, OBDConnectionState, ServiceCenter, VehicleInfo, MaintenanceRecord } from './types';
import { obdManager } from './services/obdService';
import { analyzeDiagnosticCodes, findNearbyServiceCenters, findTowingServices, chatWithAi } from './services/geminiService';
import { 
  Activity, 
  AlertTriangle, 
  Bluetooth, 
  BluetoothConnected, 
  ChevronRight, 
  Cpu, 
  MapPin, 
  Navigation, 
  Settings, 
  Wrench, 
  Zap,
  MessageSquare,
  Car,
  Send,
  Loader2,
  X,
  Check,
  Phone,
  Share2,
  AlertCircle,
  Calendar,
  Plus,
  Trash2,
  RefreshCcw,
  Gauge,
  Printer,
  TrendingUp,
  FileText
} from 'lucide-react';

// Real-time Line Graph Component using SVG
const LiveGraph: React.FC<{ data: number[], color: string, label: string, max: number }> = ({ data, color, label, max }) => {
  const width = 300;
  const height = 80;
  const points = useMemo(() => {
    if (data.length < 2) return "";
    return data.map((val, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - (Math.min(val, max) / max) * height;
      return `${x},${y}`;
    }).join(" ");
  }, [data, max]);

  return (
    <div className="space-y-2">
      <div className="flex justify-between items-end px-1">
        <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">{label}</span>
        <span className="text-[10px] text-gray-400 tabular-nums">{Math.round(data[data.length - 1] || 0)}</span>
      </div>
      <div className="h-20 w-full relative overflow-hidden bg-white/5 rounded-xl border border-white/5">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full preserve-3d" preserveAspectRatio="none">
          <polyline
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={points}
            className="transition-all duration-300 ease-linear"
          />
          <path
            d={`M 0 ${height} L ${points} L ${width} ${height} Z`}
            fill={`url(#gradient-${label.replace(/\s+/g, '-')})`}
            className="opacity-20"
          />
          <defs>
            <linearGradient id={`gradient-${label.replace(/\s+/g, '-')}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={color} />
              <stop offset="100%" stopColor="transparent" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    </div>
  );
};

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AppTab>(AppTab.DASHBOARD);
  const [stats, setStats] = useState<CarStats | null>(null);
  const [history, setHistory] = useState<{ rpm: number[], speed: number[] }>({ rpm: [], speed: [] });
  
  const [vehicle, setVehicle] = useState<VehicleInfo>(() => {
    const saved = localStorage.getItem('vehicle_info');
    return saved ? JSON.parse(saved) : { brand: '', model: '', year: '', emergencyPhone: '', initialMileage: 45000 };
  });
  
  const [maintenance, setMaintenance] = useState<MaintenanceRecord[]>(() => {
    const saved = localStorage.getItem('maintenance_info');
    return saved ? JSON.parse(saved) : [
      { id: '1', title: 'تغيير زيت المحرك', interval: 5000, lastPerformedMileage: 45000 },
      { id: '2', title: 'فحص الفرامل', interval: 20000, lastPerformedMileage: 40000 },
      { id: '3', title: 'تغيير الإطارات', interval: 40000, lastPerformedMileage: 10000 }
    ];
  });

  const [isEditingVehicle, setIsEditingVehicle] = useState(!vehicle.brand);
  const [tempVehicle, setTempVehicle] = useState<VehicleInfo>(vehicle);
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTask, setNewTask] = useState<Omit<MaintenanceRecord, 'id'>>({ title: '', interval: 5000, lastPerformedMileage: 45000 });

  const [connection, setConnection] = useState<OBDConnectionState>({
    isConnected: false,
    isConnecting: false,
    deviceName: null,
    error: null,
  });

  const [aiAnalysis, setAiAnalysis] = useState<{
    explanation: string;
    recommendations: string[];
    severity: 'Safe' | 'Warning' | 'Urgent';
  } | null>(null);

  const [serviceInfo, setServiceInfo] = useState<{
    centers: ServiceCenter[];
    summary: string;
  } | null>(null);

  const [towingInfo, setTowingInfo] = useState<{
    services: ServiceCenter[];
    summary: string;
  } | null>(null);

  const [chatMessages, setChatMessages] = useState<{role: 'user' | 'ai', text: string}[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Update history when stats change
  useEffect(() => {
    if (stats) {
      setHistory(prev => ({
        rpm: [...prev.rpm.slice(-30), stats.rpm],
        speed: [...prev.speed.slice(-30), stats.speed]
      }));
    }
  }, [stats]);

  useEffect(() => {
    localStorage.setItem('maintenance_info', JSON.stringify(maintenance));
  }, [maintenance]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleSaveVehicle = () => {
    setVehicle(tempVehicle);
    localStorage.setItem('vehicle_info', JSON.stringify(tempVehicle));
    setIsEditingVehicle(false);
    if (connection.isConnected) {
        obdManager.startStreaming(Number(tempVehicle.initialMileage || 0), setStats);
    }
  };

  const handleAddTask = () => {
    const record: MaintenanceRecord = { ...newTask, id: Date.now().toString() };
    setMaintenance([...maintenance, record]);
    setIsAddingTask(false);
    setNewTask({ title: '', interval: 5000, lastPerformedMileage: Math.round(stats?.mileage || vehicle.initialMileage || 45000) });
  };

  const handleDeleteTask = (id: string) => {
    setMaintenance(maintenance.filter(t => t.id !== id));
  };

  const handleResetTask = (id: string) => {
    setMaintenance(maintenance.map(t => t.id === id ? { ...t, lastPerformedMileage: Math.round(stats?.mileage || vehicle.initialMileage || 0) } : t));
  };

  const handleConnect = async () => {
    setConnection(prev => ({ ...prev, isConnecting: true, error: null }));
    try {
      const deviceName = await obdManager.connect();
      setConnection({
        isConnected: true,
        isConnecting: false,
        deviceName,
        error: null,
      });
      obdManager.startStreaming(Number(vehicle.initialMileage || 0), setStats);
    } catch (err: any) {
      setConnection(prev => ({ 
        ...prev, 
        isConnecting: false, 
        error: err.message || "فشل الاتصال بالبلوتوث" 
      }));
    }
  };

  const handleScan = async () => {
    setLoading(true);
    try {
      const codes = await obdManager.getDiagnosticCodes();
      const analysis = await analyzeDiagnosticCodes(codes, vehicle);
      setAiAnalysis(analysis);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleFindServices = async () => {
    setLoading(true);
    try {
      navigator.geolocation.getCurrentPosition(async (pos) => {
        const info = await findNearbyServiceCenters(pos.coords.latitude, pos.coords.longitude, vehicle);
        setServiceInfo(info);
        setLoading(false);
      }, (err) => {
        setConnection(prev => ({ ...prev, error: "يرجى تفعيل الموقع الجغرافي" }));
        setLoading(false);
      });
    } catch (err) {
      setLoading(false);
    }
  };

  const handleFindTowing = async () => {
    setLoading(true);
    try {
      navigator.geolocation.getCurrentPosition(async (pos) => {
        const info = await findTowingServices(pos.coords.latitude, pos.coords.longitude);
        setTowingInfo(info);
        setLoading(false);
      }, (err) => {
        setConnection(prev => ({ ...prev, error: "يرجى تفعيل الموقع الجغرافي" }));
        setLoading(false);
      });
    } catch (err) {
      setLoading(false);
    }
  };

  const sendWhatsAppAlert = (message?: string) => {
    const phone = vehicle.emergencyPhone || '';
    const text = message || `تنبيه من Y-N AUTO: سيارتك ${vehicle.brand} ${vehicle.model} تواجه مشكلة فنية محتملة. يرجى الفحص فوراً.`;
    const url = `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  const handleChat = async () => {
    if (!chatInput.trim()) return;
    const userMsg = chatInput;
    setChatMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setChatInput('');
    setLoading(true);

    try {
      const stream = await chatWithAi(userMsg, vehicle, stats);
      let fullAiText = '';
      setChatMessages(prev => [...prev, { role: 'ai', text: '' }]);
      
      for await (const chunk of stream) {
        fullAiText += chunk.text;
        setChatMessages(prev => {
          const newMessages = [...prev];
          newMessages[newMessages.length - 1].text = fullAiText;
          return newMessages;
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen pb-24 flex flex-col items-center p-4 max-w-lg mx-auto bg-[#0a0a0c] text-[#e2e8f0]">
      
      {/* التقرير المخصص للطباعة فقط - Print Only */}
      <div className="print-only w-full p-8 text-black bg-white" dir="rtl">
        <div className="flex justify-between items-start border-b-4 border-blue-600 pb-4 mb-8">
            <div>
                <h1 className="text-4xl font-black text-blue-900 mb-1">Y-N AUTO</h1>
                <p className="text-sm font-bold text-gray-600">نظام التشخيص الذكي المدعم بالذكاء الاصطناعي</p>
            </div>
            <div className="text-left" dir="ltr">
                <p className="text-xs text-gray-500 font-mono">REPORT ID: #{Date.now().toString().slice(-8)}</p>
                <p className="text-xs text-gray-500 font-mono">{new Date().toLocaleString('ar-EG')}</p>
            </div>
        </div>

        <div className="grid grid-cols-2 gap-8 mb-10 bg-gray-50 p-6 rounded-2xl border border-gray-200">
            <div className="space-y-2">
                <h3 className="text-blue-800 font-black border-b border-blue-200 pb-1 mb-3">بيانات السيارة</h3>
                <p><span className="text-gray-500 ml-2">الماركة والنوع:</span> <span className="font-bold">{vehicle.brand} {vehicle.model}</span></p>
                <p><span className="text-gray-500 ml-2">سنة الصنع:</span> <span className="font-bold">{vehicle.year}</span></p>
                <p><span className="text-gray-500 ml-2">قراءة العداد:</span> <span className="font-bold tabular-nums">{Math.floor(stats?.mileage || vehicle.initialMileage || 0).toLocaleString()} KM</span></p>
            </div>
            <div className="space-y-2">
                <h3 className="text-blue-800 font-black border-b border-blue-200 pb-1 mb-3">ملخص الحالة</h3>
                <div className="flex items-center gap-2">
                    <span className="text-gray-500">مستوى الخطورة:</span>
                    <span className={`px-4 py-1 rounded-full text-xs font-bold ${
                        aiAnalysis?.severity === 'Urgent' ? 'bg-red-600 text-white' : 
                        aiAnalysis?.severity === 'Warning' ? 'bg-orange-500 text-white' : 'bg-green-600 text-white'
                    }`}>
                        {aiAnalysis?.severity === 'Urgent' ? 'عاجل (خطير)' : aiAnalysis?.severity === 'Warning' ? 'تنبيه (متوسط)' : 'آمن (جيد)'}
                    </span>
                </div>
                <p><span className="text-gray-500 ml-2">حالة الاتصال:</span> <span className="text-green-600 font-bold">نشط (OBD-II Verified)</span></p>
            </div>
        </div>

        <div className="space-y-8">
            <section>
                <h2 className="text-xl font-black text-blue-900 flex items-center gap-2 mb-4">
                    <div className="w-2 h-6 bg-blue-600 rounded-full"></div> التحليل الفني المفصل
                </h2>
                <div className="p-5 bg-white border-r-4 border-blue-600 shadow-sm leading-relaxed text-lg">
                    {aiAnalysis?.explanation || 'لم يتم العثور على مشاكل فنية مسجلة حالياً.'}
                </div>
            </section>
            
            <section>
                <h2 className="text-xl font-black text-blue-900 flex items-center gap-2 mb-4">
                    <div className="w-2 h-6 bg-blue-600 rounded-full"></div> خطة الإصلاح المقترحة
                </h2>
                <div className="grid gap-3 pr-4">
                    {aiAnalysis?.recommendations.map((rec, i) => (
                      <div key={i} className="flex gap-3 items-start p-3 bg-gray-50 rounded-lg border border-gray-100">
                        <span className="w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center shrink-0 font-bold text-xs">{i+1}</span>
                        <p className="text-gray-800">{rec}</p>
                      </div>
                    ))}
                </div>
            </section>

            <section className="pt-10 border-t border-gray-200">
                <div className="flex justify-between items-end">
                    <div className="text-sm text-gray-400">
                        <p>توقيع الفحص الفني</p>
                        <div className="w-48 h-px bg-gray-300 mt-12"></div>
                    </div>
                    <div className="text-center space-y-2">
                        <div className="w-24 h-24 bg-gray-100 border-2 border-dashed border-gray-300 rounded-xl flex items-center justify-center mx-auto">
                            <span className="text-[10px] text-gray-400">QR CODE</span>
                        </div>
                        <p className="text-[10px] text-gray-400 uppercase font-bold tracking-widest">Verification Secure</p>
                    </div>
                </div>
            </section>
        </div>

        <footer className="mt-12 text-center text-[10px] text-gray-400 border-t pt-4">
            تحذير: هذا التقرير هو تحليل استرشادي بناءً على البيانات المستخرجة من كمبيوتر السيارة ومعالجتها بواسطة الذكاء الاصطناعي. يرجى دائماً مراجعة فني مختص قبل اتخاذ قرارات كبرى.
        </footer>
      </div>

      {/* Modal: Vehicle Settings */}
      {isEditingVehicle && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-300 no-print">
          <div className="w-full max-w-sm dashboard-glass p-8 rounded-[2.5rem] border-blue-500/30 space-y-6 overflow-y-auto max-h-[90vh]">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold text-white">إعدادات السيارة</h2>
              {vehicle.brand && <button onClick={() => setIsEditingVehicle(false)} className="text-gray-400"><X size={24} /></button>}
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1 mr-2">الماركة</label>
                <input type="text" value={tempVehicle.brand} onChange={e => setTempVehicle({...tempVehicle, brand: e.target.value})} className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm focus:border-blue-500 outline-none" placeholder="الماركة" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1 mr-2">الموديل</label>
                <input type="text" value={tempVehicle.model} onChange={e => setTempVehicle({...tempVehicle, model: e.target.value})} className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm focus:border-blue-500 outline-none" placeholder="الموديل" />
              </div>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="block text-xs text-gray-500 mb-1 mr-2">السنة</label>
                  <input type="number" value={tempVehicle.year} onChange={e => setTempVehicle({...tempVehicle, year: e.target.value})} className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm focus:border-blue-500 outline-none" placeholder="2024" />
                </div>
                <div className="flex-[2]">
                  <label className="block text-xs text-gray-500 mb-1 mr-2">قراءة العداد (KM)</label>
                  <input type="number" value={tempVehicle.initialMileage} onChange={e => setTempVehicle({...tempVehicle, initialMileage: Number(e.target.value)})} className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm focus:border-blue-500 outline-none" placeholder="أدخل عداد السيارة" />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1 mr-2">رقم ميكانيكي/طوارئ (واتساب)</label>
                <input type="tel" value={tempVehicle.emergencyPhone} onChange={e => setTempVehicle({...tempVehicle, emergencyPhone: e.target.value})} className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm focus:border-blue-500 outline-none" placeholder="مثلاً: 201234567890" />
              </div>
            </div>
            <button onClick={handleSaveVehicle} disabled={!tempVehicle.brand || !tempVehicle.model} className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl neon-glow hover:bg-blue-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2"><Check size={20} /> حفظ البيانات</button>
          </div>
        </div>
      )}

      {/* Modal: Add Maintenance Task */}
      {isAddingTask && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-300 no-print">
          <div className="w-full max-w-sm dashboard-glass p-8 rounded-[2.5rem] border-blue-500/30 space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold text-white">إضافة موعد صيانة</h2>
              <button onClick={() => setIsAddingTask(false)} className="text-gray-400"><X size={24} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1 mr-2">نوع الخدمة (مثلاً: تغيير زيت)</label>
                <input type="text" value={newTask.title} onChange={e => setNewTask({...newTask, title: e.target.value})} className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm focus:border-blue-500 outline-none" placeholder="نوع الخدمة" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1 mr-2">الفاصل الزمني (كم)</label>
                <input type="number" value={newTask.interval} onChange={e => setNewTask({...newTask, interval: parseInt(e.target.value) || 0})} className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm focus:border-blue-500 outline-none" placeholder="5000" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1 mr-2">آخر صيانة عند (كم)</label>
                <input type="number" value={newTask.lastPerformedMileage} onChange={e => setNewTask({...newTask, lastPerformedMileage: parseInt(e.target.value) || 0})} className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm focus:border-blue-500 outline-none" placeholder="45000" />
              </div>
            </div>
            <button onClick={handleAddTask} disabled={!newTask.title} className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl neon-glow hover:bg-blue-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2"><Plus size={20} /> إضافة الخدمة</button>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="w-full flex justify-between items-center py-6 no-print">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center neon-glow">
            <Cpu className="text-white" size={24} />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Y-N <span className="text-blue-500">AUTO</span></h1>
        </div>
        <div className="flex gap-2">
            <button onClick={() => setActiveTab(AppTab.EMERGENCY)} className="w-10 h-10 bg-red-600/20 text-red-500 border border-red-500/30 rounded-full flex items-center justify-center warning-pulse"><AlertCircle size={20} /></button>
            <button 
                onClick={handleConnect} 
                disabled={connection.isConnecting}
                className={`flex items-center gap-2 px-4 py-2 rounded-full transition-all text-sm font-semibold ${
                    connection.isConnected ? 'bg-green-500 text-white shadow-lg shadow-green-500/20' : 
                    connection.isConnecting ? 'bg-blue-500/50 text-white animate-pulse' : 
                    'bg-blue-600 text-white neon-glow'
                }`}
            >
                {connection.isConnecting ? 'جاري البحث...' : 
                 connection.isConnected ? <><BluetoothConnected size={16}/> {connection.deviceName}</> : 
                 <><Bluetooth size={16}/> ربط السيارة</>}
            </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full flex-1 overflow-y-auto space-y-6 pb-20 no-print">
        
        {/* Dashboard */}
        {activeTab === AppTab.DASHBOARD && (
          <div className="space-y-6 animate-in fade-in duration-500">
            {connection.isConnected && (
                <div className="bg-green-500/10 border border-green-500/20 p-3 rounded-2xl flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 text-green-400">
                        <RefreshCcw size={14} className="animate-spin" />
                        <span>قراءة حية من كمبيوتر {vehicle.brand}...</span>
                    </div>
                    <span className="text-gray-500 font-mono tracking-widest uppercase">Protocol: ISO 15765-4</span>
                </div>
            )}

            <div onClick={() => setIsEditingVehicle(true)} className="dashboard-glass p-4 rounded-3xl flex items-center justify-between border-blue-500/20 cursor-pointer hover:border-blue-500/40 transition-all">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center"><Car className="text-blue-400" size={24} /></div>
                <div>
                  <h3 className="font-bold text-white">{vehicle.brand || 'غير محدد'} {vehicle.model}</h3>
                  <p className="text-xs text-gray-400">{vehicle.year ? `موديل ${vehicle.year}` : 'اضغط لتحديد السيارة'}</p>
                </div>
              </div>
              <div className="p-2 bg-white/5 rounded-full text-gray-400"><Settings size={18} /></div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <DashboardCard label="عدد الدورات (RPM)" value={Math.floor(stats?.rpm || 0)} unit="" icon={<Gauge size={20} className="text-orange-400" />} progress={((stats?.rpm || 0) / 8000) * 100} />
              <DashboardCard label="السرعة الحالية" value={Math.round(stats?.speed || 0)} unit="KM/H" icon={<Zap size={20} className="text-blue-400" />} progress={((stats?.speed || 0) / 240) * 100} />
            </div>

            {/* Performance Graphs Card */}
            <div className="dashboard-glass p-6 rounded-3xl space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                  <TrendingUp size={16} /> الرسوم البيانية للأداء
                </h3>
                <span className="text-[10px] bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded-full font-bold">بث مباشر</span>
              </div>
              <div className="grid gap-6">
                <LiveGraph data={history.rpm} color="#f97316" label="دوران المحرك (RPM)" max={8000} />
                <LiveGraph data={history.speed} color="#3b82f6" label="منحنى السرعة (KM/H)" max={240} />
              </div>
            </div>

            <div className="dashboard-glass p-6 rounded-3xl space-y-4">
              <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2"><Activity size={16} /> حساسات كمبيوتر السيارة</h3>
              <div className="space-y-4">
                <StatBar label="حرارة المبرد (ECT)" value={`${Math.round(stats?.coolantTemp || 0)}°C`} percent={stats?.coolantTemp || 0} color="bg-orange-500" />
                <StatBar label="حمولة المحرك" value={`${Math.round(stats?.load || 0)}%`} percent={stats?.load || 0} color="bg-blue-500" />
                <StatBar label="مستوى الوقود" value={`${Math.round(stats?.fuelLevel || 0)}%`} percent={stats?.fuelLevel || 0} color="bg-green-500" />
                <StatBar label="جهد النظام (Battery)" value={`${stats?.voltage?.toFixed(1) || '0'}V`} percent={(stats?.voltage || 0) / 15 * 100} color="bg-purple-500" />
              </div>
            </div>

            <div className="dashboard-glass p-4 rounded-3xl flex justify-between items-center border-white/5">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-green-500/10 rounded-xl flex items-center justify-center text-green-400"><Activity size={20} /></div>
                    <div>
                        <p className="text-[10px] text-gray-500 uppercase font-bold">إجمالي المسافة (عداد السيارة)</p>
                        <h4 className="text-xl font-bold text-white tabular-nums">{Math.floor(stats?.mileage || vehicle.initialMileage || 0).toLocaleString()} <span className="text-xs text-gray-500">KM</span></h4>
                    </div>
                </div>
            </div>
          </div>
        )}

        {/* Maintenance Tab */}
        {activeTab === AppTab.MAINTENANCE && (
          <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold text-white flex items-center gap-2"><Calendar className="text-blue-500" /> سجلات الصيانة</h2>
              <button onClick={() => setIsAddingTask(true)} className="p-2 bg-blue-600 rounded-xl text-white hover:bg-blue-700 transition-colors"><Plus size={20} /></button>
            </div>

            <div className="space-y-4">
              {maintenance.map(task => {
                const currentKm = stats?.mileage || vehicle.initialMileage || 0;
                const distanceSinceLast = currentKm - task.lastPerformedMileage;
                const percent = (distanceSinceLast / task.interval) * 100;
                const remaining = task.interval - distanceSinceLast;
                const status = remaining <= 0 ? 'overdue' : remaining < 500 ? 'dueSoon' : 'ok';

                return (
                  <div key={task.id} className={`dashboard-glass p-5 rounded-3xl border ${status === 'overdue' ? 'border-red-500/30' : status === 'dueSoon' ? 'border-orange-500/30' : 'border-white/5'}`}>
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h4 className="font-bold text-white">{task.title}</h4>
                        <p className="text-[10px] text-gray-500">كل {task.interval} كم • آخر مرة عند {task.lastPerformedMileage} كم</p>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => sendWhatsAppAlert(`تذكير صيانة سيارة ${vehicle.brand}: موعد ${task.title} اقترب (باقي ${Math.round(remaining)} كم)`)} className="p-2 bg-green-500/10 text-green-500 rounded-lg"><Share2 size={16} /></button>
                        <button onClick={() => handleDeleteTask(task.id)} className="p-2 bg-red-500/10 text-red-500 rounded-lg"><Trash2 size={16} /></button>
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className={status === 'overdue' ? 'text-red-400 font-bold' : 'text-gray-400'}>
                          {remaining <= 0 ? 'انتهى الموعد!' : `باقي ${Math.round(remaining)} كم`}
                        </span>
                        <span className="text-gray-500">{Math.min(100, Math.round(percent))}%</span>
                      </div>
                      <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
                        <div className={`h-full transition-all duration-700 ${status === 'overdue' ? 'bg-red-500' : status === 'dueSoon' ? 'bg-orange-500' : 'bg-blue-500'}`} style={{ width: `${Math.min(100, percent)}%` }}></div>
                      </div>
                    </div>

                    <button onClick={() => handleResetTask(task.id)} className="w-full mt-4 py-2 text-xs font-bold text-blue-400 bg-blue-400/5 rounded-xl border border-blue-400/10 hover:bg-blue-400 hover:text-white transition-all">تحديث إلى قراءة العداد الحالية</button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Diagnostics Tab */}
        {activeTab === AppTab.DIAGNOSTICS && (
          <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
            <div className="flex flex-col items-center justify-center p-8 bg-gradient-to-b from-blue-600/10 to-transparent rounded-3xl border border-blue-500/10 text-center">
              <div className={`w-20 h-20 rounded-full flex items-center justify-center mb-4 ${loading ? 'animate-pulse bg-blue-500/20' : 'bg-blue-600/20 border border-blue-500/50'}`}>
                <AlertTriangle className="text-blue-500" size={32} />
              </div>
              <h2 className="text-xl font-bold text-white mb-2">فحص أعطال ECU</h2>
              <p className="text-gray-400 text-sm mb-6 leading-relaxed">سنقوم بطلب أكواد DTC من كمبيوتر السيارة وتحليلها بالذكاء الاصطناعي لسيارتك {vehicle.brand}.</p>
              <button onClick={handleScan} disabled={loading || !connection.isConnected} className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl neon-glow hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2">
                {loading ? <Loader2 className="animate-spin" /> : 'بدء قراءة الأعطال'}
              </button>
              {!connection.isConnected && <p className="text-xs text-red-400 mt-2">يرجى ربط البلوتوث أولاً</p>}
            </div>

            {aiAnalysis && (
              <div className="space-y-4 animate-in fade-in zoom-in-95 duration-500">
                <div className={`p-6 rounded-3xl border ${aiAnalysis.severity === 'Urgent' ? 'bg-red-500/10 border-red-500/30' : aiAnalysis.severity === 'Warning' ? 'bg-orange-500/10 border-orange-500/30' : 'bg-green-500/10 border-green-500/30'}`}>
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center gap-2">
                        <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase ${aiAnalysis.severity === 'Urgent' ? 'bg-red-500 text-white' : aiAnalysis.severity === 'Warning' ? 'bg-orange-500 text-white' : 'bg-green-500 text-white'}`}>
                        {aiAnalysis.severity === 'Urgent' ? 'عاجل جداً' : aiAnalysis.severity === 'Warning' ? 'تحذير' : 'حالة جيدة'}
                        </span>
                        <h3 className="font-bold text-white">تقرير فحص الكمبيوتر</h3>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={handlePrint} className="p-2 bg-blue-600/20 text-blue-500 rounded-full border border-blue-500/30 hover:bg-blue-600 hover:text-white transition-all"><Printer size={16} /></button>
                        <button onClick={() => sendWhatsAppAlert(`تحذير عطل في سيارة ${vehicle.brand}: ${aiAnalysis.explanation}`)} className="p-2 bg-green-500/20 text-green-500 rounded-full border border-green-500/30 hover:bg-green-500 hover:text-white transition-all"><Share2 size={16} /></button>
                    </div>
                  </div>
                  <p className="text-gray-200 text-sm leading-relaxed mb-4">{aiAnalysis.explanation}</p>
                  
                  <div className="space-y-4">
                    <h4 className="font-bold text-white text-sm mb-2">توصيات ميكانيكي الذكاء الاصطناعي:</h4>
                    <ul className="space-y-2">
                        {aiAnalysis.recommendations.map((rec, i) => (
                            <li key={i} className="text-gray-300 text-xs flex gap-2 items-start bg-white/5 p-3 rounded-xl border border-white/5">
                                <ChevronRight size={14} className="text-blue-400 shrink-0 mt-0.5" />
                                {rec}
                            </li>
                        ))}
                    </ul>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-6">
                    <button 
                        onClick={handlePrint}
                        className="flex-1 py-3 bg-white/10 hover:bg-white/20 rounded-2xl text-white font-bold text-sm flex items-center justify-center gap-2 transition-all"
                    >
                        <FileText size={18} /> طباعة التقرير
                    </button>
                    <button 
                        onClick={() => setActiveTab(AppTab.SERVICE)}
                        className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 rounded-2xl text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-900/40"
                    >
                        <Wrench size={18} /> ورش قريبة
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Emergency Tab */}
        {activeTab === AppTab.EMERGENCY && (
            <div className="space-y-6 animate-in slide-in-from-top-4 duration-500">
                <div className="bg-red-600/10 border border-red-500/30 p-6 rounded-3xl text-center space-y-4">
                    <div className="w-16 h-16 bg-red-600 rounded-full flex items-center justify-center mx-auto warning-pulse shadow-lg shadow-red-500/40"><Phone size={32} className="text-white" /></div>
                    <h2 className="text-xl font-bold text-white">خدمات الإنقاذ السريع (الونش)</h2>
                    <button onClick={handleFindTowing} disabled={loading} className="w-full bg-red-600 text-white font-bold py-4 rounded-2xl flex items-center justify-center gap-2 shadow-xl shadow-red-900/20">
                        {loading ? <Loader2 className="animate-spin" /> : <><Navigation size={20} /> ابحث عن أقرب ونش</>}
                    </button>
                </div>
                {towingInfo && (
                    <div className="space-y-4">
                        <div className="grid gap-3">
                            {towingInfo.services.map((service, i) => (
                                <a key={i} href={service.url} target="_blank" rel="noopener noreferrer" className="dashboard-glass p-4 rounded-2xl flex justify-between items-center group border-red-500/10 hover:border-red-500/40 transition-all">
                                    <div className="flex-1"><h4 className="font-bold text-white group-hover:text-red-400 transition-colors text-sm">{service.name}</h4><p className="text-[10px] text-gray-500 mt-1 truncate max-w-[200px]">{service.address}</p></div>
                                    <div className="w-10 h-10 rounded-full bg-red-600/10 flex items-center justify-center group-hover:bg-red-600 transition-all"><Phone className="text-red-500 group-hover:text-white" size={20} /></div>
                                </a>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        )}

        {/* Service Tab */}
        {activeTab === AppTab.SERVICE && (
          <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
            <div className="dashboard-glass p-6 rounded-3xl space-y-4">
              <div className="flex items-center gap-3"><MapPin className="text-red-500" size={24} /><h2 className="text-lg font-bold text-white">البحث عن ورشة صيانة</h2></div>
              <button onClick={handleFindServices} disabled={loading} className="w-full bg-white text-black font-bold py-3 rounded-xl hover:bg-gray-200 transition-colors flex items-center justify-center gap-2">
                {loading ? <Loader2 className="animate-spin" /> : <><Navigation size={18}/> ابحث حولي</>}
              </button>
            </div>
            {serviceInfo && (
              <div className="space-y-4">
                <div className="grid gap-3">
                  {serviceInfo.centers.map((center, i) => (
                    <a key={i} href={center.url} target="_blank" rel="noopener noreferrer" className="dashboard-glass p-4 rounded-2xl flex justify-between items-center group hover:neon-border transition-all border-white/5">
                      <div className="flex-1"><h4 className="font-bold text-white group-hover:text-blue-400 transition-colors text-sm">{center.name}</h4><p className="text-[10px] text-gray-500 mt-1 truncate max-w-[200px]">{center.address}</p></div>
                      <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center group-hover:bg-blue-500 transition-all shrink-0"><Navigation className="text-gray-400 group-hover:text-white" size={16} /></div>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Chat Tab */}
        {activeTab === AppTab.CHAT && (
          <div className="flex flex-col h-[500px] dashboard-glass rounded-3xl overflow-hidden animate-in zoom-in-95 duration-500">
            <div className="p-4 border-b border-white/5 bg-blue-600/5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center"><MessageSquare size={16} className="text-white" /></div>
              <div><h3 className="text-sm font-bold text-white">المساعد الذكي Y-N AUTO</h3><p className="text-[10px] text-green-500">متصل الآن</p></div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm scrollbar-hide">
              {chatMessages.length === 0 && (<div className="text-center text-gray-500 py-20 px-10"><MessageSquare size={32} className="mx-auto mb-4 opacity-20" /><p>اسألني عن أي استفسار فني أو صيانة لسيارتك {vehicle.brand}.</p></div>)}
              {chatMessages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] p-3 rounded-2xl ${msg.role === 'user' ? 'bg-blue-600 text-white rounded-tr-none' : 'bg-white/10 text-gray-100 rounded-tl-none border border-white/5'}`}>{msg.text}</div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <div className="p-4 bg-black/40 border-t border-white/5 flex gap-2">
              <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && handleChat()} placeholder="اسأل ميكانيكي الذكاء الاصطناعي..." className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-blue-500/50 transition-colors" />
              <button onClick={handleChat} disabled={loading} className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center hover:bg-blue-700 transition-colors disabled:opacity-50"><Send size={18} /></button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Nav */}
      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[95%] max-w-sm dashboard-glass rounded-[2rem] p-1 flex justify-around items-center border border-white/10 z-50 shadow-2xl no-print">
        <NavButton active={activeTab === AppTab.DASHBOARD} onClick={() => setActiveTab(AppTab.DASHBOARD)} icon={<Activity size={20} />} label="الرئيسية" />
        <NavButton active={activeTab === AppTab.DIAGNOSTICS} onClick={() => setActiveTab(AppTab.DIAGNOSTICS)} icon={<AlertTriangle size={20} />} label="الفحص" />
        <NavButton active={activeTab === AppTab.MAINTENANCE} onClick={() => setActiveTab(AppTab.MAINTENANCE)} icon={<Calendar size={20} />} label="الصيانة" />
        <NavButton active={activeTab === AppTab.CHAT} onClick={() => setActiveTab(AppTab.CHAT)} icon={<MessageSquare size={20} />} label="المساعد" />
        <NavButton active={activeTab === AppTab.SERVICE} onClick={() => setActiveTab(AppTab.SERVICE)} icon={<Wrench size={20} />} label="الورش" />
      </nav>
    </div>
  );
};

const DashboardCard = ({ label, value, unit, icon, progress }: any) => (
  <div className="dashboard-glass p-5 rounded-3xl relative overflow-hidden group border-white/5">
    <div className="mb-3">{icon}</div>
    <div className="flex items-baseline gap-1"><span className="text-2xl font-bold text-white tabular-nums tracking-tighter">{value}</span><span className="text-[10px] text-gray-500 ml-1 uppercase">{unit}</span></div>
    <div className="text-[9px] font-bold text-gray-500 uppercase mt-1 tracking-wider">{label}</div>
    <div className="mt-4 h-1 w-full bg-white/5 rounded-full overflow-hidden">
      <div className="h-full bg-blue-500 rounded-full transition-all duration-1000" style={{ width: `${Math.min(100, progress)}%` }}></div>
    </div>
  </div>
);

const StatBar = ({ label, value, percent, color }: any) => (
  <div className="space-y-1">
    <div className="flex justify-between text-[11px] font-medium"><span className="text-gray-400">{label}</span><span className="text-white font-bold">{value}</span></div>
    <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden"><div className={`h-full ${color} rounded-full transition-all duration-700`} style={{ width: `${Math.min(100, percent)}%` }}></div></div>
  </div>
);

const NavButton = ({ active, onClick, icon, label }: any) => (
  <button onClick={onClick} className={`flex flex-col items-center gap-1 p-2 transition-all duration-300 flex-1 ${active ? 'text-blue-500' : 'text-gray-500'}`}>
    <div className={`p-1.5 rounded-xl ${active ? 'bg-blue-500/10' : ''}`}>{icon}</div>
    <span className="text-[8px] font-bold">{label}</span>
  </button>
);

export default App;
