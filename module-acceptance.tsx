import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './ui-acceptance.css';
import { ModuleAcceptancePage } from './components/ModuleAcceptancePage';
createRoot(document.getElementById('root')!).render(<ModuleAcceptancePage />);
