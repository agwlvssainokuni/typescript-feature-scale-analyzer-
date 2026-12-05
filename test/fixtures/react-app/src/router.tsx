import { createBrowserRouter } from "react-router-dom";
import Layout from "./components/Layout";
import { OrdersPage } from "./pages/OrdersPage";

/**
 * 受注の画面のルート（オブジェクトの配列の書き方）。
 * path のないレイアウトのルートの下に入れ子で画面を置く。
 */
export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      {
        path: "/orders",
        element: <OrdersPage />,
      },
    ],
  },
]);
