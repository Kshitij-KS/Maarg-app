import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProofFile } from "@/components/portal/proof-file";

const send = (type: string) => {
  vi.stubGlobal("fetch", async () => ({ ok: true, blob: async () => new Blob(["x"], { type }) }));
  const onSeen = vi.fn();
  render(<ProofFile id="m1" adminKey="k" onSeen={onSeen} />);
  fireEvent.click(screen.getByRole("button", { name: "Show the proof" }));
  return onSeen;
};
beforeEach(() => { URL.createObjectURL = () => "blob:proof"; });

describe("Proof a reviewer must look at", () => {
  it("lets a PDF be saved and read, and only then counts it", async () => {
    const onSeen = send("application/pdf");
    const link = await screen.findByRole("link", { name: "Save the PDF" });
    expect(link).toHaveAttribute("download", "proof-m1.pdf");
    expect(onSeen).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(onSeen).toHaveBeenCalledOnce();
  });
  it("counts a photo once it shows", async () => {
    const onSeen = send("image/png");
    const photo = await screen.findByRole("img");
    expect(onSeen).not.toHaveBeenCalled();
    fireEvent.load(photo);
    expect(onSeen).toHaveBeenCalledOnce();
  });
  it("says so when a photo can't be shown, and doesn't count it", async () => {
    const onSeen = send("image/png");
    fireEvent.error(await screen.findByRole("img"));
    expect(screen.getByRole("alert")).toHaveTextContent("can't be shown");
    expect(onSeen).not.toHaveBeenCalled();
  });
});
