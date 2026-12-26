import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ExperienceProvider } from './components/ExperienceProvider.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ExperienceProvider>
    <App />
  </ExperienceProvider>,
);
