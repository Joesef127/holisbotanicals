import React from 'react';
import { Navigate } from 'react-router-dom';

/** Legacy route kept as a redirect to the new consolidated Admin Dashboard. */
const AdminProfile: React.FC = () => <Navigate to="/admin" replace />;

export default AdminProfile;
