import React from 'react';
import { HashRouter, Routes, Route, Link, useLocation } from 'react-router-dom';

// 匯入您的地圖元件
import MapA from './components/MapA';
import MapB from './components/MapB';
import MapC from './components/MapC';
import MapD from './components/MapD';

function MapBoth() {
  return (
    <div style={{ display: 'flex', width: '100%', height: '90vh' }}>
      <div style={{ flex: 1, borderRight: '2px solid #ccc', padding: '10px' }}>
        <h3 style={{ textAlign: 'center' }}>Map A</h3>
        <MapA />
      </div>
      <div style={{ flex: 1, padding: '10px' }}>
        <h3 style={{ textAlign: 'center' }}>Map B</h3>
        <MapB />
      </div>
    </div>
  );
}

function MainLayout() {
  const location = useLocation();

  // 設定哪些路徑要顯示上方導覽列
  const showNav = location.pathname === '/' || location.pathname === '/both';

  return (
    <>
      {showNav && (
        <nav style={{ padding: '15px', backgroundColor: '#f0f0f0', display: 'flex', gap: '20px', justifyContent: 'center', alignItems: 'center' }}>
          <Link to="/mapA" style={linkStyle}>只看 Map A</Link>
          <Link to="/mapB" style={linkStyle}>只看 Map B</Link>
          <Link to="/both" style={linkStyle}>同時看 A 與 B</Link>
        </nav>
      )}

      <Routes>
        <Route path="/mapA" element={<MapA />} />
        <Route path="/mapB" element={<MapB />} />
        <Route path="/both" element={<MapBoth />} />
        <Route path="/" element={<MapBoth />} />
        <Route path="/mapC" element={<MapC />} />
        <Route path="/mapD" element={<MapD />} />
      </Routes>
    </>
  );
}

function App() {
  return (
    <HashRouter>
      <MainLayout />
    </HashRouter>
  );
}

const linkStyle = {
  textDecoration: 'none',
  padding: '8px 16px',
  backgroundColor: '#007BFF',
  color: 'white',
  borderRadius: '4px',
  fontWeight: 'bold',
  transition: 'background-color 0.2s'
};

export default App;