import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Link2, UserPlus, Users, X } from 'lucide-react';
import { apiRequest } from '../utils/api.js';

const emptyClient = { companyName: '', contactPerson: '', contactEmail: '', phone: '', address: '', name: '', email: '', password: '' };

export default function AdminManagement({ onClose }) {
  const [tab, setTab] = useState('employees');
  const [users, setUsers] = useState([]);
  const [clients, setClients] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [employee, setEmployee] = useState({ name: '', email: '', password: '', role: 'EMPLOYEE' });
  const [clientForm, setClientForm] = useState(emptyClient);
  const [selectedClient, setSelectedClient] = useState('');
  const [selectedShipments, setSelectedShipments] = useState([]);
  const [shipmentSearch, setShipmentSearch] = useState('');
  const [editingClient, setEditingClient] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadUsers() { const result = await apiRequest('/users'); setUsers(result.users || []); }
  async function loadClients() {
    const result = await apiRequest('/clients');
    const items = result.clients || [];
    setClients(items);
    if (!selectedClient && items.length) setSelectedClient(items[0].id);
  }
  async function loadAssignments() {
    const [shipmentsResult, assignmentResult] = await Promise.all([
      apiRequest('/shipments?includeExcluded=true'),
      apiRequest(`/assignments?page=1&pageSize=100${selectedClient ? `&clientId=${selectedClient}` : ''}`),
    ]);
    setShipments(shipmentsResult.shipments || []);
    setAssignments(assignmentResult.assignments || []);
  }

  useEffect(() => {
    Promise.all([loadUsers(), loadClients()]).catch(err => setError(err.message));
  }, []);

  useEffect(() => {
    if (tab === 'assignments') loadAssignments().catch(err => setError(err.message));
  }, [tab, selectedClient]);

  async function submitEmployee(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      await apiRequest('/users', { method: 'POST', body: JSON.stringify(employee) });
      setEmployee({ name: '', email: '', password: '', role: 'EMPLOYEE' });
      setMessage('Employee account created.'); await loadUsers();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function toggleUser(user) {
    setError('');
    try { await apiRequest(`/users/${user.id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive: !user.isActive }) }); await loadUsers(); }
    catch (err) { setError(err.message); }
  }

  async function editUser(user) {
    const name = window.prompt('Employee name', user.name);
    if (name == null) return;
    const email = window.prompt('Employee email', user.email);
    if (email == null) return;
    setError('');
    try { await apiRequest(`/users/${user.id}`, { method: 'PUT', body: JSON.stringify({ name, email }) }); await loadUsers(); setMessage('Employee updated.'); }
    catch (err) { setError(err.message); }
  }

  async function submitClient(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      await apiRequest('/clients', { method: 'POST', body: JSON.stringify(clientForm) });
      setClientForm(emptyClient); setMessage('Client company and login created.'); await loadClients();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function toggleClient(client) {
    setError('');
    try { await apiRequest(`/clients/${client.id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive: !client.isActive }) }); await loadClients(); }
    catch (err) { setError(err.message); }
  }

  async function saveClient(event) {
    event.preventDefault(); setError(''); setMessage('');
    try {
      await apiRequest(`/clients/${editingClient.id}`, { method: 'PUT', body: JSON.stringify(editingClient) });
      setEditingClient(null); await loadClients(); setMessage('Client details updated.');
    } catch (err) { setError(err.message); }
  }

  async function assignSelected() {
    if (!selectedClient || !selectedShipments.length) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await apiRequest('/assignments', { method: 'POST', body: JSON.stringify({ clientId: selectedClient, shipmentIds: selectedShipments }) });
      setSelectedShipments([]); setMessage(`${result.assigned} shipment(s) assigned${result.alreadyAssigned ? `; ${result.alreadyAssigned} already assigned` : ''}.`); await loadAssignments();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function unassign(id) {
    setError('');
    try { await apiRequest(`/assignments/${id}`, { method: 'DELETE' }); await loadAssignments(); setMessage('Shipment assignment removed.'); }
    catch (err) { setError(err.message); }
  }

  const filteredShipments = useMemo(() => {
    const needle = shipmentSearch.trim().toLowerCase();
    return shipments.filter(row => !needle || [row.containerNumber, row.billOfLading, row.destination].some(value => value?.toLowerCase().includes(needle))).slice(0, 100);
  }, [shipments, shipmentSearch]);
  const assignedIds = new Set(assignments.map(item => item.shipmentId));
  const updateClientForm = (key, value) => setClientForm(form => ({ ...form, [key]: value }));
  const updateEditingClient = (key, value) => setEditingClient(client => ({ ...client, [key]: value }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Administrator management">
      <section className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
        <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div><p className="text-xs font-medium uppercase text-text-secondary">KORES administration</p><h2 className="mt-1 text-lg font-semibold text-text-primary">Accounts and shipment access</h2></div>
          <button onClick={onClose} className="rounded p-2 text-text-secondary hover:bg-gray-100" aria-label="Close management"><X size={18}/></button>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b border-gray-100 px-4" aria-label="Admin sections">
          {[['employees', Users, 'Employees'], ['clients', Building2, 'Clients'], ['assignments', Link2, 'Assignments']].map(([id, Icon, label]) => <button key={id} onClick={() => { setTab(id); setMessage(''); setError(''); }} className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm ${tab === id ? 'border-accent font-semibold text-accent' : 'border-transparent text-text-secondary hover:text-text-primary'}`}><Icon size={15}/>{label}</button>)}
        </nav>
        <div className="overflow-y-auto p-5">
          {(error || message) && <div className={`mb-4 rounded-lg px-3 py-2 text-sm ${error ? 'bg-red-50 text-danger' : 'bg-green-50 text-green-700'}`} role={error ? 'alert' : 'status'}>{error || message}</div>}
          {tab === 'employees' && <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
            <form onSubmit={submitEmployee} className="space-y-3 border-b border-gray-100 pb-5 lg:border-b-0 lg:border-r lg:pr-5"><h3 className="text-sm font-semibold">Create employee account</h3>
              <label className="block text-sm">Name<input className="input mt-1" required minLength="2" value={employee.name} onChange={event => setEmployee({ ...employee, name: event.target.value })}/></label>
              <label className="block text-sm">Email<input className="input mt-1" type="email" required value={employee.email} onChange={event => setEmployee({ ...employee, email: event.target.value })}/></label>
              <label className="block text-sm">Temporary password<input className="input mt-1" type="password" required minLength="12" value={employee.password} onChange={event => setEmployee({ ...employee, password: event.target.value })}/></label>
              <label className="block text-sm">Role<select className="select mt-1" value={employee.role} onChange={event => setEmployee({ ...employee, role: event.target.value })}><option value="EMPLOYEE">Employee</option><option value="ADMIN">Admin</option></select></label>
              <button disabled={busy} className="btn-primary w-full justify-center"><UserPlus size={15}/>{busy ? 'Creating…' : 'Create account'}</button>
            </form>
            <div><h3 className="mb-3 text-sm font-semibold">Employee and administrator accounts ({users.length})</h3><div className="divide-y divide-gray-100">
              {users.map(user => <div key={user.id} className="flex flex-wrap items-center gap-3 py-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{user.name}</p><p className="truncate text-xs text-text-secondary">{user.email}</p></div><span className="rounded bg-gray-100 px-2 py-1 text-[10px]">{user.role}</span><span className={`rounded px-2 py-1 text-[10px] ${user.isActive ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{user.isActive ? 'Active' : 'Inactive'}</span><button className="btn-secondary px-2 py-1 text-xs" onClick={() => editUser(user)}>Edit</button><button className="btn-secondary px-2 py-1 text-xs" onClick={() => toggleUser(user)}>{user.isActive ? 'Deactivate' : 'Activate'}</button></div>)}
            </div></div>
          </div>}
          {tab === 'clients' && <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
            <form onSubmit={submitClient} className="grid content-start gap-3 border-b border-gray-100 pb-5 lg:border-b-0 lg:border-r lg:pr-5"><h3 className="text-sm font-semibold">Create client and portal login</h3>
              {[['companyName', 'Company name', true], ['contactPerson', 'Contact person'], ['contactEmail', 'Contact email'], ['phone', 'Phone'], ['address', 'Address'], ['name', 'Login user name', true], ['email', 'Login email', true], ['password', 'Temporary password', true]].map(([key, label, required]) => <label key={key} className="block text-sm">{label}<input className="input mt-1" type={key === 'password' ? 'password' : key.toLowerCase().includes('email') ? 'email' : 'text'} required={Boolean(required)} minLength={key === 'password' ? 12 : undefined} value={clientForm[key]} onChange={event => updateClientForm(key, event.target.value)}/></label>)}
              <button disabled={busy} className="btn-primary w-full justify-center"><UserPlus size={15}/>{busy ? 'Creating…' : 'Create client'}</button>
            </form>
            <div><h3 className="mb-3 text-sm font-semibold">Client companies ({clients.length})</h3><div className="space-y-3">
              {clients.map(client => <article key={client.id} className="border-b border-gray-100 pb-3">
                {editingClient?.id === client.id ? <form onSubmit={saveClient} className="grid gap-2 sm:grid-cols-2">{[['companyName','Company name'],['contactPerson','Contact person'],['contactEmail','Contact email'],['phone','Phone'],['address','Address'],['name','Login name'],['email','Login email']].map(([key,label]) => <label key={key} className="text-xs">{label}<input className="input mt-1" value={editingClient[key] || ''} onChange={event => updateEditingClient(key, event.target.value)}/></label>)}<div className="flex gap-2 sm:col-span-2"><button className="btn-primary px-3 py-1.5 text-xs">Save</button><button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setEditingClient(null)}>Cancel</button></div></form> : <div className="flex flex-wrap items-center gap-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{client.companyName}</p><p className="text-xs text-text-secondary">{client.users?.[0]?.email || client.contactEmail || 'No portal login'} · {client.users?.[0]?.name || client.contactPerson || ''}</p></div><span className={`rounded px-2 py-1 text-[10px] ${client.isActive ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{client.isActive ? 'Active' : 'Inactive'}</span><button className="btn-secondary px-2 py-1 text-xs" onClick={() => setEditingClient({ ...client, name: client.users?.[0]?.name || '', email: client.users?.[0]?.email || '' })}>Edit</button><button className="btn-secondary px-2 py-1 text-xs" onClick={() => toggleClient(client)}>{client.isActive ? 'Deactivate' : 'Activate'}</button></div>}
              </article>)}
            </div></div>
          </div>}
          {tab === 'assignments' && <div className="space-y-5">
            <div className="flex flex-wrap items-end gap-3"><label className="min-w-60 text-sm">Client company<select className="select mt-1" value={selectedClient} onChange={event => { setSelectedClient(event.target.value); setSelectedShipments([]); }}><option value="">Select client</option>{clients.filter(client => client.isActive).map(client => <option key={client.id} value={client.id}>{client.companyName}</option>)}</select></label><label className="min-w-60 flex-1 text-sm">Find unassigned shipments<input className="input mt-1" placeholder="Container, bill of lading or destination" value={shipmentSearch} onChange={event => setShipmentSearch(event.target.value)}/></label><button className="btn-primary" disabled={busy || !selectedClient || !selectedShipments.length} onClick={assignSelected}>Assign {selectedShipments.length || ''}</button></div>
            <div className="grid gap-6 lg:grid-cols-2"><section><h3 className="mb-2 text-sm font-semibold">Available shipments</h3><div className="max-h-80 overflow-y-auto border-y border-gray-100">{filteredShipments.filter(row => !assignedIds.has(row.id)).map(row => <label key={row.id} className="flex cursor-pointer items-center gap-3 border-b border-gray-100 px-2 py-2 hover:bg-gray-50"><input type="checkbox" checked={selectedShipments.includes(row.id)} onChange={event => setSelectedShipments(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))}/><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{row.containerNumber || 'No container'} · {row.destination || 'Unknown destination'}</span><span className="block truncate text-[10px] text-text-secondary">{row.billOfLading || 'No bill of lading'} · {row.carrier || 'Unknown carrier'}</span></span></label>)}{!filteredShipments.length && <p className="p-4 text-xs text-text-secondary">No matching shipment records.</p>}</div><p className="mt-2 text-[11px] text-text-secondary">Showing up to 100 matches. Selected records remain unassigned until submitted.</p></section>
              <section><h3 className="mb-2 text-sm font-semibold">Assigned shipments ({assignments.length})</h3><div className="max-h-80 overflow-y-auto border-y border-gray-100">{assignments.map(item => <div key={item.id} className="flex items-center gap-3 border-b border-gray-100 px-2 py-2"><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{item.shipment.containerNumber || 'No container'} · {item.shipment.destination || 'Unknown destination'}</span><span className="block truncate text-[10px] text-text-secondary">{item.shipment.billOfLading || 'No bill of lading'} · {item.shipment.carrier || 'Unknown carrier'}</span></span><button className="btn-secondary px-2 py-1 text-xs" onClick={() => unassign(item.id)}>Remove</button></div>)}{!assignments.length && <p className="p-4 text-xs text-text-secondary">No shipments assigned to this client.</p>}</div></section>
            </div>
          </div>}
        </div>
      </section>
    </div>
  );
}
