import { useCallback } from "react";
import { ext } from "ext-lib";
import { Button } from "../components/Button";
import { Link } from "../components/Link";
import { IconButton } from "../components/IconButton";
import { Panel } from "../components/Panel";
import { cancelOrder, closePanel, logClick, saveOrder } from "../handlers";

/** 部品へハンドラーを渡す画面。 */
export function OrderPage() {
  const onTap = useCallback(() => logClick(), []);
  return (
    <main>
      <Button label="保存" onPress={saveOrder} />
      <Link to="/cancel" onFollow={cancelOrder} />
      <IconButton onTap={onTap} />
      <Panel onClose={closePanel} />
      <Panel onClose={ext.close} />
    </main>
  );
}
