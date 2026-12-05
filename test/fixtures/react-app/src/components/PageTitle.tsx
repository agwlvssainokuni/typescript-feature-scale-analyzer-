type Props = { text: string };

/** 2 つの画面が共有する見出し（既定のエクスポートの関数）。 */
export default function PageTitle(props: Props) {
  return <h1>{props.text}</h1>;
}
