import { StrictMode, useEffect, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, useLocation } from 'react-router-dom';

import App from './App';
import { AuthProvider } from './context/AuthContext';
import { LocaleProvider, useLocale } from './context/LocaleContext';
import { ToastProvider } from './context/ToastContext';
import {
  getCaseDetailLabelVersion,
  subscribeCaseDetailLabels,
} from './lib/caseDetailTitle';
import { COPY, t } from './lib/i18n';
import { getRouteLabelForPath } from './lib/navigation';
import './index.css';

function LocalizedApp() {
  const { locale } = useLocale();
  const location = useLocation();
  const detailLabelVersion = useSyncExternalStore(
    subscribeCaseDetailLabels,
    getCaseDetailLabelVersion,
    getCaseDetailLabelVersion,
  );

  useEffect(() => {
    const section =
      location.pathname === '/access-denied'
        ? t('ဝင်ရောက်ခွင့် ကန့်သတ်ထားသည်')
        : getRouteLabelForPath(location.pathname);
    document.title =
      location.pathname === '/login'
        ? t('GDCMS — အကောင့်ဝင်ရန်')
        : `${COPY.productName} — ${section ?? COPY.productName}`;
  }, [locale, location.pathname, detailLabelVersion]);

  return <App key={locale} />;
}

const container = document.getElementById('root');

if (!container) {
  throw new Error('Root element #root was not found.');
}

createRoot(container).render(
  <StrictMode>
    <LocaleProvider>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <LocalizedApp />
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </LocaleProvider>
  </StrictMode>,
);
