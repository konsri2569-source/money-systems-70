import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class RootErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? `${error.name}: ${error.message}` : String(error || 'Unknown error');
    return { hasError: true, message: msg };
  }

  componentDidCatch(error: unknown) {
    console.error('App render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl border border-rose-200 bg-white p-6 shadow-sm space-y-4">
            <h1 className="text-lg font-bold text-rose-700">ไม่สามารถแสดงผลหน้าจอระบบได้</h1>
            <p className="text-sm text-slate-600">
              เกิดข้อผิดพลาดระหว่างการทำงานของหน้าเว็บ กรุณารีเฟรชหน้านี้ใหม่อีกครั้ง
            </p>
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs font-mono text-rose-900 break-words">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-[#0f2454] px-4 py-2 text-xs font-semibold text-white hover:bg-[#19377a]"
            >
              โหลดหน้าจอใหม่
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function mountApp() {
  let rootEl = document.getElementById('root');
  if (!rootEl && document.body) {
    rootEl = document.createElement('div');
    rootEl.id = 'root';
    document.body.appendChild(rootEl);
  }
  if (!rootEl) return;

  createRoot(rootEl).render(
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountApp, { once: true });
} else {
  mountApp();
}

