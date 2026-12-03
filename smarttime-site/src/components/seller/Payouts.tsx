import { PAYOUTS, fmtDate, fmtMonth, rs } from "@/store/data";

export default function Payouts() {
  const next = PAYOUTS.find((p) => p.status === "scheduled");
  const paid = PAYOUTS.filter((p) => p.status === "paid");
  const total = paid.reduce((s, p) => s + p.amount, 0);
  return (
    <>
      <div className="d-top">
        <div>
          <p className="s-label">Paid to you so far · {rs(total)}</p>
          <h1>Payouts</h1>
          <p>Profit from delivered orders is added up each month and paid out to you.</p>
        </div>
      </div>
      <div className="d-grid">
        {next && (
          <section className="d-span-4" aria-label="Next payout">
            <div className="d-stub">
              <div className="d-stub__top"><span className="s-label">Next payout · {fmtMonth(next.month)}</span><b>{rs(next.amount)}</b></div>
              <div className="d-stub__cut" />
              <div className="d-stub__bot">
                <div><span>Pay date</span><b>{fmtDate(next.date!)}</b></div>
                <div><span>Status</span><b>Scheduled</b></div>
                <div><span>From</span><b>Delivered orders in {fmtMonth(next.month).split(" ")[0]}</b></div>
              </div>
            </div>
          </section>
        )}
        <section className="d-card d-span-8" aria-labelledby="ph-title">
          <div className="d-card__head"><h2 id="ph-title">History</h2></div>
          <table className="d-table">
            <thead><tr><th>Month</th><th>Paid on</th><th>Reference</th><th className="num">Amount</th></tr></thead>
            <tbody>
              {paid.map((p) => (
                <tr key={p.month}>
                  <td>{fmtMonth(p.month)}</td>
                  <td>{fmtDate(p.date!)}</td>
                  <td className="mono" style={{ fontSize: ".8rem" }}>{p.ref}</td>
                  <td className="num">{rs(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
