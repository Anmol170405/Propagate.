import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

/**
 * ProtectedRoute: Allows access for both registered accounts and guest accounts.
 */
export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) return null;
  return children;
}

/**
 * PublicOnlyRoute: Allows access to login / signup unless the user is
 * already signed in with a registered (non-guest) account.
 */
export function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return null;
  // If user is a registered non-guest account, skip login/signup
  if (user && user.email !== "guest@propagate.ai") {
    const params = new URLSearchParams(location.search);
    const next = params.get("next");
    return <Navigate to={next && next.startsWith("/") ? next : "/workspace"} replace />;
  }
  return children;
}
