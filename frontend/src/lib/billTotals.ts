import type { Bill } from "../api/bills";
import type { BillItem } from "../api/bills";

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function getLineUnitPrice(item: { price: number; quantity: number }): number {
  return item.quantity > 0 ? item.price / item.quantity : item.price;
}

/** When qty changes, scale line total from per-unit rate. Price field stays line total. */
export function applyItemFieldUpdate(
  item: BillItem,
  data: { name?: string; price?: number; quantity?: number }
): BillItem {
  const next = { ...item, ...data };

  if (data.quantity !== undefined && data.price === undefined) {
    const unitPrice = getLineUnitPrice(item);
    next.price = roundMoney(unitPrice * next.quantity);
  }

  return next;
}

export function sumItemPrices(items: { price: number }[]): number {  return items.reduce(
    (sum, item) => sum + (Number.isFinite(item.price) ? item.price : 0),
    0
  );
}

export function getTotalTax(bill: {
  tax?: number;
  taxes?: { amount: number }[];
}): number {
  if (Array.isArray(bill.taxes) && bill.taxes.length > 0) {
    return roundMoney(bill.taxes.reduce((sum, t) => sum + (t.amount || 0), 0));
  }
  return bill.tax ?? 0;
}

/** Grand total is always derived: items + taxes + service charge + tip - discount. */
export function computeGrandTotal(bill: {
  subtotal?: number;
  items: { price: number }[];
  tax?: number;
  taxes?: { amount: number }[];
  serviceCharge?: number;
  discount?: number;
  tip?: number;
}): number {
  const subtotal = bill.subtotal ?? sumItemPrices(bill.items);
  return roundMoney(
    subtotal +
      getTotalTax(bill) +
      (bill.serviceCharge ?? 0) +
      (bill.tip ?? 0) -
      (bill.discount ?? 0)
  );
}

export function recalcBillFromItems(bill: Bill): Bill {
  const subtotal = roundMoney(sumItemPrices(bill.items));
  const tax = getTotalTax(bill);
  return { ...bill, subtotal, tax, grandTotal: computeGrandTotal({ ...bill, subtotal }) };
}

export function recalcGrandTotal(bill: Bill): Bill {
  return recalcBillFromItems(bill);
}
