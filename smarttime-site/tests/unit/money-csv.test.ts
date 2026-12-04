import { describe, expect, it } from "vitest";
import { centsToInput, formatLkr, parseLkr } from "@/server/lib/money";
import { csvRecords, parseCsv } from "@/server/lib/csv";
import { sniffDocument, UploadError, safeFileName } from "@/server/lib/files";

describe("money (integer cents)", () => {
  it("parses amounts without floating point", () => {
    expect(parseLkr("1250")).toBe(125000);
    expect(parseLkr("1,250.5")).toBe(125050);
    expect(parseLkr("Rs 0.10")).toBe(10);
    expect(parseLkr("LKR 19.99")).toBe(1999);
    expect(parseLkr(" 0.29 ")).toBe(29); // 0.29 * 100 is 28.999… in floating point
  });
  it("rejects bad amounts", () => {
    for (const bad of ["", "-5", "1.234", "abc", "1e3", "12.", "999999999999"]) expect(parseLkr(bad)).toBeNull();
  });
  it("formats", () => {
    expect(formatLkr(125000)).toBe("Rs 1,250");
    expect(formatLkr(125050)).toBe("Rs 1,250.50");
    expect(centsToInput(5)).toBe("0.05");
  });
});

describe("CSV", () => {
  it("handles quotes, commas, newlines, escaped quotes, CRLF and BOM", () => {
    const rows = parseCsv('﻿a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n\r\nlast,,\n');
    expect(rows).toEqual([["a", "b", "c"], ["x, y", 'say "hi"', "line1\nline2"], ["last", "", ""]]);
  });
  it("rejects an unclosed quote", () => expect(() => parseCsv('a\n"open')).toThrow());
  it("maps records by normalised header", () => {
    const { header, records } = csvRecords("Product Name,SKU\n Mug , M-1 \n");
    expect(header).toEqual(["product_name", "sku"]);
    expect(records[0]).toEqual({ product_name: "Mug", sku: "M-1" });
  });
});

describe("document upload checks", () => {
  it("identifies PDF, JPG and PNG by content, not by name", () => {
    expect(sniffDocument(Buffer.from("%PDF-1.7 ...")).type).toBe("application/pdf");
    expect(sniffDocument(Buffer.from([0xff, 0xd8, 0xff, 0xe0])).ext).toBe("jpg");
    expect(() => sniffDocument(Buffer.from("<html>"))).toThrow(UploadError);
    expect(() => sniffDocument(Buffer.alloc(0))).toThrow(UploadError);
  });
  it("cleans file names", () => expect(safeFileName("../../etc/pass wd<>.pdf")).toBe(".._.._etc_pass wd_.pdf"));
});
