import type { Customer, Order } from "../types/models";

/** 受注を読み込む（PoC のため固定の値）。 */
export function loadOrders(): Order[] {
  return [
    { id: "O-1", amount: 1200 },
    { id: "O-2", amount: 3400 },
  ];
}

/** 顧客を読み込む（PoC のため固定の値）。 */
export function loadCustomers(): Customer[] {
  return [{ name: " 山田 " }, { name: "佐藤" }];
}

/** 受注を送る。画面のボタンのハンドラーから呼ぶ。 */
export function submitOrder(id: string): boolean {
  return id.length > 0;
}
