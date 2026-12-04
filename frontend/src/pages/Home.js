import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { hasValidStoredToken } from "../services/api";
import "./Home.css"; // Import the CSS file

const Home = () => {
  const location = useLocation();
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

  return (
    <div className="home-container">
      <header className="hero">
        <h1>Welcome to Personal Finance Manager</h1>
        <p>Track your expenses, manage your budget, and achieve financial goals easily.</p>
        <div className="hero-buttons">
          {isAuthenticated ? (
            <Link to="/dashboard" className="btn btn-primary">
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link to="/register" className="btn btn-primary">
                Get Started
              </Link>
              <Link to="/login" className="btn btn-secondary">
                Login
              </Link>
            </>
          )}
        </div>
      </header>

      <section className="features">
        <div className="feature">
          <h2>💰 Expense Tracking</h2>
          <p>Record your daily expenses and categorize them effortlessly.</p>
        </div>
        <div className="feature">
          <h2>📊 Budget Insights</h2>
          <p>Get visual reports to understand your spending habits.</p>
        </div>
        <div className="feature">
          <h2>🔒 Secure & Private</h2>
          <p>Your data is safe with us. Secure authentication ensures privacy.</p>
        </div>
      </section>
    </div>
  );
};

export default Home;
