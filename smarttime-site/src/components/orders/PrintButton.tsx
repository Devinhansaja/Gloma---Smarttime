"use client";

export default function PrintButton() {
  return <button className="p-btn" type="button" onClick={() => window.print()}>Print</button>;
}
