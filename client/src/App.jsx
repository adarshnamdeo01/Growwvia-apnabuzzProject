import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Landing from './pages/Landing.jsx';
import Customer from './pages/Customer.jsx';
import Login from './pages/Login.jsx';
import Admin from './pages/Admin.jsx';

// Old-style link /menu?table=T01 opens the same table page as the QR link /t/T01.
function TableAlias() {
  const loc = useLocation();
  const code = (new URLSearchParams(loc.search).get('table') || 'T01').toUpperCase();
  return <Navigate to={`/t/${encodeURIComponent(code)}`} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/t/:code" element={<Customer />} />
      <Route path="/menu" element={<TableAlias />} />
      <Route path="/login" element={<Login />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
