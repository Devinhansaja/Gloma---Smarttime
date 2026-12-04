/**
 * The money view of an order, in integer cents. Pure, so the rules are tested directly.
 *
 * Seller order: the customer pays the seller's price. Out of it, the supplier price and Smarttime's margin
 * (together the Smart Price) are paid once; the rest is the seller's gross margin. Their estimated earnings are the
 * gross margin minus the delivery cost, plus any delivery charge the customer paid.
 * Smarttime's own order: there is no seller; Smarttime keeps its margin plus the difference between the price
 * and the Smart Price (the retail margin), and carries the delivery cost.
 */
export type FigureLine = { qty: number; priceCents: number; costCents: number; smartCents: number };
export type Figures = {
  salesCents: number; supplierCostCents: number; platformMarginCents: number; retailMarginCents: number;
  deliveryCostCents: number; deliveryChargeCents: number; sellerGrossCents: number; sellerEstimatedCents: number;
};

const whole = (n: number, what: string) => { if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`${what} must be a whole, non-negative number of cents`); return n; };

export function orderFigures(lines: readonly FigureLine[], o: { seller: boolean; parcels: number; deliveryCostCents: number; deliveryChargeCents: number }): Figures {
  let sales = 0, cost = 0, margin = 0;
  for (const l of lines) {
    if (!Number.isInteger(l.qty) || l.qty < 1) throw new RangeError("qty must be a positive whole number");
    whole(l.priceCents, "price"); whole(l.costCents, "cost"); whole(l.smartCents, "Company price");
    if (l.smartCents < l.costCents || l.priceCents < l.smartCents) throw new RangeError("price must be at least the Company price, which must be at least the cost");
    sales += l.priceCents * l.qty;
    cost += l.costCents * l.qty;
    margin += (l.smartCents - l.costCents) * l.qty;
  }
  const deliveryCost = whole(o.deliveryCostCents, "delivery cost") * o.parcels;
  const charge = whole(o.deliveryChargeCents, "delivery charge");
  const rest = sales - cost - margin;
  return {
    salesCents: sales, supplierCostCents: cost, platformMarginCents: margin,
    retailMarginCents: o.seller ? 0 : rest,
    deliveryCostCents: deliveryCost, deliveryChargeCents: charge,
    sellerGrossCents: o.seller ? rest : 0,
    sellerEstimatedCents: o.seller ? rest - deliveryCost + charge : 0,
  };
}
