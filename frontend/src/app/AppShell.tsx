/**
 * AppShell — the persistent chrome wrapping all authenticated routes.
 *
 * Layout:
 *   md+: flex-row [Sidebar | main content area]
 *   <md:  flex-col [Topbar / main content / BottomNav]
 *
 * Route transitions: Framer Motion AnimatePresence keyed on location.pathname.
 */
import React, { Suspense, lazy } from 'react';
import {
  Routes,
  Route,
  Navigate,
  useLocation,
} from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { PrinterProvider } from '@/contexts/PrinterContext';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { BottomNav } from './BottomNav';
import { RequireRole } from './RequireRole';
import { pageVariants } from '@/lib/motion';
import { SkeletonCard } from '@/components/ui';

// ── Feature pages ──────────────────────────────────────────────────────────
// The POS hot paths stay eager; heavier admin pages load on demand so
// recharts / catalog / settings code never blocks first paint at the counter.
import { CreateReceiptPage } from '@/pages/CreateReceiptPage';
import { ReceiptsPage }      from '@/pages/ReceiptsPage';

const AuditPage         = lazy(() => import('@/pages/AuditPage').then((m) => ({ default: m.AuditPage })));
const ClientsPage       = lazy(() => import('@/pages/ClientsPage').then((m) => ({ default: m.ClientsPage })));
const SettingsPage      = lazy(() => import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const CustomizationPage = lazy(() => import('@/pages/CustomizationPage').then((m) => ({ default: m.CustomizationPage })));
const ReportsPage       = lazy(() => import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));

import type { Employee } from '@mass-laundry/shared-types';

interface AppShellProps {
  employee: Employee;
  onLogout: () => void;
}

function RouteFallback() {
  return (
    <div className="page-container space-y-4">
      <SkeletonCard lines={2} />
      <SkeletonCard lines={4} />
    </div>
  );
}

export function AppShell({ employee, onLogout }: AppShellProps) {
  const location = useLocation();
  const isAdmin = employee.role === 'admin';

  return (
    <PrinterProvider>
      <div className="flex h-dvh bg-surface-sunken overflow-hidden">

        {/* Sidebar (md+) */}
        <Sidebar employee={employee} onLogout={onLogout} />

        {/* Main area */}
        <div className="flex flex-col flex-1 min-w-0 overflow-hidden">

          {/* Top bar (mobile) */}
          <Topbar employee={employee} />

          {/* Scrollable content */}
          <main
            className={[
              'flex-1 overflow-y-auto overflow-x-hidden',
              // Bottom padding on mobile for nav bar
              'pb-16 md:pb-0',
            ].join(' ')}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                variants={pageVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="min-h-full"
              >
                <Suspense fallback={<RouteFallback />}>
                  <Routes location={location}>
                    <Route index element={<Navigate to="/create" replace />} />
                    <Route path="/create"   element={<CreateReceiptPage employee={employee} />} />
                    <Route path="/receipts" element={<ReceiptsPage employee={employee} />} />
                    <Route path="/reports"  element={<ReportsPage />} />

                    {/* Admin-only routes */}
                    <Route path="/audit" element={
                      <RequireRole employee={employee} role="admin">
                        <AuditPage />
                      </RequireRole>
                    } />
                    <Route path="/clients" element={
                      <RequireRole employee={employee} role="admin">
                        <ClientsPage employee={employee} />
                      </RequireRole>
                    } />
                    <Route path="/settings" element={
                      <RequireRole employee={employee} role="admin">
                        <SettingsPage />
                      </RequireRole>
                    } />
                    <Route path="/customization" element={
                      <RequireRole employee={employee} role="admin">
                        <CustomizationPage employee={employee} />
                      </RequireRole>
                    } />

                    {/* Catch-all */}
                    <Route path="*" element={<Navigate to="/create" replace />} />
                  </Routes>
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </main>

          {/* Bottom nav (mobile) */}
          <BottomNav employee={employee} />
        </div>
      </div>
    </PrinterProvider>
  );
}
