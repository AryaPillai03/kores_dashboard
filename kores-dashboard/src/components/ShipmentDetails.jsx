import React, { useState } from 'react';
import { X, Package, CheckCircle, Clock, AlertCircle, AlertTriangle, Truck, Anchor, Pencil, Eye, EyeOff } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatDate } from '../utils/excelParser.js';

const TIMELINE_STEPS = [
  { key: 'pickupDate', label: 'Pickup (A)', icon: Truck, description: 'Cargo picked up from supplier' },
  { key: 'clearanceDate', label: 'Clearance', icon: CheckCircle, description: 'Customs clearance completed' },
  { key: 'stuffingDate', label: 'Stuffing', icon: Package, description: 'Container stuffed & sealed' },
  { key: 'etd', label: 'ETD', icon: Clock, description: 'Estimated departure date', isEstimate: true },
  { key: 'actualSailingDate', label: 'Actual Sailing (B)', icon: Anchor, description: 'Vessel departed from Nhava Sheva' },
  { key: 'estimatedArrivalPortDate', label: 'Port Arrival (B1)', icon: Clock, description: 'Arrival at destination port', isEstimate: true },
  { key: 'containerReleasedFromPort', label: 'Port Release', icon: CheckCircle, description: 'Container released from destination port' },
  { key: 'deliveryDate', label: 'Final Delivery (C)', icon: CheckCircle, description: 'Delivered to consignee' },
];

function TimelineStep({ step, shipment, isLast }) {
  const date = shipment[step.key];
  const hasDate = date != null;
  const isDelivered = step.key === 'deliveryDate' && hasDate;
  const Icon = step.icon;

  let dotColor = 'bg-gray-200';
  let textColor = 'text-text-secondary';
  if (hasDate) {
    if (isDelivered) dotColor = 'bg-success';
    else if (step.isEstimate) dotColor = 'bg-warning';
    else dotColor = 'bg-accent';
    textColor = 'text-text-primary';
  }

  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <div className={`w-8 h-8 rounded-full ${dotColor} flex items-center justify-center flex-shrink-0 transition-colors`}>
          <Icon size={14} className={hasDate ? 'text-white' : 'text-gray-400'} />
        </div>
        {!isLast && <div className="w-0.5 bg-gray-100 flex-1 my-1 min-h-4" />}
      </div>
      <div className="pb-4 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className={`text-sm font-medium ${textColor}`}>
              {step.label}
              {step.isEstimate && <span className="ml-1 text-xs text-text-secondary font-normal">(est.)</span>}
            </p>
            <p className="text-xs text-text-secondary">{step.description}</p>
          </div>
          {hasDate ? (
            <span className="text-xs font-medium text-text-primary whitespace-nowrap">{formatDate(date)}</span>
          ) : (
            <span className="text-xs text-gray-300">Not available</span>
          )}
        </div>
      </div>
    </div>
  );
}

const EDIT_FIELDS = [
  ['containerNumber', 'Container number'], ['billOfLading', 'Bill of lading'], ['invoiceNumber', 'Invoice number'],
  ['consignee', 'Consignee'], ['carrier', 'Carrier'], ['destination', 'Destination'],
  ['portOfLoading', 'Port of loading'], ['portOfDischarge', 'Port of discharge'],
  ['pickupDate', 'Pickup date'], ['etd', 'ETD'], ['actualSailingDate', 'Actual sailing'],
  ['estimatedArrivalPortDate', 'ETA port'], ['estimatedArrivalDestinationDate', 'Destination ETA'],
  ['containerReleasedFromPort', 'Port release'], ['deliveryDate', 'Delivery date'],
];
const EDIT_DATE_FIELDS = new Set(EDIT_FIELDS.slice(8).map(([field]) => field));

function inputDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

export default function ShipmentDetails({ shipment, onClose, onUpdate, onToggleExclusion, onShipmentUpdated }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [fields, setFields] = useState(() => Object.fromEntries(EDIT_FIELDS.map(([key]) => [key, EDIT_DATE_FIELDS.has(key) ? inputDate(shipment?.[key]) : shipment?.[key] || ''])));
  if (!shipment) return null;

  async function saveShipment(event) {
    event.preventDefault();
    setSaving(true); setActionError('');
    try {
      const updated = await onUpdate(shipment.id, fields);
      onShipmentUpdated?.(updated);
      setEditing(false);
    } catch (error) { setActionError(error.message); }
    finally { setSaving(false); }
  }

  async function toggleExclusion() {
    setActionError('');
    try {
      const updated = await onToggleExclusion(shipment.id);
      onShipmentUpdated?.(updated);
    } catch (error) { setActionError(error.message); }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black/20 backdrop-blur-sm" />
      <div
        className="relative bg-white w-full max-w-xl h-full overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 flex items-start justify-between z-10">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <StatusBadge status={shipment.status} />
              {shipment.isOver65Days && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-danger/10 text-danger rounded-full text-xs font-bold border border-danger/20">
                  <AlertTriangle size={11} /> Over 65 Days in Transit
                </span>
              )}
              {shipment.isPotentialDuplicate && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-warning/10 text-warning rounded-full text-xs font-medium">
                  <AlertCircle size={11} /> Duplicate Container
                </span>
              )}
            </div>
            <h2 className="text-base font-semibold text-text-primary font-mono">
              {shipment.containerNumber || 'No Container #'}
            </h2>
            <p className="text-xs text-text-secondary">{shipment.destination} · {shipment.carrier}</p>
          </div>
          <div className="flex items-center gap-1">
            {onUpdate && <button onClick={() => { setEditing(true); setActionError(''); }} className="btn-secondary px-2 py-1.5 text-xs" title="Edit shipment"><Pencil size={14}/>Edit</button>}
            {onToggleExclusion && <button onClick={toggleExclusion} className="btn-secondary px-2 py-1.5 text-xs" title={shipment.isExcluded ? 'Restore analytics' : 'Exclude from analytics'}>{shipment.isExcluded ? <Eye size={14}/> : <EyeOff size={14}/>}<span className="hidden sm:inline">{shipment.isExcluded ? 'Restore' : 'Exclude'}</span></button>}
            <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors" aria-label="Close shipment details"><X size={18}/></button>
          </div>
        </div>

        {actionError && <p className="mx-5 mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-danger" role="alert">{actionError}</p>}

        <div className="p-5 space-y-6">
          {/* 4-Stage Transit Metrics Breakdown */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Stage Transit Breakdown
              </h3>
              <span className="text-[11px] text-text-secondary">Benchmark: B → B1 ≤ 65 Days</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {/* Leg A to B */}
              <div className="bg-bg rounded-lg p-3">
                <p className="text-xl font-bold text-text-primary">
                  {shipment.legAtoBDays != null ? `${shipment.legAtoBDays}d` : '—'}
                </p>
                <p className="text-xs font-medium text-text-primary mt-0.5">Pre-shipment (A to B)</p>
                <p className="text-[10px] text-text-secondary">Pickup to Sailing</p>
              </div>

              {/* Leg B to B1 with 65-day highlight */}
              <div className={`rounded-lg p-3 border ${
                shipment.isOver65Days
                  ? 'bg-red-50/50 border-danger/30'
                  : 'bg-bg border-transparent'
              }`}>
                <div className="flex items-baseline justify-between">
                  <p className={`text-xl font-bold ${shipment.isOver65Days ? 'text-danger' : 'text-text-primary'}`}>
                    {shipment.legBtoB1Days != null ? `${shipment.legBtoB1Days}d` : '—'}
                  </p>
                  {shipment.isOver65Days && (
                    <span className="text-[10px] font-bold text-danger">&gt; 65d Target</span>
                  )}
                </div>
                <p className="text-xs font-medium text-text-primary mt-0.5">Sailing Transit (B to B1)</p>
                <p className="text-[10px] text-text-secondary">Nhava Sheva to Dest Port</p>
              </div>

              {/* Leg B1 to C */}
              <div className="bg-bg rounded-lg p-3">
                <p className="text-xl font-bold text-text-primary">
                  {shipment.legB1toCDays != null ? `${shipment.legB1toCDays}d` : '—'}
                </p>
                <p className="text-xs font-medium text-text-primary mt-0.5">Port to Delivery (B1 to C)</p>
                <p className="text-[10px] text-text-secondary">Dest Port to Final Consignee</p>
              </div>

              {/* Total A to C */}
              <div className="bg-blue-50/60 rounded-lg p-3 border border-blue-100">
                <p className="text-xl font-bold text-accent">
                  {shipment.legAtoCDays != null ? `${shipment.legAtoCDays}d` : '—'}
                </p>
                <p className="text-xs font-medium text-text-primary mt-0.5">Total Transit (A to C)</p>
                <p className="text-[10px] text-text-secondary">Pickup to Final Delivery</p>
              </div>
            </div>
          </section>

          {/* Shipment Information */}
          <section>
            <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">Shipment Information</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {[
                ['Container No', shipment.containerNumber],
                ['Invoice No', shipment.invoiceNumber],
                ['Consignee', shipment.consignee],
                ['Party', shipment.party],
                ['Destination', shipment.destination],
                ['Carrier', shipment.carrier],
                ['Bill of Lading', shipment.billOfLading],
                ['BL Release Date', formatDate(shipment.billOfLadingReleaseDate)],
                ['Port of Loading', shipment.portOfLoading],
                ['Port of Discharge', shipment.portOfDischarge],
                ['Final Destination', shipment.finalDestination],
                ['Stuffing Place', shipment.stuffingPlace],
                ['Vehicle / LR', shipment.vehicleDetails],
                ['Terms', shipment.termsOfShipment],
              ].map(([label, value]) => value && (
                <div key={label}>
                  <p className="text-xs text-text-secondary mb-0.5">{label}</p>
                  <p className="text-sm font-medium text-text-primary break-words">{value}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Timeline */}
          <section>
            <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">Shipment Timeline</h3>
            <div>
              {TIMELINE_STEPS.map((step, i) => (
                <TimelineStep
                  key={step.key}
                  step={step}
                  shipment={shipment}
                  isLast={i === TIMELINE_STEPS.length - 1}
                />
              ))}
            </div>
          </section>

          {/* Remarks */}
          {(shipment.remarks || shipment.extraColumnData) && (
            <section>
              <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">Remarks</h3>
              {shipment.remarks && (
                <div className="bg-bg rounded-lg p-4 text-sm text-text-primary whitespace-pre-wrap leading-relaxed">
                  {shipment.remarks}
                </div>
              )}
              {shipment.extraColumnData && (
                <div className="mt-2 bg-yellow-50 border border-yellow-100 rounded-lg p-3">
                  <p className="text-xs font-medium text-yellow-800 mb-1">Additional Information</p>
                  <p className="text-xs text-yellow-700 whitespace-pre-wrap">{shipment.extraColumnData}</p>
                </div>
              )}
            </section>
          )}

          {/* Missing fields warning */}
          {shipment._missingFields && shipment._missingFields.length > 0 && (
            <div className="flex items-start gap-2 p-3 bg-warning/5 border border-warning/20 rounded-lg">
              <AlertCircle size={15} className="text-warning flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-medium text-warning">Incomplete Record</p>
                <p className="text-xs text-text-secondary mt-0.5">Missing: {shipment._missingFields.join(', ')}</p>
              </div>
            </div>
          )}
        </div>
      </div>
      {editing && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={() => !saving && setEditing(false)}>
          <form onSubmit={saveShipment} onClick={event => event.stopPropagation()} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-start justify-between"><div><p className="text-xs font-medium uppercase text-text-secondary">Shipment record</p><h3 className="mt-1 text-lg font-semibold">Edit shipment</h3></div><button type="button" className="p-2 text-text-secondary hover:bg-gray-100" onClick={() => setEditing(false)} aria-label="Close editor"><X size={17}/></button></div>
            <div className="grid gap-3 sm:grid-cols-2">
              {EDIT_FIELDS.map(([key, label]) => <label key={key} className="text-xs font-medium text-text-secondary">{label}<input className="input mt-1" type={EDIT_DATE_FIELDS.has(key) ? 'date' : 'text'} value={fields[key]} onChange={event => setFields(current => ({ ...current, [key]: event.target.value }))}/></label>)}
              <label className="text-xs font-medium text-text-secondary">Status<select className="select mt-1" value={fields.status || shipment.status} onChange={event => setFields(current => ({ ...current, status: event.target.value }))}><option value="preShipment">Pre-shipment</option><option value="inTransit">In transit</option><option value="delivered">Delivered</option></select></label>
            </div>
            {actionError && <p className="mt-3 text-sm text-danger" role="alert">{actionError}</p>}
            <div className="mt-5 flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setEditing(false)} disabled={saving}>Cancel</button><button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
