import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { CustomersPage } from "./pages/CustomersPage";

// 顧客の画面のルート（JSX の書き方）。
export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/customers" element={<CustomersPage />} />
      </Route>
    </Routes>
  );
}
