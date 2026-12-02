'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Leaf, Lock, Mail, Sparkles, ArrowRight, BedDouble, ShieldCheck, Globe } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/providers';
import { Badge, Button, Input, TiltCard3D } from '@/components/ui/primitives';

const DEMO_ROLES = [
  { label: 'Super Admin', email: 'admin@mudandleaf.lk' },
  { label: 'Manager', email: 'manager@mudandleaf.lk' },
  { label: 'Reservations', email: 'reservations@mudandleaf.lk' },
  { label: 'Front Office', email: 'frontoffice@mudandleaf.lk' },
  { label: 'Accountant', email: 'accountant@mudandleaf.lk' },
  { label: 'Housekeeping', email: 'housekeeping@mudandleaf.lk' },
];

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [email, setEmail] = useState('admin@mudandleaf.lk');
  const [password, setPassword] = useState('MudLeaf@2026');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await refreshUser();
      router.replace('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Please verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-background">
      {/* Left Luxury Botanical 3D Showcase Panel */}
      <div className="hidden lg:flex lg:col-span-7 relative overflow-hidden bg-gradient-to-br from-[#143022] via-[#1B3B2B] to-[#0F241A] text-white p-12 xl:p-16 flex-col justify-between">
        {/* Soft Ambient Lighting Orbs */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#C5A059]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-0 h-[28rem] w-[28rem] rounded-full bg-[#6B8E78]/25 blur-3xl" />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 border border-white/20 shadow-lg backdrop-blur-md">
              <Leaf className="h-6 w-6 text-[#DFC07C]" />
            </div>
            <div>
              <div className="font-serif text-2xl font-semibold tracking-tight">Mud &amp; Leaf</div>
              <div className="text-[11px] uppercase tracking-[0.22em] text-white/65">
                Intelligent Hospitality Platform
              </div>
            </div>
          </div>
          <Link
            href="/book"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/20 backdrop-blur-md transition-colors"
          >
            <Globe className="h-3.5 w-3.5 text-[#DFC07C]" />
            Guest Booking Website
          </Link>
        </div>

        {/* Center Editorial Headline + Floating 3D Architectural Preview */}
        <div className="relative z-10 my-auto space-y-8 max-w-xl">
          <div className="space-y-3">
            <Badge className="bg-[#C5A059]/20 text-[#F2DCAA] border-[#C5A059]/40 px-3.5 py-1">
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              Boutique Resort Operations · Ella, Sri Lanka
            </Badge>
            <h2 className="font-serif text-4xl xl:text-5xl font-semibold leading-[1.12] tracking-tight">
              Effortless control over every suite, guest &amp; ledger.
            </h2>
            <p className="text-sm xl:text-base text-white/75 leading-relaxed">
              Real-time room inventory, dynamic pricing intelligence, front-office check-ins, and financial clarity unified in one serene workspace.
            </p>
          </div>

          {/* 3D Floating Architectural Suite Cards */}
          <div className="perspective-stage grid grid-cols-2 gap-5 pt-2">
            <div className="iso-room-tile rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md shadow-2xl">
              <div className="flex items-center justify-between text-xs text-[#F2DCAA] mb-2">
                <span className="font-semibold uppercase tracking-wider">Family Suites</span>
                <BedDouble className="h-4 w-4" />
              </div>
              <div className="font-serif text-2xl font-semibold">4 Suites</div>
              <div className="mt-1 text-xs text-white/70">F101 – F104 · Up to 4 Adults</div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-[#86B398] to-[#DFC07C]" />
              </div>
            </div>

            <div className="iso-room-tile rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md shadow-2xl">
              <div className="flex items-center justify-between text-xs text-[#F2DCAA] mb-2">
                <span className="font-semibold uppercase tracking-wider">Standard Rooms</span>
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="font-serif text-2xl font-semibold">2 Rooms</div>
              <div className="mt-1 text-xs text-white/70">S201 – S202 · Zero Overbooking</div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#DFC07C] to-[#86B398]" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-white/60 border-t border-white/10 pt-5">
          <span>Asia/Colombo Operations · LKR Currency Engine</span>
          <span>9 Role-Based Access Profiles</span>
        </div>
      </div>

      {/* Right Spacious Sign-In Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl btn-3d-primary text-white">
              <Leaf className="h-6 w-6" />
            </div>
            <h1 className="font-serif text-3xl font-semibold text-primary">Mud &amp; Leaf</h1>
          </div>

          <TiltCard3D className="p-8 sm:p-9">
            <div className="space-y-1.5 mb-7">
              <h1 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                Welcome Back
              </h1>
              <p className="text-sm text-muted-foreground">
                Sign in to access your Mud &amp; Leaf PMS workspace.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Work Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10 h-11"
                    placeholder="name@mudandleaf.lk"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10 h-11"
                  />
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full mt-2" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign In to Sanctuary PMS'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            {/* Quick One-Click Demo Role Switcher */}
            <div className="mt-7 border-t border-border/70 pt-5 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Quick Demo Account Switcher
              </div>
              <div className="flex flex-wrap gap-2">
                {DEMO_ROLES.map((role) => (
                  <button
                    key={role.email}
                    type="button"
                    onClick={() => {
                      setEmail(role.email);
                      setPassword('MudLeaf@2026');
                    }}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                      email === role.email
                        ? 'border-primary bg-primary/12 text-primary shadow-sm'
                        : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {role.label}
                  </button>
                ))}
              </div>
            </div>
          </TiltCard3D>
        </div>
      </div>
    </div>
  );
}
