import React, { useEffect, useMemo, useState } from 'react';
import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import Sidebar from '../components/Sidebar.jsx';
import Dashboard from './Dashboard.jsx';
import AllShipmentsPage from './AllShipmentsPage.jsx';
import DestinationPage from './DestinationPage.jsx';
import AnalyticsPage from './AnalyticsPage.jsx';
import { apiRequest } from '../utils/api.js';
import { hydrateShipments } from '../utils/shipmentsFromApi.js';
import { buildChartData, calculateKPIs } from '../utils/shipmentCalculations.js';

const PAGE_TITLES = {
  overview: { title: 'Overview', breadcrumb: 'Dashboard / Overview' },
  all: { title: 'All Shipments', breadcrumb: 'Dashboard / All Shipments' },
  analytics: { title: 'Analytics', breadcrumb: 'Dashboard / Analytics' },
};

function isWithinRange(value, from, to) {
  if (!from && !to) return true;
  if (!value) return false;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return false;
  if (from && time < new Date(`${from}T00:00:00`).getTime()) return false;
  if (to && time > new Date(`${to}T23:59:59.999`).getTime()) return false;
  return true;
}

export default function ClientDashboard({ user, onLogout }) {
  const [page, setPage] = useState('overview');
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [appliedRange, setAppliedRange] = useState({ from: '', to: '' });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadClientShipments() {
      setLoading(true);
      setError('');
      try {
        const firstPage = await apiRequest('/client/shipments?page=1&pageSize=100');
        const rows = [...(firstPage.shipments || [])];
        for (let currentPage = 2; currentPage <= firstPage.pagination.pages; currentPage += 1) {
          const result = await apiRequest(`/client/shipments?page=${currentPage}&pageSize=100`);
          rows.push(...(result.shipments || []));
        }
        if (active) setShipments(hydrateShipments(rows));
      } catch (requestError) {
        if (active) setError(requestError.message || 'Could not load your shipments.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadClientShipments();
    return () => { active = false; };
  }, []);

  const filteredShipments = useMemo(
    () => shipments.filter(shipment => isWithinRange(shipment.etd, appliedRange.from, appliedRange.to)),
    [shipments, appliedRange],
  );
  const kpis = useMemo(() => calculateKPIs(filteredShipments), [filteredShipments]);
  const chartData = useMemo(() => buildChartData(filteredShipments), [filteredShipments]);
  const destinations = useMemo(
    () => [...new Set(shipments.map(shipment => shipment.destination).filter(Boolean))].map(destination => ({ destination })),
    [shipments],
  );

  function navigate(id) {
    setPage(id);
    setSearch('');
  }

  function applyDateRange(event) {
    event.preventDefault();
    setAppliedRange({ ...dateRange });
  }

  function renderPage() {
    if (page.startsWith('dest_')) {
      return <DestinationPage shipments={filteredShipments} destination={page.slice(5)} globalSearch={search} />;
    }
    switch (page) {
      case 'all':
        return <AllShipmentsPage shipments={filteredShipments} globalSearch={search} />;
      case 'analytics':
        return <AnalyticsPage shipments={filteredShipments} />;
      case 'overview':
      default:
        return <Dashboard shipments={filteredShipments} kpis={kpis} chartData={chartData} globalSearch={search} />;
    }
  }

  const pageMeta = page.startsWith('dest_')
    ? { title: page.slice(5), breadcrumb: `Dashboard / Destinations / ${page.slice(5)}` }
    : PAGE_TITLES[page] || PAGE_TITLES.overview;

  return (
    <div className="min-h-screen bg-bg">
      <div className="flex">
        <Sidebar
          role="CLIENT"
          clientShipmentCount={shipments.length}
          activePage={page}
          onNavigate={navigate}
          hasData={shipments.length > 0}
          destinations={destinations}
          recentDatasets={[]}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(value => !value)}
        />
        <div className={`min-h-screen flex-1 flex flex-col transition-all duration-300 ease-in-out ${isSidebarCollapsed ? 'ml-16' : 'ml-60'}`}>
          <header className="sticky top-0 z-20 flex items-center gap-4 border-b border-gray-100 bg-card px-6 py-3">
            <button onClick={() => setIsSidebarCollapsed(value => !value)} className="rounded-lg p-1.5 text-text-secondary transition-colors hover:bg-gray-100 hover:text-text-primary" title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
              {isSidebarCollapsed ? <PanelLeftOpen size={18}/> : <PanelLeftClose size={18}/>}
            </button>
            <div className="flex-shrink-0"><h1 className="text-lg font-semibold text-text-primary">{pageMeta.title}</h1><p className="text-xs text-text-secondary">{user.clientCompanyName || user.name} · {pageMeta.breadcrumb}</p></div>
            <div className="ml-4 max-w-md flex-1">
              <input type="search" placeholder="Search your shipments…" value={search} onChange={event => setSearch(event.target.value)} className="input h-8 w-full text-sm" aria-label="Search your shipments"/>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button onClick={onLogout} className="btn-secondary px-2 py-1.5 text-xs" title="Sign out"><LogOut size={14}/>Sign out</button>
            </div>
          </header>
          <main className="flex-1 space-y-5 p-6">
            <form onSubmit={applyDateRange} className="flex flex-wrap items-end gap-3 border-b border-gray-200 pb-4">
              <label className="text-xs font-medium text-text-secondary">ETD from<input className="input mt-1" type="date" value={dateRange.from} onChange={event => setDateRange(current => ({ ...current, from: event.target.value }))}/></label>
              <label className="text-xs font-medium text-text-secondary">ETD to<input className="input mt-1" type="date" value={dateRange.to} onChange={event => setDateRange(current => ({ ...current, to: event.target.value }))}/></label>
              <button className="btn-primary" type="submit">Apply dates</button>
              {(appliedRange.from || appliedRange.to) && <button className="btn-secondary" type="button" onClick={() => { setDateRange({ from: '', to: '' }); setAppliedRange({ from: '', to: '' }); }}>Clear dates</button>}
              <span className="ml-auto text-xs text-text-secondary">{filteredShipments.length} assigned shipments</span>
            </form>
            {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div>}
            {loading ? <div className="py-12 text-center text-sm text-text-secondary">Loading shipments…</div> : filteredShipments.length > 0 ? renderPage() : <div className="border-y border-gray-200 py-10 text-center"><p className="text-sm font-medium text-text-primary">{shipments.length ? 'No shipments match the selected date range.' : 'No shipments have been assigned to your company yet.'}</p><p className="mt-1 text-xs text-text-secondary">{shipments.length ? 'Adjust or clear the date filters.' : 'Contact your KORES administrator to assign shipments to your client account.'}</p></div>}
          </main>
        </div>
      </div>
    </div>
  );
}
