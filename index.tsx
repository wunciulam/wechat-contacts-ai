import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import './v27-workbench.css';
import './v27-detail.css';
import './v27-board.css';
import './buddy-empty-states.css';
import './v28-shell.css';
import './v28-accounts.css';
import App from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);