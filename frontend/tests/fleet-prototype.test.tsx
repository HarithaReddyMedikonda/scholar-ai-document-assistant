import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import FleetPrototype from "../src/components/FleetPrototype";

function renderFleet() {
  return render(<MemoryRouter><FleetPrototype /></MemoryRouter>);
}

function navigate(label: string) {
  fireEvent.click(screen.getAllByRole("button", { name: new RegExp(label, "i") })[0]);
}

describe("fleet prototype", () => {
  it("requires a parked confirmation and lets the driver cancel ending a trip", () => {
    renderFleet();
    const startButton = screen.getByRole("button", { name: /start trip/i });
    expect(startButton).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox", { name: /i’m safely parked/i }));
    fireEvent.click(startButton);
    expect(screen.getByRole("heading", { name: "Active trip" })).toBeInTheDocument();
    expect(screen.getByText("TRIP IN PROGRESS")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: /i’m safely parked/i }));
    fireEvent.click(screen.getByRole("button", { name: "End trip" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep trip active" }));
    expect(screen.getByText("TRIP IN PROGRESS")).toBeInTheDocument();
  });

  it("adds a history sample only after ending a trip and confirming", () => {
    renderFleet();
    fireEvent.click(screen.getByRole("checkbox", { name: /i’m safely parked/i }));
    fireEvent.click(screen.getByRole("button", { name: /start trip/i }));
    fireEvent.click(screen.getByRole("checkbox", { name: /i’m safely parked/i }));
    fireEvent.click(screen.getByRole("button", { name: "End trip" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "End trip" }));

    expect(screen.getByRole("heading", { name: "Trip history" })).toBeInTheDocument();
    expect(screen.getByText("Illustrative local demo loop")).toBeInTheDocument();
  });

  it("updates report date range and values when switching periods", () => {
    renderFleet();
    navigate("Reports");
    expect(screen.getByText("167 km")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(screen.getByText("684 km")).toBeInTheDocument();
    expect(screen.getByText(/.+–.+, \d{4}/)).toBeInTheDocument();
  });

  it("filters history and provides a clear action for no matches", () => {
    renderFleet();
    navigate("History");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search trips" }), { target: { value: "not a real route" } });
    expect(screen.getByRole("heading", { name: "No matching trips" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(screen.getAllByText("North depot → Riverside").length).toBeGreaterThan(0);
  });

  it("explains missing data without presenting it as zero", () => {
    renderFleet();
    navigate("Help & privacy");
    fireEvent.change(screen.getByRole("combobox", { name: "Data condition" }), { target: { value: "missing" } });
    navigate("Reports");
    expect(screen.getAllByText("Not available").length).toBeGreaterThan(0);
    expect(screen.queryByText("0 km")).not.toBeInTheDocument();
    expect(screen.getByText(/not a zero-value report/i)).toBeInTheDocument();
  });

  it("explains that signing out leaves an active trip in progress", () => {
    renderFleet();
    fireEvent.click(screen.getByRole("checkbox", { name: /i’m safely parked/i }));
    fireEvent.click(screen.getByRole("button", { name: /start trip/i }));
    navigate("Account");
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/does not end this trip/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Stay signed in" }));
    expect(screen.getByText(/your demo trip is active/i)).toBeInTheDocument();
  });
});
