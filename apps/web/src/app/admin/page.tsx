'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { UserPlus, Shield, FileText, Settings } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  Select,
} from '@/components/ui/primitives';

export default function AdminPage() {
  const [tab, setTab] = useState<'users' | 'policies' | 'audit'>('users');
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [property, setProperty] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newUser, setNewUser] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    roleCode: 'RESERVATION_OFFICER',
  });

  const [policyForm, setPolicyForm] = useState<any>({});

  const loadData = useCallback(async () => {
    try {
      const [u, r, prop, logs] = await Promise.all([
        apiFetch('/admin/users'),
        apiFetch('/admin/roles'),
        apiFetch('/admin/property'),
        apiFetch('/admin/audit-logs?limit=40').catch(() => []),
      ]);
      setUsers(u);
      setRoles(r);
      setProperty(prop);
      setPolicyForm(prop?.policies || {});
      setAuditLogs(logs);
    } catch (err: any) {
      setError(err?.message || 'Unable to load administration data.');
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setCreateUserOpen(false);
      setNewUser({ fullName: '', email: '', phone: '', password: '', roleCode: 'RESERVATION_OFFICER' });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to create user.');
    }
  };

  const handleToggleUser = async (id: string, isActive: boolean) => {
    await apiFetch(`/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
    await loadData();
  };

  const handleSavePolicies = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/admin/policies', {
        method: 'PATCH',
        body: JSON.stringify({
          roomNumberingScheme: policyForm.roomNumberingScheme,
          taxRatePercent: Number(policyForm.taxRatePercent || 0),
          serviceChargePercent: Number(policyForm.serviceChargePercent || 0),
          depositPercentRequired: Number(policyForm.depositPercentRequired || 0),
          checkInTime: policyForm.checkInTime,
          checkOutTime: policyForm.checkOutTime,
          cancellationPolicyText: policyForm.cancellationPolicyText,
          refundPolicyText: policyForm.refundPolicyText,
          policiesApproved: Boolean(policyForm.policiesApproved),
        }),
      });
      setMessage('Management policies saved successfully.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Unable to save policies.');
    }
  };

  return (
    <AppShell
      title="System Administration"
      breadcrumb="S01 Administration"
      actions={
        <>
          <div className="flex items-center gap-2">
            <Button variant={tab === 'users' ? 'default' : 'outline'} size="sm" onClick={() => setTab('users')}>
              <Shield className="h-3.5 w-3.5" /> Users &amp; Roles
            </Button>
            <Button variant={tab === 'policies' ? 'default' : 'outline'} size="sm" onClick={() => setTab('policies')}>
              <Settings className="h-3.5 w-3.5" /> Hotel Policies
            </Button>
            <Button variant={tab === 'audit' ? 'default' : 'outline'} size="sm" onClick={() => setTab('audit')}>
              <FileText className="h-3.5 w-3.5" /> Audit Trail
            </Button>
          </div>
          {tab === 'users' && (
            <Button size="sm" onClick={() => setCreateUserOpen(true)}>
              <UserPlus className="h-3.5 w-3.5" /> Register Staff User
            </Button>
          )}
        </>
      }
    >
      {error && <div className="rounded bg-destructive/10 p-3 text-xs text-destructive">{error}</div>}
      {message && <div className="rounded bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">{message}</div>}

      {tab === 'users' && (
        <Card>
          <CardHeader>
            <CardTitle>Authorized Staff Accounts ({users.length})</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Role</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3 font-medium">{u.fullName}</td>
                    <td className="py-2.5 pr-3 text-muted-foreground">{u.email}</td>
                    <td className="py-2.5 pr-3">
                      <Badge variant="secondary">{u.roleName}</Badge>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={u.isActive ? 'success' : 'destructive'}>
                        {u.isActive ? 'Active' : 'Disabled'}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleUser(u.id, !u.isActive)}
                      >
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'policies' && property && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Configurable Hotel Management Policies — {property.name}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Policies are never hardcoded. Review and mark approved once confirmed by management.
                </p>
              </div>
              <Badge variant={policyForm.policiesApproved ? 'success' : 'gold'}>
                {policyForm.policiesApproved ? 'Management Approved' : 'Provisional / Unapproved'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSavePolicies} className="space-y-4 text-xs max-w-2xl">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium">Room Numbering Scheme</label>
                  <Input
                    value={policyForm.roomNumberingScheme || ''}
                    onChange={(e) => setPolicyForm({ ...policyForm, roomNumberingScheme: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Deposit Required (%)</label>
                  <Input
                    type="number"
                    value={policyForm.depositPercentRequired ?? 30}
                    onChange={(e) => setPolicyForm({ ...policyForm, depositPercentRequired: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Tax Rate (%)</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={policyForm.taxRatePercent ?? 0}
                    onChange={(e) => setPolicyForm({ ...policyForm, taxRatePercent: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Service Charge (%)</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={policyForm.serviceChargePercent ?? 0}
                    onChange={(e) => setPolicyForm({ ...policyForm, serviceChargePercent: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Standard Check-in Time</label>
                  <Input
                    value={policyForm.checkInTime || '14:00'}
                    onChange={(e) => setPolicyForm({ ...policyForm, checkInTime: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Standard Check-out Time</label>
                  <Input
                    value={policyForm.checkOutTime || '11:00'}
                    onChange={(e) => setPolicyForm({ ...policyForm, checkOutTime: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium">Cancellation Policy</label>
                <Input
                  value={policyForm.cancellationPolicyText || ''}
                  onChange={(e) => setPolicyForm({ ...policyForm, cancellationPolicyText: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Refund Policy</label>
                <Input
                  value={policyForm.refundPolicyText || ''}
                  onChange={(e) => setPolicyForm({ ...policyForm, refundPolicyText: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(policyForm.policiesApproved)}
                  onChange={(e) => setPolicyForm({ ...policyForm, policiesApproved: e.target.checked })}
                />
                <span className="font-medium">Confirm Management Approval for Active Policies</span>
              </label>
              <Button type="submit">Save Policy Configuration</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === 'audit' && (
        <Card>
          <CardHeader>
            <CardTitle>Immutable Audit Log</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-semibold text-primary">{log.action}</span> · {log.summary}
                  <div className="text-[11px] text-muted-foreground">
                    {log.user?.fullName || 'System'} · {log.entityType}
                  </div>
                </div>
                <div className="text-[11px] text-muted-foreground whitespace-nowrap">
                  {new Date(log.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Register Staff User Modal */}
      <Modal open={createUserOpen} onClose={() => setCreateUserOpen(false)} title="Register Staff Account">
        <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Full Name *</label>
            <Input required value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block font-medium">Work Email *</label>
            <Input type="email" required value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block font-medium">Temporary Password (min 8 chars) *</label>
            <Input type="password" required minLength={8} value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block font-medium">Role *</label>
            <Select value={newUser.roleCode} onChange={(e) => setNewUser({ ...newUser, roleCode: e.target.value })}>
              {roles.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateUserOpen(false)}>Cancel</Button>
            <Button type="submit">Create Account</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
