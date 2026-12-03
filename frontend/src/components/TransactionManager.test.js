import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TransactionManager from "./TransactionManager";

describe("TransactionManager form, validation, filtering, and delete confirmation", () => {
  beforeEach(() => {
    localStorage.setItem("token", "test-jwt");
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              _id: "e1",
              title: "Coffee",
              amount: 120,
              category: "Food",
              date: "2026-03-05T00:00:00.000Z",
              notes: "Morning",
            },
          ]),
      })
    );
  });

  afterEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  test("validates title and positive amount before submitting", async () => {
    render(
      <MemoryRouter>
        <TransactionManager type="expense" />
      </MemoryRouter>
    );

    expect(await screen.findByText("Coffee")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Lunch" },
    });
    fireEvent.change(screen.getByLabelText(/Amount/i), {
      target: { value: "-50" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add Expense/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Amount must be a positive number greater than 0/i
    );
    // Only the initial GET fetch happened
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test("applies category filter and confirms before deleting", async () => {
    const confirmSpy = jest.spyOn(window, "confirm").mockReturnValue(true);

    render(
      <MemoryRouter>
        <TransactionManager type="expense" />
      </MemoryRouter>
    );

    expect(await screen.findByText("Coffee")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Category", { selector: "#filter-category" }), {
      target: { value: "Food" },
    });

    await waitFor(() => {
      expect(global.fetch).toHaveBeenLastCalledWith(
        expect.stringContaining("/api/expenses?category=Food"),
        expect.any(Object)
      );
    });

    const deleteButton = await screen.findByRole("button", { name: /Delete/i });
    fireEvent.click(deleteButton);
    expect(confirmSpy).toHaveBeenCalled();

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/expenses/e1"),
        expect.objectContaining({ method: "DELETE" })
      );
    });
  });
});
