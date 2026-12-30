import React from 'react';
import { MotionConfig } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { Toast } from './components/ui';
import { AuthScreen } from './screens/AuthScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { DashboardsScreen } from './screens/DashboardsScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { IamUsersScreen } from './screens/IamUsersScreen';
import { IamRbacScreen } from './screens/IamRbacScreen';
import { OrganizationScreen } from './screens/OrganizationScreen';
import { ComponentShowcaseScreen } from './screens/ComponentShowcaseScreen';
import { WorkflowsScreen } from './screens/WorkflowsScreen';
import { CommunicationsScreen } from './screens/CommunicationsScreen';
import { PlatformAdminScreen } from './screens/PlatformAdminScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { PluginsScreen } from './screens/PluginsScreen';
import { HiringScreen } from './screens/HiringScreen';
import { DocumentsScreen } from './screens/DocumentsScreen';
import { AuditSecurityScreen } from './screens/AuditSecurityScreen';
import { BillingScreen } from './screens/BillingScreen';
import { HelpScreen } from './screens/HelpScreen';
import { LettersScreen } from './screens/LettersScreen';
import { isDevModeEnabled } from './app/navigation';

const ConsoleRouter: React.FC = () => {
  const { user, authReady, isPlatformAdmin } = useAuth();
  const { screen, currentToast, dismissToast } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center gap-3 bg-[var(--ph-surface-secondary)] text-[var(--ph-text-primary)]">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--ph-brand)]" />
        <p className="text-[13px] font-medium text-[var(--ph-text-secondary)]">Verifying enterprise session…</p>
      </div>
    );
  }

  // Enforce strict authentication gate before rendering any console module
  if (!user || screen === 'AUTH-01') {
    return (
      <>
        <AuthScreen />
        <Toast toast={currentToast} onDismiss={dismissToast} />
      </>
    );
  }

  if (screen === 'AUTH-06') {
    return (
      <>
        <OnboardingScreen />
        <Toast toast={currentToast} onDismiss={dismissToast} />
      </>
    );
  }

  const devMode = isDevModeEnabled();
  let content: React.ReactNode;
  if (['DASH-01', 'DASH-02', 'DASH-03', 'DASH-04', 'DASH-09'].includes(screen)) {
    content = <DashboardsScreen />;
  } else if (['DASH-05', 'DASH-06', 'DASH-07', 'DASH-08'].includes(screen)) {
    content = <ReportsScreen />;
  } else if (['IAM-01', 'IAM-02', 'IAM-10', 'IAM-11'].includes(screen)) {
    content = <IamUsersScreen />;
  } else if (['IAM-06', 'IAM-07', 'IAM-08', 'IAM-09'].includes(screen)) {
    content = <IamRbacScreen />;
  } else if (screen.startsWith('ORG-')) {
    content = <OrganizationScreen />;
  } else if (screen.startsWith('WORK-')) {
    content = <WorkflowsScreen />;
  } else if (screen.startsWith('COMM-')) {
    content = <CommunicationsScreen />;
  } else if (screen.startsWith('HIRE-')) {
    content = <HiringScreen />;
  } else if (screen.startsWith('LET-')) {
    content = <LettersScreen />;
  } else if (screen.startsWith('PLG-')) {
    content = <PluginsScreen />;
  } else if (screen.startsWith('SYS-')) {
    content = isPlatformAdmin ? <PlatformAdminScreen /> : <DashboardsScreen />;
  } else if (screen.startsWith('SET-')) {
    content = <SettingsScreen />;
  } else if (screen === 'DOC-01') {
    content = <DocumentsScreen />;
  } else if (screen === 'SEC-02') {
    content = <AuditSecurityScreen />;
  } else if (screen === 'BILL-01') {
    content = <BillingScreen />;
  } else if (screen === 'DS-01' && devMode) {
    content = <ComponentShowcaseScreen />;
  } else {
    content = <HelpScreen />;
  }

  return (
    <AppShell>
      {content}
      <Toast toast={currentToast} onDismiss={dismissToast} />
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <AuthProvider>
            <AppProvider>
              <ConsoleRouter />
            </AppProvider>
          </AuthProvider>
        </ThemeProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
