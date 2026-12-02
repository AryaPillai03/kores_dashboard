import React, { useState, useCallback } from 'react';
import Sidebar from './components/Sidebar.jsx';
import WelcomeScreen from './components/WelcomeScreen.jsx';
import UploadPanel from './components/UploadPanel.jsx';
import Dashboard from './pages/Dashboard.jsx';
import AllShipmentsPage from './pages/AllShipmentsPage.jsx';
import DestinationPage from './pages/DestinationPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import { useShipmentData } from './hooks/useShipmentData.js';
import { PanelLeftClose, PanelLeftOpen, LogOut } from 'lucide-react';
import Login from './components/Login.jsx';
import { apiRequest, getToken, logout } from './utils/api.js';
import AdminManagement from './components/AdminManagement.jsx';
import ClientDashboard from './pages/ClientDashboard.jsx';

const PAGE_TITLES = {
  overview: { title: 'Overview', breadcrumb: 'Dashboard / Overview' },
  all: { title: 'All Shipments', breadcrumb: 'Dashboard / All Shipments' },
  analytics: { title: 'Analytics', breadcrumb: 'Dashboard / Analytics' },
  import: { title: 'Data Import', breadcrumb: 'Dashboard / Data Import' },
};

export default function App() {
  const [page, setPage] = useState('import');
  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showUsers, setShowUsers] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const {
    shipments,
    activeShipments,
    destinations,
    importStats,
    kpis,
    chartData,
    parseWarnings,
    loading,
    error,
    lastFileName,
    lastUpdated,
    currentDatasetId,
    hasData,
    recentDatasets,
    processFile,
    loadSavedDataset,
    deleteSavedDataset,
    refreshRecentList,
    updateShipment,
    toggleExcludeShipment,
  } = useShipmentData();

  React.useEffect(() => { let active = true; if (!getToken()) { setAuthLoading(false); return; } apiRequest('/auth/me').then(({user}) => { if(active) setAuthUser(user); }).catch(() => logout()).finally(() => { if(active) setAuthLoading(false); }); return () => { active = false; }; }, []);

  const handleLogin = useCallback((user) => { setAuthUser(user); if (user.role !== 'CLIENT') refreshRecentList(); }, [refreshRecentList]);
  const handleLogout = useCallback(() => { logout(); setAuthUser(null); window.location.reload(); }, []);

  const handleFile = useCallback(async (file) => {
    const success = await processFile(file);
    if (success) {
      setPage('overview');
    }
  }, [processFile]);

  const handleSelectRecent = useCallback(async (id) => {
    const success = await loadSavedDataset(id);
    if (success) {
      setPage('overview');
    }
  }, [loadSavedDataset]);

  const handleNavigate = useCallback((id) => {
    setPage(id);
    setSearchQuery('');
  }, []);

  const handleUploadClick = useCallback(() => setPage('import'), []);

  // Resolve page title for dynamic destination pages
  const getPageMeta = () => {
    if (page.startsWith('dest_')) {
      const dest = page.replace('dest_', '');
      return { title: dest, breadcrumb: `Dashboard / Destinations / ${dest}` };
    }
    return PAGE_TITLES[page] || PAGE_TITLES.overview;
  };

  const renderPage = () => {
    // Dynamic destination page
    if (page.startsWith('dest_')) {
      const destination = page.replace('dest_', '');
      return <DestinationPage shipments={activeShipments} destination={destination} globalSearch={searchQuery} onUpdateShipment={updateShipment} onToggleExclusion={toggleExcludeShipment} />;
    }

    switch (page) {
      case 'overview':
        return (
          <Dashboard
            shipments={activeShipments}
            kpis={kpis}
            chartData={chartData}
            globalSearch={searchQuery}
            onNavigate={handleNavigate}
            onUpdateShipment={updateShipment}
            onToggleExclusion={toggleExcludeShipment}
          />
        );
      case 'all':
        return <AllShipmentsPage shipments={activeShipments} globalSearch={searchQuery} onUpdateShipment={updateShipment} onToggleExclusion={toggleExcludeShipment} />;
      case 'analytics':
        return <AnalyticsPage shipments={activeShipments} />;
      case 'import':
        return (
          <UploadPanel
            onFile={handleFile}
            loading={loading}
            error={error}
            importStats={importStats}
            parseWarnings={parseWarnings}
            lastFileName={lastFileName}
            recentDatasets={recentDatasets}
            onSelectRecent={handleSelectRecent}
            onDeleteRecent={authUser.role === 'ADMIN' ? deleteSavedDataset : undefined}
            currentDatasetId={currentDatasetId}
          />
        );
      default:
        return null;
    }
  };

  if (authLoading) return <div className="min-h-screen flex items-center justify-center text-text-secondary">Loading KORES…</div>;
  if (!authUser) return <Login onLogin={handleLogin} />;
  if (authUser.role === 'CLIENT') return <ClientDashboard user={authUser} onLogout={handleLogout} />;

  // Before first upload: show welcome screen with recent workbooks option
  if (!hasData && !loading && page !== 'import') {
    return (
      <WelcomeScreen
        onFile={handleFile}
        loading={loading}
        recentDatasets={recentDatasets}
        onSelectRecent={handleSelectRecent}
      />
    );
  }

  const { title, breadcrumb } = getPageMeta();

  return (
    <div className="min-h-screen bg-bg">
      <div className="flex">
        <Sidebar
          activePage={page}
          onNavigate={handleNavigate}
          hasData={hasData}
          lastFileName={lastFileName}
          lastUpdated={lastUpdated}
          destinations={destinations}
          recentDatasets={recentDatasets}
          onSelectRecent={handleSelectRecent}
          currentDatasetId={currentDatasetId}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        />

        <div
          className={`flex-1 min-h-screen flex flex-col transition-all duration-300 ease-in-out ${
            isSidebarCollapsed ? 'ml-16' : 'ml-60'
          }`}
        >
          {/* Header */}
          <header className="sticky top-0 z-20 bg-card border-b border-gray-100 px-6 py-3 flex items-center gap-4">
            {/* Header toggle button */}
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-gray-100 transition-colors"
              title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isSidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>

            <div className="flex-shrink-0">
              <h1 className="text-lg font-semibold text-text-primary">{title}</h1>
              <p className="text-xs text-text-secondary">{breadcrumb}</p>
            </div>
            <div className="flex-1 max-w-md ml-4">
              <div className="relative">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
                <input
                  type="text"
                  placeholder="Search shipments, containers, BL numbers…"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="input pl-9 h-8 text-sm w-full"
                />
              </div>
            </div>

            {/* Recent workbooks dropdown selector in header */}
            {recentDatasets.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-text-secondary">Workbook:</span>
                <select
                  value={currentDatasetId || ''}
                  onChange={(e) => handleSelectRecent(e.target.value)}
                  className="select h-8 text-xs max-w-44 py-1"
                >
                  {recentDatasets.map((ds) => (
                    <option key={ds.id} value={ds.id}>
                      {ds.fileName} ({ds.recordCount})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-2 ml-auto">
              {authUser.role === 'ADMIN' && <button onClick={() => setShowUsers(true)} className="btn-secondary text-xs py-1.5 px-2">Admin management</button>}
              <span className="text-xs text-text-secondary hidden lg:block">{authUser.name} · {authUser.role}</span>
              <button onClick={handleLogout} className="btn-secondary text-xs py-1.5 px-2" title="Sign out"><LogOut size={14}/> Sign out</button>
              {hasData && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-green-50 rounded-lg">
                  <span className="w-1.5 h-1.5 rounded-full bg-success" />
                  <span className="text-xs font-medium text-success truncate max-w-32">{lastFileName}</span>
                </div>
              )}
              <button onClick={handleUploadClick} className="btn-primary text-sm py-1.5 px-3">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                {hasData ? 'Upload Excel' : 'Upload Excel'}
              </button>
            </div>
          </header>

          <main className="flex-1 p-6">
            {renderPage()}
          </main>
          {showUsers && authUser.role === 'ADMIN' && <AdminManagement onClose={() => setShowUsers(false)} />}
        </div>
      </div>
    </div>
  );
}
