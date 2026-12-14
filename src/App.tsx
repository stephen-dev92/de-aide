import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { ToastProvider } from './state/ToastContext';
import { WalletProvider } from './state/WalletContext';
import { Layout } from './layout/Layout';
import { Home } from './pages/Home';
import { Explore } from './pages/Explore';
import { Campaign } from './pages/Campaign';
import { Create } from './pages/Create';
import { Dashboard } from './pages/Dashboard';
import { NotFound } from './pages/NotFound';

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/explore', element: <Explore /> },
      { path: '/c/:id', element: <Campaign /> },
      { path: '/create', element: <Create /> },
      { path: '/dashboard', element: <Dashboard /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

// Toasts sit above the wallet, because the wallet reports its progress through toasts.
export default function App() {
  return (
    <ToastProvider>
      <WalletProvider>
        <RouterProvider router={router} />
      </WalletProvider>
    </ToastProvider>
  );
}
