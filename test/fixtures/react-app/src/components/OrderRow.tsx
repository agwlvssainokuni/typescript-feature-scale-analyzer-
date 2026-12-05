import { memo } from "react";
import type { Order } from "../types/models";

type Props = {
  order: Order;
  format: (amount: number) => string;
};

/** 受注の 1 行（memo で包んだコンポーネント）。 */
export const OrderRow = memo(function OrderRow(props: Props) {
  return (
    <tr>
      <td>{props.order.id}</td>
      <td>{props.format(props.order.amount)}</td>
    </tr>
  );
});
