// 分割代入の props（インターフェースのメンバーを分割代入で受ける）。
export interface LinkProps {
  to: string;
  onFollow: (to: string) => void;
}

export function Link({ to, onFollow }: LinkProps) {
  onFollow(to);
  return <a>{to}</a>;
}
