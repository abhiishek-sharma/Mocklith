import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "./page";
import { AppHeader } from "@/components/layout/app-header";

describe("HomePage", () => {
  it("links directly to practice and the dashboard", () => {
    render(<><AppHeader /><HomePage /></>);
    expect(screen.getByRole("heading", { name: "Practice for the role you want." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start an interview" })).toHaveAttribute("href", "/practice");
    expect(screen.getByRole("link", { name: "Open Dashboard" })).toHaveAttribute("href", "/dashboard");
  });

  it("lets keyboard and pointer users explore the sample outputs", () => {
    render(<HomePage />);
    const preview = within(screen.getByRole("region", { name: "Product preview" }));
    const tab = (name: string) => preview.getByRole("tab", { name });
    expect(tab("Feedback")).toHaveAttribute("aria-selected", "true");
    expect(preview.getByRole("heading", { name: "Interview feedback" })).toBeInTheDocument();
    const reasoning = screen.getByRole("button", { name: /Technical reasoning/ });
    fireEvent.click(reasoning);
    expect(reasoning).toHaveAttribute("aria-pressed", "true");
    expect(preview.getByText(/Compare two retry strategies/)).toBeInTheDocument();

    tab("Feedback").focus();
    fireEvent.keyDown(tab("Feedback"), { key: "ArrowRight" });
    expect(tab("Plan")).toHaveFocus();
    expect(preview.getByRole("heading", { name: "Interview plan" })).toBeInTheDocument();
    const stage = screen.getByRole("button", { name: /System design/ });
    fireEvent.click(stage);
    expect(stage).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(tab("Resume edit"));
    expect(preview.getByRole("heading", { name: "Suggested resume edit" })).toBeInTheDocument();
    const edit = screen.getByRole("button", { name: /Suggested wording/ });
    fireEvent.click(edit);
    expect(edit).toHaveAttribute("aria-pressed", "true");

    fireEvent.keyDown(tab("Resume edit"), { key: "ArrowRight" });
    expect(preview.getByRole("heading", { name: "Interview feedback" })).toBeInTheDocument();
    fireEvent.keyDown(tab("Feedback"), { key: "ArrowLeft" });
    expect(preview.getByRole("heading", { name: "Suggested resume edit" })).toBeInTheDocument();
  });
});
