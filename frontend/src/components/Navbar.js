import React, { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { clearStoredToken, hasValidStoredToken } from "../services/api";

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => hasValidStoredToken()
  );

  useEffect(() => {
    setIsAuthenticated(hasValidStoredToken());
  }, [location]);

  useEffect(() => {
    const syncAuth = () => {
      setIsAuthenticated(hasValidStoredToken());
    };
    window.addEventListener("storage", syncAuth);
    return () => window.removeEventListener("storage", syncAuth);
  }, []);

  const handleLogout = () => {
    clearStoredToken();
    setIsAuthenticated(false);
    navigate("/login");
  };

  const linkClass = ({ isActive }) => (isActive ? "nav-active" : undefined);

  return (
    <nav aria-label="Main navigation">
      <ul>
        <li>
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
        </li>
        {isAuthenticated ? (
          <>
            <li>
              <NavLink to="/dashboard" className={linkClass}>
                Dashboard
              </NavLink>
            </li>
            <li>
              <NavLink to="/transactions" className={linkClass}>
                Transactions
              </NavLink>
            </li>
            <li>
              <NavLink to="/expenses" className={linkClass}>
                Expenses
              </NavLink>
            </li>
            <li>
              <NavLink to="/income" className={linkClass}>
                Income
              </NavLink>
            </li>
            <li>
              <NavLink to="/budgets" className={linkClass}>
                Budgets
              </NavLink>
            </li>
            <li>
              <NavLink to="/savings" className={linkClass}>
                Savings Goals
              </NavLink>
            </li>
            <li>
              <button
                type="button"
                onClick={handleLogout}
                className="nav-logout-btn"
              >
                Logout
              </button>
            </li>
          </>
        ) : (
          <>
            <li>
              <NavLink to="/login" className={linkClass}>
                Login
              </NavLink>
            </li>
            <li>
              <NavLink to="/register" className={linkClass}>
                Register
              </NavLink>
            </li>
          </>
        )}
      </ul>
    </nav>
  );
};

export default Navbar;
