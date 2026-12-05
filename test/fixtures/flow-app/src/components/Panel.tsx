// 出どころの一部が外部の値になる props（PARTIAL_FLOW）と、流れ込みのない props（NO_VALUE_FLOW）。
type PanelProps = { onClose: () => void };

export function Panel(props: PanelProps) {
  props.onClose();
  return <section />;
}

type SilentProps = { onPing: () => void };

export function Silent(props: SilentProps) {
  props.onPing();
  return <p />;
}
