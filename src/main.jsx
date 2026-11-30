import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import './ui.css';
import './workspace.css';
import './formulation.css';
import './experience.css';
createRoot(document.getElementById('root')).render(<StrictMode>
    <App />
  </StrictMode>);
