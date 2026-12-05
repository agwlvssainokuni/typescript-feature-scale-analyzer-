import { useList } from "../hooks/useList";
import PageTitle from "../components/PageTitle";
import { loadCustomers } from "../lib/api";
import { compareName, formatName } from "../lib/format";

/** 顧客一覧の画面。 */
export function CustomersPage() {
  const customers = useList(loadCustomers);
  // 変数への代入の参照は呼び出しとして数えない。
  const sorter = compareName;
  const names = customers.map((c) => c.name).map(formatName).sort(sorter);

  return (
    <section>
      <PageTitle text="顧客一覧" />
      <ul>
        {names.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </section>
  );
}
