import React, { useState } from 'react';
import {
  LayoutDashboard, Ship, MapPin, BarChart3, Upload,
  ChevronRight, Package, History, ChevronDown, PanelLeftClose, PanelLeftOpen
} from 'lucide-react';

const STATIC_NAV = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'all', label: 'All Shipments', icon: Package },
];
const STATIC_BOTTOM_NAV = [
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'import', label: 'Data Import', icon: Upload },
];

export default function Sidebar({
  activePage,
  onNavigate,
  hasData,
  lastFileName,
  lastUpdated,
  destinations = [],
  recentDatasets = [],
  onSelectRecent,
  currentDatasetId,
  role = 'ADMIN',
  clientShipmentCount = 0,
  isCollapsed = false,
  onToggleCollapse,
}) {
  const [showRecentMenu, setShowRecentMenu] = useState(false);

  const navItems = [
    ...STATIC_NAV,
    // Dynamic destination pages — one entry per detected sheet
    ...destinations.map(({ destination }) => ({
      id: `dest_${destination}`,
      label: destination,
      icon: MapPin,
      isDest: true,
    })),
    ...(role === 'CLIENT' ? [{ id: 'analytics', label: 'Analytics', icon: BarChart3 }] : STATIC_BOTTOM_NAV),
  ];

  return (
    <aside
      className={`fixed left-0 top-0 h-screen flex flex-col z-30 transition-all duration-300 ease-in-out ${
        isCollapsed ? 'w-16' : 'w-60'
      }`}
      style={{ backgroundColor: '#14243A' }}
    >
      {/* Brand & Collapse Toggle */}
      <div className={`py-4 border-b border-white/10 flex items-center ${isCollapsed ? 'px-3 justify-center' : 'px-4 justify-between'}`}>
        {!isCollapsed && (
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="w-7 h-7 rounded-md bg-accent flex items-center justify-center flex-shrink-0">
              <Ship size={16} className="text-white" />
            </div>
            <div className="leading-tight truncate">
              <span className="text-white font-semibold text-base tracking-tight block">KORES</span>
              <span className="text-[10px] text-white/40 block -mt-0.5">Shipment Intel</span>
            </div>
          </div>
        )}

        {isCollapsed && (
          <div className="w-8 h-8 rounded-md bg-accent flex items-center justify-center mb-1">
            <Ship size={18} className="text-white" />
          </div>
        )}

        {/* Toggle Collapse Button */}
        <button
          onClick={onToggleCollapse}
          className={`text-white/60 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors ${
            isCollapsed ? 'mt-1' : ''
          }`}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
        {navItems.map(({ id, label, icon: Icon, isDest }) => {
          const isActive = activePage === id;
          const isDisabled = !hasData && id !== 'import';
          return (
            <button
              key={id}
              onClick={() => !isDisabled && onNavigate(id)}
              disabled={isDisabled}
              title={isCollapsed ? label : undefined}
              className={`w-full flex items-center rounded-lg text-sm font-medium transition-all duration-150 ${
                isCollapsed
                  ? 'justify-center p-2.5'
                  : 'gap-3 px-3 py-2.5'
              } ${
                isActive
                  ? 'bg-accent text-white shadow-sm'
                  : isDisabled
                  ? 'text-white/25 cursor-not-allowed'
                  : 'text-white/60 hover:text-white hover:bg-white/10'
              } ${!isCollapsed && isDest ? 'pl-6' : ''}`}
            >
              <Icon size={isDest ? 14 : 16} className="flex-shrink-0" />
              {!isCollapsed && <span className="flex-1 text-left truncate">{label}</span>}
              {!isCollapsed && isActive && <ChevronRight size={14} className="opacity-60 flex-shrink-0" />}
            </button>
          );
        })}
      </nav>

      {/* Recent Datasets Quick Switcher */}
      {role !== 'CLIENT' && recentDatasets.length > 0 && (
        <div className={`py-2 border-t border-white/10 ${isCollapsed ? 'px-2 flex justify-center' : 'px-3'}`}>
          {!isCollapsed ? (
            <>
              <button
                onClick={() => setShowRecentMenu(!showRecentMenu)}
                className="w-full flex items-center justify-between text-xs text-white/60 hover:text-white py-1 px-2 rounded hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <History size={13} />
                  <span>Recent Files ({recentDatasets.length})</span>
                </div>
                <ChevronDown size={12} className={`transition-transform duration-200 ${showRecentMenu ? 'rotate-180' : ''}`} />
              </button>

              {showRecentMenu && (
                <div className="mt-1 space-y-1 max-h-36 overflow-y-auto pr-1">
                  {recentDatasets.map((ds) => {
                    const isSelected = ds.id === currentDatasetId;
                    return (
                      <button
                        key={ds.id}
                        onClick={() => {
                          onSelectRecent(ds.id);
                          setShowRecentMenu(false);
                        }}
                        className={`w-full text-left px-2 py-1.5 rounded text-[11px] truncate block transition-colors ${
                          isSelected
                            ? 'bg-accent/30 text-white font-medium'
                            : 'text-white/50 hover:text-white hover:bg-white/10'
                        }`}
                        title={ds.fileName}
                      >
                        <div className="truncate">{ds.fileName}</div>
                        <div className="text-[9px] text-white/30">{ds.recordCount} records</div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <button
              onClick={() => onNavigate('import')}
              className="text-white/60 hover:text-white p-2 rounded hover:bg-white/10 transition-colors"
              title={`Recent Datasets (${recentDatasets.length})`}
            >
              <History size={16} />
            </button>
          )}
        </div>
      )}

      {/* Dataset status */}
      <div className={`py-3 border-t border-white/10 ${isCollapsed ? 'px-2 flex justify-center' : 'px-4'}`}>
        {role === 'CLIENT' ? (
          !isCollapsed ? (
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="w-2 h-2 rounded-full bg-success flex-shrink-0" />
                <span className="text-xs text-white/60 font-medium">Client portal</span>
              </div>
              <p className="text-xs text-white/40 pl-4">{clientShipmentCount} assigned shipments</p>
            </div>
          ) : (
            <div className="w-2.5 h-2.5 rounded-full bg-success" title={`${clientShipmentCount} assigned shipments`} />
          )
        ) : hasData ? (
          !isCollapsed ? (
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="w-2 h-2 rounded-full bg-success flex-shrink-0" />
                <span className="text-xs text-white/60 font-medium">Dataset Active</span>
              </div>
              <p className="text-xs text-white/40 truncate pl-4">{lastFileName}</p>
              {lastUpdated && (
                <p className="text-xs text-white/30 pl-4 mt-0.5">
                  {lastUpdated.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                </p>
              )}
            </div>
          ) : (
            <div className="w-2.5 h-2.5 rounded-full bg-success" title={`Active: ${lastFileName}`} />
          )
        ) : (
          !isCollapsed ? (
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-warning flex-shrink-0" />
              <span className="text-xs text-white/40">No data loaded</span>
            </div>
          ) : (
            <div className="w-2.5 h-2.5 rounded-full bg-warning" title="No data loaded" />
          )
        )}
      </div>
    </aside>
  );
}
