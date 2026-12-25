import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// In the Vite test env, static image imports resolve to a URL string rather than
// Next's image-data object, so render a plain <img> in place of next/image.
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string | { src: string }; alt: string }) => {
    const url = typeof src === "string" ? src : src?.src ?? "";
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={alt} />;
  },
}));

import HomePage from "./page";

describe("HomePage", () => {
  it("shows the heading and starts a mock interview", () => {
    render(<HomePage />);
    expect(
      screen.getByRole("heading", { name: /practice interviews that push back/i }),
    ).toBeInTheDocument();

    const starts = screen.getAllByRole("link", { name: "Start a mock interview" });
    expect(starts.length).toBeGreaterThan(0);
    starts.forEach((link) => expect(link).toHaveAttribute("href", "/interview/new"));
  });

  it("links to resume review and history", () => {
    render(<HomePage />);
    expect(screen.getAllByRole("link", { name: "Resume review" })[0]).toHaveAttribute("href", "/resume");
    expect(screen.getAllByRole("link", { name: "History" })[0]).toHaveAttribute("href", "/history");
  });
});
