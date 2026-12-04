import type { Metadata } from "next";
import TrackForm from "@/components/store/TrackForm";

export const metadata: Metadata = { title: "Track your order", description: "Check where your Smarttime order is with your order number and phone number.", robots: { index: true, follow: false } };

export default function Track() {
  return (
    <div className="s-wrap">
      <div className="s-trackform">
        <p className="s-label">Order tracking</p>
        <h1>Where is my order?</h1>
        <p style={{ color: "var(--muted)", marginTop: ".6rem" }}>Enter the order number from your order message (it starts with ST-) and the phone number you gave when ordering.</p>
        <TrackForm />
        <p className="s-fine" style={{ marginTop: "1.4rem" }}>Ordered from a shop on WhatsApp or by phone? Ask the shop for your order number.</p>
      </div>
    </div>
  );
}
