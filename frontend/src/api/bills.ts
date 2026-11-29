import { apiRequest } from "./client";

export interface BillItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  unitPrice?: number;
}

export interface TaxBreakdown {
  name: string;
  rate?: number;
  amount: number;
}

export interface Bill {
  id: string;
  restaurantName: string;
  billDate: string;
  items: BillItem[];
  subtotal?: number;
  tax: number;
  taxes?: TaxBreakdown[];
  serviceCharge: number;
  discount?: number;
  tip?: number;
  grandTotal?: number;
  receiptSubtotal?: number;
  calculatedItemSubtotal?: number;
  printedBillTotal?: number;
  roundedPayableTotal?: number;
  isItemSubtotalValid?: boolean;
  requiresVerification?: boolean;
  validationWarnings?: string[];
  isManuallyModified?: boolean;
  status: "uploading" | "processing" | "parsed" | "failed";
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}


/** Bill endpoints check ownership, so always send the signed-in token. */
function request<T>(path: string, options?: RequestInit): Promise<T> {
  return apiRequest<T>(path, options);
}

export async function uploadBill(file: File): Promise<{ id: string; status: string }> {
  const formData = new FormData();
  formData.append("file", file);
  return request("/bills/upload", { method: "POST", body: formData });
}

export async function getBill(id: string): Promise<Bill> {
  return request(`/bills/${id}`);
}

export async function getBillStatus(id: string): Promise<{
  status: Bill["status"];
  errorMessage?: string;
}> {
  return request(`/bills/${id}/status`);
}

export async function updateBill(
  id: string,
  data: Partial<
    Pick<
      Bill,
      | "restaurantName"
      | "billDate"
      | "taxes"
      | "serviceCharge"
      | "subtotal"
      | "grandTotal"
      | "isManuallyModified"
    >
  >
): Promise<Bill> {
  return request(`/bills/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export async function addBillItem(
  billId: string,
  item: { name: string; price: number; quantity?: number }
): Promise<Bill> {
  return request(`/bills/${billId}/items`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(item),
  });
}

export async function updateBillItem(
  billId: string,
  itemId: string,
  data: Partial<BillItem>
): Promise<Bill> {
  return request(`/bills/${billId}/items/${itemId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export async function deleteBillItem(billId: string, itemId: string): Promise<Bill> {
  return request(`/bills/${billId}/items/${itemId}`, { method: "DELETE" });
}

export type RecentBill = Bill & { roomCode?: string };

/** Bills this account uploaded, newest first, with the room code if one was created. */
export async function getRecentBills(): Promise<RecentBill[]> {
  return request("/bills/recent");
}

export async function retryBill(id: string): Promise<{ id: string; status: string }> {
  return request(`/bills/${id}/retry`, { method: "POST" });
}
