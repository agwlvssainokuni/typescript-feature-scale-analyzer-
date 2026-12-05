import { useList } from "../hooks/useList";
import { OrderRow } from "../components/OrderRow";
import PageTitle from "../components/PageTitle";
import { loadOrders, submitOrder } from "../lib/api";
import { formatAmount } from "../lib/format";

/** 受注一覧の画面。 */
export function OrdersPage() {
  // 読み込む関数は呼び出しの引数として渡す（参照を数える）。
  const orders = useList(loadOrders);
  const first = orders[0]?.id ?? "";

  return (
    <section>
      <PageTitle text="受注一覧" />
      <table>
        <tbody>
          {orders.map((o) => (
            <OrderRow key={o.id} order={o} format={formatAmount} />
          ))}
        </tbody>
      </table>
      <button onClick={() => submitOrder(first)}>送信</button>
    </section>
  );
}
