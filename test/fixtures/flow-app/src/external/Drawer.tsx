// 出どころに、ソースの候補・外部の値・any が混ざる props。
import { ext } from "ext-lib";
import { closePanel } from "../handlers";

type DrawerProps = { onDismiss: () => void };

export function Drawer(props: DrawerProps) {
  props.onDismiss();
  return <aside />;
}

export function DrawerHost(props: { anyHandler: any }) {
  return (
    <div>
      <Drawer onDismiss={closePanel} />
      <Drawer onDismiss={ext.close} />
      <Drawer onDismiss={props.anyHandler} />
    </div>
  );
}
