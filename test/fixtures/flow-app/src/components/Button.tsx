// props で渡したハンドラー（型のリテラルのメンバーの呼び出し）。
type ButtonProps = { label: string; onPress: () => void };

export function Button(props: ButtonProps) {
  props.onPress();
  return <button>{props.label}</button>;
}
