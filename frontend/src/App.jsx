import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const API_BASE = (import.meta.env.VITE_API_BASE || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const resolveImgSrc = (url) => (!url ? '' : url.startsWith('data:') || url.startsWith('http') ? url : `${API_BASE}${url}`);

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const makePinIcon = (colorUrl) =>
  new L.Icon({
    iconUrl: colorUrl,
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
  });

const hazardIcon = makePinIcon('https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-gold.png');
const criticalIcon = makePinIcon('https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png');
const resolvedIcon = makePinIcon('https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png');
const routePinIcon = makePinIcon('https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png');

const makeVehicleIcon = (vehicleType, vehicleId) =>
  L.divIcon({
    className: 'custom-vehicle-icon',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
        <div style="background:${vehicleType === 'PATROL' ? '#dc2626' : '#0284c7'};color:#fff;border:2px solid #fff;border-radius:9999px;width:32px;height:32px;display:flex;align-items:center;justify-content:center;font-size:16px;box-shadow:0 4px 12px rgba(0,0,0,0.6);">
          ${vehicleType === 'PATROL' ? '🚓' : '🚌'}
        </div>
        <span style="margin-top:2px;background:#0f172a;color:#38bdf8;font-size:10px;font-weight:700;padding:1px 5px;border-radius:4px;border:1px solid #334155;white-space:nowrap;">
          ${vehicleId}
        </span>
      </div>
    `,
    iconSize: [40, 46],
    iconAnchor: [20, 23],
  });

const CITY_PRESETS = [
  { name: 'Tank Bund', lat: 17.4126, lon: 78.4762 },
  { name: 'Khairatabad Junction', lat: 17.4106, lon: 78.4608 },
  { name: 'Banjara Hills Rd 1', lat: 17.4156, lon: 78.4488 },
  { name: 'Charminar', lat: 17.3616, lon: 78.4747 },
  { name: 'HITEC City', lat: 17.4435, lon: 78.3772 },
];

const ROLE_CONFIG = {
  municipal: {
    label: 'Municipal Officer',
    subtitle: 'Potholes, Garbage & Road Repairs',
    badge: 'MUNICIPAL JURISDICTION',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    demoUser: 'muni_officer',
    demoPass: 'muni123',
    quickPrompts: [
      'Top pothole clusters to repair?',
      'How many open municipal tickets?',
      'How much bandwidth is Edge AI saving?',
    ],
  },
  traffic: {
    label: 'Traffic Police',
    subtitle: 'Accidents, Blockages & Flow Control',
    badge: 'TRAFFIC JURISDICTION',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    demoUser: 'traffic_cop',
    demoPass: 'traffic123',
    quickPrompts: [
      'Critical accidents right now?',
      'Which routes need diversion?',
      'Open traffic disruptions summary?',
    ],
  },
  citizen: {
    label: 'Public Citizen',
    subtitle: 'Live Safety Alerts, Reporting & Best Route',
    badge: 'PUBLIC SAFETY PORTAL',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    demoUser: 'citizen',
    demoPass: 'citizen123',
    quickPrompts: [
      'Is my route safe right now?',
      'Any critical accidents near me?',
      'How do I report a road hazard?',
    ],
  },
};

function MapController({ focusTarget, mapPickMode, onMapPick }) {
  const map = useMap();

  useEffect(() => {
    const fixSize = () => map.invalidateSize();
    fixSize();
    const t1 = setTimeout(fixSize, 150);
    const t2 = setTimeout(fixSize, 500);
    window.addEventListener('resize', fixSize);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', fixSize);
    };
  }, [map]);

  useEffect(() => {
    if (focusTarget && focusTarget.lat && focusTarget.lon) {
      map.flyTo([focusTarget.lat, focusTarget.lon], 16, { duration: 0.8 });
    }
  }, [focusTarget, map]);

  useMapEvents({
    click(e) {
      if (mapPickMode && onMapPick) {
        onMapPick(e.latlng.lat, e.latlng.lng);
      }
    },
  });

  return null;
}

export default function App() {
  const [user, setUser] = useState(localStorage.getItem('urban_pulse_user'));
  const [role, setRole] = useState(localStorage.getItem('urban_pulse_role') || 'municipal');
  const [selectedLoginRole, setSelectedLoginRole] = useState('municipal');
  const [loginUser, setLoginUser] = useState('muni_officer');
  const [loginPass, setLoginPass] = useState('muni123');
  const [loginError, setLoginError] = useState('');

  const [workOrders, setWorkOrders] = useState([]);
  const [fleet, setFleet] = useState([]);
  const [analytics, setAnalytics] = useState({
    total_edge_scans: 0,
    clustered_municipal_tickets: 0,
    municipal_open: 0,
    traffic_open: 0,
    high_priority_potholes: 0,
    bandwidth_saved_percent: 0,
    active_fleet_count: 0,
  });

  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | OPEN | RESOLVED
  const [categoryFilter, setCategoryFilter] = useState('ALL'); // ALL | ACCIDENT | POTHOLE | GARBAGE
  const [myReportsOnly, setMyReportsOnly] = useState(false);
  const [myReportIds, setMyReportIds] = useState([]);
  const [confirmedIds, setConfirmedIds] = useState([]);
  const [focusTarget, setFocusTarget] = useState(null);
  const [selectedSnapshot, setSelectedSnapshot] = useState(null);
  const [toast, setToast] = useState(null);
  const markerRefs = useRef({});

  // --- CITIZEN REPORT STATES ---
  const [reportType, setReportType] = useState('Accident');
  const [reportLat, setReportLat] = useState('17.4061');
  const [reportLon, setReportLon] = useState('78.4699');
  const [reportPhotoB64, setReportPhotoB64] = useState('');
  const [reportStatus, setReportStatus] = useState('');
  const [mapPickMode, setMapPickMode] = useState(null); // null | 'report' | 'route_start' | 'route_end'

  // --- ROUTE PLANNER STATES ---
  const [showRoutePanel, setShowRoutePanel] = useState(false);
  const [routeStart, setRouteStart] = useState({ lat: 17.4126, lon: 78.4762, label: 'Tank Bund' });
  const [routeEnd, setRouteEnd] = useState({ lat: 17.4156, lon: 78.4488, label: 'Banjara Hills Rd 1' });
  const [computedRoutes, setComputedRoutes] = useState([]);
  const [routeLoading, setRouteLoading] = useState(false);

  // --- CHAT STATES ---
  const INITIAL_CHAT_MESSAGE = {
    sender: 'ai',
    text: 'Hello! I am Urban Pulse AI. Ask me about active hazards, routes, or dispatch priorities.',
  };
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState([INITIAL_CHAT_MESSAGE]);

  const showToast = (text, type = 'info') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleSelectLoginRole = (r) => {
    setSelectedLoginRole(r);
    setLoginUser(ROLE_CONFIG[r].demoUser);
    setLoginPass(ROLE_CONFIG[r].demoPass);
    setLoginError('');
  };

  const handleLogin = (e) => {
    e.preventDefault();
    const target = ROLE_CONFIG[selectedLoginRole];
    if (loginUser.trim() === target.demoUser && loginPass.trim() === target.demoPass) {
      localStorage.setItem('urban_pulse_user', loginUser.trim());
      localStorage.setItem('urban_pulse_role', selectedLoginRole);
      setMessages([INITIAL_CHAT_MESSAGE]);
      setChatInput('');
      setIsChatOpen(false);
      setWorkOrders([]);
      setStatusFilter('ALL');
      setCategoryFilter('ALL');
      setMyReportsOnly(false);
      setUser(loginUser.trim());
      setRole(selectedLoginRole);
      setLoginError('');
    } else {
      setLoginError(`Invalid credentials for ${target.label} portal.`);
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    setUser(null);
    setWorkOrders([]);
    setComputedRoutes([]);
    setShowRoutePanel(false);
    setMessages([INITIAL_CHAT_MESSAGE]);
    setChatInput('');
    setIsChatOpen(false);
    setStatusFilter('ALL');
    setCategoryFilter('ALL');
    setMyReportsOnly(false);
    setMyReportIds([]);
    setConfirmedIds([]);
    setReportStatus('');
    setFocusTarget(null);
    setSelectedSnapshot(null);
  };

  const fetchData = async () => {
    if (!user) return;
    try {
      const [resOrders, resAnalytics, resFleet] = await Promise.all([
        fetch(`${API_BASE}/api/iccc/work-orders?role=${encodeURIComponent(role)}`),
        fetch(`${API_BASE}/api/iccc/analytics`),
        fetch(`${API_BASE}/api/iccc/fleet`),
      ]);
      if (resOrders.ok) setWorkOrders(await resOrders.json());
      if (resAnalytics.ok) setAnalytics(await resAnalytics.json());
      if (resFleet.ok) setFleet(await resFleet.json());
    } catch {
      // Backend offline
    }
  };

  useEffect(() => {
    if (user) {
      fetchData();
      const interval = setInterval(fetchData, 1500);
      return () => clearInterval(interval);
    }
  }, [user, role]);

  const handleReset = async () => {
    await fetch(`${API_BASE}/api/iccc/reset`, { method: 'DELETE' });
    setComputedRoutes([]);
    showToast('Demo data and snapshots cleared.', 'success');
    fetchData();
  };

  const handleResolveTicket = async (ticketId) => {
    if (role === 'citizen') {
      showToast('Citizens have View & Report access only.', 'error');
      return;
    }

    const backendRole =
      role === 'municipal' ? 'municipal_officer' : role === 'traffic' ? 'traffic_police' : 'citizen';

    try {
      const res = await fetch(`${API_BASE}/api/iccc/work-orders/${ticketId}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: backendRole }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.detail || `Failed to resolve (${res.status})`, 'error');
        return;
      }

      setWorkOrders((prev) => prev.map((wo) => (wo.ticket_id === ticketId ? { ...wo, status: 'RESOLVED' } : wo)));
      showToast(`Ticket ${ticketId} marked RESOLVED.`, 'success');
      fetchData();
    } catch {
      showToast('Error connecting to backend.', 'error');
    }
  };

  const handleFocusTicket = (wo) => {
    setFocusTarget({ lat: wo.latitude, lon: wo.longitude, ts: Date.now() });
    const marker = markerRefs.current[wo.ticket_id];
    if (marker) {
      setTimeout(() => marker.openPopup(), 350);
    }
  };

  const handleMapPick = (lat, lon) => {
    const fLat = Number(lat.toFixed(5));
    const fLon = Number(lon.toFixed(5));
    if (mapPickMode === 'report') {
      setReportLat(String(fLat));
      setReportLon(String(fLon));
      setReportStatus(`Pinned at (${fLat}, ${fLon})`);
    } else if (mapPickMode === 'route_start') {
      setRouteStart({ lat: fLat, lon: fLon, label: `Map Pin (${fLat}, ${fLon})` });
    } else if (mapPickMode === 'route_end') {
      setRouteEnd({ lat: fLat, lon: fLon, label: `Map Pin (${fLat}, ${fLon})` });
    }
    setMapPickMode(null);
  };

  const handleUseCurrentGPS = () => {
    if (!navigator.geolocation) {
      setReportStatus('Geolocation not supported.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setReportLat(pos.coords.latitude.toFixed(5));
        setReportLon(pos.coords.longitude.toFixed(5));
        setReportStatus('GPS locked!');
      },
      () => setReportStatus('GPS blocked; using map coordinates.')
    );
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setReportPhotoB64(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleCitizenReport = async (e) => {
    e.preventDefault();
    setReportStatus('Submitting...');
    try {
      const res = await fetch(`${API_BASE}/api/edge/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bus_id: `CITIZEN-${user.toUpperCase()}`,
          issue_type: reportType,
          confidence: 0.96,
          latitude: parseFloat(reportLat),
          longitude: parseFloat(reportLon),
          snapshot_base64: reportPhotoB64,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setReportStatus(`Logged: ${data.work_order_ticket}`);
        setMyReportIds((prev) => (prev.includes(data.work_order_ticket) ? prev : [...prev, data.work_order_ticket]));
        setReportPhotoB64('');
        showToast(`Hazard reported under ${data.work_order_ticket}`, 'success');
        setFocusTarget({ lat: parseFloat(reportLat), lon: parseFloat(reportLon), ts: Date.now() });
        fetchData();
      } else {
        const errData = await res.json().catch(() => ({}));
        setReportStatus(errData.detail || `Failed (HTTP ${res.status}).`);
      }
    } catch {
      setReportStatus('Backend offline.');
    }
  };

  const handleConfirmHazard = async (ticketId) => {
    if (confirmedIds.includes(ticketId)) return;
    try {
      const res = await fetch(`${API_BASE}/api/iccc/work-orders/${ticketId}/confirm`, { method: 'POST' });
      if (res.ok) {
        setConfirmedIds((prev) => [...prev, ticketId]);
        showToast(`Confirmed ${ticketId} — priority updated!`, 'success');
        fetchData();
      }
    } catch {
      showToast('Failed to confirm hazard.', 'error');
    }
  };

  const handleFindBestRoute = async () => {
    setRouteLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/iccc/route`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          start_lat: routeStart.lat,
          start_lon: routeStart.lon,
          end_lat: routeEnd.lat,
          end_lon: routeEnd.lon,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setComputedRoutes(data.routes || []);
        setFocusTarget({ lat: routeStart.lat, lon: routeStart.lon, ts: Date.now() });
        showToast(`Found ${data.routes?.length || 0} route(s) scored against active hazards.`, 'success');
      }
    } catch {
      showToast('Failed to compute route.', 'error');
    } finally {
      setRouteLoading(false);
    }
  };

  const sendChatText = async (text) => {
    if (!text.trim()) return;
    const newMessages = [...messages, { sender: 'user', text: text.trim() }];
    setMessages([...newMessages, { sender: 'ai', text: 'Thinking...' }]);
    setChatInput('');

    try {
      const response = await fetch(`${API_BASE}/api/iccc/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text.trim(),
          role,
          context_data: { analytics, workOrders },
        }),
      });
      const data = await response.json();
      setMessages([...newMessages, { sender: 'ai', text: data.reply }]);
    } catch {
      setMessages([...newMessages, { sender: 'ai', text: 'Error communicating with backend chat service.' }]);
    }
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    sendChatText(chatInput);
  };

  // --- LOGIN PORTAL ---
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl p-6 md:p-8 shadow-2xl">
          <div className="text-center mb-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-400 text-xs font-semibold mb-3">
              SMART INDIA HACKATHON 2026 · ICCC SPATIAL ENGINE
            </div>
            <h1 className="text-3xl font-bold text-white tracking-tight">Urban Pulse AI</h1>
            <p className="text-slate-400 text-sm mt-1">
              Select your access portal to launch the role-isolated command & safety dashboard
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
            {Object.entries(ROLE_CONFIG).map(([key, cfg]) => {
              const active = selectedLoginRole === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectLoginRole(key)}
                  className={`text-left p-4 rounded-xl border transition-all ${
                    active
                      ? 'bg-sky-500/15 border-sky-400 shadow-lg shadow-sky-500/10'
                      : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="font-semibold text-sm text-white">{cfg.label}</div>
                  <div className="text-xs text-slate-400 mt-1">{cfg.subtitle}</div>
                  <div className="text-[11px] text-sky-400 mt-2 font-mono">
                    {cfg.demoUser} / {cfg.demoPass}
                  </div>
                </button>
              );
            })}
          </div>

          {loginError && (
            <div className="mb-4 p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs text-center">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">Username / ID</label>
                <input
                  type="text"
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  required
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">Password</label>
                <input
                  type="password"
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  required
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full bg-sky-600 hover:bg-sky-500 text-white font-semibold py-3 rounded-lg transition-colors cursor-pointer"
            >
              Authenticate as {ROLE_CONFIG[selectedLoginRole].label}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const currentRoleCfg = ROLE_CONFIG[role] || ROLE_CONFIG.citizen;
  const citizenTag = user ? `CITIZEN-${user.toUpperCase()}` : '';
  const isMyReport = (wo) => wo.reported_by === citizenTag || myReportIds.includes(wo.ticket_id);

  const filteredOrders = workOrders.filter((w) => {
    if (statusFilter !== 'ALL' && w.status !== statusFilter) return false;
    if (role === 'citizen') {
      if (myReportsOnly && !isMyReport(w)) return false;
      const t = (w.issue_type || '').toLowerCase();
      if (categoryFilter === 'ACCIDENT' && !t.includes('accident') && !t.includes('traffic') && !t.includes('block')) return false;
      if (categoryFilter === 'POTHOLE' && !t.includes('pothole')) return false;
      if (categoryFilter === 'GARBAGE' && !t.includes('garbage')) return false;
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-5 relative">
      {/* TOAST */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[2000] px-4 py-3 rounded-lg border shadow-xl text-sm font-medium ${
            toast.type === 'error'
              ? 'bg-rose-950/95 border-rose-500 text-rose-200'
              : toast.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500 text-emerald-200'
              : 'bg-slate-900/95 border-sky-500 text-sky-200'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* SNAPSHOT LIGHTBOX */}
      {selectedSnapshot && (
        <div
          onClick={() => setSelectedSnapshot(null)}
          className="fixed inset-0 z-[2000] bg-black/80 flex items-center justify-center p-4"
        >
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-700 rounded-xl max-w-lg w-full p-4">
            <div className="flex justify-between items-center mb-3">
              <span className="font-semibold text-sky-400 text-sm">
                {selectedSnapshot.ticket_id} — {selectedSnapshot.issue_type}
              </span>
              <button onClick={() => setSelectedSnapshot(null)} className="text-slate-400 hover:text-white text-lg">
                ✕
              </button>
            </div>
            <img
              src={resolveImgSrc(selectedSnapshot.snapshot_url)}
              alt={selectedSnapshot.issue_type}
              className="w-full max-h-96 object-contain rounded-lg bg-slate-950"
            />
          </div>
        </div>
      )}

      {/* HEADER */}
      <header className="flex flex-wrap justify-between items-center gap-4 border-b border-slate-800 pb-4 mb-5">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl md:text-2xl font-bold text-sky-400">Urban Pulse AI — ICCC Command Center</h1>
            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${currentRoleCfg.badgeClass}`}>
              {currentRoleCfg.badge}
            </span>
          </div>
          <p className="text-slate-400 text-xs mt-1">
            Logged in as <span className="text-emerald-400 font-semibold">{user}</span> · Strict role-isolated feed & spatial routing
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {role === 'citizen' && (
            <button
              onClick={() => setShowRoutePanel((v) => !v)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                showRoutePanel
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-sky-500'
              }`}
            >
              🧭 {showRoutePanel ? 'Hide Route Planner' : 'Best Safe Route'}
            </button>
          )}

          {role !== 'citizen' && (
            <button
              onClick={handleReset}
              className="bg-rose-600 hover:bg-rose-500 text-white px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Reset Demo Data
            </button>
          )}
          <button
            onClick={handleLogout}
            className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Logout
          </button>
        </div>
      </header>

      {/* KPI ROW */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] uppercase text-slate-400 font-semibold">Live Edge Vehicles</div>
          <div className="text-2xl font-bold text-sky-400 mt-1">{analytics.active_fleet_count} Active</div>
          <div className="text-[11px] text-emerald-400 mt-0.5">● Road-Snapped GPS</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] uppercase text-slate-400 font-semibold">Raw Edge Scans</div>
          <div className="text-2xl font-bold text-white mt-1">{analytics.total_edge_scans}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Processed On-Vehicle</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] uppercase text-slate-400 font-semibold">
            {role === 'traffic' ? 'Open Traffic Alerts' : role === 'municipal' ? 'Open Municipal Tickets' : 'All Open Hazards'}
          </div>
          <div className="text-2xl font-bold text-amber-400 mt-1">
            {role === 'traffic'
              ? analytics.traffic_open
              : role === 'municipal'
              ? analytics.municipal_open
              : analytics.clustered_municipal_tickets}
          </div>
          <div className="text-[11px] text-amber-400/80 mt-0.5">Haversine Deduplicated</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] uppercase text-slate-400 font-semibold">High / Critical</div>
          <div className="text-2xl font-bold text-rose-400 mt-1">{analytics.high_priority_potholes}</div>
          <div className="text-[11px] text-rose-400/80 mt-0.5">Immediate Dispatch</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] uppercase text-slate-400 font-semibold">Bandwidth Saved</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{analytics.bandwidth_saved_percent}%</div>
          <div className="text-[11px] text-emerald-400/80 mt-0.5">Crops Only (No Raw Video)</div>
        </div>
      </div>

      {/* HAZARD-AWARE ROUTE PLANNER (CITIZEN ONLY) */}
      {role === 'citizen' && showRoutePanel && (
        <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-4 mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-sm font-bold text-emerald-400">Hazard-Aware Best Route Finder</h2>
              <p className="text-xs text-slate-400">Compares real road routes against active accidents & potholes</p>
            </div>
            {mapPickMode && (
              <span className="text-xs bg-sky-500/20 border border-sky-400 text-sky-300 px-3 py-1 rounded-full animate-pulse">
                Click anywhere on the map to set {mapPickMode === 'route_start' ? 'Start' : 'Destination'}...
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] uppercase text-slate-400 font-semibold mb-1">Start Location</label>
              <div className="flex gap-2">
                <select
                  value={routeStart.label}
                  onChange={(e) => {
                    const p = CITY_PRESETS.find((x) => x.name === e.target.value);
                    if (p) setRouteStart({ lat: p.lat, lon: p.lon, label: p.name });
                  }}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  {CITY_PRESETS.map((p) => (
                    <option key={p.name} value={p.name}>{p.name}</option>
                  ))}
                  {!CITY_PRESETS.some((p) => p.name === routeStart.label) && (
                    <option value={routeStart.label}>{routeStart.label}</option>
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => setMapPickMode('route_start')}
                  className="bg-slate-800 hover:bg-slate-700 px-2.5 py-2 rounded-lg text-xs text-sky-300 cursor-pointer"
                >
                  📍 Pick
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase text-slate-400 font-semibold mb-1">Destination</label>
              <div className="flex gap-2">
                <select
                  value={routeEnd.label}
                  onChange={(e) => {
                    const p = CITY_PRESETS.find((x) => x.name === e.target.value);
                    if (p) setRouteEnd({ lat: p.lat, lon: p.lon, label: p.name });
                  }}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  {CITY_PRESETS.map((p) => (
                    <option key={p.name} value={p.name}>{p.name}</option>
                  ))}
                  {!CITY_PRESETS.some((p) => p.name === routeEnd.label) && (
                    <option value={routeEnd.label}>{routeEnd.label}</option>
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => setMapPickMode('route_end')}
                  className="bg-slate-800 hover:bg-slate-700 px-2.5 py-2 rounded-lg text-xs text-sky-300 cursor-pointer"
                >
                  📍 Pick
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleFindBestRoute}
              disabled={routeLoading}
              className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold py-2 px-4 rounded-lg text-xs cursor-pointer"
            >
              {routeLoading ? 'Calculating Safe Routes...' : 'Find Safest Route'}
            </button>
          </div>

          {computedRoutes.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
              {computedRoutes.map((r, idx) => (
                <div
                  key={r.id}
                  className={`p-3 rounded-lg border text-xs ${
                    r.recommended
                      ? 'bg-emerald-950/40 border-emerald-500/60'
                      : 'bg-rose-950/30 border-rose-500/40'
                  }`}
                >
                  <div className="flex justify-between items-center font-bold">
                    <span className={r.recommended ? 'text-emerald-400' : 'text-amber-300'}>
                      {r.recommended ? '★ RECOMMENDED SAFEST ROUTE' : `Alternative Route #${idx + 1}`}
                    </span>
                    <span className="text-slate-300">Safety: {r.safety_score}%</span>
                  </div>
                  <div className="text-slate-300 mt-1">
                    {r.distance_km} km · ~{r.duration_min} min ·{' '}
                    <span className={r.hazard_count === 0 ? 'text-emerald-400' : 'text-rose-400 font-semibold'}>
                      {r.hazard_count} active hazard(s) on path
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CITIZEN CROWDSOURCING BAR */}
      {role === 'citizen' && (
        <form
          onSubmit={handleCitizenReport}
          className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 mb-5 flex flex-wrap items-center gap-3"
        >
          <span className="font-bold text-sky-400 text-xs uppercase">Report Incident:</span>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
          >
            <option value="Accident">Road Accident</option>
            <option value="Pothole">Pothole / Road Damage</option>
            <option value="Garbage">Garbage Pile</option>
            <option value="Traffic-Block">Traffic Blockage</option>
          </select>
          <input
            type="text"
            value={reportLat}
            onChange={(e) => setReportLat(e.target.value)}
            placeholder="Lat"
            className="w-24 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          />
          <input
            type="text"
            value={reportLon}
            onChange={(e) => setReportLon(e.target.value)}
            placeholder="Lon"
            className="w-24 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          />
          <button
            type="button"
            onClick={handleUseCurrentGPS}
            className="bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg text-xs cursor-pointer"
          >
            Use GPS
          </button>
          <button
            type="button"
            onClick={() => setMapPickMode('report')}
            className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer ${
              mapPickMode === 'report' ? 'bg-sky-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-sky-300'
            }`}
          >
            {mapPickMode === 'report' ? 'Click Map Now...' : 'Pick on Map'}
          </button>
          <label className="bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg text-xs cursor-pointer">
            {reportPhotoB64 ? '✓ Photo Attached' : '📷 Photo (Optional)'}
            <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
          </label>
          <button
            type="submit"
            className="bg-sky-600 hover:bg-sky-500 text-white font-semibold px-4 py-1.5 rounded-lg text-xs cursor-pointer"
          >
            Submit Alert
          </button>
          {reportStatus && <span className="text-xs text-emerald-400">{reportStatus}</span>}

          {reportType === 'Accident' && (
            <div className="w-full flex flex-wrap items-center gap-3 pt-2 mt-1 border-t border-slate-800 text-xs">
              <span className="text-rose-400 font-bold">🚨 Emergency SOS:</span>
              <a href="tel:112" className="bg-rose-600/20 border border-rose-500/40 text-rose-200 px-2.5 py-1 rounded hover:bg-rose-600/30">
                📞 112 National Emergency
              </a>
              <a href="tel:108" className="bg-rose-600/20 border border-rose-500/40 text-rose-200 px-2.5 py-1 rounded hover:bg-rose-600/30">
                🚑 108 Ambulance
              </a>
              <a href="tel:1073" className="bg-amber-600/20 border border-amber-500/40 text-amber-200 px-2.5 py-1 rounded hover:bg-amber-600/30">
                🚓 1073 Traffic Helpline
              </a>
            </div>
          )}
        </form>
      )}

      {/* MAIN MAP + FEED GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-2.5" style={{ height: '560px' }}>
          <MapContainer center={[17.4065, 78.468]} zoom={14} style={{ height: '100%', width: '100%', borderRadius: '0.5rem' }}>
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <MapController focusTarget={focusTarget} mapPickMode={mapPickMode} onMapPick={handleMapPick} />

            {/* LIVE VEHICLE ROUTES & MOVING MARKERS */}
            {fleet.map((v) => (
              <React.Fragment key={v.vehicle_id}>
                {v.route_points && v.route_points.length > 1 && (
                  <Polyline positions={v.route_points} color="#38bdf8" weight={3} dashArray="6, 8" opacity={0.65} />
                )}
                <Marker position={[v.latitude, v.longitude]} icon={makeVehicleIcon(v.vehicle_type, v.vehicle_id)}>
                  <Popup>
                    <div className="text-slate-900 text-xs">
                      <div className="font-bold text-sm">{v.vehicle_id} ({v.vehicle_type})</div>
                      <div>Mode: {v.mode}</div>
                      <div>Speed: {v.speed_kmh} km/h</div>
                      <div>Status: {v.is_live ? '🟢 Live Streaming' : '⚪ Idle'}</div>
                    </div>
                  </Popup>
                </Marker>
              </React.Fragment>
            ))}

            {/* HAZARD-AWARE ROUTE POLYLINES (CITIZEN ONLY) */}
            {role === 'citizen' && showRoutePanel && (
              <>
                <Marker position={[routeStart.lat, routeStart.lon]} icon={routePinIcon}>
                  <Popup>Start: {routeStart.label}</Popup>
                </Marker>
                <Marker position={[routeEnd.lat, routeEnd.lon]} icon={routePinIcon}>
                  <Popup>Destination: {routeEnd.label}</Popup>
                </Marker>
                {computedRoutes.map((r) => (
                  <Polyline
                    key={r.id}
                    positions={r.coordinates}
                    color={r.recommended ? '#22c55e' : '#ef4444'}
                    weight={r.recommended ? 6 : 4}
                    dashArray={r.recommended ? undefined : '8, 8'}
                    opacity={r.recommended ? 0.9 : 0.6}
                  />
                ))}
              </>
            )}

            {/* HAZARD MARKERS */}
            {filteredOrders.map((ticket) => {
              const icon =
                ticket.status === 'RESOLVED'
                  ? resolvedIcon
                  : ticket.severity === 'CRITICAL' || ticket.severity === 'HIGH'
                  ? criticalIcon
                  : hazardIcon;
              return (
                <Marker
                  key={ticket.ticket_id}
                  position={[ticket.latitude, ticket.longitude]}
                  icon={icon}
                  ref={(el) => {
                    if (el) markerRefs.current[ticket.ticket_id] = el;
                  }}
                >
                  <Popup>
                    <div className="text-slate-900 min-w-[200px] text-xs space-y-1">
                      <div className="font-bold text-sm">{ticket.ticket_id}</div>
                      <div><b>Issue:</b> {ticket.issue_type}</div>
                      <div><b>Category:</b> {ticket.category}</div>
                      <div><b>Status:</b> {ticket.status} ({ticket.scan_count} scans)</div>
                      <div><b>Severity:</b> {ticket.severity}</div>
                      {ticket.snapshot_url && (
                        <img
                          src={resolveImgSrc(ticket.snapshot_url)}
                          alt={ticket.issue_type}
                          onClick={() => setSelectedSnapshot(ticket)}
                          className="w-full h-28 object-cover rounded mt-1 border border-slate-300 cursor-pointer"
                        />
                      )}
                      {role === 'citizen' && ticket.status !== 'RESOLVED' && (
                        <button
                          onClick={() => handleConfirmHazard(ticket.ticket_id)}
                          disabled={confirmedIds.includes(ticket.ticket_id)}
                          className="w-full mt-2 bg-sky-600 disabled:bg-slate-400 text-white font-semibold py-1.5 rounded text-xs cursor-pointer"
                        >
                          {confirmedIds.includes(ticket.ticket_id) ? '✓ Confirmed' : '👍 Confirm Still There'}
                        </button>
                      )}
                      {role !== 'citizen' && ticket.status !== 'RESOLVED' && (
                        <button
                          onClick={() => handleResolveTicket(ticket.ticket_id)}
                          className="w-full mt-2 bg-emerald-600 text-white font-semibold py-1.5 rounded text-xs cursor-pointer"
                        >
                          Mark Resolved
                        </button>
                      )}
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>

        {/* ROLE-FILTERED WORK ORDER FEED */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 h-[560px] flex flex-col">
          <div className="flex justify-between items-center mb-2.5 gap-2">
            <h3 className="text-sm font-bold text-sky-400">
              {role === 'traffic'
                ? 'Traffic Accidents & Disruptions'
                : role === 'municipal'
                ? 'Municipal Infrastructure & Garbage'
                : 'Live Public Hazard Feed'}
            </h3>
            <div className="flex gap-1 text-[11px]">
              {['ALL', 'OPEN', 'RESOLVED'].map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    statusFilter === s ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {role === 'citizen' && (
            <div className="flex flex-wrap items-center gap-1.5 mb-3 pb-2.5 border-b border-slate-800 text-[11px]">
              {[
                { id: 'ALL', label: 'All' },
                { id: 'ACCIDENT', label: 'Accidents' },
                { id: 'POTHOLE', label: 'Potholes' },
                { id: 'GARBAGE', label: 'Garbage' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`px-2.5 py-1 rounded-full font-medium cursor-pointer ${
                    categoryFilter === cat.id ? 'bg-sky-500 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
              <button
                onClick={() => setMyReportsOnly((v) => !v)}
                className={`ml-auto px-2.5 py-1 rounded-full font-semibold cursor-pointer border ${
                  myReportsOnly
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-slate-950 border-slate-700 text-emerald-400 hover:border-emerald-500'
                }`}
              >
                My Reports ({workOrders.filter(isMyReport).length})
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {filteredOrders.length === 0 ? (
              <div className="text-slate-500 text-xs p-4 text-center border border-dashed border-slate-800 rounded-lg">
                No {statusFilter.toLowerCase()} hazards in this jurisdiction yet. Run <code className="text-sky-400">detect_real.py</code> to stream live edge detections.
              </div>
            ) : (
              filteredOrders.map((wo) => {
                const isUrgent = wo.severity === 'CRITICAL' || wo.severity === 'HIGH';
                const borderColor =
                  wo.status === 'RESOLVED'
                    ? 'border-l-emerald-500'
                    : isUrgent
                    ? 'border-l-rose-500'
                    : 'border-l-amber-500';
                return (
                  <div
                    key={wo.ticket_id}
                    onClick={() => handleFocusTicket(wo)}
                    className={`bg-slate-950 border border-slate-800 border-l-4 ${borderColor} rounded-lg p-3 cursor-pointer hover:border-slate-700 transition-colors`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="font-bold text-xs text-white">{wo.ticket_id}</div>
                        <div className="text-xs text-sky-400 font-semibold mt-0.5">{wo.issue_type}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          GPS: ({wo.latitude}, {wo.longitude})
                        </div>
                      </div>
                      {wo.snapshot_url && (
                        <img
                          src={resolveImgSrc(wo.snapshot_url)}
                          alt={wo.issue_type}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedSnapshot(wo);
                          }}
                          className="w-16 h-12 object-cover rounded border border-slate-700 shrink-0"
                        />
                      )}
                    </div>

                    <div className="flex justify-between items-center mt-2.5 pt-2 border-t border-slate-800/80">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[11px] font-bold ${
                            isUrgent ? 'text-rose-400' : 'text-amber-400'
                          }`}
                        >
                          {wo.severity}
                        </span>
                        <span className="text-[11px] bg-slate-800 text-sky-300 px-1.5 py-0.5 rounded">
                          {wo.scan_count} Scans
                        </span>
                      </div>

                      {role === 'citizen' ? (
                        wo.status === 'RESOLVED' ? (
                          <span className="text-[11px] text-emerald-400 font-bold">✓ RESOLVED</span>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleConfirmHazard(wo.ticket_id);
                            }}
                            disabled={confirmedIds.includes(wo.ticket_id)}
                            className="bg-sky-600 hover:bg-sky-500 disabled:bg-slate-700 text-white px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
                          >
                            {confirmedIds.includes(wo.ticket_id) ? '✓ Confirmed' : '👍 Confirm'}
                          </button>
                        )
                      ) : wo.status === 'RESOLVED' ? (
                        <span className="text-[11px] text-emerald-400 font-bold">✓ RESOLVED</span>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleResolveTicket(wo.ticket_id);
                          }}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
                        >
                          Resolve
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* FLOATING ROLE-AWARE AI ASSISTANT */}
      <div className="fixed bottom-5 right-5 z-[1000]">
        {!isChatOpen ? (
          <button
            onClick={() => setIsChatOpen(true)}
            className="bg-sky-600 hover:bg-sky-500 text-white rounded-full px-4 py-3 font-semibold text-sm shadow-xl flex items-center gap-2 cursor-pointer"
          >
            <span>💬</span> Urban AI Assistant
          </button>
        ) : (
          <div className="w-80 md:w-96 h-[480px] bg-slate-900 border border-slate-700 rounded-2xl flex flex-col shadow-2xl overflow-hidden">
            <div className="bg-slate-950 px-4 py-3 flex justify-between items-center border-b border-slate-800">
              <span className="font-bold text-sky-400 text-sm">🤖 Urban Pulse AI ({role.toUpperCase()})</span>
              <button onClick={() => setIsChatOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>

            <div className="px-3 py-2 bg-slate-950/60 border-b border-slate-800 flex gap-1.5 overflow-x-auto">
              {currentRoleCfg.quickPrompts.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => sendChatText(qp)}
                  className="text-[11px] whitespace-nowrap bg-slate-800 hover:bg-slate-700 text-sky-300 px-2.5 py-1 rounded-full cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>

            <div className="flex-1 p-3 overflow-y-auto space-y-2.5">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`max-w-[85%] px-3 py-2 rounded-xl text-xs leading-relaxed whitespace-pre-line ${
                    m.sender === 'user'
                      ? 'ml-auto bg-sky-600 text-white'
                      : 'mr-auto bg-slate-950 border border-slate-800 text-slate-200'
                  }`}
                >
                  {m.text}
                </div>
              ))}
            </div>

            <form onSubmit={handleSendMessage} className="flex border-t border-slate-800 bg-slate-950">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about tickets, routes, alerts..."
                className="flex-1 bg-transparent px-3 py-3 text-xs text-white focus:outline-none"
              />
              <button type="submit" className="bg-sky-600 hover:bg-sky-500 text-white px-4 text-xs font-semibold cursor-pointer">
                Send
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
