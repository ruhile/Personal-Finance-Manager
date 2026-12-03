import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "./Dashboard";

const mockDestroy = jest.fn();
const mockChartConstructor = jest.fn();

jest.mock("chart.js", () => {
  const MockChart = function (ctx, config) {
    return mockChartConstructor(ctx, config);
  };
  MockChart.register = jest.fn();
  return {
    Chart: MockChart,
    registerables: [],
  };
});

const populatedSummary = {
  overview: {
    totalIncome: 150000,
    totalExpenses: 45000,
    currentBalance: 105000,
    monthlyIncome: 50000,
    monthlyExpenses: 18000,
    monthlySavings: 32000,
    month: 3,
    year: 2026,
  },
  monthlyTrends: [
    { month: 10, year: 2025, label: "Oct 2025", income: 40000, expenses: 15000 },
    { month: 11, year: 2025, label: "Nov 2025", income: 0, expenses: 10000 },
    { month: 12, year: 2025, label: "Dec 2025", income: 50000, expenses: 12000 },
    { month: 1, year: 2026, label: "Jan 2026", income: 30000, expenses: 8000 },
    { month: 2, year: 2026, label: "Feb 2026", income: 45000, expenses: 14000 },
    { month: 3, year: 2026, label: "Mar 2026", income: 50000, expenses: 18000 },
  ],
  categoryBreakdown: [
    { category: "Housing", total: 12000, percentage: 66.67 },
    { category: "Food", total: 6000, percentage: 33.33 },
  ],
  recentTransactions: [
    {
      _id: "t1",
      type: "income",
      title: "March Salary",
      amount: 50000,
      date: "2026-03-01T00:00:00.000Z",
      categoryOrSource: "Salary",
    },
    {
      _id: "t2",
      type: "expense",
      title: "Rent",
      amount: 12000,
      date: "2026-03-02T00:00:00.000Z",
      categoryOrSource: "Housing",
    },
  ],
  budgets: [
    {
      _id: "b1",
      category: "Housing",
      amount: 12000,
      month: 3,
      year: 2026,
      spent: 12000,
      remaining: 0,
      percentUsed: 100,
    },
    {
      _id: "b2",
      category: "Food",
      amount: 5000,
      month: 3,
      year: 2026,
      spent: 6000,
      remaining: -1000,
      percentUsed: 120,
    },
  ],
  savingsGoals: [
    {
      _id: "s1",
      title: "Emergency Fund",
      targetAmount: 100000,
      currentAmount: 40000,
      remainingAmount: 60000,
      progressPercent: 40,
      targetDate: "2026-12-31T00:00:00.000Z",
    },
  ],
};

describe("Dashboard page (mocked /api/summary)", () => {
  beforeEach(() => {
    localStorage.setItem("token", "test-jwt");
    mockDestroy.mockReset();
    mockChartConstructor.mockReset();
    mockChartConstructor.mockImplementation(() => ({ destroy: mockDestroy }));
    HTMLCanvasElement.prototype.getContext = jest.fn(() => ({}));
  });

  afterEach(() => {
    localStorage.clear();
    jest.resetAllMocks();
  });

  test("renders loading state then populated overview, charts, transactions, budgets, and savings", async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(populatedSummary),
      })
    );

    const { unmount } = render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(screen.getByRole("status")).toHaveTextContent(/Loading financial dashboard/i);

    expect(
      await screen.findByRole("heading", { name: /Financial Dashboard/i })
    ).toBeInTheDocument();

    expect(screen.getByText("₹1,50,000")).toBeInTheDocument();
    expect(screen.getByText("₹45,000")).toBeInTheDocument();
    expect(screen.getByText("₹1,05,000")).toBeInTheDocument();
    expect(screen.getByText("₹32,000")).toBeInTheDocument();

    expect(mockChartConstructor).toHaveBeenCalledTimes(2);
    expect(mockChartConstructor.mock.calls[0][1].type).toBe("bar");
    expect(mockChartConstructor.mock.calls[1][1].type).toBe("doughnut");

    expect(screen.getByText("March Salary")).toBeInTheDocument();
    expect(screen.getByText("Rent")).toBeInTheDocument();
    expect(screen.getByText(/Approaching Limit \(100%\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Exceeded \(120%\)/i)).toBeInTheDocument();
    expect(screen.getByText("Emergency Fund")).toBeInTheDocument();

    unmount();
    expect(mockDestroy).toHaveBeenCalledTimes(2);
  });

  test("renders empty states when summary has no data", async () => {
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
            monthlyTrends: [
              { month: 3, year: 2026, label: "Mar 2026", income: 0, expenses: 0 },
            ],
            categoryBreakdown: [],
            recentTransactions: [],
            budgets: [],
            savingsGoals: [],
          }),
      })
    );

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/No income or expense activity recorded/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No expenses recorded for March 2026 yet/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/No transactions yet/i)).toBeInTheDocument();
    expect(screen.getByText(/No budgets configured/i)).toBeInTheDocument();
    expect(screen.getByText(/No savings goals created yet/i)).toBeInTheDocument();
    expect(mockChartConstructor).not.toHaveBeenCalled();
  });

  test("renders error state and retries on button click", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ message: "Server unavailable" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(populatedSummary),
      });

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(/Server unavailable/i);
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText("₹1,50,000")).toBeInTheDocument();
    });
  });
});
