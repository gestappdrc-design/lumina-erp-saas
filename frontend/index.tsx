import React from 'react';
import ReactDOM from 'react-dom/client';
import './utils/logger'; // Silence console.log/debug/info in production
import App from './App';
import './animations.css';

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