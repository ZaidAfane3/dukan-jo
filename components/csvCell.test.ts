/* A name typed by a stranger never runs as a formula in an exported file, whichever mark the program cuts it at */
import { expect, it, vi } from "vitest";
import { csvCell } from "./csvCell";
import { reportCsv } from "./reportFiles";

/* the cells as Excel reads them with this list separator: quotes count only at a cell's start */
function cells(file: string, sep: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i <= file.length) {
    let v = "";
    if (file[i] === '"') {
      for (i++; i < file.length; i++) {
        if (file[i] !== '"') v += file[i];
        else if (file[i + 1] === '"') v += file[i++];
        else break;
      }
      i++;
    }
    while (i < file.length && file[i] !== sep && file[i] !== "\n") v += file[i++];
    out.push(v);
    i++;
  }
  return out;
}
const NAMES = ["=1+1", "Ali;=1+1", "Ali; =1+1", 'Ali;"=1+1"', 'Ali;"";"=1+1', "Ali;;@SUM(A1)", "Ali;+1+1", "Ali;-1+1", "Ali\t=1+1", "Ali\n=1+1", "Ali\r\n=1+1", "\t=1+1", "Ali,=1+1"];

it.each(NAMES)("%j starts no cell as a formula", (name) => {
  const file = reportCsv({ meta: [], rows: [["1001", name, "Amman"]] } as never);
  for (const sep of [",", ";", "\t"]) for (const c of cells(file, sep)) expect(c.trimStart()).not.toMatch(/^[=+\-@]/);
  /* and it stays one cell where the comma cuts */
  expect(cells(csvCell(name), ",")).toHaveLength(1);
});

it("plain words and numbers are written as they are", () => {
  for (const [v, cell] of [["Sara Ali", "Sara Ali"], ["-12.5", "-12.5"], [12.345, "12.345"], [-3, "-3"], [null, ""], [undefined, ""], ["a-b=c", "a-b=c"], ["a, b", '"a, b"'], ['5" pipe', '"5"" pipe"'], [" edge", '" edge"']] as const) expect(csvCell(v)).toBe(cell);
});

it("Diwan's files use the same cells", { timeout: 60_000 }, async () => {
  let file: Blob | null = null;
  vi.stubGlobal("document", { createElement: () => ({ click: () => {} }) });
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => ((file = b as Blob), "blob:x"));
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  try {
    const { downloadCsv } = await import("./diwan/ui");
    downloadCsv("x.csv", [["store", "owner"], ["Ali;=1+1", "\t=1+1"]]);
    expect(await (file as unknown as Blob).text()).toMatch(/store,owner\n"Ali;'=1\+1","'\t'=1\+1"$/);
  } finally {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
});
