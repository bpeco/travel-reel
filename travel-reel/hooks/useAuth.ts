// Re-export from AuthContext for backwards compatibility
// All auth logic is now centralized in the AuthContext
export { useAuth, AuthProvider, type UseAuthReturn } from '../contexts/AuthContext';
