import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { Footer } from './components/Footer/Footer';
import { App } from './app/App/App';
import { store } from './app/store';
import './styles/global.css';

const root = document.getElementById('root');
if (!root) throw new Error('Не знайдено кореневий елемент.');
const router = createBrowserRouter([{ path: '*', element: <App /> }]);
createRoot(root).render(
  <StrictMode>
    <Provider store={store}>
      <RouterProvider router={router} />
      <Footer />
    </Provider>
  </StrictMode>,
);
