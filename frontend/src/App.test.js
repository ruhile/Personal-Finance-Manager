import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "./App";

jest.mock("./components/ChartCanvas", () => () => (
  <div data-testid="mock-chart-canvas" />
));

describe("App routing and protection", () => {
  beforeEach(() => {
    localStorage.clear();
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            overview: {
              totalIncome: 0,
              totalExpenses: 0,
              currentBalance: 0,
              monthlyIncome: 0,
              monthlyExpenses: 0,
              monthlySavings: 0,
              month: 3,
              year: 2026,
            },
            monthlyTrends: [],
            categoryBreakdown: [],
            recentTransactions: [],
            budgets: [],
            savingsGoals: [],
          }),
      })
    );
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  test("renders landing page on / when unauthenticated", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );
    expect(
      screen.getByText(/Welcome to Personal Finance Manager/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Get Started/i })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /^Login$/i }).length).toBeGreaterThan(0);
  });

  test("hides Login and Get Started on / when authenticated", () => {
    localStorage.setItem("token", "test-jwt");
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );
    expect(
      screen.getByText(/Welcome to Personal Finance Manager/i)
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Login$/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /Get Started/i })).toBeNull();
    expect(
      screen.getByRole("link", { name: /Go to Dashboard/i })
    ).toBeInTheDocument();
  });

  test.each([
    "/dashboard",
    "/transactions",
    "/expenses",
    "/income",
    "/budgets",
    "/savings",
  ])("redirects unauthenticated user from %s to /login", (route) => {
    render(
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    );
    expect(screen.getByRole("heading", { name: /Login/i })).toBeInTheDocument();
  });

  test("clears expired JWT and redirects to /login", () => {
    const expiredPayload = btoa(
      JSON.stringify({ id: "u1", exp: Math.floor(Date.now() / 1000) - 60 })
    );
    localStorage.setItem("token", `header.${expiredPayload}.sig`);

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <App />
      </MemoryRouter>
    );
    expect(screen.getByRole("heading", { name: /Login/i })).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBeNull();
  });

  test("allows authenticated user to access /dashboard", async () => {
    localStorage.setItem("token", "test-jwt");
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <App />
      </MemoryRouter>
    );
    expect(
      await screen.findByRole("heading", { name: /Financial Dashboard/i })
    ).toBeInTheDocument();
  });
});
