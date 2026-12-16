import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import './ui-acceptance.css';
import { ComponentAcceptancePage } from './components/ComponentAcceptancePage';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ComponentAcceptancePage />
  </React.StrictMode>,
);
