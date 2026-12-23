import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Evidence } from "@/components/site/evidence-screen";
import { BestCard, ResultRow } from "@/components/result-card";
import { assess } from "@/lib/assess";
import rows from "@/public/data/hospitals.json";
import type { FacilityTrustRecord } from "@/lib/types";

let pathname = "/search";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));
beforeEach(() => { pathname = "/search"; });

const hospital = (id: string) => (rows as unknown as FacilityTrustRecord[]).find((h) => h.facility_id === id)!;
const result = (id: string, km = 12.4) => {
  const facility = hospital(id);
  return { facility, answer: assess(facility, "c_section")!, km };
};
const row = (id: string, km?: number) => {
  render(<ul><ResultRow result={result(id, km)} query="?care=c_section" /></ul>);
  return within(screen.getByRole("listitem"));
};

describe("A result", () => {
  it("says what the record supports, why, and how far, in words", () => {
    const card = row("F00001");
    expect(card.getByText("Record supports it")).toBeInTheDocument();
    expect(card.getByText("12")).toBeInTheDocument();
    expect(card.getByText(/The record names/)).toBeInTheDocument();
    expect(card.getByRole("link")).toHaveAttribute("href", "/audit/F00001?care=c_section");
  });
  it("warns in plain words when the anaesthetist is missing", () => {
    const card = row("F00002");
    expect(card.getByText("Don't rely on it")).toBeInTheDocument();
    expect(card.getByText(/shows no anaesthetist/)).toBeInTheDocument();
  });
  it("says it in words when a hospital is very close", () => {
    expect(row("F00001", 0.3).getByText("Under 1 km")).toBeInTheDocument();
  });
  it("puts a comma in long distances", () => {
    expect(row("F00001", 1730.4).getByText("1,730")).toBeInTheDocument();
  });
  it("speaks Hindi on Hindi pages and stays in Hindi when followed", () => {
    pathname = "/hi/search";
    const card = row("F00002", 0.3);
    expect(card.getByText("इस पर भरोसा न करें")).toBeInTheDocument();
    expect(card.getByText("1 किमी से कम")).toBeInTheDocument();
    expect(card.getByRole("link")).toHaveAttribute("href", "/hi/audit/F00002?care=c_section");
  });
});

describe("The best result", () => {
  const best = (id: string) => render(<BestCard result={result(id)} query="?care=c_section" label="Nearest" />);
  it("gives each thing the care needs a word, not just a colour", () => {
    best("F00001");
    const needs = within(screen.getByRole("list")).getAllByRole("listitem").map((li) => li.textContent);
    expect(needs).toHaveLength(3);
    expect(needs[0]).toMatch(/Operating theatre .+/);
    expect(needs[2]).toMatch(/Obstetrician Not mentioned/);
  });
  it("keeps scores and codes off the card", () => {
    best("F00002");
    expect(document.body.textContent).not.toMatch(/MISSING_|trust|score|trace/i);
  });
});

describe("Evidence", () => {
  it("quotes the original record and says what is missing", () => {
    vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => rows }));
    render(<Evidence facility={hospital("F00002")} care="c_section" where={null} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Don't rely on .* for a C-section/);
    expect(screen.getByRole("heading", { name: "What this care needs" })).toBeInTheDocument();
    expect(screen.getByText(/can't be done safely without one/)).toBeInTheDocument();
    expect(document.querySelectorAll("blockquote").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Get directions" })).toBeNull();
  });
});
