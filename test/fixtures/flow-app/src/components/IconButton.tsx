// useCallback で包んだ値を受け取る部品。
type IconButtonProps = { onTap: () => void };

export function IconButton(props: IconButtonProps) {
  props.onTap();
  return <i />;
}
